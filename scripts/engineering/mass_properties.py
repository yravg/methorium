"""Review-only mass and first moments for a named, explicit component set."""
from decimal import Decimal, ROUND_HALF_UP


def numeric(value):
    if type(value) not in (int, float, Decimal):
        raise ValueError('Missing numeric input')
    x = Decimal(str(value))
    if not x.is_finite():
        raise ValueError('Nonfinite input')
    return x


def properties(rows, mode, xy_sign, required, precision=(1, 2, 2, 2)):
    if mode not in ('lift', 'upend') or type(xy_sign) is not int or xy_sign not in (-1, 1):
        raise ValueError('Unknown frame or case')
    if len(precision) != 4 or any(type(p) is not int or not 0 <= p <= 9 for p in precision):
        raise ValueError('Invalid precision')
    ids = [r['row'] for r in rows]
    if not ids or len(set(ids)) != len(ids) or sorted(ids) != sorted(required):
        raise ValueError('Duplicate or missing component')
    mass = Decimal(0)
    moments = [Decimal(0)] * 3
    selected = []
    for r in rows:
        code = r['label']
        if code not in ('BOTH', 'LIFT_ONLY', 'SKIP'):
            raise ValueError('Unresolved classification')
        if code == 'SKIP' or (mode == 'upend' and code == 'LIFT_ONLY'):
            continue
        weight = numeric(r['gross'])
        if weight <= 0 or len(r['xyz']) != 3:
            raise ValueError('Invalid component')
        mass += weight
        selected.append(r['row'])
        for i, coord in enumerate(r['xyz']):
            moments[i] += weight * numeric(coord) * (xy_sign if i < 2 else 1)
    if not mass:
        raise ValueError('No included mass')
    values = [mass] + [m / mass for m in moments]
    printed = [str(x.quantize(Decimal(1).scaleb(-p), rounding=ROUND_HALF_UP))
               for x, p in zip(values, precision)]
    return dict(raw=list(map(str, values)), display=printed, selected=selected,
                moments=list(map(str, moments)), xy_sign=xy_sign, may_issue=False)
