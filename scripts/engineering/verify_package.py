"""Replay a review record and compare the listed local files. Never issue documents."""
import argparse
from contextlib import closing
import hashlib
import json
from pathlib import Path
import sqlite3

from history import metrics, record_batch
from run import digest_ok


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify(root, manifest):
    """Check internal consistency against a trusted record, without following symlinks."""
    if manifest.get("format") != "engineering-package/1" or manifest.get("may_issue") is not False:
        raise ValueError("Expected a review-only package")
    reviews = manifest.get("reviews")
    if not isinstance(reviews, list) or not reviews:
        raise ValueError("No reviews to replay")
    with closing(sqlite3.connect(":memory:")) as db:
        batch = record_batch(db, map(json.dumps, reviews))
        expected = metrics(db, batch)
    if json.dumps(expected, sort_keys=True) != json.dumps(manifest.get("metrics"), sort_keys=True):
        raise ValueError("Review metrics do not match the snapshot")
    files = manifest.get("files")
    if not isinstance(files, list) or not files:
        raise ValueError("No files listed")
    seen = set()
    for row in files:
        name = row["path"]
        if (not isinstance(name, str) or "\\" in name or ":" in name
                or any(part in ("", ".", "..") for part in name.split("/"))
                or name.casefold() in seen):
            raise ValueError("Ambiguous, unsafe or duplicate file path")
        seen.add(name.casefold())
        path = root
        for part in name.split("/"):
            path = path / part
            if path.is_symlink():
                raise ValueError("A listed path contains a symlink")
        size = row.get("bytes")
        if (type(size) is not int or size <= 0 or not path.is_file()
                or path.stat().st_size != size or not digest_ok(row.get("sha256"))
                or sha256(path) != row["sha256"]):
            raise ValueError(f"Missing or changed file at entry {len(seen)}")
    return dict(batch=batch, reviews=expected["rows"], verified_files=len(seen), may_issue=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    record = args.manifest.resolve(strict=True)
    print(json.dumps(verify(record.parent, json.loads(record.read_text(encoding="utf-8"))), indent=2))
