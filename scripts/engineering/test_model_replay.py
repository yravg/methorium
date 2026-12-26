import tempfile
import unittest
from pathlib import Path

from model_replay import check_files, digest, score


class ReplayTests(unittest.TestCase):
    def test_exact_whitespace_matters_and_no_issue(self):
        rows = [dict(prompt="alpha", expected="caption"), dict(prompt="beta", expected="x")]
        result, raw = score(rows, {"alpha": "caption", "beta": "x "}.get)
        self.assertEqual(raw, ["caption", "x "])
        self.assertEqual(result["different_rows"], [2])
        self.assertEqual(result["matched"], 1)
        self.assertIsNone(result["engineering_accuracy"])
        self.assertFalse(result["may_issue"])
        exact, _ = score(rows[:1], lambda _: "caption")
        self.assertFalse(exact["may_issue"])

    def test_duplicates_and_blank_rows_are_invalid(self):
        row = dict(prompt="a", expected="b")
        for rows in ([], [row, row], [dict(row, prompt="")], [dict(row, expected=None)]):
            with self.assertRaises(ValueError):
                score(rows, lambda _: self.fail("invalid input should not invoke inference"))

    def test_files_must_match(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            config = {"base": ("model.safetensors", "config.json", "tokenizer.json"),
                      "adapter": ("adapters.safetensors", "adapter_config.json")}
            hashes = {}
            for group, names in config.items():
                hashes[group] = {}
                for name in names:
                    (root / name).write_text("fictional")
                    hashes[group][name] = digest(root / name)
            check_files(root, root, hashes)
            with self.assertRaises(ValueError):
                check_files(root, root, dict(hashes, adapter={}))
            with self.assertRaises(ValueError):
                check_files(root, root, dict(hashes, base={**hashes["base"], "../x": "ignored"}))
            (root / "adapters.safetensors").write_text("changed")
            with self.assertRaises(ValueError):
                check_files(root, root, hashes)
