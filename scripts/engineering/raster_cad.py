"""Extract orthogonal line centres and circular voids from calibrated planar rasters."""
import math


def calibrated(scale):
    if not math.isfinite(scale) or scale <= 0:
        raise ValueError('Need positive pixels per mm')


def grid(mask, scale, origin, minimum=5):
    import cv2
    calibrated(scale)
    if not math.isfinite(minimum) or minimum <= 0:
        raise ValueError('Invalid minimum length')
    n = max(3, int(minimum*scale) | 1)
    lines = []
    for vertical in [False, True]:
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1,n) if vertical else (n,1))
        opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        for x,y,w,h,_ in cv2.connectedComponentsWithStats(opened)[2][1:].tolist():
            if min(w,h) > scale*.65:
                continue
            x0, y0 = origin[0]+x/scale, origin[1]-y/scale
            x1, y1 = x0+w/scale, y0-h/scale
            if vertical:
                x0 = x1 = (x0+x1)/2
            else:
                y0 = y1 = (y0+y1)/2
            lines.append([[x0,y0],[x1,y1]])
    return lines


def holes(mask, scale):
    """White solid on black, with circular holes. Refuse multiple silhouettes."""
    import cv2
    calibrated(scale)
    contours, hierarchy = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_NONE)
    if hierarchy is None or sum(h[3] == -1 for h in hierarchy[0]) != 1:
        raise ValueError('Expected a single silhouette')
    result = []
    for contour, info in zip(contours,hierarchy[0]):
        if info[3] < 0:
            continue
        if info[2] != -1 or len(contour) < 12:
            raise ValueError('Ambiguous or undersampled feature')
        (x,y),(a,b),_ = cv2.fitEllipse(contour)
        radius = (a+b)/4
        if max(abs(math.hypot(u-x,v-y)-radius) for (u,v), in contour) > 1.1:
            raise ValueError('Noncircular feature')
        result.append([x/scale,(mask.shape[0]-1-y)/scale,radius/scale])
    return sorted(result)


def plate(mask, scale):
    """Fit an axis-aligned rectangular silhouette before exporting circular bores."""
    import cv2
    circles = holes(mask, scale)
    x,y,w,h = cv2.boundingRect(mask)
    if x < 1 or y < 1 or x+w >= mask.shape[1] or y+h >= mask.shape[0]:
        raise ValueError("Clipped silhouette")
    outer = cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0][0]
    if abs(cv2.contourArea(outer)-(w-1)*(h-1)) > 1:
        raise ValueError("Expected an axis aligned rectangle")
    return dict(bounds=[x/scale,(mask.shape[0]-y-h)/scale,(x+w-1)/scale,(mask.shape[0]-1-y)/scale],
                holes=circles,units='mm',may_issue=False)


def validate_plate(record):
    """Require disjoint circular interiors and positive clearance on every side."""
    x, y, u, v = record['bounds']
    if (record['units'] != 'mm' or not all(map(math.isfinite, (x, y, u, v)))
            or x >= u or y >= v):
        raise ValueError('Invalid plate extent or unit')
    previous = []
    for a, b, r in record['holes']:
        if (not all(map(math.isfinite, (a, b, r))) or r <= 0
                or min(a-x, u-a, b-y, v-b) <= r):
            raise ValueError('Invalid bore or edge intersection')
        for c, d, s in previous:
            if math.hypot(a-c, b-d) <= r+s:
                raise ValueError('Bores intersect or touch')
        previous.append((a, b, r))


def export_plate(record, output):
    validate_plate(record)
    import ezdxf
    doc = ezdxf.new("R2010")
    doc.units = 4
    x,y,u,v = record['bounds']
    space = doc.modelspace()
    space.add_lwpolyline([(x,y),(u,y),(u,v),(x,v)],close=True)
    for a,b,r in record['holes']:
        space.add_circle((a,b),r)
    doc.saveas(output)


if __name__ == '__main__':
    import argparse
    from pathlib import Path
    import cv2
    parser = argparse.ArgumentParser(description="White rectangular plate on black, with black bores")
    parser.add_argument('image')
    parser.add_argument('output',type=Path)
    parser.add_argument('--pixels-per-mm',type=float,required=True)
    opts=parser.parse_args()
    if opts.output.exists() or opts.output.suffix.lower() != '.dxf':
        parser.error('Use a new DXF output')
    source=cv2.imread(opts.image,cv2.IMREAD_GRAYSCALE)
    if source is None:
        parser.error('Unreadable image')
    export_plate(plate(cv2.threshold(source,127,255,cv2.THRESH_BINARY)[1],opts.pixels_per_mm),opts.output)
