import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

from history import metrics, record_batch
from run import plan_run
from verify_package import sha256, verify


class PackageTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.file = self.root / "refs" / "example.txt"
        self.file.parent.mkdir()
        self.file.write_bytes(b"example")
        review = plan_run(dict(project="Demo", sheet="Index", row=1,
                               number="D001", title="Fictional frame", register_rev="A",
                               source_sha256="a" * 64), [], False)
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        batch = record_batch(db, [json.dumps(review)])
        self.row = dict(path="refs/example.txt", bytes=7, sha256=sha256(self.file))
        self.manifest = dict(format="engineering-package/1", reviews=[review], files=[self.row],
                             metrics=metrics(db, batch), may_issue=False)

    def test_replay_is_read_only(self):
        checked = verify(self.root, self.manifest)
        self.assertEqual(checked["verified_files"], 1)
        self.assertFalse(checked["may_issue"])
        self.assertEqual(checked, verify(self.root, self.manifest))
        self.assertEqual(list(self.root.iterdir()), [self.file.parent])

    def test_changed_or_missing_file(self):
        self.file.write_bytes(b"another")
        with self.assertRaises(ValueError):
            verify(self.root, self.manifest)
        self.file.unlink()
        with self.assertRaises(ValueError):
            verify(self.root, self.manifest)

    def test_no_escape_or_symlinks(self):
        (self.root / "alias").symlink_to(self.file.parent, target_is_directory=True)
        for name in ("alias/example.txt", "refs/../refs/example.txt",
                     str(self.file.resolve()), r"refs\example.txt", "refs//example.txt"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                verify(self.root, dict(self.manifest, files=[dict(self.row, path=name)]))

    def test_ambiguous_or_empty_file_list(self):
        for files in ([], [self.row, self.row], [dict(self.row, bytes=0)]):
            with self.assertRaises(ValueError):
                verify(self.root, dict(self.manifest, files=files))

    def test_review_and_metrics_must_replay(self):
        for change in (dict(may_issue=True), dict(metrics={}), dict(reviews=[]),
                       dict(reviews=[dict(self.manifest["reviews"][0], may_issue=True)])):
            with self.assertRaises(ValueError):
                verify(self.root, dict(self.manifest, **change))
