import unittest
from pathlib import Path
from unittest.mock import patch
from harness import common as c, project, policy, remote, audit, gates

ROOT=Path(__file__).resolve().parents[2]


class Migration(unittest.TestCase):
    def test_exact_historical_seals(self):
        for key in ("F-001","F-002"):
            self.assertTrue(project.original_evidence(ROOT,key))
        self.assertFalse(project.original_evidence(ROOT,"F-003"))

    def test_migrated_kit_uses_current_validation(self):
        self.assertFalse(project.original_evidence(ROOT, "kit"))
        project.design_check(ROOT, c.profile(ROOT))

    def test_project_policy(self):
        p=c.profile(ROOT)
        self.assertEqual(p["publication"],"PR")
        self.assertTrue(c.sensitive(".scr"))
        self.assertTrue(c.sensitive("scr.env"))
        self.assertIsNone(audit.repo_path(ROOT,"scr.env",{"scr.env"}))
        with self.assertRaises(c.Block):
            policy.model(p,"primary",["deepseek/deepseek-flash"],"UNAVAILABLE",p["models"]["opencode"]["name"])

    def test_browser_gate_is_mandatory_remote_only(self):
        p=c.profile(ROOT)
        registry=gates.registry(ROOT,p)
        ui=registry["UI-TEST"]
        self.assertFalse(ui["local"])
        self.assertTrue(ui["mandatory"])
        self.assertTrue(ui["ci"])
        self.assertTrue(ui["full_suite"])
        self.assertEqual(ui["argv"],["npm","run","test:ui"])
        for phase in ("FRONTEND","BACKEND","INTEGRATION"):
            self.assertTrue(any(g["id"]=="UI-TEST" and g["mandatory"]
                                for g in gates.applicable(registry,p,phase,ci=True)))

    def test_trial_is_not_accepted_work(self):
        with self.assertRaisesRegex(c.Block,"isolated pilot"):
            project.packet(ROOT,"F-003-A")
        with self.assertRaises(c.Block):
            remote.trial(ROOT,"wrong","pilot/f-003-a")
