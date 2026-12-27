"""Metric SECT cards, rectangular plates with sharp corners and cone dimensions.

Require metric units in the calling deck parser. No implied local orientation.
"""
from native_frame import number


def parse(line):
    key,kind = line[5:12].strip(),line[15:18].strip()
    if not line.startswith('SECT ') or not key or kind not in ('WF','WFC','BOX','CON'):
        raise ValueError('Unsupported named section')
    if line[18:48].strip():
        raise ValueError('Explicit stiffness properties need independent review')
    cols = [(49,55),(55,60),(60,66),(66,71),(71,76)]
    dims = [number(line[a:b].strip() or '0')/100 for a,b in cols]
    w,t,h,s,r = dims
    if min(w,t,h) <= 0:
        raise ValueError('Missing section geometry')
    if kind == 'CON':
        if 2*t >= min(w,h) or min(s,r) < 0:
            raise ValueError('Invalid conical section')
        return dict(name=key,kind=kind,dimensions=dims[:3],end_walls=dims[3:])
    if (s <= 0 or r or 2*t >= h or s >= w or
            (kind == 'BOX' and (2*s >= w or s != t))):
        raise ValueError('Invalid walls or unsupported fillet')
    return dict(name=key,kind=kind,dimensions=dims[:4])


def profiles(lines):
    result = {}
    for line in lines:
        if not line.startswith('SECT ') or not line[5:12].strip():
            continue
        name=line[5:12].strip()
        if name in result:
            raise ValueError('Duplicate section')
        try:
            result[name]=parse(line)
        except ValueError as exc:
            result[name]=dict(name=name,unresolved=str(exc))
    return result


def area(section):
    if section.get('kind') not in ('BOX','WF','WFC'):
        raise ValueError('No prismatic area')
    w,t,h,s = section['dimensions']
    return 2*w*t + (h-2*t)*s*(2 if section['kind']=='BOX' else 1)


def rails(section, start, end):
    """Longitudinal edges for default local axes with no beta or reference joint."""
    import math
    if len(start)!=3 or len(end)!=3 or not all(map(math.isfinite,(*start,*end))):
        raise ValueError('Expected two finite XYZ points')
    span = math.dist(start,end)
    if not math.isfinite(span) or span < 1e-8:
        raise ValueError('Invalid extrusion length')
    x = [(b-a)/span for a,b in zip(start,end)]
    h = math.hypot(*x[:2])
    if 0 < h < 1e-8:
        raise ValueError('Ambiguous near-vertical axis')
    y = (-x[1]/h, x[0]/h, 0.) if h else (x[2],0.,0.)
    z = tuple(x[i-2]*y[i-1]-x[i-1]*y[i-2] for i in range(3))
    area(section)
    w,t,d,s = section['dimensions']
    width, height = w/2, d/2
    if section['kind']=='BOX':
        corners = [(width,height),(width-s,height-t)]
    else:
        corners = [(width,height),(width,height-t),(s/2,height-t)]
    def edge(u,v):
        return tuple(tuple(a+u*b+v*c for a,b,c in zip(p,y,z)) for p in (start,end))
    return [edge(a*i,b*j) for a,b in corners for i in (-1,1) for j in (-1,1)]
