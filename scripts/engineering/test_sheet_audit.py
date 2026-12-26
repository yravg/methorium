import unittest

import sheet_audit as audit

try:
    import numpy as np
except ImportError:
    np = None


class SheetAudit(unittest.TestCase):
    def test_manifest(self):
        for order in ['AC', 'AAC', 'ACB', 'ABCX']:
            self.assertFalse(audit.manifest('ABC', order)['complete'])
        self.assertEqual(audit.manifest('ABC', 'AC')['missing'], ['B'])
        self.assertFalse(audit.manifest('AA', 'AA')['complete'])
        self.assertTrue(audit.manifest('ABC', 'ABC')['complete'])

    @unittest.skipIf(np is None, 'Install numpy for RGB checks')
    def test_blank_missing_and_wrong_colour(self):
        a = np.full((100, 100, 3), 255, np.uint8)
        a[70:] = 0
        body = np.indices(a.shape[:2])[0] < 70
        self.assertIsNone(audit.content(a, a, body)['ratio'])
        b = a.copy()
        a[25, 10:90] = [255, 0, 0]
        self.assertEqual(audit.content(a, b, body)['ratio'], 0)
        b[25, 10:90] = [0, 0, 255]
        self.assertEqual(audit.content(a, b, body)['ratio'], 0)
        self.assertTrue(audit.content(a, a, body)['exact'])
        with self.assertRaises(ValueError):
            audit.content(a, b[:-1], body)
