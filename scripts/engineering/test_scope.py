import unittest

from scope import classify


class ScopeTests(unittest.TestCase):
    def test_native(self):
        for path in ["frame.dwg", "model.ifc", "pile.gwwx", "flow.genkey", "input.runx",
                     "analysis/MOSES/CASE_1.trans", "PDMS model/db.mac", "model.nwd", "frame.fem"]:
            self.assertTrue(classify(path).startswith("native"), path)

    def test_technical_procurement(self):
        for path in ["EXHIBIT/MR/AB-CD-MR-1000 Rev.C1.pdf", "Pipe MTO.xlsx",
                     "Technical Bid Evaluation.xlsx", "Vendor/engineering data sheet.docx"]:
            self.assertEqual(classify(path), "technical procurement", path)
        self.assertEqual(classify("v2.pdf", "PIPE MATERIAL REQUISITION"), "technical procurement")
        self.assertEqual(classify("procurement/pipe-SPE-0001.pdf"), "specification")

    def test_no_commercial_or_personal_material(self):
        for path in ["TBE/commercial offer.xls", "TBE/approval email.msg", "native/cost breakdown.xlsx",
                     "engineering/roster.xlsx", "Purchase Order/price schedule MTO.xlsx", "MR invoice.pdf",
                     "rates/PO-100.xlsx", "Engineering/progress tracker.xlsx", "MTO.exe", "Crew Certificates/Mr. Example.pdf",
                     "MTO delivery tracker.xlsx", "engineering progress table.xlsx"]:
            self.assertEqual(classify(path), "excluded", path)
        self.assertEqual(classify("Procurement/TBE/vendor certificate.pdf"), "review")
        self.assertEqual(classify("pipeline-MR-001.zip"), "review")
        self.assertEqual(classify("01 Contract/Engineering/technical specification.pdf"), "specification")

    def test_numbered_documents(self):
        self.assertEqual(classify("A-B-STR-CAL-0123 Rev.C2.xlsx"), "engineering")
        self.assertEqual(classify("A-B-MDR-0123.xlsx"), "register")
        self.assertEqual(classify("Project Control/weekly report.pdf"), "excluded")
        self.assertEqual(classify("01 Pile/engineering calculations.xlsx"), "engineering")
        self.assertEqual(classify("letter about pile installation.docx"), "excluded")

    def test_general_admin_on_technical_sheets(self):
        from scope import admit_title
        for title in ["Offshore manpower plan", "SSHE Gap Analysis", "Procurement Plan",
                      "Bunkering Procedure", "Project Audit Report", "Frame (voided)", ""]:
            self.assertFalse(admit_title(title), title)
        for title in ["TBE for clamps", "Pipe design criteria", "Technical data sheet",
                      "Welding quality management procedure", "Pipeline stress analysis"]:
            self.assertTrue(admit_title(title), title)
