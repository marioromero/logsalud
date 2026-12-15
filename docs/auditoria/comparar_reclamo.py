"""Compare routine claims and recovery with the existing disposable Git fixture."""
import contextlib
import io
import json
from pathlib import Path
import sys
import time
from unittest import mock


root = Path(sys.argv[1]).resolve()
variant = sys.argv[2]
sys.path[:0] = [str(root), str(root / "tests" / "harness")]

from test_adaptive import Adaptive, PID
from harness import common, gates, handoff
from harness.__main__ import main


def call(case, args):
    with contextlib.redirect_stdout(io.StringIO()) as out:
        assert main(args, case.root) == 0
    return out.getvalue()


def sample(case, operation):
    durations = []
    output = None
    for i in range(8):
        started = time.perf_counter_ns()
        output = operation(case)
        elapsed = (time.perf_counter_ns() - started) / 1_000_000
        if i >= 2:
            durations.append(elapsed)
    return output, durations


case = Adaptive()
case.setUp()
try:
    _, packet = case.ready(level=2)
    packet["start_files"] = ["app/label.txt", "tests/label.py"]
    case.put("packets/" + PID, packet)
    case.commit()
    task = {"id": 1, "body": handoff.dispatch_header(PID, common.head(case.root))}
    base_args = ["handoff", "--claim"]
    with mock.patch.object(handoff, "live_comments", return_value=(case.get("state"), [task])), \
            mock.patch.object(gates, "execute", side_effect=AssertionError("unexpected gate execution")):
        claim = json.loads(call(case, base_args))
        case.write_text("app/label.txt", "Work already edited\n")
        routine, routine_ms = sample(case, lambda fixture: call(fixture, base_args))

        def recover(fixture):
            if variant == "after":
                return call(fixture, base_args + ["--restore-work"]), ""
            reply = call(fixture, base_args)
            file = fixture.root / ".harness" / "packets" / (PID + ".json")
            return reply, file.read_text(encoding="utf-8")

        (reply, packet_text), recovery_ms = sample(case, recover)
    result = json.loads(reply)
    assert result["next_step"] == "CHECK_EXISTING_DIFF_OR_DELIVER"
    assert case.get("state")["active_packet"] == PID
    assert (case.root / "app" / "label.txt").read_text() == "Work already edited\n"
    assert "work" not in json.loads(routine)
    if variant == "after":
        assert result["work"] == claim["work"]
    else:
        assert "work" not in result
        original = json.loads(packet_text)
        assert all(original[name] == claim["work"][name] for name in ("start_files", "acceptance", "allowed_paths"))
    print(json.dumps(dict(routine_bytes=len(routine.encode()), recovery_bytes=len((reply + packet_text).encode()),
                          routine_ms=routine_ms, recovery_ms=recovery_ms)))
finally:
    case.doCleanups()
