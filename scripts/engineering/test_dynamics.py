from unittest import TestCase
from math import pi,cos,sin
from dynamics import integrate,hinge_rate


class Dynamics(TestCase):
    def test_oscillator(self):
        trace = integrate(lambda t,s:(s[1],-s[0]),(1.,0.),2*pi,256)
        for i,(x,y) in enumerate(trace):
            self.assertAlmostEqual(x,cos(i*pi/128),7)
            self.assertAlmostEqual(y,-sin(i*pi/128),7)

    def test_slack_and_taut(self):
        def model(x):
            return hinge_rate(inertia=2,damping=0,gravity_moment=0,hook=lambda t:(x,-1),
                              attachment=(0,-1),rest=2,stiffness=4)
        self.assertEqual(model(1)(0,(0,0)),(0,0))
        self.assertEqual(model(3)(0,(0,0)),(0,-2))

    def test_reject(self):
        for f in (lambda t,y:(),lambda t,y:(float("nan"),)):
            with self.assertRaises(ValueError):
                integrate(f,(0,),1,2)

    def test_smooth_time_forcing(self):
        # The exact solution x=sin(t) catches incorrect sub-stage clocks.
        errors=[]
        for n in [8,16,32]:
            x=integrate(lambda t,y:(cos(t),),(0.,),1.2,n)[-1][0]
            errors.append(abs(x-sin(1.2)))
        for a,b in zip(errors,errors[1:]):
            self.assertTrue(15.5 < a/b < 16.5)

    def test_free_pendulum_energy_and_gravity_sign(self):
        rate=hinge_rate(inertia=2,damping=0,gravity_moment=9,hook=lambda t:(0,0),
                        attachment=(0,-1),rest=2,stiffness=4)
        self.assertLess(rate(0,(pi/6,0))[1],0)
        e0=9*(1-cos(pi/6))
        for a,v in integrate(rate,(pi/6,0),8.,1600):
            self.assertAlmostEqual(v*v+9*(1-cos(a)),e0,places=8)

    def test_sampled_transition(self):
        threshold=.317
        def rate(t,y):
            return (max(0,t-threshold),)
        expected=.5*(1-threshold)**2
        regular=integrate(rate,(0.,),1,4)
        refined=integrate(rate,(0.,),1,4,switch=lambda t,y:t>threshold)
        self.assertEqual(len(refined),5)
        self.assertLess(abs(refined[-1][0]-expected),1.e-7)
        self.assertGreater(abs(regular[-1][0]-expected),1.e-4)
        with self.assertRaises(ValueError):
            integrate(rate,(0.,),1,4,switch=lambda t,y:float('nan'))
