"""A preview of an engineering review run. No automatic design, approval or publication."""
import argparse
import hashlib
import json
import re
from pathlib import Path

VERSION = "engineering-review/1"
BRANCHES = ("native_drawing", "calculation", "specification", "materials", "procedure")


def digest_ok(value):
    return isinstance(value, str) and bool(re.fullmatch("[0-9a-f]{64}", value))


def plan_run(item, references, conflict):
    """Evaluate evidence completeness separately from proposed work. No worker executes here."""
    if not isinstance(conflict, bool) or not isinstance(references, list):
        raise ValueError("Provide an explicit conflict flag and a list of references")
    inputs = dict(blueprint=VERSION, item=item, references=references, conflict=conflict)
    frozen = json.dumps(inputs, sort_keys=True, allow_nan=False, separators=(",", ":"))
    holds = []
    required = ("project", "sheet", "number", "title", "register_rev")
    if (any(not isinstance(item.get(k), str) or not item[k].strip() for k in required)
            or not digest_ok(item.get("source_sha256"))
            or type(item.get("row")) is not int or item["row"] < 1):
        holds.append("missing_register_identity")
    if conflict:
        holds.append("conflicting_titles")
    if not references:
        holds.append("missing_precedent")
    for ref in references:
        if not ref.get("number") or not digest_ok(ref.get("sha256")):
            holds.append("missing_source")
        if not ref.get("revision") or ref["revision"] != ref.get("file_revision"):
            holds.append("revision_unresolved")
        if type(ref.get("page")) is not int or ref["page"] < 1:
            holds.append("missing_page")
        if ref.get("checked") is not True:
            holds.append("verify_evidence")
    return {
        **json.loads(frozen),
        "fingerprint": hashlib.sha256(frozen.encode()).hexdigest(),
        "state": "held" if holds else "ready_for_engineer_review",
        "holds": sorted(set(holds)),
        "proposed_checks": [] if conflict else list(BRANCHES),
        "proposal_applied": False,
        "may_issue": False,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("request", type=Path)
    args = parser.parse_args()
    print(json.dumps(plan_run(**json.loads(args.request.read_text())), indent=2))
