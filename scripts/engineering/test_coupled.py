import unittest
from math import pi
from coupled import project, reaction, tether, transform, fill_rate


class CouplingTest(unittest.TestCase):
    def test_axes(self):
        a = (2, -7, 11)
        self.assertEqual(project(a, "plan"), (2, -7))
        self.assertEqual(project(a, "elevation", True), (-2, 11))
        self.assertEqual(project(a, "end"), (-7, 11))
        with self.assertRaises(ValueError):
            project(a, "unknown")

    def test_quarter_turn(self):
        u, v = transform(5, -3, pi/2)
        self.assertAlmostEqual(u, -3)
        self.assertAlmostEqual(v, -5)

    def test_slack(self):
        self.assertEqual(tether((0, 0), (0, 0), 1, 1), (0, 0))
        self.assertEqual(tether((0, 0), (3, 4), 5, 1), (0, 0))
        with self.assertRaises(ValueError):
            tether((0, 0), (3, 4), 0, 1)

    def test_reaction_moment(self):
        self.assertEqual(reaction([(-2, 0)], (0, 0), 0, (-2, 5), [3], 4),
                         (0, 8, 16, 0, -8, 1))

    def test_symmetric(self):
        f = reaction([(-3, 0), (3, 0)], (0, 0), 0, (0, 4), [4, 4], 10)
        self.assertEqual(f, (0, 16, 0, 0, -16, 2))

    def test_flood(self):
        self.assertEqual(fill_rate(0, 0, 2), 0)
        self.assertEqual(fill_rate(.5, 1, 2), .25)
        self.assertEqual(fill_rate(1, 1, 2), 0)
        with self.assertRaises(ValueError):
            fill_rate(.5, 1.1, 1)
