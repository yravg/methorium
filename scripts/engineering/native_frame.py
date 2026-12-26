"""Metric fixed-column structural deck subset for review drawings only."""
import math
import re


def number(field):
    compact = re.fullmatch(r'([+-]?(?:[0-9]+\.[0-9]*|\.[0-9]+))([+-][0-9]+)', field.strip())
    value = float('e'.join(compact.groups()) if compact else field)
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
    """Metric structural members with explicit global offsets. Local axes are unsupported."""
    from tubular import split_member
    lines = text.splitlines()
    if [x[13:15] for x in lines if x.startswith('OPTIONS')] != ['MN']:
        raise ValueError('Require one explicit metric options card')
    nodes, members, groups = {}, [], {}
    offsets, pending = {}, None
    for line in lines:
        if pending is not None:
            if line.startswith('MEMB2'):
                continue
            if not line.startswith('MEMBER OFFSETS'):
                raise ValueError('Missing member offset card')
            offsets[pending] = [number(line[i:i+6].strip() or '0')/100 for i in range(35,71,6)]
            pending = None
        elif line.startswith('JOINT ') and line.strip() != 'JOINT':
            key, pos = joint(line)
            if key in nodes:
                raise ValueError('Duplicate joint')
            nodes[key] = pos
        elif line.startswith('GRUP ') and line.strip() != 'GRUP':
            key = line[5:8].strip()
            try:
                _, diameter, wall = section(line)
            except ValueError:
                diameter = wall = None
            try:
                density = number(line[70:76])
            except ValueError:
                density = None
            length = number(line[76:80]) if line[76:80].strip() else None
            groups.setdefault(key, []).append(dict(diameter=diameter, wall=wall,
                                                    density=density, length=length))
        elif line.startswith('MEMBER') and line.strip() != 'MEMBER':
            if line.startswith('MEMBER OFFSETS') or line[6] not in ' 1':
                raise ValueError('Orphan offset or unsupported coordinate frame')
            if line[6] == '1':
                pending = len(members)
            members.append((line[7:11].strip(), line[11:15].strip(), line[16:19].strip()))
    if pending is not None or not members or any(u not in nodes or v not in nodes or u == v for u,v,_ in members):
        raise ValueError('Missing offsets, members or invalid endpoints')
    parts = []
    for i, (u,v,k) in enumerate(members):
        delta = offsets.get(i, [0.0]*6)
        a = [x+y for x,y in zip(nodes[u],delta[:3])]
        b = [x+y for x,y in zip(nodes[v],delta[3:])]
        for part in split_member(a,b,groups.get(k, [])):
            parts.append(dict(part, member=i, group=k))
    ds = {k: {g['diameter'] for g in group} for k,group in groups.items()}
    diameters = {k: next(iter(d)) for k,d in ds.items() if len(d)==1 and None not in d}
    return dict(nodes=nodes, edges=members, parts=parts, diameters=diameters,
                offsets=len(offsets), omitted_offsets=0, may_issue=False)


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
    for part in frame['parts']:
        u, v, key = frame['edges'][part['member']]
        a, b = ([1000*c for c in part[n]] for n in ('a', 'b'))
        line = model.add_line(a, b, dxfattribs={'layer': 'FRAME'})
        line.set_xdata('SOURCE', [(1000, name) for name in (u, v, key)])
    for title, i, j in [('Plan', 0, 1), ('Front', 0, 2), ('Side', 1, 2)]:
        if title == 'Plan':
            doc.layouts.rename('Layout1', title)
        sheet = doc.layouts.get(title) if title == 'Plan' else doc.layouts.new(title)
        sheet.page_setup(size=(420, 297), margins=(0, 0, 0, 0), units='mm', rotation=0)
        segments = []
        for part in frame['parts']:
            a, b = ((part[n][i], part[n][j]) for n in ('a', 'b'))
            diameter = part['diameter']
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
        sheet.add_text(title + ' / HOLD / NTS / Metric frame / Review only',
                       height=3, dxfattribs={'layer': 'HOLD'}).set_placement((12, 12))
    doc.layouts.set_active_layout('Plan')
    with path.open('x', encoding=doc.output_encoding) as stream:
        doc.write(stream)
    reopened = ezdxf.readfile(path)
    audit = reopened.audit()
    if audit.errors or audit.fixes or len(reopened.modelspace()) != len(frame['parts']):
        raise ValueError('Failed DXF reopen check')
