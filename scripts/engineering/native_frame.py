"""Metric fixed-column structural deck subset for review drawings only."""
import math


def number(field):
    value = float(field)
    if not math.isfinite(value):
        raise ValueError('Nonfinite coordinate')
    return value


def joint(line):
    """Combine signed metre and additional centimetre fields on metric JOINT cards."""
    key = line[6:10].strip()
    if not line.startswith('JOINT ') or not key:
        raise ValueError('Expected a joint identifier')
    point = []
    for i in (11, 18, 25):
        major = line[i:i+7].strip()
        minor = line[i+21:i+28].strip()
        if not major and not minor:
            raise ValueError('Unspecified coordinate')
        point.append(number(major or '0') + number(minor or '0') / 100)
    return key, point


def section(line):
    """Only explicit cylindrical outside diameter and wall in centimetres."""
    key = line[5:8].strip()
    if not line.startswith('GRUP ') or not key or line[8:17].strip():
        raise ValueError('Expected an explicit tube')
    diameter, wall = number(line[17:23]) / 100, number(line[23:29]) / 100
    if not 0 < 2 * wall < diameter:
        raise ValueError('Invalid circular section')
    return key, diameter, wall


def outline(a, b, diameter):
    """Orthographic drafting symbol. Never use as a solid or collision mesh."""
    if not all(map(math.isfinite, (*a, *b, diameter))) or diameter <= 0:
        raise ValueError('Invalid member')
    x, y = a
    u, v = b
    length = math.hypot(u-x, v-y)
    radius = diameter / 2
    if length < 1e-8:
        points = [(x + radius*math.cos(i*math.pi/12),
                   y + radius*math.sin(i*math.pi/12)) for i in range(24)]
    else:
        dx, dy = radius*(y-v)/length, radius*(u-x)/length
        points = [(x+dx, y+dy), (u+dx, v+dy), (u-dx, v-dy), (x-dx, y-dy)]
    return list(zip(points, points[1:] + points[:1]))


def read_frame(text):
    """Reject unbound endpoints. Keep unknown and tapered sections as lines."""
    lines = text.splitlines()
    options = [line[13:15] for line in lines if line.startswith('OPTIONS')]
    if options != ['MN']:
        raise ValueError('Require one explicit metric options card')
    nodes, members, groups = {}, [], {}
    offsets = 0
    for line in lines:
        if line.startswith('JOINT ') and line.strip() != 'JOINT':
            key, pos = joint(line)
            if key in nodes:
                raise ValueError('Duplicate joint')
            nodes[key] = pos
        elif line.startswith('GRUP ') and line.strip() != 'GRUP':
            key = line[5:8].strip()
            try:
                _, diameter, _ = section(line)
            except ValueError:
                diameter = None
            groups.setdefault(key, set()).add(diameter)
        elif line.startswith('MEMBER OFFSETS'):
            offsets += 1
        elif line.startswith('MEMBER ') and line.strip() != 'MEMBER':
            members.append((line[7:11].strip(), line[11:15].strip(), line[16:19].strip()))
    if not members or any(u not in nodes or v not in nodes or u == v for u, v, _ in members):
        raise ValueError('Missing members or invalid endpoints')
    diameters = {k: next(iter(ds)) for k, ds in groups.items() if len(ds) == 1 and None not in ds}
    return dict(nodes=nodes, edges=members, diameters=diameters,
                omitted_offsets=offsets, may_issue=False)


def export_review(frame, destination):
    """Build a millimetre model and orthographic review sheets in editable DXF."""
    import ezdxf
    from pathlib import Path
    path = Path(destination)
    if path.exists():
        raise FileExistsError(path)
    doc = ezdxf.new('R2000')
    doc.units = 4
    doc.appids.add('SOURCE')
    for name, color in [('FRAME', 5), ('OUTLINES', 7), ('HOLD', 1), ('UNRESOLVED', 30)]:
        doc.layers.add(name, color=color)
    nodes = frame['nodes']
    model = doc.modelspace()
    for u, v, key in frame['edges']:
        a, b = ([1000*c for c in nodes[node]] for node in (u, v))
        line = model.add_line(a, b, dxfattribs={'layer': 'FRAME'})
        line.set_xdata('SOURCE', [(1000, name) for name in (u, v, key)])
    for title, i, j in [('Plan', 0, 1), ('Front', 0, 2), ('Side', 1, 2)]:
        if title == 'Plan':
            doc.layouts.rename('Layout1', title)
        sheet = doc.layouts.get(title) if title == 'Plan' else doc.layouts.new(title)
        sheet.page_setup(size=(420, 297), margins=(0, 0, 0, 0), units='mm', rotation=0)
        segments = []
        for u, v, key in frame['edges']:
            a, b = ((nodes[n][i], nodes[n][j]) for n in (u, v))
            diameter = frame['diameters'].get(key)
            for p, q in outline(a, b, diameter) if diameter else [(a, b)]:
                if p != q:
                    segments.append((p, q, 'OUTLINES' if diameter else 'UNRESOLVED'))
        if not segments:
            raise ValueError('No projected geometry')
        x, y = zip(*(p for a, b, _ in segments for p in [a, b]))
        scale = min(390/max(max(x)-min(x), 1e-9), 248/max(max(y)-min(y), 1e-9))
        def plot(p):
            return (210 + scale*(p[0]-(min_x+max_x)/2), 158 + scale*(p[1]-(min_y+max_y)/2))
        min_x, max_x, min_y, max_y = min(x), max(x), min(y), max(y)
        for a, b, layer in segments:
            sheet.add_line(plot(a), plot(b), dxfattribs={'layer': layer})
        sheet.add_text(title + ' / HOLD / NTS / Offset cards omitted / Review only',
                       height=3, dxfattribs={'layer': 'HOLD'}).set_placement((12, 12))
    doc.layouts.set_active_layout('Plan')
    with path.open('x', encoding=doc.output_encoding) as stream:
        doc.write(stream)
    reopened = ezdxf.readfile(path)
    audit = reopened.audit()
    if audit.errors or audit.fixes or len(reopened.modelspace()) != len(frame['edges']):
        raise ValueError('Failed DXF reopen check')
