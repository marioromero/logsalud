"""Architect-owned impact routing. It selects work, never grants approval or skips a final gate."""
from __future__ import annotations

from .common import *

MATRIX = ".harness/focus.json"
CORE = "docs/project/architecture/FRONTEND-CORE.md"
# Administrative changes have no product-review impact by themselves. A mapped
# contract or global input is checked first. Unknown non-administrative paths
# (including configuration, generated sources, dependencies) widen to FULL.
ADMIN = ("harness/", "templates/", "tests/harness/", "docs/harness/", ".opencode/",
         "AGENTS.md", "START-HERE.md", "opencode.json", "opencode.jsonc",
         ".harness/state.json", ".harness/groups/", ".harness/packets/",
         ".harness/decisions.json", ".harness/decisions/", ".harness/design.json",
         ".harness/roadmap.json", MATRIX, "docs/work/evidence/", CORE)


def intersects(a, b):
    return path_matches(a, b) or path_matches(b, a)


def strings(value, name, *, empty=False):
    need(isinstance(value, list) and (empty or value)
         and all(isinstance(x, str) and x.strip() for x in value)
         and len(set(value)) == len(value), "invalid focus " + name)
    return value


def paths(value, name, *, empty=False):
    for path in strings(value, name, empty=empty):
        relative_path(path, prefix=True)
        need(not sensitive(path.rstrip("/")), "sensitive focus path")
    return value


def validate(matrix):
    need(matrix.get("schema") == 1 and matrix.get("status") == "APPROVED"
         and matrix.get("actor") == "ARCH" and matrix.get("decision"), "focus matrix not approved")
    global_paths = paths(matrix.get("global_paths"), "global paths")
    anchors = matrix.get("anchors")
    need(isinstance(anchors, dict) and anchors, "focus anchors missing")
    for key, a in anchors.items():
        need(ID.fullmatch(key) and SHA.fullmatch(a.get("sha", "")), "invalid focus anchor")
        ref = relative_path(a.get("receipt"))
        need(ref.startswith("docs/work/evidence/") and ref.endswith("/ACCEPTANCE.json"), "invalid focus acceptance reference")
    rows = matrix.get("modules")
    need(isinstance(rows, list) and rows, "focus modules missing")
    known = {}
    for row in rows:
        key = row.get("id", "")
        need(ID.fullmatch(key) and key not in known and row.get("title") and row.get("rule"), "invalid focus module")
        paths(row.get("paths"), key + " inputs")
        paths(row.get("context"), key + " context", empty=True)
        strings(row.get("depends_on"), key + " dependencies", empty=True)
        need(row.get("anchor") in anchors, "unknown focus anchor")
        basis = row.get("basis")
        need(isinstance(basis, list) and basis and len(set(basis)) == len(basis)
             and all(type(n) is int and n > 0 for n in basis), "invalid focus review basis")
        tests = row.get("tests")
        need(isinstance(tests, list) and tests, "focus test selectors missing")
        for test in tests:
            relative_path(test.get("file"))
            need(not sensitive(test["file"]) and isinstance(test.get("title"), str)
                 and test["title"].strip(), "invalid focus test selector")
        known[key] = row
    def visit(key, stack):
        need(key in known and key not in stack, "unknown or cyclic focus dependency")
        for dep in known[key]["depends_on"]:
            visit(dep, stack | {key})
    for key in known:
        visit(key, set())
    return known


def packet_paths(q):
    spec = q.get("focus")
    if spec is None:
        return []
    need(isinstance(spec, dict) and spec.get("review_first") is True, "invalid focus packet opt-in")
    planned = paths(spec.get("paths"), "planned paths")
    need(all(any(path_matches(path, allowed) for allowed in q["allowed_paths"]) for path in planned),
         "focus path outside approved packet scope")
    return planned


def verify_anchor(root, anchor):
    sha, ref = anchor["sha"], anchor["receipt"]
    git(root, "merge-base", "--is-ancestor", sha, head(root))
    receipt = read(root, ref)
    need(receipt.get("published_sha") == sha and receipt.get("gates") == "GATES_PASS"
         and receipt.get("qa") == "APPROVED" and receipt.get("ci") == "SUCCESS"
         and receipt.get("ci_runs"), "focus anchor lacks accepted technical evidence")
    owner = receipt.get("owner_acceptance", {})
    need(owner.get("actor") == "OWNER" and owner.get("decision") == "ACCEPTED"
         and owner.get("sha") == sha and owner.get("receipt"), "focus anchor lacks owner acceptance")
    pid = receipt.get("packet_id", "")
    need(ID.fullmatch(pid), "focus anchor packet missing")
    pp = ".harness/packets/" + pid + ".json"
    raw = git(root, "show", sha + ":" + pp)
    blob = hashlib.sha1(b"blob " + str(len(raw)).encode("ascii") + b"\0" + raw).hexdigest()
    need(blob == receipt.get("packet_blob"), "focus anchor packet identity changed")
    q = json.loads(raw)
    for name in ("review_ref", "verify_ref"):
        p = relative_path(receipt.get(name))
        need(p.startswith("docs/work/evidence/" + pid + "/"), "focus evidence outside packet")
    verify_raw = git(root, "show", sha + ":" + receipt["verify_ref"])
    v = json.loads(verify_raw)
    review = json.loads(git(root, "show", sha + ":" + receipt["review_ref"]))
    need(v.get("packet") == pid and v.get("verdict") == "GATES_PASS"
         and review.get("packet") == pid and review.get("verdict") == "APPROVED"
         and review.get("reviewer") == "hh-reviewer" and review.get("independent") is True
         and review.get("run") == v.get("run")
         and review.get("candidate_digest") == v["candidate"]["digest"]
         and review.get("verify_sha256") == hash_bytes(verify_raw)
         and set(q["acceptance"]) <= set(review["checked"]), "focus anchor review/proof mismatch")
    return {"sha": sha, "receipt": ref, "review_ref": receipt["review_ref"],
            "criteria": q["acceptance"], "packet": pid}


def select(matrix, deltas, planned):
    """Pure closure over explicit file inputs, test sources and reverse dependencies."""
    rows = validate(matrix)
    def inputs(row):
        return row["paths"] + row["context"] + [t["file"] for t in row["tests"]]
    recognized = matrix["global_paths"] + [p for row in rows.values() for p in inputs(row)]
    all_changed = sorted(set(planned).union(*(set(v) for v in deltas.values())))
    # Suppress unrelated administrative names from agent context, not from
    # explicit mapped contract or global input matching.
    changed = [p for p in all_changed if any(intersects(p, x) for x in recognized)
               or not any(path_matches(p, x) for x in ADMIN)]
    unknown = [p for p in changed if not any(intersects(p, x) for x in recognized)
               and not any(path_matches(p, x) for x in ADMIN)]
    shared = [p for p in changed if any(intersects(p, x) for x in matrix["global_paths"])]
    if unknown or shared:
        return {"mode": "FULL", "reason": "unknown or shared inputs", "unknown": unknown,
                "shared": shared, "changed": changed, "review": sorted(rows), "preserve": [],
                "prerequisites": [], "tests": []}
    direct = {}
    for key, row in rows.items():
        hits = sorted({p for p in set(planned) | set(deltas[row["anchor"]])
                       if any(intersects(p, x) for x in inputs(row))})
        if hits:
            direct[key] = hits
    affected = set(direct)
    while True:
        extra = {key for key, row in rows.items() if set(row["depends_on"]) & affected}
        if extra <= affected:
            break
        affected.update(extra)
    prerequisites = set()
    def load(key):
        for dep in rows[key]["depends_on"]:
            if dep not in prerequisites:
                prerequisites.add(dep)
                load(dep)
    for key in affected:
        load(key)
    prerequisites -= affected
    tests = {(t["file"], t["title"]) for key in affected for t in rows[key]["tests"]}
    return {"mode": "FOCUSED", "changed": changed, "direct": direct,
            "review": sorted(affected), "preserve": sorted(set(rows) - affected),
            "prerequisites": sorted(prerequisites),
            "tests": [{"file": f, "title": t} for f, t in sorted(tests)]}


def targeted_argv(gates, runner, tests):
    need(runner=={"gate":"UI-TEST","style":"FILE_TITLE_REGEX"}, "unsupported focus runner")
    selected=gates.get(runner["gate"])
    need(selected and selected["full_suite"],"focus runner gate missing")
    files=sorted({t["file"] for t in tests})
    titles=sorted({t["title"] for t in tests})
    need(files and titles,"empty focus test selection")
    # Escape JavaScript regex metacharacters, not ordinary spaces.
    expression="(?:"+"|".join(re.sub(r"([\\.^$*+?{}\[\]|()])",r"\\\1",t) for t in titles)+")$"
    return selected["argv"]+["--"]+files+["--grep",expression]


def plan(root, pid=None, explicit=(), actual=False):
    q = None
    if pid is not None:
        need(ID.fullmatch(pid), "invalid focus packet ID")
        q = read(root, ".harness/packets/" + pid + ".json")
        need(q.get("id") == pid, "focus packet mismatch")
        need(not explicit, "packet focus cannot override architect paths")
        planned = packet_paths(q)
        if not planned:
            return {"mode": "FULL", "reason": "packet has no approved focus plan", "final_gates": "FULL"}
    else:
        need(not actual, "actual focus requires a packet")
        planned = paths(list(explicit), "simulation paths")
    try:
        matrix = read(root, MATRIX)
        need(matrix == json.loads(git(root, "show", "HEAD:" + MATRIX)), "focus matrix not committed")
        rows = validate(matrix)
        anchors = {k: verify_anchor(root, a) for k, a in matrix["anchors"].items()}
        # Compare exact accepted commits with the current tree; include staged,
        # unstaged, untracked and deleted names. Over-invalidation is safe.
        local = changed_names(root)
        deltas = {k: sorted(set(names(git(root, "diff", "--no-renames", "--name-only", "-z",
                                         a["sha"], "HEAD", "--"))) | set(local))
                  for k, a in anchors.items()}
        test_sources={}
        for row in rows.values():
            need(max(row["basis"]) <= len(anchors[row["anchor"]]["criteria"]), "focus criterion outside anchor")
            for test in row["tests"]:
                path=test["file"]
                if path not in test_sources:
                    test_sources[path]=safe_file(root,path).read_text(encoding="utf-8-sig")
                need(test["title"] in test_sources[path], "focus test selector missing: "+test["title"])
        result = select(matrix, deltas, planned)
        if result["mode"] == "FOCUSED":
            if not result["review"]:
                result.update(mode="FULL", reason="no mapped work; inspect approved packet", preserve=[], tests=[])
            else:
                result["modules"] = [{"id": k, "rule": rows[k]["rule"],
                                      "paths": rows[k]["paths"], "context": rows[k]["context"]}
                                     for k in result["review"]]
                result["dependency_context"] = [{"id": k, "rule": rows[k]["rule"],
                                                 "context": rows[k]["context"]}
                                                for k in result["prerequisites"]]
                result["preserved_evidence"] = [{"id": k, "anchor": rows[k]["anchor"],
                                                  "basis": rows[k]["basis"]}
                                                 for k in result["preserve"]]
                result["anchors"] = {k: {n: v for n, v in a.items() if n != "criteria"} for k, a in anchors.items()}
                result["common_context"] = [CORE]
                runner=matrix.get("runner")
                if runner and result["tests"]:
                    # Architect-selected registered gate + explicit argument adapter.
                    # Only output argv; this command never runs a shell or tests.
                    need(runner=={"gate":"UI-TEST","style":"FILE_TITLE_REGEX"}, "unsupported focus runner")
                    from .gates import registry
                    result["targeted_argv"]=targeted_argv(registry(root,profile(root)),runner,result["tests"])
        if pid and actual:
            result["candidate"] = fingerprint(root, pid)
        result["final_gates"] = "FULL"
        return result
    except (Block, OSError, ValueError, KeyError, TypeError, AttributeError, subprocess.SubprocessError) as exc:
        result = {"mode": "FULL", "reason": diagnostic(str(exc)), "preserve": [],
                  "tests": [], "final_gates": "FULL"}
        if pid and actual:
            result["candidate"] = fingerprint(root, pid)
        return result


def review_patches(root, manifest, *, limit=64000, per_file=20000):
    """Exact local textual deltas, including untracked files; never hide omissions."""
    import difflib
    tracked=set(names(git(root,"ls-tree","-r","--name-only","-z","HEAD")))
    rows=[]
    remaining=limit
    for name in manifest:
        relative_path(name)
        need(not sensitive(name),"sensitive review path")
        path=safe_file(root,name)
        old=name in tracked
        row={"path":name,"kind":"modified" if old and path.exists() else "deleted" if old else "added"}
        try:
            if old:
                raw=git(root,"diff","--no-ext-diff","--no-textconv","--no-renames","HEAD","--",":(literal)"+name)
                patch=raw.decode("utf-8")
                need(patch and "Binary files " not in patch and "GIT binary patch" not in patch,
                     "non-text or empty Git diff")
            else:
                need(path.is_file() and path.stat().st_size<=per_file,"new file too large or non-text")
                lines=path.read_text(encoding="utf-8").splitlines(keepends=True)
                patch="".join(difflib.unified_diff([],lines,fromfile="/dev/null",tofile="b/"+name))
                need(patch and "\x00" not in patch,"non-text or empty new file")
            need(len(patch.encode("utf-8"))<=min(per_file,remaining),"brief patch budget exceeded")
            need(redact(patch)==patch,"potential sensitive content; inspect only safe relevant material")
            row["patch"]=patch
            remaining-=len(patch.encode("utf-8"))
        except (Block,OSError,UnicodeError):
            row["manual_review_required"]=True
            row["reason"]="Diff omitted (size, encoding, non-text or sensitive content); independently inspect relevant safe source before verdict."
        rows.append(row)
    return rows


def review_brief(root,pid):
    """One deterministic, local-only handoff to the independent reviewer."""
    from .project import packet, scope
    p,q,_=packet(root,pid)
    need((q.get("focus") or {}).get("review_first") is True,"review-first packet required")
    impact=plan(root,pid,actual=True)
    candidate=impact["candidate"]
    manifest=scope(root,pid,q,p)
    need(manifest,"no candidate changes to review")
    rows=review_patches(root,manifest)
    need(fingerprint(root,pid)==candidate,"candidate changed while preparing brief")
    keep=("mode","reason","review","preserve","prerequisites","modules","dependency_context",
          "anchors","preserved_evidence","common_context","unknown","shared","changed")
    data={"packet":pid,"candidate":candidate,"acceptance":q["acceptance"],
          "allowed_paths":q["allowed_paths"],"architecture_refs":q.get("architecture_refs",[]),
          "focus":{k:impact[k] for k in keep if k in impact},
          "prior_evidence":{k:v for k,v in q.get("execution",{}).items()
                            if k in ("prior_candidate","prior_verify","prior_review","prior_acceptance")},
          "changes":rows,"manual_review_required":[r["path"] for r in rows if r.get("manual_review_required")],
          "note":"Independent reviewer must inspect changed hunks and applicable dependencies; omitted patches require direct safe inspection. This is not QA or gate evidence. Binder independently recomputes exact candidate/impact."}
    path=".harness/.run/"+pid+"/review-brief.json"
    safe_file(root,path)
    write(root,path,data)
    return {"status":"REVIEW_BRIEF_READY","path":path,"candidate":candidate["digest"],
            "mode":impact["mode"],"review":impact.get("review",[]),"files":len(rows),
            "manual_review_required":data["manual_review_required"]}
