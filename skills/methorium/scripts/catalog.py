"""Read a versioned capability register and show eligible local tickets."""
import argparse
import json
import re
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[3]
BOOK = ROOT / 'docs/engineering/capabilities.json'
DIMENSIONS = ('source uncertainty', 'coupling', 'verification', 'consequence', 'operations')


def contributions(points):
    return ', '.join(f'{k} {v:.1f}' for k, v in zip(DIMENSIONS, points))


def load():
    return json.loads(BOOK.read_text(encoding='utf-8'))


def frontier(items):
    done = {r['id'] for r in items if r['phase'] == 'Verified'}
    return [r for r in items if r['phase'] in ('Next', 'Needed') and set(r['blocked_by']) <= done]


def validate(data):
    if data.get('version') != 1 or not data.get('inventory') or not data.get('proposals'):
        raise ValueError('Expected a nonempty version 1 catalogue')
    ids = set()
    for row in data['inventory']:
        if (not re.fullmatch(r'C\d{3,}', row['id']) or row['id'] in ids
                or row['status'] not in ('Baseline', 'Branch', 'Research')
                or not all(row[k].strip() for k in ('name', 'evidence', 'limit'))
                or not re.fullmatch(r'HEAD|[0-9a-f]{7,40}', row['revision'])):
            raise ValueError('Invalid capability ' + row['id'])
        ids.add(row['id'])
    seen, done = set(), set()
    for r in data['proposals']:
        k, d = r['id'], r['difficulty']
        points = r.get('points')
        if (type(points) is not list or len(points) != len(DIMENSIONS)
                or any(type(v) not in (int, float) or not 0 <= v <= 2 or v != round(v, 1)
                       for v in points)
                or sum(round(v * 10) for v in points) / 10 != d):
            raise ValueError('Invalid difficulty contributions for ' + k)
        if (k in seen or not re.fullmatch(r'\d{2,}', k) or not set(r['blocked_by']) <= seen
                or r['phase'] not in ('Next', 'Needed', 'Blocked', 'Verified')
                or r['automation'] not in ('Auto', 'Assisted')
                or type(d) not in (int, float) or not 0 <= d <= 10 or d != round(d, 1)
                or not re.fullmatch(r'\.scratch/engineering-factory/issues/'+k+r'-[a-z0-9-]+\.md', r['path'])):
            raise ValueError('Invalid score, identity, path or dependency order for ' + k)
        if r['phase'] == 'Verified':
            if r.get('capability') not in ids or not set(r['blocked_by']) <= done:
                raise ValueError('Missing implementation evidence or prerequisite for ' + k)
            done.add(k)
        seen.add(k)


def check_files(data):
    for r in data['inventory']:
        path = r['evidence']
        if '..' in Path(path).parts or Path(path).is_absolute():
            raise ValueError('Only relative evidence paths are supported')
        if r['revision'] == 'HEAD':
            if not (ROOT/path).is_file():
                raise ValueError('Missing local evidence ' + path)
        else:
            key = r['revision'] + ':' + path
            if subprocess.run(['git','cat-file','-e',key], cwd=ROOT, capture_output=True).returncode:
                raise ValueError('Evidence unavailable in this checkout ' + key)
    expected = set()
    for r in data['proposals']:
        p = ROOT/r['path']
        expected.add(p)
        text = p.read_text(encoding='utf-8')
        fields = ['# '+r['id']+' · '+r['title'], f"{r['difficulty']:.1f}/10.0",
                  '**Blocked by** — '+(', '.join(r['blocked_by']) or 'None'),
                  '**Status** — '+r['phase'],
                  '**Contributions** — '+contributions(r['points'])+'.']
        if any(field not in text for field in fields):
            raise ValueError('Ticket differs from catalogue ' + str(p))
    actual = set((ROOT/'.scratch/engineering-factory/issues').glob('*.md'))
    if actual != expected:
        raise ValueError('Catalogue and ticket paths differ')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('action', choices=('check', 'list', 'next'))
    args = p.parse_args()
    data = load()
    validate(data)
    items = data['proposals']
    if args.action == 'check':
        check_files(data)
        print(len(data['inventory']), 'capabilities and', len(items), 'tickets checked')
        return
    if args.action == 'list':
        for r in data['inventory']:
            print(r['id'], r['status'], r['name'], '·', r['revision'], r['evidence'], '·', r['limit'])
    for t in (frontier(items) if args.action == 'next' else items):
        print(t['id'], t['phase'], t['title'], f"{t['difficulty']:.1f}/10.0", t['automation'],
              '· dependencies', ','.join(t['blocked_by']) or 'none', '·', t['path'])


if __name__ == '__main__':
    main()
