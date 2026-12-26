"""Research-only planar rotation. SI lengths, seconds, tonnes and radians."""
import math


def immersed(x0, z0, x1, z1):
    """Wet fraction and wet first moment per unit full length, centreline cut."""
    if max(z0, z1) <= 0:
        return (0.5, (x0+x1)/4) if z0 == z1 == 0 else (1., (x0+x1)/2)
    if min(z0, z1) >= 0:
        return 0., 0.
    if z0 > 0:
        x0, z0, x1, z1 = x1, z1, x0, z0
    f = -z0/(z1-z0)
    return f, f*(x0+(x1-x0)*f/2)


def swing(inertia, mass, q, h, hydro, dt=0.025, damping=0.12):
    """Fixed hinge. hydro(angle) returns volume and horizontal volume moment.
    Stop at first vertical, reversal, or 20 s. No external constraint loads.
    """
    if not all(map(math.isfinite, (inertia, mass, q, h, dt, damping))) or (
            min(inertia, mass, q) <= 0 or not .001 <= dt <= .1 or damping < 0):
        raise ValueError('Invalid swing inputs')

    def accel(a, v):
        _, moment = hydro(min(math.pi/2, max(0., a)))
        arm = q*math.cos(a)+h*math.sin(a)
        return 9.80665*(mass*arm-1.025*moment)/inertia-damping*v

    a = v = t = 0.
    out = [[t, a, v, hydro(a)[0]]]
    if accel(a, v) <= 0:
        return 'no forward motion', out
    while t < 20-1e-9:
        d = min(dt, 20-t)
        k = accel(a, v)
        u = v+d*k/2
        l = accel(a+d*v/2, u)
        w = v+d*l/2
        m = accel(a+d*u/2, w)
        y = v+d*m
        n = accel(a+d*w, y)
        b = a+d*(v+2*u+2*w+y)/6
        z = v+d*(k+2*l+2*m+n)/6
        if not math.isfinite(b+z):
            raise ValueError('Invalid response')
        f, reason = 1., None
        if b >= math.pi/2:
            f, reason = (math.pi/2-a)/(b-a), 'vertical'
        elif z <= 0:
            f, reason = v/(v-z), 'reversal'
        a, v, t = a+f*(b-a), v+f*(z-v), t+d*f
        out.append([t, a, v, hydro(a)[0]])
        if reason:
            return reason, out
    return 'time limit', out
