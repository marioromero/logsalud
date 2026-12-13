"""Local, read-only retrospective on the first OC implementation prompt. Run from its worktree."""
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from harness import audit

EDITS = {"write", "edit", "file.write", "file.edit", "fs.write", "fs.edit", "apply_patch"}


def analyze(rows):
    limit = 54
    prompts = sorted(r["start_ms"] for r in rows if r["kind"] == "user")
    audit.need(prompts, "Missing prompt marker")
    start = prompts[0]
    stop = prompts[1] if len(prompts) > 1 else float("inf")
    steps = []
    for r in rows:  # session_events emits the tool parts immediately after their parent step
        if r["kind"] == "model-step":
            if r["start_ms"] >= stop or len(steps) == limit:
                break
            if r["start_ms"] >= start:
                t = r["tokens"]
                value = t["input"] + t["cache_read"] if "input" in t and "cache_read" in t else None
                steps.append((value, []))
        elif steps and r["kind"] == "tool":
            steps[-1][1].append(r)
    audit.need(len(steps) == limit and steps[0][0] == 6099, "F-003-B sample does not match")
    audit.need(all(steps[i][0] is not None for i in (26,27)) and
               steps[27][0]-steps[26][0] == 9251, "Step 28 does not match")
    tools = [(i,t) for i,(_,ts) in enumerate(steps,1) for t in ts if t["start_ms"] is not None]
    edits = [(i,t["start_ms"]) for i,t in tools if t["tool"] in EDITS and t["status"]=="completed"]
    audit.need(edits, "Missing edit marker")
    index, at = min(edits, key=lambda x:x[1])
    audit.need(abs((at-start)/1000-237.3)<1, "Different edit timing")
    before = [t for _,t in tools if start <= t["start_ms"] < at]
    def label(t):
        name = "+".join(t.get("operation") or [t["tool"]])
        path = t.get("path","")
        if path.startswith(("resources/js/", "tests/ui/", "docs/harness/")):
            return name + "/" + Path(path).name
        return name
    def describe(i):
        n, ts = steps[i-1]
        return [i,n,dict(Counter(label(t) for t in ts))]
    jumps = [(b-a,i) for i,((a,_),(b,_)) in enumerate(zip(steps,steps[1:]),2)
             if a is not None and b is not None and b>a]
    return dict(edit_step=index,edit_s=audit.duration(start,at),edit_input=steps[index-1][0],
                before_edit=dict(Counter(label(t) for t in before)),
                failed_before=sum(t["status"]=="error" for t in before),
                tool_union_s=audit.union_ms([(t["start_ms"],min(at,t["end_ms"])) for t in before
                                             if t["end_ms"] is not None])/1000,
                missing_tool_ends_before=sum(t["end_ms"] is None for t in before),
                missing_tool_times=sum(len(ts) for _,ts in steps)-len(tools),
                steps_26_29=[describe(i) for i in range(26,30)],
                top_rises_after_previous_tools=[[i,d,describe(i-1)[2]] for d,i in sorted(jumps,reverse=True)[:3]])


if __name__ == "__main__":
    try:
        hi = audit.now_ms()
        sessions = audit.native_sessions(Path.cwd(),hi-7*86400000,hi,sys.argv[1] if len(sys.argv)>1 else None)
        print(json.dumps(analyze(sessions[0]["events"]),separators=(",",":")))
    except audit.Block as exc:
        sys.exit(str(exc))
    except Exception:
        sys.exit("Native data unavailable or incompatible")
