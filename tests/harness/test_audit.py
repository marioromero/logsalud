from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from harness import audit
from harness.common import Block


class DeepAudit(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve()

    def test_default_off_toggle_and_cli_timing(self):
        self.assertFalse(audit.enabled(self.root))
        audit.record_cli(self.root,"verify",1000,2.5,0)
        self.assertFalse((self.root/audit.EVENTS).exists())
        audit.toggle(self.root,True)
        audit.record_cli(self.root,"verify",1000,2.5,0)
        audit.record_cli(self.root,"unapproved",1100,3,0)
        self.assertEqual(audit.cli_events(self.root,0,2000),[
            {"action":"verify","start_ms":1000,"elapsed_s":2.5,"exit":0}])
        audit.toggle(self.root,False)
        audit.record_cli(self.root,"verify",2000,2,0)
        self.assertEqual(len(audit.cli_events(self.root,0,3000)),1)

    def test_native_v2_steps_tools_children_overlap_and_privacy(self):
        private="sk-DO-NOT-PUBLISH-THIS-SECRET"
        p=self.root/"app.py"
        p.write_text("secret fixture",encoding="utf-8")
        tool=lambda at: {"type":"tool","name":"read","time":{"created":at,"ran":at+100,"completed":at+700},
                "state":{"status":"completed","input":{"filePath":str(p),"secret":private},
                         "content":[{"text":private}]}}
        export={"info":{"agent":"hh-implementer"},"messages":[
            {"type":"user","time":{"created":1000},"text":private},
            {"type":"assistant","agent":"hh-implementer","model":{"providerID":"deepseek","id":"deepseek-flash"},
             "time":{"created":1100,"firstToken":1200,"streamed":1500,"completed":4000},
             "tokens":{"input":200,"output":50,"reasoning":10,"cache":{"read":100,"write":0}},
             "content":[tool(1600),tool(2400),
                        {"type":"reasoning","text":private,"time":{"created":1200,"completed":1400}},
                        {"type":"tool","name":"shell","time":{"created":3200,"ran":3300,"completed":3900},
                         "state":{"status":"error","input":{"command":"python -m harness verify F-002; "+private}}}]},
            {"type":"assistant","time":{"created":6000},"content":[tool(6100)]}]}
        child=audit.session_events(self.root,export,"S02","S01",1000,5000,{"app.py"})
        parent={"session":"S01","parent":None,"warnings":{},"events":[
            audit.event("model-step","S01","hh-orchestrator",1000,5000,stream_s=0.3,
                        tokens={},provider_stream_observed=1)]}
        report={"sessions":[parent,child]}
        result=audit.summarize(report["sessions"],1000,5000)
        self.assertEqual(result["observed_activity_union_s"],4)
        self.assertEqual(audit.summarize(report["sessions"],1200,2500)["observed_activity_union_s"],1.3)
        self.assertEqual(result["agents"]["hh-implementer"]["steps"],1)
        self.assertEqual(result["agents"]["hh-implementer"]["tools"],3)
        self.assertEqual(result["agents"]["hh-implementer"]["failed_tools"],1)
        self.assertEqual(result["repeated_reads"],[{"agent":"hh-implementer","path":"app.py","count":2}])
        self.assertEqual(result["agents"]["hh-implementer"]["tokens"]["cache_read"],100)
        serialized=json.dumps([report,result])
        self.assertNotIn(private,serialized)
        self.assertNotIn(str(self.root),serialized)
        self.assertNotIn("secret fixture",serialized)

    def test_native_project_and_child_identity(self):
        rootid="ses_root123";childid="ses_child123"
        info=lambda sid,parent:{"id":sid,"parentID":parent,"projectID":"project",
                          "location":{"directory":str(self.root)},"agent":"hh-orchestrator"}
        listing=[{"id":rootid,"projectId":"project","directory":str(self.root),"created":1000,"updated":4000},
                 {"id":"ses_other123","projectId":"other","directory":str(self.root/"other"),"created":1000,"updated":4000}]
        def native(root,*args):
            if args[1]=="list":
                return listing
            if args[1]=="export":
                sid=args[2]
                return {"info":info(sid,None if sid==rootid else rootid),"messages":[]}
            sid=next(x.split("=")[1] for x in args if x.startswith("parentID="))
            return {"data":[dict(info(childid,rootid),time={"created":2000,"updated":3000})] if sid==rootid else [],"cursor":{}}
        with mock.patch.object(audit,"opencode_json",side_effect=native),mock.patch.object(audit,"git",return_value=b""):
            rows=audit.native_sessions(self.root,1000,4000)
            self.assertEqual([(x["session"],x["parent"]) for x in rows],[("S01",None),("S02","S01")])
            with self.assertRaises(Block):
                audit.native_sessions(self.root,1000,4000,"ses_other123")
            listing.append(dict(listing[0],id="ses_ambiguous"))
            with self.assertRaises(Block):
                audit.native_sessions(self.root,1000,4000)

    def test_native_child_cursor_follows_all_pages_and_empty_tail(self):
        first={"id":"ses_first"}
        second={"id":"ses_second"}
        pages=[{"data":[first],"cursor":{"next":"cursor_A"}},
               {"data":[second],"cursor":{"next":"cursor_B","previous":"prev_A"}},
               {"data":[],"cursor":{}}]
        with mock.patch.object(audit,"opencode_json",side_effect=pages) as native:
            self.assertEqual(list(audit.native_children(self.root,"ses_root123")),[first,second])
            self.assertEqual(native.call_args_list,[
                mock.call(self.root,"api","session.list","--param","parentID=ses_root123","--param","limit=100"),
                mock.call(self.root,"api","session.list","--param","cursor=cursor_A","--param","limit=100"),
                mock.call(self.root,"api","session.list","--param","cursor=cursor_B","--param","limit=100")])

    def test_native_child_cursor_rejects_loops_and_invalid_values(self):
        for pages in [
            [{"data":[{}],"cursor":{"next":"again"}}]*2,
            [{"data":[{}],"cursor":{"next":"bad&cursor"}}],
            [{"data":[],"cursor":{"next":"unexpected"}}],
        ]:
            with mock.patch.object(audit,"opencode_json",side_effect=pages):
                with self.assertRaises(Block):
                    list(audit.native_children(self.root,"ses_root123"))

    def test_exact_task_window(self):
        sha="a"*40
        comments=[{"id":1,"created_at":"2026-12-12T15:44:55Z",
            "body":f"HH1|i=001|src=ARCH|dst=OC|kind=TASK|re=-|id=F-002-C04|base={sha}|ref=.harness/packets/F-002-C04.json"},
            {"id":2,"created_at":"2026-12-12T16:07:44Z",
            "body":f"HH1|i=002|src=OC|dst=ARCH|kind=BLOCK|re=001|id=F-002-C04|base={sha}|ref=.harness/packets/F-002-C04.json"}]
        lo,hi,partial=audit.task_window(self.root,"F-002-C04",comments)
        self.assertEqual(audit.duration(lo,hi),1369)
        self.assertFalse(partial)
        with self.assertRaises(Block):
            audit.task_window(self.root,"F-002-C04",comments[:1])

    def test_missing_timing_is_not_invented(self):
        self.assertIsNone(audit.duration(1000,None))
        self.assertIsNone(audit.duration(1000,999))
        self.assertEqual(audit.union_ms([(1000,2000),(1500,3000),(4000,None)]),2000)
        self.assertEqual(audit.operation(self.root,"read",{"input":{"filePath":"/outside/.env"}},set()),{})
        with mock.patch.object(audit,"native_sessions") as native:
            self.assertEqual(audit.auto_report(self.root,"F-002-C04",[]),"")
            native.assert_not_called()


if __name__=="__main__":
    unittest.main()


class Snapshot(unittest.TestCase):
    def test_capture_delay_and_post_edit_tags_are_separate(self):
        def tool(start, end, name, **fields):
            return audit.event("tool","S01","build",start,end,tool=name,status="completed",**fields)

        rows=[audit.event("user","S01","build",1000,1000),
              audit.event("model-step","S01","build",1100,3000,stream_s=None,
                          model="dev/test",tokens={"input":70,"cache_read":30}),
              tool(1300,1400,"edit"),tool(1500,1550,"read",path="app.py",offset=30),
              tool(1560,1570,"read",path="app.py",offset=30),
              tool(1580,1600,"read",path="app.py",offset=60),
              tool(1700,1900,"shell",operation=["build"]),tool(2000,2100,"edit")]
        sessions=[dict(events=rows,warnings={})]
        immediate=audit.snapshot(sessions,0,3000)
        delayed=audit.snapshot(sessions,0,63000)
        self.assertEqual((immediate["elapsed_s"],delayed["elapsed_s"]),(2,62))
        obs=delayed["observation"]
        self.assertEqual(obs["to_last_completed_activity_s"],2)
        self.assertEqual(obs["after_last_completed_activity_to_capture_s"],60)
        self.assertEqual(obs["observed_activity_union_s"],1.9)
        self.assertEqual(delayed["root_input_plus_cache_read"]["peak"],100)
        self.assertEqual(delayed["after_first_root_edit"],dict(first_tagged_check_start_s=.7,
                         last_root_edit_start_s=1,tool_records=6,tagged_operations={"build":1},
                         repeat_same_read_requests=1))

    def test_sample_is_per_step_and_root_only(self):
        def step(t,n):
            return audit.event("model-step","S01","build",t,t+1,stream_s=None,
                               tokens={"input":n,"cache_read":200,"output":900})
        rows=[audit.event("user","S01","build",100,100),step(125,40),step(105,10),step(160,5),
              audit.event("tool","S01","build",110,119,tool="edit",status="error"),
              audit.event("tool","S01","build",120,129,tool="apply_patch",status="completed"),
              audit.event("compaction","S01","build",150,150)]
        sessions=[dict(events=rows,warnings={}),dict(events=[step(135,8000)],warnings={})]
        result=audit.snapshot(sessions,90,200)
        self.assertEqual(result["root_input_plus_cache_read"],dict(first=210,last=205,peak=240,
                         largest_rise=30,rise_at_step=2))
        self.assertEqual(result["first_successful_edit_tool_start_s"],0.02)
        self.assertEqual(result["compaction_markers"],1)
        self.assertEqual(result["tools"],2)
        self.assertEqual(result["elapsed_s"],0.1)

    def test_snapshot_attributes_first_edit_to_native_parent_step(self):
        raw={"info":{},"messages":[{"type":"user","time":{"created":100}},
            {"type":"assistant","time":{"created":120,"completed":200},
             "tokens":{"input":40,"cache":{"read":300}},
             "content":[{"type":"tool","name":name,"time":{"ran":at,"completed":at+5},
                         "state":{"status":status}} for name,at,status in
                        [("read",130,"completed"),("edit",140,"error"),("edit",150,"completed")]]}]}
        session=audit.session_events(Path.cwd(),raw,"S01",None,100,300,set())
        result=audit.snapshot([session],100,300)
        self.assertEqual((result["edit_step"],result["edit_input_plus_cache_read"],result["root_tools_before_edit"]),
                         (1,340,2))

    def test_unknown_is_not_zero_and_no_publication(self):
        rows=[audit.event("user","S01","build",100,100),
              audit.event("model-step","S01","build",110,120,stream_s=None,tokens={"input":3}),
              audit.event("model-step","S01","build",130,None,stream_s=None,tokens={"input":1,"cache_read":0})]
        with mock.patch.object(audit,"native_sessions",return_value=[dict(events=rows,warnings={})]) as capture:
            with self.assertRaises(Block):
                audit.run(Path.cwd(),"snapshot",publish=True)
            capture.assert_not_called()
            result=audit.run(Path.cwd(),"snapshot",session="ses_example")
            self.assertIsNone(result["root_input_plus_cache_read"])
            self.assertIsNone(result["first_successful_edit_tool_start_s"])
            self.assertEqual(result["measured_steps"],0)
