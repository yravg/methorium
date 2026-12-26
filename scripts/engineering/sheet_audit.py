"""Supplementary plot checks. Never infer sheet identity from image similarity."""


def manifest(expected, actual):
    """Return a blocking result for empty, duplicated, missing or reordered IDs."""
    a, b = tuple(expected), tuple(actual)
    for ids in (a, b):
        if not ids or any(not isinstance(x, str) or not x.strip() for x in ids):
            raise ValueError('Missing sheet identity')
    return dict(complete=a == b and len(set(a)) == len(a),
                missing=sorted(set(a) - set(b)), extra=sorted(set(b) - set(a)),
                may_issue=False)


def content(a, b, mask):
    """Exact RGB intersection over foreground union inside a supplied body mask."""
    import numpy as np
    if (a.shape != b.shape or a.ndim != 3 or a.shape[-1] != 3 or
            a.dtype != np.uint8 or b.dtype != np.uint8 or
            mask.dtype != np.bool_ or mask.shape != a.shape[:2]):
        raise ValueError('Expected equal RGB8 frames and a Boolean region')
    union = ((a.min(axis=2) < 210) | (b.min(axis=2) < 210)) & mask
    size = int(union.sum())
    equal = int((union & (a == b).all(axis=2)).sum())
    return dict(foreground=size, matched=equal, ratio=equal / size if size else None,
                exact=bool(size and np.array_equal(a, b)), may_issue=False)
