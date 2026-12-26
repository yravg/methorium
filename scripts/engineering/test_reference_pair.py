"""Synthetic native attachment checks."""
import unittest
from reference_pair import pair


class ReferenceTest(unittest.TestCase):
    def setUp(self):
        self.pdf = 'Folder/P-01-DWG-123 Rev.C2.pdf'
        self.dwg = 'P-01-DWG-123_REV C2.DWG'

    def test_pair_is_review_only(self):
        result = pair(self.pdf, ['notes.txt', self.dwg])
        self.assertFalse(result['may_issue'])
        self.assertEqual(result['drawing'], self.dwg)

    def test_no_guessing(self):
        for group in ([], [self.dwg, self.dwg], [self.dwg.replace('123', '124')],
                      [self.dwg.replace('C2', 'C1')], ['obsolete/' + self.dwg],
                      [self.dwg.replace('01', '02')], ['x.dwg']):
            with self.subTest(group=group), self.assertRaises(ValueError):
                pair(self.pdf, group)

    def test_archive_path_rejected_even_if_name_matches(self):
        for prefix in ['Old Superseded/', 'VOID\\', 'archive/old_files/']:
            with self.assertRaises(ValueError):
                pair(prefix + self.pdf, [self.dwg])
