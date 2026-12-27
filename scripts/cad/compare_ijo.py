"""Offline, fictional jacket experiment only. See docs/product/ijo-results.md."""
import argparse
import json
import math
import subprocess
from pathlib import Path
from time import perf_counter

from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPControl import STEPControl_Reader
from OCP.TopAbs import TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer

import solid


def run(*args, reject=False):
    proc = subprocess.run(args, capture_output=True, text=True, timeout=60)
    if reject:
        if proc.returncode <= 0 or not proc.stderr.strip():
            raise RuntimeError(f"Expected a diagnostic for {args}")
        return proc.stderr.strip()
    proc.check_returncode()
    return proc.stdout


def check(condition, reason):
    if not condition:
        raise ValueError(reason)


def props(shape):
    check(BRepCheck_Analyzer(shape).IsValid(), 'Invalid OCCT shape')
    g = GProp_GProps()
    BRepGProp.VolumeProperties_s(shape, g)
    check(g.Mass() > 0, 'Nonpositive volume')
    return g.Mass(), g.CentreOfMass().Coord()


def read_step(path):
    reader = STEPControl_Reader()
    check(reader.ReadFile(str(path)) == IFSelect_RetDone, str(path))
    check(reader.TransferRoots() > 0, 'No transferred roots')
    it = TopExp_Explorer(reader.OneShape(), TopAbs_SOLID)
    results = []
    while it.More():
        results.append(props(it.Current()))
        it.Next()
    return results


def vector(p):
    return ','.join(str(v * 1000) for v in (p['x'], -p['z'], p['y']))


def make(ijo, root, cad):
    for member in cad['members']:
        name = member['id']
        path = vector(member['a']) + ';' + vector(member['b'])
        radius = member['diameter'] * 500
        inner = radius - member['wall'] * 1000
        run(ijo, 'pipe', '--path=' + path, '--radius', str(radius), '--inner', str(inner),
            '--name', name, '--out', root / (name + '.json'))
    r = cad['recipe']
    x, z = r['baseBay']
    side = r['mudmat']
    run(ijo, 'box', '--size', f"{side*1000},{side*1000},{r['matThickness']*1000}",
        '--out', root / 'blank.json')
    for i, (a, b) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)], 1):
        name = f'plate-{i}'
        run(ijo, 'translate', '--in', root / 'blank.json',
            f'--by={(a*x-side)*500},{(-b*z-side)*500},0', '--name', name,
            '--out', root / (name + '.json'))


def compare_case(root, recipe, rust, ijo):
    root.mkdir()
    src = root / 'input.json'
    src.write_text(json.dumps(recipe))
    start = perf_counter()
    cad = json.loads(run(rust, 'cad', src))
    times = {'rustManifest': perf_counter() - start}
    (root / 'manifest.json').write_text(json.dumps(cad, indent=2))
    start = perf_counter()
    reference = {n: props(s) for n, kind, s in solid.parts(cad) if kind in ('member', 'plate')}
    times['occtBuildAndMeasure'] = perf_counter() - start
    check(len(reference) == 48, 'Unexpected sample size')
    start = perf_counter()
    make(ijo, root, cad)
    times['ijoBuildCLI'] = perf_counter() - start
    rows = []
    start = perf_counter()
    for name, (v, c) in reference.items():
        model = root / (name + '.json')
        record = json.loads(model.read_text())
        check(record['kind'] == 'solid' and record['name'] == name, name)
        m = json.loads(run(ijo, 'measure', '--in', model, '--json'))
        step = model.with_suffix('.step')
        run(ijo, 'export', '--in', model, '--out', step)
        shapes = read_step(step)
        check(len(shapes) == 1, f'{name} STEP count')
        sv, sc = shapes[0]
        rows.append(dict(id=name, occtMM3=v, ijoMM3=m['volume'], centroidMM=m['centroid'],
                         exactFlag=m['exact'], stepMM3=sv, stepName=f"PRODUCT('{name}'," in step.read_text(),
                         relativeVolumeError=abs(m['volume']/v - 1), centroidErrorMM=math.dist(c, m['centroid']),
                         stepVolumeError=abs(sv/v - 1), stepCentroidErrorMM=math.dist(c, sc)))
    times['ijoMeasureExportAndOCCTReopen'] = perf_counter() - start
    volume = sum(row['ijoMM3'] for row in rows)
    centre = [sum(row['ijoMM3'] * row['centroidMM'][i] for row in rows)/volume for i in range(3)]
    maxima = {k: max(r[k] for r in rows) for k in
              ('relativeVolumeError', 'centroidErrorMM', 'stepVolumeError', 'stepCentroidErrorMM')}
    result = dict(rustM3=cad['volume'], rustT=cad['mass'], rustCogM=cad['cog'],
                  occtM3=sum(r['occtMM3'] for r in rows)/1e9, ijoM3=volume/1e9,
                  ijoDerivedT=volume/1e9*recipe['density'], ijoCentreMM=centre,
                  solids=len(rows), stepNames=sum(r['stepName'] for r in rows),
                  exactFlags=sum(r['exactFlag'] for r in rows), maxima=maxima, seconds=times)
    (root / 'parts.json').write_text(json.dumps(rows, indent=2))
    check(all(v <= (1e-4 if k.endswith('MM') else 1e-8) for k, v in maxima.items()), str(maxima))
    check(abs(volume/1e9/cad['volume'] - 1) <= 1e-8 and
          math.dist(centre, list(map(float, vector(cad['cog']).split(',')))) <= 1e-4 and
          abs(result['ijoDerivedT']/cad['mass'] - 1) <= 1e-8, 'Gross mismatch')
    return result


def check_browser(directory, rows):
    errors = []
    for row in rows:
        path = directory / (row['id'] + '.step')
        (v, c), = read_step(path)
        errors.append((abs(v/row['occtMM3'] - 1), math.dist(c, row['centroidMM'])))
    volume, centre = [max(values) for values in zip(*errors)]
    check(len(errors) == 48 and volume <= 1e-8 and centre <= 1e-4, 'Browser STEP mismatch')
    return dict(reopened=len(errors), maxVolumeError=volume, maxCentroidErrorMM=centre)


def check_bore(out, ijo):
    # Separate analytic fixture. Does not modify the sample mudmats.
    run(ijo, 'box', '--size', '6000,6000,55', '--out', out / 'plate.json')
    run(ijo, 'cylinder', '--radius', '800', '--height', '100', '--origin', '3000,3000,-20',
        '--out', out / 'tool.json')
    run(ijo, 'boolean', '--op', 'subtract', '--in', out / 'plate.json',
        '--with', out / 'tool.json', '--out', out / 'bore.step')
    (v, c), = read_step(out / 'bore.step')
    expected = (6000**2 - math.pi * 800**2) * 55
    check(abs(v/expected - 1) <= 1e-8 and math.dist(c, (3000, 3000, 27.5)) <= 1e-4,
          'Bored plate mismatch')
    return dict(expectedMM3=expected, stepMM3=v)


def main(out, ijo, rust, browser):
    out.mkdir(parents=True)
    recipe = json.loads(Path('samples/jacket-lift.cad.json').read_text())
    bad = out / 'invalid.json'
    bad.write_text(json.dumps(dict(recipe, legWall=.85)))
    report = {'invalidWall': run(rust, 'cad', bad, reject=True),
              'invalidBore': run(ijo, 'pipe', '--path=0,0,0;0,0,44000', '--radius=800',
                                 '--inner=800', reject=True)}
    for key, design in [('baseline', recipe), ('wall65', dict(recipe, legWall=.065))]:
        report[key] = compare_case(out / key, design, rust, ijo)
    base = out / 'baseline'
    cad = json.loads((base / 'manifest.json').read_text())
    solid.export(cad, out / 'occt')
    report['plateBore'] = check_bore(out, ijo)
    if browser:
        report['browserSteps'] = check_browser(browser, json.loads((base / 'parts.json').read_text()))
    source = out / 'occt/assembly.step'
    target = out / 'roundtrip.step'
    count = len(read_step(source))
    check(count == 59, 'Bad source assembly')
    run(ijo, 'export', '--in', source, '--out', target)
    bodies = read_step(target)
    report['assembly'] = dict(input=count, output=len(bodies),
                              outputM3=sum(v for v, _ in bodies)/1e9,
                              disposition='reject' if len(bodies) != count else 'needs identity review')
    report['legInfo'] = json.loads(run(ijo, 'info', '--in', base / 'leg-1.json', '--json'))
    summary = json.dumps(report, indent=2, allow_nan=False)
    (out / 'report.json').write_text(summary)
    print(summary)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--ijo', required=True, type=Path)
    parser.add_argument('--browser', type=Path, help='Optional browser-generated baseline STEP directory')
    parser.add_argument('--rust', type=Path, default=Path('engine-rs/target/release/methorium'))
    args = parser.parse_args()
    main(args.out, args.ijo.resolve(), args.rust.resolve(), args.browser)
