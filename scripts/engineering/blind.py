"""Independent holdout and raster checks. No renderer, IO or release authority.

A renderer must supply top-down, tightly packed RGB at the same resolution,
profile and annotation policy on both sides. Compare file bytes separately.
"""
from hashlib import sha256
from itertools import zip_longest
import re
import unicodedata


def fingerprint(parts):
    """Fingerprint an unordered multiset of canonical part byte records.

    The caller fixes units, axes, precision, topology and serialization. This
    catches exact reuse only. Similar designs still require provenance review.
    """
    keys = []
    for part in parts:
        if not isinstance(part, bytes) or not part:
            raise ValueError("Expected nonempty canonical part bytes")
        keys.append(sha256(part).digest())
    if not keys:
        raise ValueError("No geometry")
    return sha256(b"parts-v1\0" + b"".join(sorted(keys))).hexdigest()


def _valid_digest(value):
    return isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value)


def _identities(items):
    assets, families, sources = set(), set(), set()
    for row in items:
        if not isinstance(row, dict) or not isinstance(row.get("asset"), str):
            raise ValueError("Missing asset")
        name = unicodedata.normalize("NFKC", row["asset"]).strip().casefold()
        if not name or not all(_valid_digest(row.get(k)) for k in ("source", "geometry")):
            raise ValueError("Missing source or geometry identity")
        assets.add(name)
        families.add(row["geometry"])
        sources.add(row["source"])
    if not assets:
        raise ValueError("Empty partition")
    return assets, families, sources


def check_split(training, held_out):
    """Reject overlap by asset, normalized structural family or source file."""
    a, b = _identities(training), _identities(held_out)
    if any(left & right for left, right in zip(a, b)):
        raise ValueError("Holdout overlaps training data")


def _size(width, height):
    if not all(type(v) is int and v > 0 for v in (width, height)):
        raise ValueError("Invalid raster size")


def page_record(width, height, rgb):
    _size(width, height)
    if not isinstance(rgb, bytes) or len(rgb) != 3 * width * height:
        raise ValueError("Expected tightly packed RGB")
    return dict(width=width, height=height, sha256=sha256(rgb).hexdigest())


def _identity(row):
    if not isinstance(row, dict) or not _valid_digest(row.get("sha256")):
        raise ValueError("Invalid raster record")
    _size(row.get("width"), row.get("height"))
    return row["width"], row["height"], row["sha256"]


def compare(reference, prediction):
    """Compare at fixed page positions. Extra pages and omissions both fail."""
    truth = list(map(_identity, reference))
    guess = list(map(_identity, prediction))
    if not truth:
        raise ValueError("No reference pages")
    missing, extra, changed = [], [], []
    for i, (a, b) in enumerate(zip_longest(truth, guess), 1):
        if a is None:
            extra.append(i)
        elif b is None:
            missing.append(i)
        elif a != b:
            changed.append(i)
    total = max(len(truth), len(guess))
    matched = total - len(missing) - len(extra) - len(changed)
    return dict(reference=len(truth), prediction=len(guess), denominator=total,
                exact=matched, all_exact=matched == total, missing=missing,
                extra=extra, changed=changed, may_issue=False)
