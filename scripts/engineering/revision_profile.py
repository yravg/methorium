"""Research-only drawing profiles. A dated dependency is not release authority."""
from datetime import date


def select_source(records, number, cutoff, citation=None):
    """Resolve a reviewed register, never substituting a later revision for a citation."""
    limit = date.fromisoformat(cutoff)
    items = []
    for r in records:
        if r["number"] != number or r["withdrawn"]:
            continue
        if citation is not None and r["revision"] != citation:
            continue
        if date.fromisoformat(r["date"]) <= limit:
            items.append(r)
    if not items:
        raise ValueError("Missing eligible revision")
    if citation is None:
        latest = max(date.fromisoformat(r["date"]) for r in items)
        items = [r for r in items if date.fromisoformat(r["date"]) == latest]
    keys = {(r["revision"], r["digest"]) for r in items}
    if len(keys) != 1 or not items[0]["digest"] or not items[0]["revision"]:
        raise ValueError("Ambiguous or unidentified revision")
    return items[0]


def review_profile(title, proposed, *, paper=None):
    """Check the proposal against the two supported study templates."""
    text = ' '.join(title.upper().split())
    allowed = {
        'JACKET REMOVAL, WET TOW AND INSTALLATION SEQUENCE': ('REUSE', 8),
        'JACKET LIFTING AND UPENDING SEQUENCE': ('DIRECT', 11),
    }
    if text not in allowed:
        raise ValueError("Unrecognised drawing family")
    family, pages = allowed[text]
    if type(proposed) is not dict or type(proposed.get("pages")) is not int or (
            proposed != dict(family=family, pages=pages)):
        raise ValueError("Conflicting drawing profile")
    if paper is not None and tuple(paper) != (1191, 842):
        raise ValueError("Unexpected paper bounds")
    return family, pages
