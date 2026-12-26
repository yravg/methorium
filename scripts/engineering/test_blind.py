"""Fictional manifests, metadata and raster fingerprints only."""
import unittest
from hashlib import sha256

from blind import compare, check_split, fingerprint, page_record


def h(s):
    return sha256(s.encode()).hexdigest()


def page(text='x', width=2, height=2):
    return page_record(width, height, (text * (width * height * 3)).encode())


def asset(name, family, blob):
    return dict(asset=name, geometry=h(family), source=h(blob))


class BlindTests(unittest.TestCase):
    def test_split_requires_disjoint_families_even_after_rename(self):
        seen = [asset('Alpha', 'frame A', 'v1')]
        test = [asset('Beta', 'frame A', 'v2')]
        with self.assertRaises(ValueError):
            check_split(seen, test)
        with self.assertRaises(ValueError):
            check_split(seen, [asset(' alpha ', 'different', 'v2')])
        with self.assertRaises(ValueError):
            check_split(seen, [asset('Beta', 'different', 'v1')])
        self.assertIsNone(check_split(seen, [asset('Beta', 'different', 'v2')]))

    def test_no_unknown_identity_or_empty_split(self):
        seen = [asset('Alpha', 'one', 'v1')]
        for test in [[], [dict(asset='Beta')], [asset(' ', 'two', 'v2')],
                     [dict(asset='Beta', geometry='unknown', source=h('v2'))]]:
            with self.assertRaises(ValueError):
                check_split(seen, test)
        with self.assertRaises(ValueError):
            check_split([], seen)

    def test_part_names_and_ids_do_not_change_exact_geometry(self):
        self.assertEqual(fingerprint([b'A', b'BC']), fingerprint([b'BC', b'A']))
        self.assertNotEqual(fingerprint([b'A', b'BC']), fingerprint([b'AB', b'C']))
        self.assertNotEqual(fingerprint([b'A']), fingerprint([b'A', b'A']))
        with self.assertRaises(ValueError):
            fingerprint([])
        with self.assertRaises(ValueError):
            fingerprint([b''])

    def test_missing_and_extra_pages_lower_exact_score(self):
        for actual, candidate in [([page(), page('y')], [page()]),
                                  ([page()], [page(), page('y')])]:
            result = compare(actual, candidate)
            self.assertEqual((result['exact'], result['denominator']), (1, 2))
            self.assertFalse(result['all_exact'])
            self.assertFalse(result['may_issue'])

    def test_page_order_and_dimensions_count(self):
        self.assertEqual(compare([page(), page('y')], [page('y'), page()])['exact'], 0)
        self.assertEqual(compare([page()], [page(width=1, height=4)])['exact'], 0)
        self.assertTrue(compare([page()], [page()])['all_exact'])
        self.assertFalse(compare([page()], [page()])['may_issue'])

    def test_empty_inputs_fail_closed(self):
        with self.assertRaises(ValueError):
            compare([], [])
        self.assertEqual(compare([page()], [])['missing'], [1])
        with self.assertRaises(ValueError):
            compare([{}], [{}])
        for bad in [(True, 1, b'abc'), (1, 2, b''), (0, 0, b''), (1, 1, b'ab')]:
            with self.assertRaises(ValueError):
                page_record(*bad)
