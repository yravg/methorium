"""Unqualified planar research kernels. Metric units, radian clockwise rotation."""
from math import cos, sin, hypot, isfinite


def transform(q, h, theta):
    """Rotate a local offset (longitudinal, vertical) clockwise."""
    c, s = cos(theta), sin(theta)
    return q*c+h*s, h*c-q*s


def tether(anchor, hook, length, stiffness):
    """Elastic, tension-only link. Return force applied to the body."""
    if not all(isfinite(v) for v in (*anchor, *hook, length, stiffness)):
        raise ValueError("Nonfinite tether")
    if length <= 0 or stiffness <= 0:
        raise ValueError("Invalid link")
    x, z = hook[0]-anchor[0], hook[1]-anchor[1]
    d = hypot(x, z)
    if d <= length:
        return 0., 0.
    k = stiffness*(d-length)/d
    return k*x, k*z


def reaction(offsets, centre, theta, hook, lengths, stiffness):
    """Body force, clockwise torque, reaction at crane carriage and taut count."""
    if len(offsets) != len(lengths) or not lengths:
        raise ValueError("Incomplete link set")
    x = z = moment = 0.
    count = 0
    for (q, h), length in zip(offsets, lengths):
        u, v = transform(q, h, theta)
        a, b = tether((centre[0]+u, centre[1]+v), hook, length, stiffness)
        x += a
        z += b
        moment += v*a-u*b
        count += int(bool(a or b))
    return x, z, moment, -x, -z, count


def fill_rate(fraction, wet, timescale):
    """First-order free-flooding approximation. No drainage or entrained mass."""
    if not (0 <= wet <= 1 and 0 <= fraction <= 1 and isfinite(timescale) and timescale > 0):
        raise ValueError("Invalid immersion or time constant")
    return wet*(1-fraction)/timescale


def project(point, view, mirror=False):
    """Project an already posed point in world coordinates with Z up."""
    x, y, z = point
    if not all(map(isfinite, point)) or view not in ('plan', 'elevation', 'end'):
        raise ValueError("Invalid view")
    u, v = {'plan': (x, y), 'elevation': (x, z), 'end': (y, z)}[view]
    return (-u if mirror else u), v
