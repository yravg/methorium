"""Metric tube geometry and idealised mass properties in metres and tonnes."""
import math


def lengths(span, sizes):
    if not sizes or not math.isfinite(span) or span <= 0 or sizes.count(None) > 1:
        raise ValueError('Ambiguous segment length')
    known = [s for s in sizes if s is not None]
    if any(not math.isfinite(s) or s <= 0 for s in known):
        raise ValueError('Invalid segment length')
    total = math.fsum(known)
    if None in sizes:
        if total >= span:
            raise ValueError('No remaining length')
        return [span-total if s is None else s for s in sizes]
    if math.isclose(total, 1, abs_tol=1e-10):
        return [span*s for s in sizes]
    if not math.isclose(total, span, abs_tol=1e-6):
        raise ValueError('Segments do not close')
    return list(sizes)


def split_member(a, b, groups):
    """Return uncertain spans explicitly without inventing a diameter."""
    span = math.dist(a, b)
    if not math.isfinite(span) or span < 1e-9:
        raise ValueError('Degenerate member')
    try:
        sizes = lengths(span, [g['length'] for g in groups])
    except ValueError:
        return [dict(a=a, b=b, diameter=None, reason='missing or ambiguous segments')]
    parts = []
    start, distance = a, 0
    for i, (g, size) in enumerate(zip(groups, sizes)):
        distance += size
        end = b if i+1 == len(groups) else [x+(y-x)*distance/span for x,y in zip(a,b)]
        parts.append(dict(g, a=start, b=end))
        start = end
    return parts


def material(parts):
    """Inertia about the subset centroid. Additive shells, without joint trimming."""
    masses = []
    for p in parts:
        if not p.get('diameter') or not p.get('density'):
            continue
        a, b = p['a'], p['b']
        span = math.dist(a, b)
        outer = p['diameter']/2
        inner = outer-p['wall']
        rho = p['density']
        if not all(map(math.isfinite, (span, outer, inner, rho))) or not (0 < inner < outer and span > 0 and rho > 0):
            raise ValueError('Invalid tube')
        m = math.pi*(outer**2-inner**2)*span*rho
        mid = [(x+y)/2 for x,y in zip(a,b)]
        axis = [(y-x)/span for x,y in zip(a,b)]
        axial = m*(outer**2+inner**2)/2
        normal = axial/2 + m*span**2/12
        masses.append((m, mid, axis, axial, normal))
    if not masses:
        raise ValueError('No tubes with known density')
    total = math.fsum(q[0] for q in masses)
    cg = [math.fsum(q[0]*q[1][i] for q in masses)/total for i in range(3)]
    tensor = [[0.0]*3 for _ in cg]
    for m, mid, axis, axial, normal in masses:
        r = [x-y for x,y in zip(mid,cg)]
        for i in range(3):
            for j in range(3):
                tensor[i][j] += ((normal + m*math.fsum(x*x for x in r))*(i==j)
                                 + (axial-normal)*axis[i]*axis[j] - m*r[i]*r[j])
    return dict(mass_t=total, centroid_m=cg, inertia_tm2=tensor, included=len(masses),
                excluded=len(parts)-len(masses), may_issue=False)


def shell(part, sides=24):
    """Closed faceted annular shell. Preserve end planes and an open bore."""
    import numpy as np
    if type(sides) is not int or not 8 <= sides <= 256:
        raise ValueError('Invalid polygon count')
    a, b = (np.asarray(part[k], dtype=float) for k in ('a', 'b'))
    r = part['diameter']/2
    inner = r-part['wall']
    length = np.linalg.norm(b-a)
    if not (0 < inner < r and length > 0 and np.isfinite([*a, *b, r, inner, length]).all()):
        raise ValueError('Bad cylinder')
    axis = (b-a)/length
    u = np.cross(axis, np.eye(3)[np.argmin(abs(axis))])
    u /= np.linalg.norm(u)
    v = np.cross(axis, u)
    angles = (np.arange(sides)*2*np.pi/sides)[:, None]
    ring = np.cos(angles)*u + np.sin(angles)*v
    vertices = np.vstack([a+r*ring, b+r*ring, b+inner*ring, a+inner*ring])
    faces = []
    for i in range(4):
        lo, hi = sides*i, sides*((i+1) % 4)
        for j in range(sides):
            k = (j+1) % sides
            faces.append((lo+j, lo+k, hi+k, hi+j))
    return vertices, faces


def export_shells(frame, path, sides=24):
    """R2010 millimetre DXF. Independent shells without end cuts or boolean union."""
    import ezdxf
    from pathlib import Path
    doc = ezdxf.new('R2010')
    doc.units = 4
    doc.appids.add('SOURCE')
    doc.layers.add('TUBE_REVIEW', color=4)
    doc.layers.add('UNRESOLVED_AXIS', color=30)
    space = doc.modelspace()
    for index, part in enumerate(frame['parts']):
        if part['diameter']:
            points, faces = shell(part, sides)
            item = space.add_mesh(dxfattribs={'layer': 'TUBE_REVIEW'})
            with item.edit_data() as mesh:
                mesh.vertices = (points*1000).tolist()
                mesh.faces = faces
        else:
            a, b = ([x*1000 for x in part[k]] for k in ('a', 'b'))
            item = space.add_line(a, b, dxfattribs={'layer': 'UNRESOLVED_AXIS'})
        item.set_xdata('SOURCE', [(1071, index+1), (1071, part['member']+1), (1000, part['group'])])
    with Path(path).open('x', encoding='utf-8') as out:
        doc.write(out)
