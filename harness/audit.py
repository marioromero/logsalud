"""Optional local, deterministic performance audit of OpenCode v2 native session records.

No model calls, extra agent, continuous sampler, raw transcript file or DB writes.
Only project-scoped, time-windowed numeric data, known tools and Git-visible paths
leave the native export. Missing native timestamps remain missing.
"""
from __future__ import annotations

import datetime as dt
import math
import shutil
import time
from collections import Counter, defaultdict

from .common import *
from . import observations

BASE=".harness/.run/audit/"
FLAG=BASE+"enabled.json"
EVENTS=BASE+"cli.jsonl"
MAX_SESSIONS=32
SESSION=re.compile(r"ses_[A-Za-z0-9_-]{4,128}")
TOOL_NAMES={"read","write","edit","glob","grep","bash","shell","task","skill",
            "apply_patch","file.read","file.write","file.edit","file.glob","file.grep",
            "fs.read","fs.write","fs.edit","fs.glob","fs.grep",
            "code","codemode","agents","agent","agent.spawn","agent.wait",
            "todo","todowrite","todoread","webfetch","websearch","list"}
AGENTS={"hh-orchestrator","hh-implementer","hh-reviewer","hh-explorer","hh-setup","build","plan","general","explore"}
EDIT_TOOLS={"write","edit","file.write","file.edit","fs.write","fs.edit","apply_patch"}
CHECK_OPERATIONS={"playwright","php-test","build","harness:verify","harness:validate","harness:ci-check"}
ACTIONS={"sync","handoff","preflight","plan-focus","review-brief","context","verify","proof",
         "bind-review","bind-pre-review","deliver","post","recover","plan",
         "publish","prepare-publication","stage-publication","publish-check",
         "ci-check","ci-wait","validate","doctor","setup","status"}


def enabled(root):
    try:
        return read(root,FLAG).get("enabled") is True
    except (OSError,ValueError,AttributeError):
        return False


def toggle(root,value):
    safe_file(root,FLAG)
    write(root,FLAG,{"enabled":value})
    return {"deep_audit":"ON" if value else "OFF","native_history_unchanged":True}


def millis(value):
    if type(value) in (int,float) and math.isfinite(value) and value >= 0:
        return int(value)
    if isinstance(value,str):
        try:
            v=dt.datetime.fromisoformat(value.replace("Z","+00:00"))
            return int(v.timestamp()*1000) if v.tzinfo else None
        except (ValueError,OverflowError,OSError):
            pass
    return None


def now_ms():
    return time.time_ns()//1_000_000


def iso(value):
    return dt.datetime.fromtimestamp(value/1000,dt.timezone.utc).isoformat(timespec="milliseconds")


def duration(a,b):
    return round((b-a)/1000,3) if a is not None and b is not None and b>=a else None


def union_ms(intervals):
    total=0
    end=None
    for a,b in sorted((a,b) for a,b in intervals if a is not None and b is not None and b>=a):
        if end is None or a>end:
            total+=b-a
            end=b
        elif b>end:
            total+=b-end
            end=b
    return total


def fixed_label(value, allowed):
    return value if isinstance(value,str) and value in allowed else "other"


def model_label(value):
    if not isinstance(value,dict):
        return None
    fields=[value.get("providerID"),value.get("id")]
    if all(isinstance(x,str) and re.fullmatch(r"[A-Za-z0-9_.:/-]{1,100}",x)
           and not re.search(r"(?i)(?:sk-|ghp_|token|secret|password|credential|key=)",x) for x in fields):
        return "/".join(fields)
    return None


def tokens(value):
    if not isinstance(value,dict):
        return {}
    out={}
    for key,number in [(k,value.get(k)) for k in ("input","output","reasoning")]+[
            ("cache_"+k,(value.get("cache") or {}).get(k) if isinstance(value.get("cache"),dict) else None)
            for k in ("read","write")]:
        if type(number) in (int,float) and math.isfinite(number) and number>=0:
            out[key]=number
    return out


def repo_path(root,value,known):
    if not isinstance(value,str) or len(value)>1000:
        return None
    try:
        p=Path(value)
        p=(p if p.is_absolute() else root/p).resolve()
        rel=p.relative_to(root.resolve()).as_posix()
        # Never publish arbitrary input, absolute paths, .env or unknown files.
        if rel in known and not sensitive(rel) and not rel.startswith(".harness/.run/") and not any(
                part.lower().endswith((".pem",".key",".p12",".pfx")) for part in Path(rel).parts):
            return rel
    except (OSError,ValueError):
        pass
    return None


def operation(root,name,state,known):
    raw=state.get("input")
    inp=raw if isinstance(raw,dict) else {}
    result={}
    if name in {"read","file.read","fs.read","write","file.write","fs.write","edit","file.edit","fs.edit"}:
        path=next((p for p in (repo_path(root,inp.get(k),known) for k in ("filePath","file_path","path")) if p),None)
        if path:
            result["path"]=path
            for k in ("offset","limit","startLine","endLine"):
                if type(inp.get(k)) is int and 0<=inp[k]<=1000000:
                    result[k]=inp[k]
    if name in {"bash","shell"}:
        command=inp.get("command")
        if isinstance(command,str):
            # Never persist shell commands/arguments. Classify by approved
            # operation names only, including multi-command shell calls.
            tags=[]
            for x in sorted(ACTIONS):
                if re.search(r"\b(?:python(?:3)?|py(?:\s+-3)?)\s+-m\s+harness\s+"+re.escape(x)+r"\b",command):
                    tags.append("harness:"+x)
            for tag,pat in (("playwright",r"\bplaywright\b|\bnpm\s+run\s+test:ui\b"),
                            ("php-test",r"\bphp\s+artisan\s+test\b"),
                            ("build",r"\bnpm\s+run\s+build\b"),
                            ("git",r"\bgit\b"),("github",r"\bgh\s+(?:api|run|issue)\b"),
                            ("file-read",r"\b(?:Get-Content|cat|sed|head|tail|rg|grep)\b")):
                if re.search(pat,command,re.I):
                    tags.append(tag)
            result["operation"]=tags or ["other-shell"]
    return result


def event(kind,session,agent,start,end,**extra):
    return {"kind":kind,"session":session,"agent":agent,"start_ms":start,"end_ms":end,
            "seconds":duration(start,end),**extra}


def session_events(root,export,alias,parent,lo,hi,known):
    info=export.get("info")
    messages=export.get("messages")
    need(isinstance(info,dict) and isinstance(messages,list),"unsupported native session export")
    rows=[]
    counts=Counter()
    default_agent=fixed_label(info.get("agent"),AGENTS)
    for msg in messages:
        if not isinstance(msg,dict):
            continue
        t=msg.get("time") or {}
        if not isinstance(t,dict):
            continue
        start=millis(t.get("created"))
        if start is None:
            counts["missing_message_timestamp"]+=1
            continue
        if not lo<=start<=hi:
            continue
        kind=msg.get("type")
        agent=fixed_label(msg.get("agent"),AGENTS) if msg.get("agent") is not None else default_agent
        if kind=="agent-switched":
            default_agent=agent
        if kind=="assistant":
            end=millis(t.get("completed"))
            streamed=millis(t.get("streamed"))
            first=millis(t.get("firstToken"))
            rows.append(event("model-step",alias,agent,start,end,model=model_label(msg.get("model")),
                              first_token_s=duration(start,first),stream_s=duration(start,streamed),
                              settlement_s=duration(streamed,end),tokens=tokens(msg.get("tokens")),
                              provider_error=bool(msg.get("error")),retry=bool(msg.get("retry"))))
            for part in msg.get("content",[]) if isinstance(msg.get("content"),list) else []:
                if not isinstance(part,dict):
                    continue
                if part.get("type") not in ("tool","reasoning"):
                    continue
                pt=part.get("time") or {}
                if not isinstance(pt,dict):
                    pt={}
                created=millis(pt.get("created"))
                done=millis(pt.get("completed"))
                if part["type"]=="reasoning":
                    # Timestamp only: never store or inspect reasoning text.
                    rows.append(event("reasoning-interval",alias,agent,created,done))
                    continue
                state=part.get("state") or {}
                if not isinstance(state,dict):
                    state={}
                tool=fixed_label(part.get("name"),TOOL_NAMES)
                ran=millis(pt.get("ran"))
                status=fixed_label(state.get("status"),{"completed","error","running","streaming"})
                rows.append(event("tool",alias,agent,ran,done,tool=tool,status=status,
                                  parent_step_ms=start,queued_s=duration(created,ran),**operation(root,tool,state,known)))
        elif kind in ("user","idle","agent-switched","model-switched","compaction","skill","shell"):
            # Do not copy user text, prompts, error content, skill bodies or
            # compaction summaries. Their native marker is sufficient.
            if kind=="shell":
                rows.append(event(kind,alias,agent,start,millis(t.get("completed")),
                                  **operation(root,"shell",{"input":{"command":msg.get("command")}},known)))
            else:
                rows.append(event(kind,alias,agent,start,start,
                                  tokens=tokens(msg.get("tokens")) if kind=="compaction" else {}))
    return {"session":alias,"parent":parent,"events":rows,"warnings":dict(counts)}


def opencode_json(root,*args):
    # The only caller-generated arguments are fixed operation names and
    # validated native session IDs. No raw URL, shell or user command.
    executable=shutil.which("opencode")
    need(executable,"OpenCode CLI unavailable")
    argv=[executable,*args]
    if os.name=="nt" and Path(executable).suffix.lower() in (".cmd",".bat"):
        need(not any(re.search(r"[&|<>^%!\r\n]",x) for x in argv),"unsupported Windows OpenCode shim path")
        argv=["cmd","/d","/c",*argv]
    p=subprocess.run(argv,cwd=root,capture_output=True,timeout=30,check=False)
    # stderr/stdout may contain private transcript material. Never echo it.
    need(p.returncode==0,"native OpenCode diagnostic command failed")
    need(len(p.stdout)<=64*1024*1024,"native session export exceeds bounded diagnostic size")
    try:
        return json.loads(p.stdout)
    except (ValueError,UnicodeError):
        raise Block("unsupported native OpenCode JSON response") from None


def same_dir(root,value):
    if not isinstance(value,str) or not value:
        return False
    try:
        return Path(value).resolve()==root.resolve()
    except (OSError,ValueError):
        return False


def native_children(root,sid):
    # OpenCode's opaque next cursor carries the original filter. The API may
    # return a cursor on every nonempty page, even on the last page of rows.
    seen=set()
    cursor=None
    for _ in range(50):
        args=("parentID="+sid,"limit=100") if cursor is None else ("cursor="+cursor,"limit=100")
        page=opencode_json(root,"api","session.list",*(
            arg for value in args for arg in ("--param",value)))
        need(isinstance(page,dict) and isinstance(page.get("data"),list),
             "unsupported native child list")
        data=page["data"]
        for child in data:
            yield child
        cursors=page.get("cursor") or {}
        need(isinstance(cursors,dict),"unsupported native child cursor")
        cursor=cursors.get("next")
        if cursor is None or cursor=="":
            return
        need(isinstance(cursor,str) and re.fullmatch(r"[A-Za-z0-9_-]{1,4096}",cursor),
             "unsupported native child cursor")
        need(cursor not in seen,"native child cursor repeated; audit incomplete")
        need(data,"native child cursor advanced on empty page; audit incomplete")
        seen.add(cursor)
    raise Block("native child pagination exceeds bound; audit incomplete")


def native_sessions(root,lo,hi,session=None):
    # Native v2 session list is scoped by the CLI to the current project.
    # Require the exact repository directory and explicit time intersection.
    roots=opencode_json(root,"session","list","--max-count","100","--format","json")
    need(isinstance(roots,list),"unsupported native session list")
    candidates=[]
    for item in roots:
        if not isinstance(item,dict) or not same_dir(root,item.get("directory")):
            continue
        sid=item.get("id","")
        created,updated=millis(item.get("created")),millis(item.get("updated"))
        if SESSION.fullmatch(sid) and created is not None and updated is not None and created<=hi and updated>=lo:
            candidates.append(item)
    if session:
        need(SESSION.fullmatch(session) and any(x["id"]==session for x in candidates),
             "selected session not in this repository/time window")
        chosen=next(x for x in candidates if x["id"]==session)
    else:
        need(len(candidates)==1,"native root session ambiguous or absent; choose exact session ID using opencode session list")
        chosen=candidates[0]
    project=chosen.get("projectId")
    need(isinstance(project,str) and project,"native project identity missing")
    queue=[(chosen["id"],None)]
    seen=set()
    aliases={chosen["id"]:"S01"}
    known={p for p in names(git(root,"ls-files","--cached","-z")) if not sensitive(p)}
    sessions=[]
    while queue:
        sid,parent=queue.pop(0)
        need(sid not in seen and len(seen)<MAX_SESSIONS,"native child tree exceeds bound or repeats")
        seen.add(sid)
        raw=opencode_json(root,"session","export",sid)
        info=raw.get("info") if isinstance(raw,dict) else None
        need(isinstance(info,dict) and info.get("id")==sid and info.get("projectID")==project
             and (info.get("parentID") or None)==parent
             and same_dir(root,(info.get("location") or {}).get("directory")),
             "native session project/parent identity mismatch")
        sessions.append(session_events(root,raw,aliases[sid],aliases.get(parent),lo,hi,known))
        del raw
        for child in native_children(root,sid):
            cid=child.get("id","")
            need(SESSION.fullmatch(cid) and child.get("parentID")==sid and child.get("projectID")==project,
                 "native child identity mismatch")
            ct=child.get("time") or {}
            created,updated=millis(ct.get("created")),millis(ct.get("updated"))
            if created is None or updated is None or created>hi or updated<lo:
                continue
            need(cid not in aliases and len(aliases)<MAX_SESSIONS,"native child tree exceeds bound or repeats")
            aliases[cid]="S"+str(len(aliases)+1).zfill(2)
            queue.append((cid,sid))
    return sessions


def summarize(sessions,lo,hi):
    rows=[r for s in sessions for r in s["events"]]
    def clipped(r):
        a,b=r["start_ms"],r["end_ms"]
        return (max(lo,a),min(hi,b)) if a is not None and b is not None else (None,None)
    by=defaultdict(lambda:{"steps":0,"tools":0,"failed_tools":0,"tokens":Counter(),
                           "step_intervals":[],"tool_intervals":[],"provider_stream_s":0.0,
                           "provider_stream_observed":0,"missing_duration":0})
    reads=Counter()
    for r in rows:
        a=by[r["agent"]]
        if r["kind"]=="model-step":
            a["steps"]+=1
            a["tokens"].update(r["tokens"])
            if r["stream_s"] is not None:
                a["provider_stream_s"]+=r["stream_s"]
                a["provider_stream_observed"]+=1
            a["step_intervals"].append(clipped(r))
        elif r["kind"] in ("tool","shell"):
            a["tools"]+=1
            a["failed_tools"]+=int(r.get("status")=="error")
            a["tool_intervals"].append(clipped(r))
            if r.get("path") and r.get("tool") in ("read","file.read","fs.read"):
                reads[(r["agent"],r["path"])]+=1
        if r["kind"] in ("model-step","tool","shell","reasoning-interval") and r["seconds"] is None:
            a["missing_duration"]+=1
    agents={}
    for name,a in sorted(by.items()):
        agents[name]={"steps":a["steps"],"tools":a["tools"],"failed_tools":a["failed_tools"],
                      "tokens":dict(a["tokens"]),"step_union_s":union_ms(a["step_intervals"])/1000,
                      "tool_union_s":union_ms(a["tool_intervals"])/1000,
                      "provider_stream_s":round(a["provider_stream_s"],3) if a["provider_stream_observed"] else None,
                      "provider_stream_observed":a["provider_stream_observed"],"missing_duration":a["missing_duration"]}
    intervals=[clipped(r) for r in rows if r["kind"] in ("model-step","tool","shell")]
    return {"sessions":len(sessions),"events":len(rows),"agents":agents,
            "window_s":duration(lo,hi),"observed_activity_union_s":union_ms(intervals)/1000,
            "repeated_reads":[{"agent":a,"path":p,"count":n} for (a,p),n in reads.most_common(30) if n>1],
            "compactions":sum(r["kind"]=="compaction" for r in rows),
            "missing_timestamps":sum(s["warnings"].get("missing_message_timestamp",0) for s in sessions),
            "note":"Native step/tool spans overlap (especially delegation); do not sum them as wall time. Provider stream is an observed interval, not pure inference. Export omits unsettled messages and may omit nested code-mode calls."}


def record_cli(root,action,start,elapsed,code):
    if action not in ACTIONS or not enabled(root):
        return
    try:
        path=safe_file(root,EVENTS)
        path.parent.mkdir(parents=True,exist_ok=True)
        with path.open("a",encoding="utf-8") as stream:
            stream.write(json.dumps({"action":action,"start_ms":start,"elapsed_s":round(elapsed,3),
                                     "exit":code if type(code) is int else None},separators=(",",":"))+"\n")
    except (OSError,ValueError,Block):
        # Diagnostic instrumentation is never a new product gate.
        pass


def cli_events(root,lo,hi):
    path=safe_file(root,EVENTS)
    if not path.is_file():
        return []
    need(path.stat().st_size<=16*1024*1024,"local audit timing ledger exceeds bound")
    out=[]
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            r=json.loads(line)
            start=millis(r.get("start_ms"))
            if r.get("action") in ACTIONS and start is not None and lo<=start<=hi and type(r.get("elapsed_s")) in (int,float):
                out.append({"action":r["action"],"start_ms":start,"elapsed_s":r["elapsed_s"],
                            "exit":r["exit"] if type(r.get("exit")) is int else None})
        except (ValueError,TypeError,KeyError,AttributeError):
            continue
    return out


def task_window(root,pid,comments,*,provisional=False):
    from .handoff import accepted_records
    need(ID.fullmatch(pid),"invalid audit packet")
    tasks=[(r,c) for r,c in accepted_records(comments) if r["id"]==pid]
    dispatch=next(((r,c) for r,c in reversed(tasks) if r["kind"] in ("TASK","CORRECTION")),None)
    need(dispatch is not None,"no exact task dispatch for audit")
    r,c=dispatch
    lo=millis(c.get("created_at"))
    reply=next((x for rr,x in tasks if rr.get("re")==r["i"] and rr["kind"] in ("RESULT","BLOCK")),None)
    hi=millis(reply.get("created_at")) if reply else now_ms() if provisional else None
    need(lo is not None and hi is not None and lo<=hi and hi-lo<=7*24*3600*1000,
         "audit requires a bounded exact dispatch/reply window")
    return lo,hi,reply is None


def collect(root,pid,comments,session=None,provisional=False):
    lo,hi,partial=task_window(root,pid,comments,provisional=provisional)
    started=time.monotonic()
    sessions=native_sessions(root,lo,hi,session)
    summary=summarize(sessions,lo,hi)
    summary["observation"]=observations.summarize((r for s in sessions for r in s["events"]),lo,hi)
    need(summary["events"]>0 and any(a["steps"] for a in summary["agents"].values()),
         "no native assistant steps observed in task window")
    report={"schema":1,"packet":pid,"source":"native-opencode-v2-session-export",
            "window":{"from":iso(lo),"to":iso(hi),"provisional":partial},
            "summary":summary,"sessions":sessions,"harness_cli":cli_events(root,lo,hi),
            "collection_s":round(time.monotonic()-started,3)}
    path=BASE+pid+"-AUDIT.json"
    safe_file(root,path)
    write(root,path,report)
    return report,path


def public_report(report,path,*,include_timeline=True):
    # Structured whitelist was applied before this point. No source text,
    # reasoning text, commands, prompts, API keys, user messages or absolute paths.
    brief={k:report[k] for k in ("source","window","summary","collection_s")}
    brief["session_tree"]=[{"session":s["session"],"parent":s["parent"]} for s in report["sessions"]]
    brief["harness_cli"]=report["harness_cli"][:100]
    brief["harness_cli_omitted"]=max(0,len(report["harness_cli"])-100)
    text="DEEP-AUDIT "+report["packet"]+"\n"+json.dumps(brief,ensure_ascii=False,separators=(",",":"))
    if include_timeline:
        rows=sorted((r for s in report["sessions"] for r in s["events"]),
                    key=lambda r:(r["start_ms"] is None,r["start_ms"] or 0))
        lines=[json.dumps(r,ensure_ascii=False,separators=(",",":")) for r in rows]
        header="\nNative action timeline (parent/child overlap is not additive):\n"
        if len(text)+len(header)+sum(len(s)+1 for s in lines)<=55000:
            text+=header+"\n".join(lines)
        else:
            text+="\nFull sanitized per-action timeline retained locally; too large for one GitHub comment."
            text+="\nLongest timed actions:\n"+"\n".join(json.dumps(r,ensure_ascii=False,separators=(",",":"))
                for r in sorted(rows,key=lambda r:r["seconds"] or 0,reverse=True)[:20])
    return text+"\nLocal sanitized report: "+path


def run(root,mode,pid=None,session=None,publish=False):
    if mode=="snapshot":
        need(not publish and not pid,"snapshot is local and session-only")
        hi=now_ms()
        lo=hi-24*3600*1000
        sessions=native_sessions(root,lo,hi,session)
        return snapshot(sessions,lo,hi)
    if mode=="on":
        return toggle(root,True)
    if mode=="off":
        return toggle(root,False)
    if mode=="status":
        return {"deep_audit":"ON" if enabled(root) else "OFF"}
    need(mode=="collect" and pid,"audit collect requires packet ID")
    from .handoff import live_comments
    state,comments=live_comments(root)
    need(state.get("active_packet")==pid,"audit packet must match the current issue")
    report,path=collect(root,pid,comments,session)
    posted=None
    if publish:
        body=public_report(report,path)
        prior=next((c for c in comments if c.get("body")==body),None)
        if prior:
            posted=prior["id"]
        else:
            # Use stdin, not a huge command-line argument (Windows limit).
            repo=profile(root)["repository"]
            need(REPO.fullmatch(repo) and type(state["issue"]) is int,"invalid audit issue")
            proc=subprocess.run(["gh","api","--method","POST",f"repos/{repo}/issues/{state['issue']}/comments",
                                 "--input","-"],input=json.dumps({"body":body},ensure_ascii=False).encode("utf-8"),
                                capture_output=True,timeout=30,check=False)
            need(proc.returncode==0,"sanitized audit comment publication failed")
            result=json.loads(proc.stdout)
            need(result.get("id") and result.get("body")==body,"audit comment readback mismatch")
            posted=result["id"]
    return {"status":"AUDIT_COLLECTED","report":path,"comment_id":posted,
            "summary":report["summary"],"collection_s":report["collection_s"]}


def auto_report(root,pid,comments):
    if not enabled(root):
        return ""
    try:
        report,path=collect(root,pid,comments,provisional=True)
        return "\n"+public_report(report,path,include_timeline=False)[:6500]
    except (Block,OSError,ValueError,TypeError,KeyError,AttributeError,subprocess.SubprocessError):
        return "\nDEEP-AUDIT: native capture incomplete/unavailable; run explicit audit collect after reply. Product evidence is unaffected."


def snapshot(sessions,lo,hi):
    """Small, provisional native-session sample. Never concatenate child contexts."""
    rows=sessions[0]["events"]
    start=min((r["start_ms"] for r in rows if r["kind"]=="user"),default=None)
    need(start is not None,"no timestamped prompt in the diagnostic window")
    steps=sorted((r for r in rows if r["kind"]=="model-step" and r["start_ms"]>=start),
                 key=lambda r:r["start_ms"])
    points=[]
    for i,r in enumerate(steps,1):
        t=r["tokens"]
        if r["end_ms"] is not None and r["start_ms"]<=r["end_ms"]<=hi and "input" in t and "cache_read" in t:
            points.append((i,t["input"]+t["cache_read"]))
    series=[v for _,v in points]
    # Adjacent samples only. Missing counters must not resemble a zero or a jump.
    jumps=[(b-a,j) for (i,a),(j,b) in zip(points,points[1:]) if j==i+1 and b>a]
    tools=[r for r in rows if r["kind"]=="tool" and r["start_ms"] is not None and r["start_ms"]>=start]
    edit=min((r for r in tools if r["tool"] in EDIT_TOOLS
              and r["status"]=="completed"),key=lambda r:r["start_ms"],default=None)
    at=edit["start_ms"] if edit else None
    indexes=[i for i,r in enumerate(steps,1) if edit and r["start_ms"]==edit.get("parent_step_ms")]
    index=indexes[0] if len(indexes)==1 else None
    summary=summarize(sessions,lo,hi)
    all_rows=[r for session in sessions for r in session["events"]]
    observed=observations.summarize(all_rows,start,hi)
    after_edit=None
    if at is not None:
        post=[r for r in all_rows if r["start_ms"] is not None and at<=r["start_ms"]<=hi]
        post_tools=[r for r in post if r["kind"] in ("tool","shell")]
        operations=Counter(tag for r in post_tools for tag in r.get("operation",[]))
        reads=Counter((r["path"],r.get("offset"),r.get("limit"),r.get("startLine"),r.get("endLine"))
                      for r in post_tools if r.get("path") and r.get("tool") in ("read","file.read","fs.read"))
        last_edit=max((r["start_ms"] for r in tools if r["tool"] in EDIT_TOOLS and r["status"]=="completed"),default=None)
        first_check=min((r["start_ms"] for r in post_tools if CHECK_OPERATIONS.intersection(r.get("operation",[]))),default=None)
        after_edit=dict(first_tagged_check_start_s=duration(start,first_check),
                        last_root_edit_start_s=duration(start,last_edit),
                        tool_records=len(post_tools),tagged_operations=dict(sorted(operations.items())),
                        repeat_same_read_requests=sum(count-1 for count in reads.values()))
    return dict(status="LOCAL_PROVISIONAL",elapsed_s=duration(start,hi),
                observation=observed,after_first_root_edit=after_edit,
                first_successful_edit_tool_start_s=duration(start,at),
                edit_step=index,edit_input_plus_cache_read=dict(points).get(index),
                root_tools_before_edit=sum(r["start_ms"]<at for r in tools) if edit else None,
                root_steps=len(steps),measured_steps=len(series),
                root_input_plus_cache_read=dict(first=series[0],peak=max(series),last=series[-1],
                    largest_rise=max(jumps)[0] if jumps else None,
                    rise_at_step=max(jumps)[1] if jumps else None) if series else None,
                sessions=len(sessions),tools=sum(a["tools"] for a in summary["agents"].values()),
                compaction_markers=summary["compactions"],missing_timestamps=summary["missing_timestamps"])
