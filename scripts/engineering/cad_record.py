"""Accept only bounded, review-only CAD predictions. No file or command fields."""
import json
import math


def unique(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError("Repeated field")
        out[key] = value
    return out


def verified(raw, kind, *, code=None, axis=None, mm=None):
    if not isinstance(raw, str) or len(raw) > 512:
        raise ValueError("Invalid record")
    obj = json.loads(raw, object_pairs_hook=unique)
    if type(obj) is not dict:
        raise ValueError("Expected object")
    if kind == "title" and isinstance(code, str) and code:
        if obj == {"id": code, "sheet": "01/11", "rev": "R00"}:
            return obj
    if kind == "extent" and type(axis) is int and axis in (0, 1):
        if (obj == {"type": "ALIGNED", "axis": axis, "mm": mm}
                and type(obj["mm"]) is int and obj["mm"] > 0
                and type(obj["axis"]) is int):
            return obj
    if kind == "annotation" and set(obj) == {"xy", "layer", "view"}:
        xy = obj["xy"]
        if (obj["layer"] == "D_STEP" and obj["view"] in ("PLAN", "LIFT", "TURN")
                and type(xy) is list and len(xy) == 2
                and all(type(x) in (int, float) and math.isfinite(x) for x in xy)
                and 5 <= xy[0] <= 30 and 275 <= xy[1] <= 292):
            return obj
    raise ValueError("Unverified CAD proposal")
