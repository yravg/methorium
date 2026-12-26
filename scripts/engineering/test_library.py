"""Synthetic examples only. Run with python3 -m unittest discover -s scripts/engineering."""
import unittest

from library import file_matches, cell, valid_number, safe_value


class LibraryTests(unittest.TestCase):
    def test_no_partial_number(self):
        self.assertEqual(file_matches("X-AB-DWG-0123", "X-AB-DWG-01234.pdf"), None)
        self.assertEqual(file_matches("X-AB-DWG-0123", "YX-AB-DWG-0123.pdf"), None)

    def test_revision_is_independent(self):
        self.assertEqual(file_matches("X-AB-DWG-0123", "x-ab-dwg-0123_Rev.C2.pdf"), "C2")
        self.assertEqual(file_matches("X-AB-DWG-0123", "X-AB-DWG-0123-S02.dwg"), "")
        self.assertIsNone(file_matches("X-AB-DWG-0123", "X-AB-DWG-0123/doc.pdf"))

    def test_reject_headers_and_template_codes(self):
        for value in ["Not Issued", "Document Number", "X-AB-XXX-8XXX", "#N/A"]:
            self.assertFalse(valid_number(value))
        self.assertTrue(valid_number("X-AB-1.2-TNI-CAL-1040"))

    def test_number_variations(self):
        for code in ["X-AB-QA_QC-0123A", "X1-AB-003"]:
            self.assertTrue(valid_number(code))
        self.assertFalse(valid_number("X-AB-000X"))

    def test_zero_revision_and_csv_safety(self):
        self.assertEqual(cell(0), "0")
        self.assertEqual(cell(None), "")
        self.assertEqual(safe_value('  =danger()'), "'  =danger()")
        self.assertEqual(safe_value("001"), "001")

    def test_empty_files_cannot_supply_evidence(self):
        import sqlite3
        import tempfile
        from pathlib import Path
        from library import link_files

        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            survey = sqlite3.connect(folder / "survey.sqlite")
            survey.execute("CREATE TABLE files(side, project, root, path, ext, size)")
            survey.executemany("INSERT INTO files VALUES('source','X','Test',?,'pdf',?)",
                               [('X-AB-DWG-0123 Rev.C1.pdf', 0), ('X-AB-DWG-0123 Rev.C2.pdf', 50)])
            survey.commit()
            survey.close()
            db = sqlite3.connect(":memory:")
            db.execute("CREATE TABLE docs(project, number)")
            db.execute("INSERT INTO docs VALUES('X','X-AB-DWG-0123')")
            db.execute("CREATE TABLE links(project, number, root, path, ext, size, file_rev)")
            link_files(db, folder)
            self.assertEqual(db.execute("SELECT file_rev FROM links").fetchall(), [('C2',)])
            db.close()
