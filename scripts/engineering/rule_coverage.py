"""Directional coverage of orthogonal rules. Coordinates and tolerance in mm."""
import math


def _line(segment):
    (x, y), (u, v) = segment
    if not all(map(math.isfinite, (x, y, u, v))):
        raise ValueError('Non-finite coordinates')
    if abs(x-u) < 1e-4 and abs(y-v) > 1e-4:
        return 'V', (x+u)/2, min(y,v), max(y,v)
    if abs(y-v) < 1e-4 and abs(x-u) > 1e-4:
        return 'H', (y+v)/2, min(x,u), max(x,u)
    raise ValueError('Expected horizontal or vertical line')


def coverage(source, target, tolerance):
    """Report each line separately. Overlapping target fragments count once."""
    if not math.isfinite(tolerance) or tolerance < 0:
        raise ValueError('Invalid distance tolerance')
    lines = [_line(s) for s in target]
    result = []
    for axis, offset, start, end in map(_line, source):
        intervals = sorted((max(start, a-tolerance), min(end, b+tolerance))
                           for direction, position, a, b in lines
                           if axis == direction and abs(offset-position) <= tolerance)
        cursor = start
        missing = []
        for a, b in intervals:
            if b <= cursor or a >= end:
                continue
            if a > cursor:
                missing.append((cursor, a))
            cursor = b
        if cursor < end:
            missing.append((cursor, end))
        result.append(dict(length=end-start, gaps=missing,
                           uncovered=math.fsum(b-a for a,b in missing)))
    return result
