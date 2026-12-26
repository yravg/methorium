"""Find register numbers printed on pages. The link is to the page, never an implied approval."""
from collections import defaultdict
import re

NUMBER = re.compile(r"(?<![A-Z0-9])(?:[A-Z\d._]+-){2,}[A-Z]*\d{3,}[A-Z]?(?:-[A-Z0-9]+)*(?![A-Z0-9])")


def references(text, known):
    normalized = re.sub(r"\s*-\s*", "-", text.upper().replace("–", "-").replace("‐", "-"))
    return set(NUMBER.findall(normalized)).intersection(known)


def title_key(text):
    return " ".join(text.upper().split())


def conflicts(rows):
    titles = defaultdict(set)
    for row in rows:
        titles[row["book"], row["number"]].add(title_key(row["title"]))
    return {key for key, values in titles.items() if len(values) > 1}
