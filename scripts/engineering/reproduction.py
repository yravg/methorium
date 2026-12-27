"""Research checks on explicit source records. No file execution or issue authority."""
import math

from revision_profile import select_source


def choose_basis(records, project, phase, number, cutoff, requirement, *, citation=None):
    """A requirement governs review status. It never overrides an explicit citation."""
    if requirement not in ('required', 'unnecessary', 'unknown'):
        raise ValueError('Unknown policy')
    if not all(isinstance(x, str) and x.strip() for x in (project, phase, number)):
        raise ValueError('Missing identity')
    scope = [r for r in records if (r['project'], r['phase'], r['number']) ==
             (project, phase, number)]
    for row in scope:
        if any(type(row[k]) is not bool for k in ('withdrawn', 'as_built')):
            raise ValueError('Unverified issue status')
    r = select_source(scope, number, cutoff, citation)
    if any(x['as_built'] != r['as_built'] for x in scope if
           (x['revision'], x['digest']) == (r['revision'], r['digest'])):
        raise ValueError('Conflicting issue metadata')
    provisional = requirement == 'unknown' or (requirement == 'required' and not r['as_built'])
    return dict(**{k: r[k] for k in ('project', 'phase', 'number', 'revision', 'digest', 'as_built')},
                requirement=requirement, provisional=provisional, may_issue=False)


def place(point, chain):
    """Map a 2D point outwards through nested INSERTs. Only vertical normals apply."""
    def finite(values):
        if any(type(v) not in (int, float) or not math.isfinite(v) for v in values):
            raise ValueError('Invalid geometry')

    x, y = point
    finite((x, y))
    seen = set()
    for block in chain:
        key = block['id']
        if not key or key in seen:
            raise ValueError('Cyclic or missing definition')
        seen.add(key)
        bx, by = block['base']
        dx, dy = block['insert']
        sx, sy = block['scale']
        a, z = block['degrees'], block['normal_z']
        finite((bx, by, dx, dy, sx, sy, a, z))
        if z not in (-1, 1) or not sx or not sy:
            raise ValueError('Unsupported normal or scale')
        u, v = (x - bx) * sx, (y - by) * sy
        angle = math.radians(a % 360)
        c, s = math.cos(angle), math.sin(angle)
        if a % 90 == 0:
            c, s = round(c), round(s)
        x, y = z * (dx + c*u - s*v), dy + s*u + c*v
        finite((x, y))
    return x, y


def resolve_views(layouts, entities, hints):
    """Match handles to tabs, allowing one implicit active paper owner (1).

    Callers must preserve and quarantine any objects outside the reviewed layouts.
    Ordering reflects enumeration only. It does not establish issued sheet identity.
    """
    owners = {owner: tab for tab, owner in layouts.items()}
    if not owners or len(owners) != len(layouts) or any(
            type(h) is not int or h <= 1 for h in owners):
        raise ValueError('Invalid layout owners')
    entities = list(entities)
    ids = {h for h, _ in entities}
    if len(ids) != len(entities) or set(hints) - ids:
        raise ValueError('Duplicate or missing viewport handle')
    present = {owner for _, owner in entities}
    missing = set(owners) - present
    if 1 in present and len(missing) == 1:
        owners[1] = owners[missing.pop()]
    if missing or present - set(owners):
        raise ValueError('Ambiguous or orphaned viewport owner')
    result = {tab: [] for tab in layouts}
    for handle, owner in entities:
        tab = owners[owner]
        if hints.get(handle, tab) != tab:
            raise ValueError('Conflicting viewport evidence')
        result[tab].append(handle)
    return result
