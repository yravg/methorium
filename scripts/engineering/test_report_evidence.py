import unittest
from reproduction import compare_displays, issue_hint


class ReportEvidence(unittest.TestCase):
    def test_range_is_not_a_revision(self):
        self.assertEqual(issue_hint('Example Rev.01-1~6.dwg'), ('01', (1, 6)))
        self.assertEqual(issue_hint('A_revision_b2.PDF'), ('B2', None))

    def test_hold_ambiguity(self):
        for name in ('A Rev.01-6~1.pdf', 'A Rev.01-0~1.pdf', 'A Rev.A1 Rev.B2.dwg',
                     'A Rev.0116.dwg', 'A-01-1~6.pdf', 'A Rev.02-1.pdf'):
            with self.assertRaises(ValueError):
                issue_hint(name)

    def examples(self):
        row = dict(case='Example', digest='a'*64, revision='B2', field='Mass',
                   unit='t', frame='scalar', page=2, table='A', display='10.125')
        return [row, dict(row, page=4, table='B', display='12.01')]

    def test_conflicting_report(self):
        rows = self.examples()
        result = compare_displays(rows)
        self.assertEqual(result['state'], 'conflict')
        self.assertEqual(result['gap'], '1.8795')
        self.assertEqual(result['evidence'], rows)
        self.assertTrue(result['requires_review'])
        self.assertFalse(result['may_issue'])

    def test_rounding_is_inconclusive(self):
        for value, state in [('10.1250', 'equal'), ('10.13', 'rounding possible'),
                             ('10.126', 'rounding possible')]:
            a, b = self.examples()
            result = compare_displays([a, dict(b, display=value)])
            self.assertEqual(result['state'], state)
            self.assertFalse(result['may_issue'])

    def test_incompatible_or_duplicate_evidence(self):
        for change in [dict(unit='kg'), dict(frame=''), dict(case='other'), dict(page=True),
                       dict(page=2, table='A '), dict(digest='b'*64), dict(display='NaN'),
                       dict(display=12.01), dict(revision='C3'), dict(display='10e4')]:
            a, b = self.examples()
            with self.assertRaises(ValueError):
                compare_displays([a, dict(b, **change)])


class PackageEvidence(unittest.TestCase):
    def test_parent_cannot_clear_an_unrelated_member(self):
        from reproduction import review_attachment
        a = ('Example', 'North', 'Drawing-12', 'A1')
        for b in [('Example', 'North', 'Drawing-13', 'A1'),
                  ('Example', 'South', 'Drawing-12', 'A1'),
                  ('Example', 'North', 'Drawing-12', 'A2'), None]:
            r = review_attachment(a, a, b, a)
            self.assertTrue(r['visual_candidate'])
            self.assertTrue(r['quarantine'])
            self.assertTrue(review_attachment(a, a, a, b)['quarantine'])

    def test_matching_records_allow_review_only(self):
        from reproduction import review_attachment
        a = ('Example', 'North', 'Drawing-12', 'A1')
        r = review_attachment(a, a, a, a)
        self.assertFalse(r['quarantine'])
        self.assertFalse(r['may_issue'])
        self.assertFalse(review_attachment(a, None, a, a)['visual_candidate'])
        with self.assertRaises(ValueError):
            review_attachment(None, a, a, a)
