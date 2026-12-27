"""Export a fictional Methorium Cad JSON to STEP, BREP, GLB and an ID manifest."""
import argparse
import json
import math
from pathlib import Path
import re
import tempfile
import subprocess

from OCP.BRep import BRep_Builder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder
from OCP.BRepTools import BRepTools
from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt, gp_Vec
from OCP.IFSelect import IFSelect_RetDone
from OCP.Message import Message_ProgressRange
from OCP.Quantity import Quantity_Color, Quantity_TOC_sRGB
from OCP.RWGltf import RWGltf_CafWriter
from OCP.RWMesh import RWMesh_CoordinateSystem_Yup, RWMesh_CoordinateSystem_Zup
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.TCollection import TCollection_AsciiString, TCollection_ExtendedString
from OCP.TColStd import TColStd_IndexedDataMapOfStringString
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS_Compound
from OCP.XCAFDoc import XCAFDoc_ColorGen, XCAFDoc_DocumentTool


# XCAF keeps the same labels and colours across STEP products and GLB nodes.
COLOURS = {'member': (0.11, .45, .46), 'plate': (.24, .32, .36), 'sling': (.94, .61, .13),
           'spreader': (.82, .35, .12), 'boom': (.87, .58, .17), 'barge': (.26, .36, .45)}


def number(value, positive=False):
    if type(value) not in (int, float) or not math.isfinite(value) or (positive and value <= 0):
        raise ValueError(f'invalid dimension: {value!r}')
    return value


def xyz(point):
    return tuple(number(point[k]) for k in 'xyz')


def mm(x, y, z):
    # Rotate about +X, keeping the right-handed frame; CAD convention is Z up.
    return gp_Pnt(x*1000, -z*1000, y*1000)


def rod(a, b, diameter, wall=None):
    origin = mm(*a)
    vector = gp_Vec(origin, mm(*b))
    length = vector.Magnitude()
    radius = number(diameter, positive=True) * 500
    if length < 1e-5:
        raise ValueError('zero-length member')
    axis = gp_Ax2(origin, gp_Dir(vector))
    outer = BRepPrimAPI_MakeCylinder(axis, radius, length).Shape()
    if wall is None:
        return outer
    inner = radius - number(wall, positive=True)*1000
    if inner <= 0:
        raise ValueError('wall must be less than half the diameter')
    bore = BRepPrimAPI_MakeCylinder(axis, inner, length).Shape()
    cut = BRepAlgoAPI_Cut(outer, bore)
    if not cut.IsDone():
        raise ValueError('tube bore failed')
    solids = TopExp_Explorer(cut.Shape(), TopAbs_SOLID)
    if not solids.More():
        raise ValueError('empty tube')
    tube = solids.Current()
    solids.Next()
    if solids.More():
        raise ValueError('disconnected tube')
    return tube


def parts(cad):
    r = cad['recipe']
    if cad['fictional'] is not True or r['fictional'] is not True or r['id'] != cad['id']:
        raise ValueError('expected matching fictional Cad and recipe')
    if not cad['members'] or len(cad['liftPoints']) != 4:
        raise ValueError('expected jacket members and four lift points')
    for m in cad['members']:
        yield m['id'], 'member', rod(xyz(m['a']), xyz(m['b']), m['diameter'], number(m['wall'], True))

    bx, bz = [number(d, True) for d in r['baseBay']]
    length = number(r['slingLength'], True)
    plates = cad.get('plates')
    if cad.get('cadOnly') or plates is not None:
        if not cad.get('cadOnly') or not isinstance(plates, list) or len(plates) != 4:
            raise ValueError('expected four Rust variant plates')
    lifts = [xyz(p) for p in cad['liftPoints']]
    x, y, z = lifts[0]
    if length <= math.hypot(x, z):
        raise ValueError('sling cannot reach a common hook above the jacket')
    hook = (0, y + math.sqrt(length**2 - x**2 - z**2), 0)
    # An illustrative spreader frame intersects the four straight slings halfway up.
    frame = [tuple((a+b)/2 for a, b in zip(p, hook)) for p in lifts]
    for i, (sx, sz) in enumerate([(-1,-1), (1,-1), (1,1), (-1,1)]):
        if not math.isclose(math.dist(lifts[i], hook), length):
            raise ValueError('lift points inconsistent with equal sling lengths')
        if plates is None:
            side, thick = number(r['mudmat'], True), number(r['matThickness'], True)
        else:
            mat = plates[i]
            side, thick = number(mat['side'], True), number(mat['thickness'], True)
            if mat['id'] != f'plate-{i+1}' or xyz(mat['center']) != (sx*bx/2, thick/2, sz*bz/2):
                raise ValueError('unexpected plate identity or placement')
        corner = mm((sx*bx-side)/2, 0, (sz*bz+side)/2)
        plate = BRepPrimAPI_MakeBox(corner, side*1000, side*1000, thick*1000).Shape()
        yield f'plate-{i+1}', 'plate', plate
        yield f'sling-{i+1}', 'sling', rod(lifts[i], hook, .12)
        yield f'spreader-{i+1}', 'spreader', rod(frame[i], frame[(i+1)%4], .36)

    # Context only: not vessel design geometry or an evaluated Procedure pose.
    tip = (0, hook[1]+8, 0)
    yield 'hoist', 'sling', rod(hook, tip, .15)
    yield 'boom', 'boom', rod((0, 15, -40), tip, 1.6)
    yield 'barge', 'barge', BRepPrimAPI_MakeBox(mm(-45, -8, 14), 90000, 28000, 8000).Shape()


def write_files(cad, directory, jacket_only=False):
    doc = TDocStd_Document(TCollection_ExtendedString('BinXCAF'))
    shapes = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    colours = XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
    builder, compound = BRep_Builder(), TopoDS_Compound()
    builder.MakeCompound(compound)
    ids = set()
    index = []
    for name, kind, shape in parts(cad):
        if jacket_only and kind not in ('plate','member'):
            continue
        if not re.fullmatch(r'[a-zA-Z0-9_.:-]+', name) or name in ids:
            raise ValueError(f'invalid or duplicate part id: {name}')
        if shape.ShapeType() != TopAbs_SOLID or not BRepCheck_Analyzer(shape).IsValid():
            raise ValueError(f'invalid OCCT solid: {name}')
        ids.add(name)
        index.append(dict(id=name, kind=kind, brepIndex=len(index)))
        builder.Add(compound, shape)
        label = shapes.AddShape(shape, False)
        TDataStd_Name.Set_s(label, TCollection_ExtendedString(name))
        colours.SetColor(label, Quantity_Color(*COLOURS[kind], Quantity_TOC_sRGB), XCAFDoc_ColorGen)

    if not BRepTools.Write_s(compound, str(directory / 'assembly.brep')):
        raise OSError('BREP write failed')
    step = STEPCAFControl_Writer()
    if not step.Transfer(doc) or step.Write(str(directory / 'assembly.step')) != IFSelect_RetDone:
        raise OSError('STEP write failed')
    if not BRepMesh_IncrementalMesh(compound, 2.0, False, .2).IsDone():
        raise OSError('tessellation failed')
    glb = RWGltf_CafWriter(TCollection_AsciiString(str(directory / 'assembly.glb')), True)
    converter = glb.ChangeCoordinateSystemConverter()
    converter.SetInputLengthUnit(.001)
    converter.SetOutputLengthUnit(1.)
    converter.SetInputCoordinateSystem(RWMesh_CoordinateSystem_Zup)
    converter.SetOutputCoordinateSystem(RWMesh_CoordinateSystem_Yup)
    if not glb.Perform(doc, TColStd_IndexedDataMapOfStringString(), Message_ProgressRange()):
        raise OSError('GLB write failed')
    manifest = dict(fictional=True, id=cad['id'], recipe=cad['recipe'], parts=index,
                    stepBrep='mm: X east, Y north, Z up', glb='m: X east, Y up, Z south',
                    note='Untrimmed jacket. Rigging and equipment are illustrative, not for construction.')
    if jacket_only:
        manifest.update(note="Untrimmed jacket steel only. Gross geometry for screening.")
    if cad.get('cadOnly'):
        manifest.update(cadOnly=True, plates=cad['plates'], members=cad['members'],
                        mass=cad['mass'], cog=cad['cog'])
        if 'variant' in cad:
            manifest['variant'] = cad['variant']
    (directory / 'manifest.json').write_text(json.dumps(manifest, indent=2, allow_nan=False)+'\n')


def export(cad, out, jacket_only=False):
    if out.exists():
        raise FileExistsError(f'choose a new output directory: {out}')
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        write_files(cad, Path(temp), jacket_only)
        Path(temp).rename(out)


def equivalent(value, expected):
    if isinstance(expected, dict):
        return (isinstance(value, dict) and value.keys() == expected.keys()
                and all(equivalent(value[k], v) for k, v in expected.items()))
    if isinstance(expected, list):
        return (isinstance(value, list) and len(value) == len(expected)
                and all(equivalent(a, b) for a, b in zip(value, expected)))
    if isinstance(expected, bool):
        return value is expected
    if isinstance(expected, (float, int)):
        return type(value) in (float, int) and math.isclose(value, expected, rel_tol=1e-10, abs_tol=1e-10)
    return value == expected


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cad', type=Path, help='bare Cad object, not a recipe or Procedure')
    parser.add_argument('--jacket-only', action='store_true', help='omit lifting gear and contextual equipment')
    parser.add_argument('--parts', action='store_true', help='rebuild a saved CAD variant using the Rust CLI')
    parser.add_argument('--out', required=True, type=Path, help='new output directory')
    args = parser.parse_args()
    try:
        source = json.loads(args.cad.read_text())
        linked = not args.parts and isinstance(source, dict) and 'edits' in source
        if args.parts or linked:
            variant = (dict(format='methorium-parts-1', recipe=source['recipe'], edits=source['edits'])
                       if linked else source)
            engine = Path(__file__).resolve().parents[2] / 'engine-rs/target/release/methorium'
            with tempfile.TemporaryDirectory() as tmp:
                snapshot = Path(tmp) / 'variant.json'
                snapshot.write_text(json.dumps(variant, allow_nan=False))
                job = subprocess.run([engine, 'parts', snapshot], capture_output=True, text=True, timeout=30)
                if job.returncode:
                    raise ValueError(job.stderr.strip())
                cad = json.loads(job.stdout)
            if linked:
                # Rebuild at the native boundary. Browser and native math can differ by a few ulps.
                for key in ('fictional', 'id', 'members', 'plates', 'mass', 'cog', 'volume', 'bounds', 'liftPoints'):
                    if not equivalent(source[key], cad[key]):
                        raise ValueError(f'stale linked CAD field {key}')
            cad['variant'] = variant
        else:
            cad = source
        export(cad, args.out, args.jacket_only)
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, OverflowError) as exc:
        parser.error(str(exc))
    print(f'Wrote STEP, BREP, GLB and manifest to {args.out}')
