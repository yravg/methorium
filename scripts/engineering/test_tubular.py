import math
import unittest
from native_frame import read_frame
from tubular import lengths, material


class TubularTest(unittest.TestCase):
    def setUp(self):
        self.cards = ['OPTIONS      MN', 'JOINT J001   1.000  2.000  3.000',
                      'JOINT J002   4.000  5.000  6.000', 'MEMBER1J001J002 ABC',
                      'MEMBER OFFSETS'.ljust(35) + ''.join(f'{v:6.1f}' for v in (25,-50,0,0,10,-20)),
                      'GRUP ABC         50.000 2.000'.ljust(70) + '7.8500']

    def test_global(self):
        f = read_frame('\n'.join(self.cards))
        self.assertEqual(f['parts'][0]['a'], [1.25,1.5,3])
        self.assertEqual(f['parts'][0]['b'], [4,5.1,5.8])
        self.assertEqual(f['offsets'], 1)
        self.assertEqual(f['nodes']['J001'], [1,2,3])
        self.assertEqual(f['parts'], read_frame('\n'.join(self.cards[:4]+['MEMB2']+self.cards[4:]))['parts'])

    def test_bad_bindings(self):
        for cards in [self.cards[:4], self.cards+[self.cards[4]],
                      [s.replace('MEMBER1','MEMBER2') for s in self.cards]]:
            with self.assertRaises(ValueError):
                read_frame('\n'.join(cards))

    def test_segments(self):
        self.assertEqual(lengths(5,[2,None,1]),[2,2,1])
        self.assertEqual(lengths(5,[.2,.8]),[1,4])
        for sizes in [[4,2],[2,None,None],[0,5],[-1,6]]:
            with self.assertRaises(ValueError):
                lengths(5,sizes)

    def test_uniform_tube(self):
        p = dict(a=[0,0,0], b=[0,0,2], diameter=2, wall=.5, density=1)
        result = material([p])
        self.assertAlmostEqual(result['mass_t'],1.5*math.pi)
        self.assertEqual(result['centroid_m'],[0,0,1])
        self.assertAlmostEqual(result['inertia_tm2'][2][2],.625*result['mass_t'])
        self.assertAlmostEqual(result['inertia_tm2'][0][0],(3*1.25+4)/12*result['mass_t'])

    def test_compact_exponent_and_binding(self):
        from native_frame import number
        self.assertAlmostEqual(number('-1.4-6'), -1.4e-6)
        self.assertAlmostEqual(number('1.00-6'), 1e-6)
        with self.assertRaises(ValueError):
            number('1.2-3-4')

    def test_parallel_axis(self):
        p = dict(a=[1,0,0], b=[1,0,2], diameter=2, wall=.5, density=1)
        q = dict(p, a=[-1,0,0], b=[-1,0,2])
        result = material([p, q, dict(diameter=None)])
        self.assertEqual(result['excluded'], 1)
        self.assertAlmostEqual(result['inertia_tm2'][2][2], 1.625*result['mass_t'])
        self.assertEqual(result['centroid_m'], [0,0,1])
        self.assertFalse(result['may_issue'])

    def test_split(self):
        from tubular import split_member
        parts = split_member([0,0,0], [3,4,0], [dict(length=2), dict(length=None)])
        self.assertEqual(parts[0]['b'], parts[1]['a'])
        self.assertAlmostEqual(parts[0]['b'][0], 1.2)
        self.assertAlmostEqual(parts[0]['b'][1], 1.6)
        self.assertIsNone(split_member([0,0,0],[1,0,0],[])[0]['diameter'])
