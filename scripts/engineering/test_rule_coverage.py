import unittest
from rule_coverage import coverage


class Coverage(unittest.TestCase):
    def test_fragments(self):
        full = [[(0, 1), (100, 1)]]
        parts = [[(i+1, 1), (i, 1)] for i in range(100)]
        self.assertEqual(coverage(full, parts*2, 0)[0]['uncovered'], 0)
        parts.pop(50)
        self.assertEqual(coverage(full, parts, .1)[0]['gaps'], [(50.1, 50.9)])
        self.assertTrue(all(not r['gaps'] for r in coverage(parts, full, 0)))

    def test_parallel_and_outside(self):
        base = [[(1, 0), (1, 10)]]
        other = [[(1, -4), (1, -1)], [(2, 0), (2, 10)], [(0, 0), (10, 0)]]
        self.assertEqual(coverage(base, other, .1)[0]['uncovered'], 10)
        with self.assertRaises(ValueError):
            coverage(base, [[(0, 0), (1, 1)]], 0)
