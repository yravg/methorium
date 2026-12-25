"""Independent acceptance checks on retained real CCX jobs, not golden stresses."""
import json
import math
import sys
from collections import Counter
from pathlib import Path


def verify_case(root, case, fields, n, recipe):
    axial = case['id'] == 'axial'
    assert len(fields['misesMPa']) == len(fields['displacementMm']) == n
    assert 0 < max(fields['misesMPa']) <= case['maxMisesMPa'] + .001
    movement = max(math.hypot(*v) for v in fields['displacementMm'])
    assert 0 < movement <= case['maxDisplacementMm'] + .001
    assert math.dist(case['appliedN'], [-v for v in case['reactionN']]) < 10
    assert math.dist(case['appliedNm'], [-v for v in case['reactionNm']]) < 10
    assert abs(math.hypot(*case['appliedN']) - (1e6 if axial else 0)) < .001
    assert math.dist(case['appliedNm'], [0, 1e5 if not axial else 0, 0]) < .001
    for key in ['reactionN', 'reactionNm']:
        ends = [e[key] for e in case['endReactions']]
        assert len(ends) == 2 and math.dist(case[key], list(map(sum, zip(*ends)))) < .001
    assert case['strainEnergyJ'] > 0
    assert math.isclose(case['strainEnergyJ'], case['externalWorkJ'], rel_tol=1e-5)
    D = recipe['braceDiameter']
    d = D - 2*recipe['braceWall']
    area = math.pi / 4 * (D**2 - d**2)
    section = math.pi / 32 * (D**4 - d**4) / D
    assert math.isclose(case['nominalMPa'], 1/area if axial else .1/section)
    assert len(case['path']) == 3 and case['scf'] == case['path'][0]['scf'] > 0
    for p, ratio in zip(case['path'], [.4, 1, 2]):
        assert math.isclose(p['distanceMm'], 1000 * recipe['legWall'] * ratio)
        assert math.isclose(p['scf'], p['misesMPa']/case['nominalMPa'])

    # Re-read the solver's actual deck and .dat. Recompute boundary work with
    # rounded CLOAD cards and J2 via deviatoric stress instead of principal differences.
    deck = (root / (case['id']+'.inp')).read_text()
    cards = deck.split('*CLOAD\n')[1].split('*')[0].strip().splitlines()
    assert len(cards) >= 48
    raw = (root / (case['id']+'.dat')).read_text()
    disp = {}
    for line in raw.split('displacements (')[1].split(' forces (')[0].splitlines()[1:]:
        if line.strip():
            i, *u = line.split()
            disp[int(i)] = list(map(float, u))
    work = 0
    for line in cards:
        i, k, force = line.split(',')
        work += float(force) * disp[int(i)][int(k)-1] / 2
    assert math.isclose(work, case['externalWorkJ'], rel_tol=1e-8)
    peak = 0
    for line in raw.split('stresses (')[1].split(' total internal')[0].splitlines()[1:]:
        if not line.strip():
            continue
        x, y, z, a, b, c = map(float, line.split()[2:])
        mean = (x+y+z)/3
        dev = (x-mean)**2 + (y-mean)**2 + (z-mean)**2 + 2*(a*a+b*b+c*c)
        peak = max(peak, math.sqrt(1.5*dev)/1e6)
    assert math.isclose(case['maxMisesMPa'], peak)


def verify(root):
    data = json.loads((root / 'result.json').read_text())
    recipe = json.loads((root / 'recipe.json').read_text())
    assert data['recipe'] == recipe and data['fictional'] and data['id'] == recipe['id']
    assert data['mesh']['minScaledCornerJacobian'] > 0
    surf = json.loads((root / data['surface']).read_text())
    n = len(surf['vertices'])
    assert 0 < n <= data['mesh']['nodes']
    assert len(surf['regions']) == len(surf['triangles'])
    assert set(surf['regions']) == {'brace', 'chord', 'weld'}
    edges = Counter()
    for a, b, c in surf['triangles']:
        assert 0 <= min(a, b, c) and max(a, b, c) < n and len({a, b, c}) == 3
        edges.update([(a, b), (b, c), (c, a)])
    assert all(count == edges[b, a] == 1 for (a, b), count in edges.items())
    assert [c['id'] for c in data['cases']] == ['axial', 'bending']
    for case in data['cases']:
        verify_case(root, case, surf['fields'][case['id']], n, recipe)
    print(root, 'passed:', data['mesh'])
    return data


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('pass one or more completed run directories')
    jobs = [verify(Path(p)) for p in sys.argv[1:]]
    for a, b in zip(jobs, jobs[1:]):
        assert a['recipe'] == b['recipe'] and a['mesh']['elements'] < b['mesh']['elements']
        keys = ['maxMisesMPa', 'scf', 'maxDisplacementMm', 'strainEnergyJ']
        for f, g in zip(a['cases'], b['cases']):
            print(a['level'], 'to', b['level'], f['id'], 'change %:',
                  {k: round(100*(g[k]/f[k]-1), 2) for k in keys})
