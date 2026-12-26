"""Fixed-step integration for prescribed research cases. No default project loads."""
from math import isfinite, sin
from coupled import reaction


def integrate(rate, initial, duration, steps):
    if type(steps) is not int or not 1 <= steps <= 100000 or not isfinite(duration) or duration <= 0:
        raise ValueError("Invalid integration interval")
    y = tuple(initial)
    if not y or not all(map(isfinite,y)):
        raise ValueError("Invalid state")
    h = duration / steps
    history = [y]

    def advance(v, dt):
        if len(v) != len(y) or not all(map(isfinite,v)):
            raise ValueError("Invalid derivative")
        return tuple(a + b*dt for a,b in zip(y,v))

    for i in range(steps):
        t = i*h
        a = rate(t,y)
        b = rate(t+h/2, advance(a,h/2))
        c = rate(t+h/2, advance(b,h/2))
        d = rate(t+h, advance(c,h))
        advance(d,0)
        y = advance(tuple(w+2*x+2*z+q for w,x,z,q in zip(a,b,c,d)), h/6)
        if not all(map(isfinite,y)):
            raise ValueError("Integration overflow")
        history.append(y)
    return history


def hinge_rate(*, inertia, damping, gravity_moment, hook, attachment, rest, stiffness):
    """Clockwise angle from downward vertical, single link and a prescribed moving hook."""
    if not all(map(isfinite,(inertia,damping,gravity_moment,rest,stiffness,*attachment))):
        raise ValueError("Nonfinite fixture")
    if min(inertia,rest,stiffness) <= 0 or min(damping,gravity_moment)<0:
        raise ValueError("Invalid fixture")
    def rate(t, state):
        theta, speed = state
        moment = reaction([attachment],(0.,0.),theta,hook(t),[rest],stiffness)[2]
        return speed,(moment-gravity_moment*sin(theta)-damping*speed)/inertia
    return rate
