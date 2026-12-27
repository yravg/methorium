import unittest
from reproduction import choose_basis, place, resolve_views


class Reproduction(unittest.TestCase):
    def setUp(self):
        self.record = dict(project='Fiction', phase='East', number='D1', revision='00',
                           date='2026-01-01', digest='record-a', withdrawn=False, as_built=False)

    def choose(self, policy, rows=None, **options):
        return choose_basis([self.record] if rows is None else rows, 'Fiction', 'East',
                            'D1', '2026-02-01', policy, **options)

    def test_earlier_is_provisional_only_where_needed(self):
        for policy in ['unknown', 'required']:
            self.assertTrue(self.choose(policy)['provisional'])
        self.assertFalse(self.choose('unnecessary')['provisional'])
        self.assertFalse(self.choose('unnecessary')['may_issue'])
        self.assertFalse(self.choose('required', [dict(self.record, as_built=True)])['provisional'])

    def test_preserve_citation_and_project(self):
        rows = [self.record, dict(self.record, phase='West', digest='other'),
                dict(self.record, revision='01', date='2026-01-02', digest='second', as_built=True)]
        self.assertEqual(self.choose('required', rows, citation='00')['revision'], '00')
        self.assertEqual(self.choose('required', rows)['revision'], '01')
        with self.assertRaises(ValueError):
            self.choose('unknown', rows, citation='02')
        with self.assertRaises(ValueError):
            self.choose('unknown', [self.record, dict(self.record, digest='other')])
        with self.assertRaises(ValueError):
            self.choose('required', [dict(self.record, as_built='false')])

    def test_nested_mirror(self):
        child = dict(id='child', base=[1, 2], insert=[10, 20], scale=[-2, 3],
                     degrees=90, normal_z=1)
        root = dict(id='root', base=[1, 1], insert=[5, 4], scale=[1, 1],
                    degrees=0, normal_z=-1)
        self.assertEqual(place([3, 5], [child, root]), (-5, 19))
        for bad in [dict(root, normal_z=0), dict(root, degrees=float('nan')), child]:
            with self.assertRaises(ValueError):
                place([3, 5], [child, bad])

    def test_layout_ownership(self):
        self.assertEqual(resolve_views({1: 7, 2: 9}, [(71, 7), (72, 7), (81, 1)], {71: 1}),
                         {1: [71, 72], 2: [81]})
        for entities, hints in [([(71, 7), (71, 9)], {}),
                                ([(71, 7), (72, 9)], {71: 2}),
                                ([(71, 1)], {}), ([(71, 7), (72, 9), (73, 88)], {}),
                                ([(71, 7), (72, 9)], {42: 2})]:
            with self.assertRaises(ValueError):
                resolve_views({1: 7, 2: 9}, entities, hints)
