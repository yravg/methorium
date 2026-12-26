"""Diagnostic equilibrium for straight tension-only links. Coordinates in one frame."""
import math


def wrench_columns(links, centroid):
    if len(centroid) != 3 or not links or not all(map(math.isfinite, centroid)):
        raise ValueError('Need a finite reference point and links')
    columns = []
    for a, b in links:
        if len(a) != 3 or len(b) != 3 or not all(map(math.isfinite, [*a, *b])):
            raise ValueError('Invalid link')
        length = math.dist(a, b)
        if not math.isfinite(length) or length < 1e-8:
            raise ValueError('Zero or invalid length')
        u, v, w = [(end - start) / length for start, end in zip(a, b)]
        x, y, z = [p - c for p, c in zip(a, centroid)]
        column = (u, v, w, y*w-z*v, z*u-x*w, x*v-y*u)
        if not all(map(math.isfinite, column)):
            raise ValueError('Invalid wrench')
        columns.append(column)
    return columns


def residual(columns, tensions, weight):
    if len(tensions) != len(columns) or not columns or not math.isfinite(weight) or weight <= 0:
        raise ValueError('Invalid force system')
    if not all(math.isfinite(t) and t >= 0 for t in tensions):
        raise ValueError('Tension must be nonnegative')
    return tuple(math.fsum(c[i]*t for c, t in zip(columns, tensions)) - (weight if i == 2 else 0)
                 for i in range(6))
