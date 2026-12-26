import copy
import unittest

from catalog import load, validate, frontier


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.data = copy.deepcopy(load())

    def test_duplicate_identifier(self):
        self.data['inventory'].append(dict(self.data['inventory'][0]))
        with self.assertRaises(ValueError):
            validate(self.data)

    def test_reject_cycle_even_with_valid_ids(self):
        first = self.data['proposals'][0]
        first['blocked_by'] = [first['id']]
        with self.assertRaises(ValueError):
            validate(self.data)

    def test_no_optimistic_dependency_release(self):
        items = [{'id':'a','phase':'Next','blocked_by':[]},
                 {'id':'b','phase':'Next','blocked_by':['a']}]
        self.assertEqual([x['id'] for x in frontier(items)], ['a'])
        items[0]['phase'] = 'Verified'
        self.assertEqual([x['id'] for x in frontier(items)], ['b'])

    def test_bad_difficulty_and_unsafe_path(self):
        for key, value in [('difficulty', 10.1), ('difficulty', True),
                           ('difficulty', 2.14), ('path', '../somewhere.md')]:
            data = copy.deepcopy(self.data)
            data['proposals'][0][key] = value
            with self.assertRaises(ValueError):
                validate(data)

    def test_score_must_equal_its_five_contributions(self):
        row = self.data['proposals'][0]
        for invalid in ([1,1,1,1,1], [2.1,0.5,0.5,0.5,1], [1,1,1,1], [True,1,1,1,0.6]):
            row['points'] = invalid
            with self.assertRaises(ValueError):
                validate(self.data)

    def test_verified_cannot_bypass_prerequisite(self):
        row = self.data['proposals'][1]
        row['phase'] = 'Verified'
        row['capability'] = self.data['inventory'][0]['id']
        with self.assertRaises(ValueError):
            validate(self.data)
