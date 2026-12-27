"""Reconcile component ledgers in their own frame. No operating load model."""
from decimal import Decimal
from mass_properties import numeric


def signed_properties(rows, required):
    """Take (id, dry, dry_xyz, buoyancy, buoyant_xyz) with positive net mass."""
    rows, required = list(rows), list(required)
    identifiers = [r[0] for r in rows]
    if (not required or len(set(required)) != len(required) or
            len(rows) != len(required) or set(identifiers) != set(required)):
        raise ValueError('Source component set mismatch')
    mass = up = Decimal(0)
    moment = [Decimal(0)] * 3
    for _, m, p, b, q in rows:
        m, b = numeric(m), numeric(b)
        if q is None and b == 0:
            q = (0, 0, 0)
        if (min(m,b) < 0 or not isinstance(p,(tuple,list)) or
                not isinstance(q,(tuple,list)) or len(p) != 3 or len(q) != 3):
            raise ValueError('Invalid contribution or missing centre')
        mass += m
        up += b
        for i in range(3):
            moment[i] += m*numeric(p[i])-b*numeric(q[i])
    if mass <= up:
        raise ValueError('Expected positive net mass')
    return dict(dry=mass, buoyancy=up, net=mass-up,
                centroid=[v/(mass-up) for v in moment], may_issue=False)


def printed_difference(terms, control, digits):
    """Closed worst-case bound for independently rounded terms and total."""
    if type(digits) is not int or not 0 <= digits <= 9:
        raise ValueError('Unknown displayed precision')
    unit = Decimal(1).scaleb(-digits)
    terms, control = list(map(numeric, terms)), numeric(control)
    if not terms or any(v % unit for v in terms+[control]):
        raise ValueError('Expected displayed terms at the declared precision')
    delta = sum(terms)-control
    limit = (len(terms)+1)*unit/2
    status = 'exact' if not delta else (
        'within rounding interval' if abs(delta) <= limit else 'outside interval')
    return dict(delta=delta, bound=limit, status=status, may_issue=False)
