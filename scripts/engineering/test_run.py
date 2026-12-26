import unittest

from run import plan_run


class RunTests(unittest.TestCase):
    def setUp(self):
        self.item = dict(number="DEMO-A-1001", title="Pump frame", source_sha256="f" * 64,
                         sheet="Design", row=12, project="Fiction", register_rev="X2")
        self.reference = dict(number="DEMO-A-1000", revision="D1", file_revision="D1",
                              sha256="e" * 64, page=4, checked=False)

    def test_hold_with_no_evidence(self):
        run = plan_run(self.item, [], False)
        self.assertEqual(run["state"], "held")
        self.assertFalse(run["may_issue"])

    def test_conflicting_titles_always_hold(self):
        r = dict(self.reference, checked=True)
        self.assertEqual(plan_run(self.item, [r], True)["state"], "held")

    def test_stale_evidence_never_releases(self):
        r = dict(self.reference, checked=True, file_revision="D0")
        self.assertEqual(plan_run(self.item, [r], False)["state"], "held")
        self.assertEqual(plan_run(self.item, [dict(r, file_revision="D1", page=0)], False)["state"], "held")

    def test_review_is_not_issue(self):
        r = dict(self.reference, checked=True)
        ref = plan_run(self.item, [r], False)
        self.assertEqual(ref["state"], "ready_for_engineer_review")
        self.assertFalse(ref["may_issue"])
        self.assertFalse(ref["proposal_applied"])
        self.assertEqual(ref, plan_run(self.item, [r], False))
        changed = plan_run(self.item, [dict(r, sha256="b" * 64)], False)
        self.assertNotEqual(changed["fingerprint"], ref["fingerprint"])

    def test_unreviewed_pages_only_queue_a_review(self):
        ref = plan_run(self.item, [self.reference], False)
        self.assertIn("verify_evidence", ref["holds"])
        self.assertNotEqual(ref["fingerprint"], plan_run(self.item, [self.reference], True)["fingerprint"])
