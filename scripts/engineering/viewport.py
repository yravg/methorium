"""Top-view paper-space verification in millimetres. No inferred approval."""
import math


def inspect_window(*, paper, window, model_center, view_height, anchors, title,
                   twist_deg=0, target=(0, 0)):
    """Apply DXF top-view twist to target-relative XY before subtracting the DCS centre."""
    def valid(values, size):
        if len(values) != size or not all(type(x) in (int, float) and math.isfinite(x) for x in values):
            raise ValueError("Expected finite coordinates")

    valid(paper, 2)
    valid(window, 4)
    valid(title, 4)
    valid(model_center, 2)
    valid([view_height, twist_deg], 2)
    valid(target, 2)
    angle = math.radians(twist_deg % 360)
    c, s = math.cos(angle), math.sin(angle)
    if twist_deg % 90 == 0:
        c, s = round(c), round(s)
    x, y, w, h = window
    u, v, tw, th = title
    if min(w, h, tw, th, view_height) <= 0:
        raise ValueError("Expected positive dimensions")
    for a, b, width, height in (window, title):
        if min(a, b) < 0 or a + width > paper[0] or b + height > paper[1]:
            raise ValueError("Outside paper")
    if x < u + tw and u < x + w and y < v + th and v < y + h:
        raise ValueError("Viewport overlaps title")
    scale = h / view_height
    if not math.isfinite(scale) or scale <= 0 or not 1 <= len(anchors) <= 10000:
        raise ValueError("Invalid scale or missing anchors")
    points = []
    for point in anchors:
        valid(point, 2)
        dx, dy = point[0]-target[0], point[1]-target[1]
        px = x + w/2 + (c*dx - s*dy - model_center[0])*scale
        py = y + h/2 + (s*dx + c*dy - model_center[1])*scale
        if not (x <= px <= x + w and y <= py <= y + h):
            raise ValueError("Clipped anchor")
        points.append([px, py])
    return dict(scale=scale, paper_points=points, may_issue=False)
