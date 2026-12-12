from __future__ import annotations

import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from harness import focus
from harness.common import Block


class ReviewBrief(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve()
        def git(*args):
            subprocess.run(["git","-C",str(self.root),*args],check=True,capture_output=True)
        git("init")
        git("config","user.email","test@example.test")
        git("config","user.name","Test")
        (self.root/"old.txt").write_text("old\n",encoding="utf-8")
        (self.root/"deleted.txt").write_text("remove\n",encoding="utf-8")
        git("add","old.txt","deleted.txt")
        git("commit","-m","base")

    def test_actual_patches_include_new_modified_deleted(self):
        (self.root/"old.txt").write_text("new\n",encoding="utf-8")
        (self.root/"added.txt").write_text("added\n",encoding="utf-8")
        (self.root/"deleted.txt").unlink()
        rows=focus.review_patches(self.root,["old.txt","added.txt","deleted.txt"])
        self.assertEqual([r["kind"] for r in rows],["modified","added","deleted"])
        self.assertIn("-old",rows[0]["patch"])
        self.assertIn("+new",rows[0]["patch"])
        self.assertIn("+added",rows[1]["patch"])
        self.assertIn("-remove",rows[2]["patch"])
        self.assertFalse(any(r.get("manual_review_required") for r in rows))

    def test_omissions_explicit_and_sensitive_path_blocked(self):
        (self.root/"added.txt").write_text("x"*100,encoding="utf-8")
        row=focus.review_patches(self.root,["added.txt"],per_file=10)[0]
        self.assertTrue(row["manual_review_required"])
        self.assertNotIn("patch",row)
        (self.root/"secret.txt").write_text("TOKEN=abcdef\n",encoding="utf-8")
        row=focus.review_patches(self.root,["secret.txt"])[0]
        self.assertTrue(row["manual_review_required"])
        self.assertNotIn("patch",row)
        with self.assertRaises(Block):
            focus.review_patches(self.root,[".env"])

    def test_mutation_blocks_before_brief_written(self):
        (self.root/"old.txt").write_text("new\n",encoding="utf-8")
        q={"focus":{"review_first":True},"acceptance":["criterion"],"allowed_paths":["old.txt"]}
        candidate={"head":"a"*40,"digest":"b"*64,"files":2}
        with mock.patch("harness.project.packet",return_value=({},q,[])), mock.patch("harness.project.scope",return_value=["old.txt"]), mock.patch.object(focus,"plan",return_value={"mode":"FOCUSED","candidate":candidate}), mock.patch.object(focus,"fingerprint",return_value=dict(candidate,digest="c"*64)):
            with self.assertRaises(Block):
                focus.review_brief(self.root,"F-001")
        self.assertFalse((self.root/".harness/.run/F-001/review-brief.json").exists())


if __name__=="__main__":
    unittest.main()
