import unittest
from rigging_balance import residual, wrench_columns


class Balance(unittest.TestCase):
    def test_symmetric(self):
        a = wrench_columns([[[x,0,0],[x,0,4]] for x in [-1,1]], [0,0,0])
        self.assertEqual(residual(a,[2,2],4), (0,)*6)
        self.assertEqual(residual(a,[3,1],4)[4], 2)

    def test_oblique(self):
        a = wrench_columns([[[1,1,0],[4,1,4]]], [1,0,0])
        self.assertEqual(residual(a,[5],4), (3,0,0,4,0,-3))
        with self.assertRaises(ValueError):
            residual(a,[-1],4)

    def test_invalid(self):
        for end in [[0,0,0], [1,2,float('nan')]]:
            with self.assertRaises(ValueError):
                wrench_columns([[[0,0,0], end]], [0,0,0])
