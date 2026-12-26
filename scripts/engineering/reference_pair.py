"""Check identity before comparing a PDF and an attached native drawing.

This only filters candidates. A match cannot establish approval, revision
priority, or equivalent content between files with the same name.
"""
import re
from pathlib import PurePosixPath

_ARCHIVE = re.compile(r'(?<![a-z0-9])(old|superseded|obsolete|void)(?![a-z0-9])', re.I)
_DRAWING = re.compile(r'([A-Z0-9]+(?:-[A-Z0-9]+)*-DWG-[0-9]+)[ _]+REV[ .]+([A-Z0-9]+)', re.I)


def identity(path, suffix):
    item = PurePosixPath(path.replace('\\', '/'))
    if item.suffix.lower() != suffix or _ARCHIVE.search(str(item)):
        raise ValueError('Wrong type or archived reference')
    match = _DRAWING.fullmatch(item.stem)
    if not match:
        raise ValueError('Unrecognised drawing or revision')
    return tuple(value.upper() for value in match.groups())


def pair(pdf, attachments):
    expected = identity(pdf, '.pdf')
    drawings = [name for name in attachments if name.lower().endswith('.dwg')]
    if len(drawings) != 1 or identity(drawings[0], '.dwg') != expected:
        raise ValueError('Missing, ambiguous or mismatched native drawing')
    return {'drawing': drawings[0], 'may_issue': False}
