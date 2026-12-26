import json
import sqlite3
import unittest

from history import metrics, record_batch
from run import plan_run


class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.item = dict(project="Demo", number="D-X-1000", title="Frame", row=3,
                         sheet="Drawings", register_rev="D1", source_sha256="a" * 64)
        self.ref = dict(number="D-X-0999", revision="D0", file_revision="D0",
                        sha256="b" * 64, page=5, checked=False)
        self.first = json.dumps(plan_run(self.item, [self.ref], False))
        self.second = json.dumps(plan_run(dict(self.item, row=4), [], True))

    def test_replay_and_counts(self):
        batch = record_batch(self.db, [self.first, self.second])
        self.assertEqual(batch, record_batch(self.db, [self.second, self.first]))
        self.assertEqual(self.db.execute("SELECT count(*) FROM batches").fetchone()[0], 1)
        result = metrics(self.db, batch)
        self.assertEqual(result["states"], {"held": 2})
        self.assertEqual(result["rows_with_page_and_revision"], 1)
        self.assertEqual(result["holds"]["conflicting_titles"], 1)

    def test_change_keeps_first_snapshot(self):
        batch = record_batch(self.db, [self.first])
        changed = json.dumps(plan_run(self.item, [dict(self.ref, file_revision="D2")], False))
        other = record_batch(self.db, [changed])
        self.assertNotEqual(batch, other)
        self.assertEqual(metrics(self.db, batch)["rows_with_page_and_revision"], 1)
        self.assertEqual(metrics(self.db, other)["rows_with_page_and_revision"], 0)

    def test_altered_verdict_rejects_entire_batch(self):
        fake = json.dumps(dict(json.loads(self.second), may_issue=True))
        for batch in [[self.first, fake], [self.first, self.first], []]:
            with self.assertRaises(ValueError):
                record_batch(self.db, batch)
        self.assertEqual(self.db.execute("SELECT count(*) FROM previews").fetchone()[0], 0)
