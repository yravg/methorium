"""Triage embedded-file metadata before opening any payloads.

A candidate is a lead for the engineer. No row grants access, approves a model,
or authorizes automatic training. Classify the parent independently too.
"""
from collections import Counter
from pathlib import PurePosixPath
import re
import unicodedata


def _key(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum())


def plan(container, entries, asset, targets):
    if not isinstance(container, str) or not re.fullmatch("[a-f0-9]{64}", container):
        raise ValueError("Missing container identity")
    if not isinstance(asset, str) or not _key(asset) or not isinstance(targets, (list, tuple)):
        raise ValueError("Missing holdout context")
    if not targets or any(not isinstance(t, str) or not _key(t) for t in targets):
        raise ValueError("Specify all target identifiers before inspecting attachments")
    rows = list(entries)
    for row in rows:
        if (not isinstance(row, dict) or not isinstance(row.get("name"), str)
                or type(row.get("size")) is not int or row["size"] <= 0):
            raise ValueError("Invalid attachment metadata")
    freq = Counter(_key(t["name"]) for t in rows)
    result = []
    for index, row in enumerate(rows):
        name = unicodedata.normalize("NFKC", row["name"])
        key = _key(name)
        ext = PurePosixPath(name).suffix.casefold()
        review = {".zip", ".7z", ".rar", ".xlsm", ".docm"}
        native = {".dwg", ".dxf", ".nwd", ".ifc", ".stp", ".step", ".inp",
                  ".dat", ".sat", ".xlsx", ".xls", ".docx", ".runx", ".fem"}
        if (not key or any(c in name for c in ("/", "\\", ":", ".."))
                or any(unicodedata.category(c).startswith("C") for c in name)
                or ext not in native | review
                or re.search(r"(?:^|[ _.-])trn[ _.-]", name.casefold())
                or any(x in key for x in ("commentsheet", "invoice", "transmittal", "payroll"))):
            role = "excluded"
        elif any(_key(t) in key for t in targets):
            role = "reference"
        elif ext in review or _key(asset) not in key or freq[key] > 1:
            role = "review"
        else:
            role = "candidate"
        result.append(dict(container=container, index=index, size=row["size"],
                           role=role, may_train=False))
    return result
