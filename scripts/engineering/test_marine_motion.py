import math
import unittest
from marine_motion import immersed, swing


class TestMotion(unittest.TestCase):
    def test_intersection(self):
        self.assertEqual(immersed(2, -1, 6, 3), (.25, .625))
        self.assertEqual(immersed(6, 3, 2, -1), (.25, .625))
        self.assertEqual(immersed(2, 0, 6, 0), (.5, 2))
        self.assertEqual(immersed(2, 1, 6, 1), (0, 0))
        self.assertEqual(immersed(2, -1, 6, -1), (1, 4))

    def test_dry_energy(self):
        reason, rows = swing(100, 1, 10, 0, lambda a: (0, 0), .002, 0)
        self.assertEqual(reason, 'vertical')
        self.assertAlmostEqual(rows[-1][1], math.pi/2)
        self.assertAlmostEqual(50*rows[-1][2]**2, 98.0665, places=3)

    def test_stalled(self):
        self.assertEqual(swing(1, 1, 1, 0, lambda a: (1, 1))[0], 'no forward motion')

    def test_invalid(self):
        with self.assertRaises(ValueError):
            swing(-1, 1, 1, 0, lambda a: (0, 0))
