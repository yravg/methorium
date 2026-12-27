from unittest import TestCase
from section_profiles import parse, profiles, area


def card(kind, values):
    return 'SECT SAMPLE    '+kind.ljust(3)+' '*31+''.join(
        f'{x:{w}.{w-3}f}' for x,w in zip(values,[6,5,6,5,5]))


class Profiles(TestCase):
    def test_limits(self):
        for kind,vals in [('WF',[10,2,4,1]), ('BOX',[20,1,20,15]),
                          ('ANG',[10,10,12]), ('WF',[10,1,10,1,5])]:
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

    def test_fillet_and_angle(self):
        import math
        from section_profiles import rails
        wf = parse(card('WF',[10,1,10,1,1]))
        self.assertAlmostEqual(area(wf),.0028+(4-math.pi)*.0001)
        self.assertGreater(len(rails(wf,[0,0,0],[0,0,1])),12)
        angle = parse(card('ANG',[10,10,1]))
        self.assertAlmostEqual(area(angle),.0019)
        with self.assertRaises(ValueError):
            rails(angle,[0,0,0],[0,0,1])

    def test_reference_and_chord(self):
        from section_profiles import rails
        box = parse(card('BOX',[10,1,10,1]))
        v = rails(box,[0,0,0],[1,0,0],reference=[5,1,0],beta=90)
        for x,y in zip(v[0][0],(0,-.05,-.05)):
            self.assertAlmostEqual(x,y)
        with self.assertRaises(ValueError):
            rails(box,[0,0,0],[1,0,0],reference=[2,0,0])

    def test_transition(self):
        from section_profiles import cone_ends
        cone = parse(card('CON',[10,1,20]))
        self.assertEqual(cone_ends(cone, .2, None), (.2,.1))
        self.assertEqual(cone_ends(cone, None, .2), (.1,.2))
        for a,b in [(None,None),(.1,.1),(.15,None)]:
            with self.assertRaises(ValueError):
                cone_ends(cone,a,b)

    def test_named_tube(self):
        import math
        tube = parse(card('TUB',[50,1]))
        self.assertAlmostEqual(area(tube),math.pi*.49*.01)
        for values in ([50,1,30,1],[10,6]):
            with self.assertRaises(ValueError):
                parse(card('TUB',values))
