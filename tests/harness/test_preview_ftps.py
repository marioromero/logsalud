"""Offline tests of the LogSalud deployment fence and rollback."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("preview_ftps",
    Path(__file__).resolve().parents[2] / "tools" / "preview_ftps.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class MockRemote:
    def __init__(self, files):
        self.files = files.copy()
        self.writes = []
        self.fail = None

    def read(self, name):
        return self.files[name]

    def write_new(self, name, content):
        if name in self.files and self.files[name] != content:
            raise mod.Block("Collision")
        self.files[name] = content
        self.writes.append(name)

    def replace(self, source, dest):
        if dest == self.fail:
            self.fail = None
            raise mod.Block("Simulated rename failure")
        self.files[dest] = self.files.pop(source)
        self.writes.append(dest)

    def probe_replace(self):
        pass


class PreviewFtps(unittest.TestCase):
    def setUp(self):
        self.old = {"app.js": b"old-js", "app.css": b"old-css"}
        self.new = {"app.js": b"new-js", "app.css": b"new-css", "assets/chunk-123.js": b"chunk"}
        self.runtime = "a" * 64
        self.target = "b" * 40
        self.marker = {"schema": 1, "repository": mod.REPO, "environment": "synthetic-frontend",
                       "url": mod.URL, "runtime": self.runtime, "deployed_sha": "c" * 40,
                       "assets": {k: mod.digest(v) for k, v in self.old.items()}}
        self.manifest = {"schema": 1, "repository": mod.REPO, "target": self.target,
                         "runtime": self.runtime, "assets": {k: mod.digest(v) for k, v in self.new.items()}}
        self.remote = MockRemote(dict(self.old, **{mod.MARKER: mod.canonical(self.marker)}))

    def fetch(self, path, limit=mod.MAX_FILE):
        if path.startswith("/preview"):
            version = mod.digest((mod.digest(self.remote.read("app.css")) + "|" +
                                  mod.digest(self.remote.read("app.js"))).encode())
            return ('<link href="/build/app.css?v=' + version +
                    '"><script src="/build/app.js?v=' + version + '"></script>').encode()
        return self.remote.read(path.split("?")[0].removeprefix("/build/"))

    def test_correct_preview_only_and_idempotency(self):
        result = mod.publish(self.remote, self.manifest, self.new, self.fetch)
        self.assertEqual(result["status"], "PUBLISHED")
        self.assertEqual(json.loads(self.remote.read(mod.MARKER))["deployed_sha"], self.target)
        self.assertEqual(self.remote.read("app.js"), self.new["app.js"])
        first = len(self.remote.writes)
        self.assertEqual(mod.publish(self.remote, self.manifest, self.new, self.fetch)["status"],
                         "ALREADY_PUBLISHED")
        self.assertEqual(len(self.remote.writes), first)

    def test_runtime_mismatch_and_unknown_target_do_not_write(self):
        for key, value in [("runtime", "f" * 64), ("url", "https://other.invalid/preview"),
                           ("environment", "production")]:
            bad = dict(self.marker, **{key: value})
            remote = MockRemote(dict(self.old, **{mod.MARKER: mod.canonical(bad)}))
            with self.assertRaises(mod.Block):
                mod.publish(remote, self.manifest, self.new, self.fetch)
            self.assertEqual(remote.writes, [])

    def test_baseline_drift_does_not_write(self):
        self.remote.files["app.js"] = b"unexpected"
        with self.assertRaises(mod.Block):
            mod.publish(self.remote, self.manifest, self.new, self.fetch)
        self.assertEqual(self.remote.writes, [])

    def test_failed_second_replace_restores_previous_version(self):
        self.remote.fail = "app.js"
        with self.assertRaisesRegex(mod.Block, "restored"):
            mod.publish(self.remote, self.manifest, self.new, self.fetch)
        self.assertEqual(self.remote.read("app.css"), self.old["app.css"])
        self.assertEqual(self.remote.read("app.js"), self.old["app.js"])
        self.assertEqual(json.loads(self.remote.read(mod.MARKER)), self.marker)
        self.assertIn("assets/chunk-123.js", self.remote.files)

    def test_artifact_rejects_unknown_path_and_tampering(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            build = root / "build"
            build.mkdir()
            for name, content in self.new.items():
                path = build / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)
            (root / "manifest.json").write_bytes(mod.canonical(self.manifest))
            self.assertEqual(mod.read_bundle(root, self.target)[0], self.manifest)
            (build / "app.js").write_bytes(b"modified")
            with self.assertRaises(mod.Block):
                mod.read_bundle(root, self.target)
            (build / "app.js").write_bytes(self.new["app.js"])
            (build / ".env").write_bytes(b"not permitted")
            with self.assertRaises(mod.Block):
                mod.read_bundle(root, self.target)


if __name__ == "__main__":
    unittest.main()

