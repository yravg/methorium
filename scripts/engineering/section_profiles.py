"""Metric SECT cards, prismatic section geometry and cone dimensions.

Require metric units in the calling deck parser. No implied local orientation.
"""
import math
from native_frame import number


def parse(line):
    key,kind = line[5:12].strip(),line[15:18].strip()
    if not line.startswith('SECT ') or not key or kind not in ('WF','WFC','BOX','CON','ANG','TUB'):
        raise ValueError('Unsupported named section')
    if line[18:48].strip():
        raise ValueError('Explicit stiffness properties need independent review')
    cols = [(49,55),(55,60),(60,66),(66,71),(71,76)]
    dims = [number(line[a:b].strip() or '0')/100 for a,b in cols]
    w,t,h,s,r = dims
    if kind == 'TUB':
        if not 0 < 2*t < w or any((h,s,r)):
            raise ValueError('Require a single outside diameter and positive wall')
        return dict(name=key,kind=kind,dimensions=[w,t])
    if min(w,t,h) <= 0:
        raise ValueError('Missing section geometry')
    if kind == 'ANG':
        if h >= min(w,t) or line[76:80].strip():
            raise ValueError('Invalid angle or unsupported root radius')
        return dict(name=key,kind=kind,dimensions=dims[:3],offsets=dims[3:])
    if kind == 'CON':
        if 2*t >= min(w,h) or min(s,r) < 0:
            raise ValueError('Invalid conical section')
        return dict(name=key,kind=kind,dimensions=dims[:3],end_walls=dims[3:])
    if (s <= 0 or r < 0 or 2*r > min(h-2*t,w-s) or 2*t >= h or s >= w or
            (kind == 'BOX' and (r or 2*s >= w or s != t))):
        raise ValueError('Invalid walls or unsupported fillet')
    return dict(name=key,kind=kind,dimensions=dims[:4],fillet=r)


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
    if section.get('kind') == 'TUB':
        diameter,wall = section['dimensions']
        return math.pi*(diameter-wall)*wall
    if section.get('kind') == 'ANG':
        height,width,wall = section['dimensions']
        return (height+width-wall)*wall
    if section.get('kind') not in ('BOX','WF','WFC'):
        raise ValueError('No prismatic area')
    w,t,h,s = section['dimensions']
    return (2*w*t + (h-2*t)*s*(2 if section['kind']=='BOX' else 1)
            + (4-math.pi)*section.get('fillet',0)**2)


def cone_ends(section, before, after):
    """Infer an orientation only when neighboring diameters admit one order."""
    if section.get('kind') != 'CON':
        raise ValueError('Expected a transition')
    a,_,b=section['dimensions']
    matches = [(u,v) for u,v in ((a,b),(b,a))
               if (before is None or math.isclose(u,before,rel_tol=1e-10))
               and (after is None or math.isclose(v,after,rel_tol=1e-10))]
    if len(matches)!=1:
        raise ValueError('Ambiguous or inconsistent taper')
    return matches[0]


def rails(section, start, end, *, reference=None, beta=0):
    """Sample longitudinal edges. Beta is in degrees about the offset axis."""
    if section.get('kind')=='ANG':
        raise ValueError('Angle orientation requires a verified heel convention')
    if not math.isfinite(beta):
        raise ValueError('Nonfinite chord angle')
    if len(start)!=3 or len(end)!=3 or not all(map(math.isfinite,(*start,*end))):
        raise ValueError('Expected two finite XYZ points')
    span = math.dist(start,end)
    if not math.isfinite(span) or span < 1e-8:
        raise ValueError('Invalid extrusion length')
    x = [(b-a)/span for a,b in zip(start,end)]
    if reference is None:
        h = math.hypot(*x[:2])
        if 0 < h < 1e-8:
            raise ValueError('Ambiguous near-vertical axis')
        y = (-x[1]/h, x[0]/h, 0.) if h else (x[2],0.,0.)
    else:
        if len(reference)!=3 or not all(map(math.isfinite,reference)):
            raise ValueError('Invalid reference joint')
        v = [a-b for a,b in zip(reference,start)]
        cross = [v[i-2]*x[i-1]-v[i-1]*x[i-2] for i in range(3)]
        norm = math.hypot(*cross)
        if not math.isfinite(norm) or norm <= 1e-9*max(1,math.hypot(*v)):
            raise ValueError('Reference too close to member axis')
        y = tuple(a/norm for a in cross)
    z = tuple(x[i-2]*y[i-1]-x[i-1]*y[i-2] for i in range(3))
    c,sn = math.cos(math.radians(beta)),math.sin(math.radians(beta))
    y,z = ([a*c+b*sn for a,b in zip(y,z)],[b*c-a*sn for a,b in zip(y,z)])
    area(section)
    w,t,d,s = section['dimensions']
    width, height = w/2, d/2
    if section['kind']=='BOX':
        corners = [(width,height),(width-s,height-t)]
    else:
        corners = [(width,height),(width,height-t)]
        r = section.get('fillet',0)
        if r:
            for j in range(7):
                a = math.pi*j/12
                corners.append((s/2+r-r*math.cos(a),height-t-r+r*math.sin(a)))
        else:
            corners.append((s/2,height-t))
    def edge(u,v):
        return tuple(tuple(a+u*b+v*c for a,b,c in zip(p,y,z)) for p in (start,end))
    return [edge(a*i,b*j) for a,b in corners for i in (-1,1) for j in (-1,1)]
