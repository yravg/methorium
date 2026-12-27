from unittest import TestCase
from section_profiles import parse, profiles, area


def card(kind, values):
    return 'SECT SAMPLE    '+kind.ljust(3)+' '*31+''.join(
        f'{x:{w}.3f}' for x,w in zip(values,[6,5,6,5,5]))


class Profiles(TestCase):
    def test_limits(self):
        for kind,vals in [('WF',[10,2,4,1]), ('BOX',[20,1,20,15]),
                          ('ANG',[10,10,1]), ('WF',[10,1,10,1,1])]:
            with self.assertRaises(ValueError):
                parse(card(kind, vals))
        with self.assertRaises(ValueError):
            profiles([card('BOX',[10,1,10,1])]*2)

    def test_metric_area(self):
        section = parse(card('WF',[10,1,20,1]))
        self.assertAlmostEqual(area(section),.0038)
        box = parse(card('BOX',[10,1,10,1]))
        self.assertAlmostEqual(area(box),.0036)
        cone = parse(card('CON',[10,1,20]))
        self.assertEqual(cone['dimensions'],[.1,.01,.2])
        with self.assertRaises(ValueError):
            area(cone)

    def test_local_frame(self):
        from section_profiles import rails
        box = parse(card('BOX',[10,1,10,1]))
        v = rails(box,[0,0,0],[0,0,1])
        self.assertEqual(len(v),8)
        self.assertEqual(v[0],((-.05,-.05,0.),(-.05,-.05,1.)))
        h = rails(box,[0,0,0],[1,0,0])
        self.assertEqual(h[0],((0.,-.05,-.05),(1.,-.05,-.05)))
        with self.assertRaises(ValueError):
            rails(box,[0,0,0],[0,0,0])
