"""Local replay history for immutable review previews. This tool never issues deliverables."""
import argparse
import hashlib
import json
import os
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from run import digest_ok, plan_run


def validate(record):
    inputs = {k: record[k] for k in ("item", "references", "conflict")}
    expected = plan_run(**inputs)
    if json.dumps(record, sort_keys=True) != json.dumps(expected, sort_keys=True):
        raise ValueError("Preview differs from the current definition or its recorded inputs")
    return expected


def record_batch(db, lines):
    """Replay an entire snapshot atomically. Keep old inputs on version or evidence changes."""
    db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, recorded TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS previews(
            fingerprint TEXT PRIMARY KEY, snapshot TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS members(
            batch TEXT REFERENCES batches(id), preview TEXT REFERENCES previews(fingerprint),
            PRIMARY KEY(batch, preview));
    """)
    records = {}
    for line in lines:
        preview = validate(json.loads(line))
        key = preview["fingerprint"]
        if key in records:
            raise ValueError("Duplicate preview in this snapshot")
        records[key] = json.dumps(preview, sort_keys=True)
    if not records:
        raise ValueError("Empty snapshot")
    batch = hashlib.sha256("".join(sorted(records)).encode()).hexdigest()
    with db:
        db.execute("INSERT OR IGNORE INTO batches VALUES(?,?)",
                   (batch, datetime.now(timezone.utc).isoformat()))
        for key, snapshot in records.items():
            db.execute("INSERT OR IGNORE INTO previews VALUES(?,?)", (key, snapshot))
            if db.execute("SELECT snapshot FROM previews WHERE fingerprint=?", (key,)).fetchone()[0] != snapshot:
                raise ValueError("Historical preview mismatch")
            db.execute("INSERT OR IGNORE INTO members VALUES(?,?)", (batch, key))
    return batch


def metrics(db, batch):
    states, holds = Counter(), Counter()
    candidates, marked, count = 0, 0, 0
    for (snapshot,) in db.execute("""
            SELECT snapshot FROM members JOIN previews ON preview=fingerprint WHERE batch=?
        """, (batch,)):
        record = json.loads(snapshot)
        states[record["state"]] += 1
        holds.update(record["holds"])
        count += 1
        candidates += bool(record["references"])
        marked += any(type(r.get("page")) is int and r["page"] > 0
                      and r.get("revision") and r["revision"] == r.get("file_revision")
                      and digest_ok(r.get("sha256")) for r in record["references"])
    if not count:
        raise ValueError("Unknown or empty batch")
    return dict(batch=batch, rows=count, rows_with_candidates=candidates,
                rows_with_page_and_revision=marked, states=dict(states), holds=dict(holds))


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    op = parser.add_mutually_exclusive_group(required=True)
    op.add_argument("--record", type=Path)
    op.add_argument("--metrics")
    op.add_argument("--list", action="store_true")
    args = parser.parse_args()
    path = args.directory.resolve() / "review-history.sqlite"
    if path.is_symlink() or any((p / ".git").exists() for p in path.parents):
        parser.error("Keep the private history outside Git and use a regular database file")
    connection = (sqlite3.connect(path) if args.record else
                  sqlite3.connect(path.as_uri() + "?mode=ro", uri=True))
    try:
        if args.list:
            for row in connection.execute("SELECT id,recorded FROM batches ORDER BY recorded"):
                print(*row)
        else:
            key = args.metrics
            if args.record:
                with args.record.open(encoding="utf-8") as file:
                    key = record_batch(connection, file)
            print(json.dumps(metrics(connection, key), indent=2, sort_keys=True))
    finally:
        connection.close()
