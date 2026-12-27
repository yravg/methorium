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


def issue_hint(filename):
    """Return explicit revision and optional sheet span as hints only."""
    import re
    if not isinstance(filename, str) or '/' in filename or '\\' in filename:
        raise ValueError('Expected one filename')
    if len(re.findall(r'(?i)\brev(?:ision)?[ ._-]', filename.replace('_', ' '))) != 1:
        raise ValueError('Missing or repeated revision marker')
    match = re.search(
        r'(?i)(?:^|[ _-])rev(?:ision)?[ ._-]+([a-z]?\d{1,3})'
        r'(?:-(\d{1,3})~(\d{1,3}))?\.(?:dwg|dxf|pdf)\Z', filename)
    if not match:
        raise ValueError('Unsupported suffix')
    revision, first, last = match.groups()
    span = None
    if first:
        span = int(first), int(last)
        if not 1 <= span[0] <= span[1]:
            raise ValueError('Invalid sheet range')
    return revision.upper(), span


def compare_displays(entries):
    """Compare explicit decimal display intervals from the same report and field.

    Assume rounding to nearest. Touching bounds are inconclusive. Identity is
    supplied by the reviewer. These rows never select an authoritative value.
    """
    import re
    from decimal import Decimal
    rows = list(entries)
    if len(rows) < 2:
        raise ValueError('Need two independent locations')
    seen, bounds, displays = set(), [], []
    keys = ('digest', 'revision', 'case', 'field', 'unit', 'frame')
    for row in rows:
        if any(not isinstance(row.get(k), str) or not row[k].strip()
               or row[k] != rows[0][k] for k in keys):
            raise ValueError('Missing or incompatible evidence')
        page, table = row.get('page'), row.get('table')
        if (type(page) is not int or page < 1 or not isinstance(table, str)
                or not table.strip() or (page, table.strip()) in seen):
            raise ValueError('Missing or repeated location')
        seen.add((page, table.strip()))
        raw = row.get('display')
        if not isinstance(raw, str) or not re.fullmatch(r'-?[0-9]{1,14}(?:\.[0-9]{1,10})?', raw):
            raise ValueError('Expected a fixed-point display')
        value = Decimal(raw)
        half = Decimal('0.5').scaleb(value.as_tuple().exponent)
        bounds.append((value-half, value+half))
        displays.append(value)
    gap = max(low for low, _ in bounds) - min(high for _, high in bounds)
    state = ('conflict' if gap > 0 else 'equal' if len(set(displays)) == 1
             else 'rounding possible')
    return dict(state=state, gap=str(max(Decimal(0), gap)), evidence=rows,
                requires_review=True, may_issue=False)


def review_attachment(expected, parent, member, title):
    """Keep parent and attachment decisions separate. Inputs are reviewed identities."""
    def valid(identity):
        return (type(identity) is tuple and len(identity) == 4
                and all(isinstance(x, str) and x and x == x.strip() for x in identity))

    if not valid(expected):
        raise ValueError('Expected project, phase, document and revision')

    def compare(identity):
        if not valid(identity):
            return 'missing'
        return 'consistent' if identity == expected else 'conflict'

    findings = dict(parent=compare(parent), member=compare(member), title=compare(title))
    return dict(**findings, visual_candidate=findings['parent'] == 'consistent',
                quarantine=any(v != 'consistent' for v in findings.values()),
                may_issue=False)
