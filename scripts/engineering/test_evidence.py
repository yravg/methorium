import unittest
from evidence import references, title_key, conflicts


class EvidenceTests(unittest.TestCase):
    def test_wraps_and_exact_boundaries(self):
        text = "Ref 1 FF-AA-ST- CAL-0010 C1. Ref 2 FF-AA-ST-CAL-00101."
        self.assertEqual(references(text, {"FF-AA-ST-CAL-0010"}), {"FF-AA-ST-CAL-0010"})
        self.assertFalse(references("FF-AA-ST-CAL-00101", {"FF-AA-ST-CAL-0010"}))

    def test_ignore_case_but_keep_asset_numbers(self):
        self.assertEqual(title_key(" Frame  12 "), title_key("frame 12"))
        self.assertNotEqual(title_key("Frame 12"), title_key("Frame 13"))

    def test_ambiguity_in_same_register(self):
        rows = [dict(book="a", number="1", title="Assembly"),
                dict(book="b", number="1", title="Other"),
                dict(book="a", number="1", title="Removal")]
        self.assertEqual(conflicts(rows), {("a", "1")})
