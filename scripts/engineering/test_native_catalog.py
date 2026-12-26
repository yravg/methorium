"""Fictional, unopened attachment records."""
import unittest

from native_catalog import plan


class NativeTests(unittest.TestCase):
    def setUp(self):
        self.asset = "ORCHARD"
        self.target = "ORCHARD-LIFT"
        self.source = "a" * 64

    def classify(self, *names):
        return plan(self.source, [dict(name=n, size=100) for n in names], self.asset, [self.target])

    def test_target_native_is_reference_even_with_different_revision(self):
        rows = self.classify("orchard_lift Rev.D.dwg", "ORCHARD.LIFT rev AA.docx",
                             "Orchard WCR.xls", "orchard lift_Comment Sheet.xls")
        self.assertEqual([r["role"] for r in rows],
                         ["reference", "reference", "candidate", "excluded"])
        self.assertTrue(all(not r["may_train"] for r in rows))

    def test_archives_and_ambiguous_documents_stay_in_review(self):
        rows = self.classify("Orchard model.zip", "Generic GA.dwg", "Other asset.xlsx",
                             "Orchard design.xlsm", "ORCHARD-TAX-INVOICE.xlsx")
        self.assertEqual([r["role"] for r in rows],
                         ["review", "review", "review", "review", "excluded"])

    def test_nested_paths_and_deceptive_or_duplicate_names(self):
        rows = self.classify("../ORCHARD.dwg", r"C:\ORCHARD.dwg", "ORCHARD.pdf.exe",
                             "ORCHARD\u202e.dwg", "ORCHARD.dwg", "orchard.DWG")
        self.assertEqual([r["role"] for r in rows], ["excluded"] * 4 + ["review"] * 2)
        self.assertEqual([r["index"] for r in rows], list(range(6)))

    def test_cover_letters_do_not_count_as_issued_sources(self):
        result = self.classify("42_TRN_ORCHARD-LIFT-A.docx", "Orchard-lift.dwg")
        self.assertEqual([r["role"] for r in result], ["excluded", "reference"])

    def test_identity_and_limits(self):
        for item in [dict(name="X", size=-1), dict(name="X", size=False),
                     dict(name="X", size=0), dict(name=42, size=8)]:
            with self.assertRaises(ValueError):
                plan(self.source, [item], "asset", ["target"])
        for asset, targets in [("", ["x"]), ("A", []), ("A", ["   "])]:
            with self.assertRaises(ValueError):
                plan(self.source, [], asset, targets)
        with self.assertRaises(ValueError):
            plan("short", [], "A", ["B"])

    def test_do_not_leak_names_into_the_plan(self):
        result = self.classify("ORCHARD-STRUCTURAL-DESIGN-01.dwg")[0]
        self.assertEqual(result["container"], self.source)
        self.assertNotIn("ORCHARD", str(result))
