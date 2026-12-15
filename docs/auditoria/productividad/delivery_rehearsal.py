"""Same candidate through both delivery engines, with real Git and a simulated host."""

import contextlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
from unittest import mock

checkout, variant = Path(sys.argv[1]).resolve(), sys.argv[2]
assert variant in ("1.2", "2.0")
sys.path[:0] = [str(checkout), str(checkout / "tests" / "harness")]

from harness import ci, common, delivery, handoff, proof, publication
from test_harness import Fixture

if variant == "2.0":
    from test_adaptive import Adaptive
    case = Adaptive()
else:
    case = Fixture()

pid = "F-001"
candidate = b"value = 2\n"
case.setUp()
try:
    if variant == "2.0":
        profile, packet = case.ready(level=3)
    else:
        case.ready()
        profile, packet = case.get("project"), case.get("packets/" + pid)
        case.git("branch", "-M", "main")
    profile["publication"] = packet["publication"] = "PR"
    packet["allowed_paths"] = ["app/model.py"]
    case.put("project", profile)
    case.put("packets/" + pid, packet)
    case.commit()
    base = common.head(case.root)
    target = "hh/f-001"
    upstream = case.root.parent / ("p6-origin-" + case.root.name + ".git")
    case.addCleanup(lambda: shutil.rmtree(upstream))
    subprocess.run(["git", "init", "--bare", str(upstream)], check=True, capture_output=True)
    case.git("remote", "add", "origin", str(upstream))
    case.git("push", "origin", "main")
    comments = [{"id": 1, "body": handoff.dispatch_header(pid, base)}]
    reviews, checks = [], {}

    def service(*args):
        if "POST" in args:
            reply = dict(id=2, body=args[-1][5:])
            comments.append(reply)
            return reply
        if "reviews?" in args[-1]:
            return reviews
        return dict(state="open", user=dict(login="dev"),
                    head=dict(sha=publication.remote_head(case.root, target), ref=target,
                              repo=dict(full_name=profile["repository"])), base=dict(ref="main", sha=base))

    def host_ci(root, sha, branch, event, timeout):
        assert publication.remote_head(root, branch) == sha
        if sha not in checks:
            raw = subprocess.check_output(["git", "--git-dir", str(upstream), "show", sha + ":app/model.py"])
            assert raw == candidate
            checks[sha] = dict(status="SUCCESS", sha=sha, branch=branch, event=event, workflows=[
                dict(workflow=name, run_id=i, status="SUCCESS", basis="EXECUTED")
                for i, name in enumerate(profile["ci"]["workflows"], 1)])
        return checks[sha]

    with mock.patch.object(publication, "origin_check"), mock.patch.object(publication, "ensure_pr", return_value=2), \
            mock.patch.object(handoff, "live_comments", return_value=(case.get("state"), comments)), \
            mock.patch.object(handoff, "gh_json", side_effect=service), mock.patch.object(ci, "wait", side_effect=host_ci):
        assert handoff.live(case.root, "OC", True)["status"] == "PENDING"
        (case.root / "app/model.py").write_bytes(candidate)
        if variant == "1.2":
            try:
                delivery.deliver(case.root, pid, "rehearsal")
            except (common.Block, OSError):
                assert publication.remote_head(case.root, target) is None
            else:
                raise AssertionError("published without local proof")
            with contextlib.redirect_stdout(io.StringIO()):
                evidence = proof.verify(case.root, pid)
            assert evidence["verdict"] == "GATES_PASS"
            assert (case.root / "app/model.py").read_bytes() == candidate
            proof.bind_review(case.root, pid, {"packet":pid,"run":evidence["run"],"reviewer":"hh-reviewer",
                "verdict":"APPROVED","checked":["workflow"],"observed_at":"2026-12-15"})
        else:
            pending = delivery.deliver(case.root, pid, "rehearsal")
            assert pending["status"] == "REVIEW_PENDING"
            assert len(comments) == 1
            review = dict(id=7, state="APPROVED", user=dict(login="qa"), commit_id=base)
            reviews.append(review)
            assert delivery.deliver(case.root, pid, "rehearsal")["status"] == "REVIEW_PENDING"
            review["commit_id"] = pending["publication"]["head"]
        sent = delivery.deliver(case.root, pid, "rehearsal")
        assert sent["status"] == "POSTED"
        assert delivery.deliver(case.root, pid, "rehearsal")["status"] == "ALREADY_POSTED"
    assert len(checks) == 1 and len(comments) == 2
    assert publication.remote_head(case.root, "main") == base
    assert publication.remote_head(case.root, target) == sent["publication"]["head"]
    print(json.dumps(dict(variant=variant, exact_payload=True, host_checks=len(checks), result_posts=1,
                          default_branch_preserved=True, host_and_review_simulated=True)))
finally:
    case.doCleanups()
