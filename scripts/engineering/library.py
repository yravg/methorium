"""Build and query a local engineering register. All live inputs and outputs stay outside Git."""
import argparse
import csv
import hashlib
import json
import os
import re
import sqlite3
from collections import defaultdict
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
FIELDS = "project,book,sheet,rownum,role,scope,number,title,revision,status".split(",")
FORMATS = {"pdf", "dwg", "dxf", "ifc", "step", "stp", "docx", "xlsx", "xlsm", "doc", "xls"}


def cell(value):
    return "" if value is None else " ".join(str(value).split())


def safe_value(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "@", "+", "-")):
        return "'" + value
    return value


def write_csv(path, columns, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(columns)
        writer.writerows([safe_value(v) for v in row] for row in rows)


def valid_number(number):
    return bool(re.fullmatch(r"[A-Z0-9.]+(?:-[A-Z0-9._]+)+-[A-Z]*\d{3,}[A-WYZ]?(?:-[A-Z0-9]+)*", number))


def file_matches(number, path):
    """None means unrelated. Empty string means the file has no explicit revision."""
    name = Path(path).stem.upper()
    match = re.search(r"(?<![A-Z0-9])" + re.escape(number.upper()) + r"(?![A-Z0-9])", name)
    if not match:
        return None
    rev = re.search(r"(?<![A-Z0-9])REV(?:ISION)?[. _:-]*([A-Z]?\d{1,3})(?![A-Z0-9])",
                    name[match.end():])
    return rev[1] if rev else ""


def book_rows(folder, key, spec):
    from openpyxl import load_workbook
    from openpyxl.utils import column_index_from_string

    path = folder / spec["file"]
    wb = load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        for layout in spec["layouts"]:
            sheet = wb[layout["sheet"]]
            cols = [column_index_from_string(x) if x != "-" else 0
                    for x in layout["columns"].split()]
            header_seen = False
            count = 0
            for i, row in enumerate(sheet.iter_rows(max_col=max(cols), values_only=True), 1):
                num, title, rev, status = [cell(row[j-1]) if j else "" for j in cols]
                if i <= 20 and "doc" in num.lower() and re.search("title|name", title, re.I):
                    header_seen = True
                num = num.upper()
                if not (valid_number(num) and title and not title.startswith("#")):
                    continue
                if not header_seen:
                    raise ValueError(f"Check number and title columns in {key} / {sheet.title}")
                count += 1
                yield (spec["project"], key, sheet.title, i, layout["role"],
                       layout["scope"], num, title, rev, status)
            if count == 0:
                raise ValueError(f"No numbered records in {key} / {sheet.title}")
    finally:
        wb.close()


def link_files(db, folder):
    by_token = defaultdict(set)
    for project, number in db.execute("SELECT DISTINCT project,number FROM docs"):
        # Index on the most specific numeric component. Verify the entire number afterwards.
        token = max(re.findall(r"\d+", number), key=len)
        by_token[project, token].add(number)
    with sqlite3.connect(f"file:{folder / 'survey.sqlite'}?mode=ro", uri=True) as survey:
        rows = survey.execute("SELECT project,root,path,ext,size FROM files WHERE side='source'")
        for project, root, path, ext, size in rows:
            if size <= 0 or ext not in FORMATS:
                continue
            for token in set(re.findall(r"\d+", Path(path).stem)):
                for num in by_token.get((project, token), ()):
                    if num not in path.upper():
                        continue
                    rev = file_matches(num, path)
                    if rev is not None:
                        db.execute("INSERT INTO links VALUES(?,?,?,?,?,?,?)",
                                   (project, num, root, path, ext, size, rev))


def build(folder):
    config = json.loads((folder / "layouts.json").read_text())
    temp = folder / "building.sqlite"
    if temp.exists():
        raise FileExistsError("Check the previous unfinished building.sqlite first")
    db = sqlite3.connect(temp)
    try:
        db.executescript("""
            CREATE TABLE books(book PRIMARY KEY, mirror, sha256);
            CREATE TABLE docs(project,book,sheet,rownum,role,scope,number,title,revision,status);
            CREATE INDEX document_id ON docs(project,number);
            CREATE TABLE links(project,number,root,path,ext,size,file_rev);
            CREATE INDEX candidate ON links(project,number);
            CREATE VIRTUAL TABLE titles USING fts5(number,title,scope,content='docs');
        """)
        for key, spec in config.items():
            digest = hashlib.sha256((folder / spec["file"]).read_bytes()).hexdigest()
            db.execute("INSERT INTO books VALUES(?,?,?)", (key, spec["mirror"], digest))
            db.executemany("INSERT INTO docs VALUES(?,?,?,?,?,?,?,?,?,?)", book_rows(folder, key, spec))
            print(key, db.execute("SELECT count(*) FROM docs WHERE book=?", (key,)).fetchone()[0], flush=True)
        db.execute("INSERT INTO titles(titles) VALUES('rebuild')")
        link_files(db, folder)
        db.commit()
        write_csv(folder / "register.csv", FIELDS + ["source", "sha256"],
                  db.execute("SELECT docs.*,mirror,sha256 FROM docs JOIN books USING(book) ORDER BY book,sheet,rownum"))
    except BaseException:
        db.close()
        temp.unlink(missing_ok=True)
        raise
    db.close()
    temp.replace(folder / "library.sqlite")


def search(folder, query, project, limit):
    words = re.findall(r"[\w]+", query)
    if not words:
        raise ValueError("Enter a title or document number")
    pattern = " AND ".join('"' + token + '"' for token in words)
    db = sqlite3.connect(f"file:{folder / 'library.sqlite'}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    for row in db.execute("""
        SELECT docs.*,mirror FROM titles JOIN docs ON docs.rowid=titles.rowid JOIN books USING(book)
        WHERE titles MATCH ? AND (? IS NULL OR project=?)
        ORDER BY role!='primary',role='history',rank LIMIT ?""", (pattern, project, project, limit)):
        print(f"{row['project']}  {row['number']}  {row['title']}  |  {row['revision']}  {row['status']}")
        print(f"  {row['mirror']}  ·  {row['sheet']} row {row['rownum']} ({row['role']})")
        for match in db.execute("""
            SELECT root,path,file_rev FROM links WHERE project=? AND number=?
            ORDER BY (file_rev=? AND file_rev!='') DESC, ext!='pdf',path LIMIT 3""",
                                (row["project"], row["number"], row["revision"])):
            print(f"  Candidate ({match['file_rev'] or 'revision unknown'}) {match['root']}/{match['path']}")
    db.close()


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--find")
    parser.add_argument("--project")
    parser.add_argument("--limit", type=int, default=8)
    args = parser.parse_args()
    folder = args.folder.resolve()
    if folder.is_relative_to(REPO) or any((p / ".git").exists() for p in [folder, *folder.parents]):
        parser.error("Use a private data directory outside Git")
    if args.find:
        search(folder, args.find, args.project, args.limit)
    else:
        build(folder)
