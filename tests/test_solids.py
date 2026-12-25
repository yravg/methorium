"""Optional OpenCascade integration tests. See scripts/cad/solid.md."""
import json
import math
from pathlib import Path
import struct
import sys
import tempfile
import unittest

from OCP.BRep import BRep_Builder
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepGProp import BRepGProp
from OCP.BRepTools import BRepTools
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPControl import STEPControl_Reader
from OCP.TopoDS import TopoDS_Iterator, TopoDS_Shape

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts/cad'))
import solid


def fixture():
    # Deliberately sparse jacket: one inclined tube, not the full ring/brace set.
    points = [dict(x=x, y=10, z=z) for x, z in [(-2,-3), (2,-3), (2,3), (-2,3)]]
    recipe = dict(fictional=True, id='sample-jacket-lift', height=10, baseBay=[6, 8],
                  topBay=[4, 6], mudmat=2, matThickness=.05, slingLength=8,
                  levels=2, legDiameter=1, legWall=.1, braceDiameter=.4,
                  braceWall=.02, density=7.85)
    leg = dict(id='leg-1', a=dict(x=-3, y=0, z=-4), b=points[0], diameter=1, wall=.1)
    return dict(fictional=True, id=recipe['id'], recipe=recipe, members=[leg], liftPoints=points)


class Export(unittest.TestCase):
    def test_round_trip(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / 'result'
            solid.export(fixture(), out)
            parts = json.loads((out / 'manifest.json').read_text())['parts']
            ids = [part['id'] for part in parts]
            expected = ['leg-1', 'hoist', 'boom', 'barge']
            for prefix in ('plate', 'sling', 'spreader'):
                expected.extend(f'{prefix}-{i}' for i in range(1, 5))
            self.assertCountEqual(ids, expected)
            self.assertEqual([p['brepIndex'] for p in parts], list(range(len(ids))))
            with self.assertRaises(FileExistsError):
                solid.export(fixture(), out)
            shape = TopoDS_Shape()
            self.assertTrue(BRepTools.Read_s(shape, str(out / 'assembly.brep'), BRep_Builder()))
            children = TopoDS_Iterator(shape)
            props = GProp_GProps()
            for name in ids:
                self.assertTrue(children.More())
                self.assertTrue(BRepCheck_Analyzer(children.Value()).IsValid())
                BRepGProp.VolumeProperties_s(children.Value(), props)
                self.assertGreater(props.Mass(), 0)
                if name == 'leg-1':
                    self.assertAlmostEqual(props.Mass()/1e9, math.pi*(.5**2-.4**2)*math.sqrt(102))
                    for got, want in zip(props.CentreOfMass().Coord(), (-2500, 3500, 5000)):
                        self.assertAlmostEqual(got, want)
                if name == 'plate-1':
                    self.assertAlmostEqual(props.Mass()/1e9, .2)
                    self.assertAlmostEqual(props.CentreOfMass().Z(), 25)
                children.Next()
            self.assertFalse(children.More())
            step = STEPControl_Reader()
            self.assertEqual(step.ReadFile(str(out / 'assembly.step')), IFSelect_RetDone)
            self.assertEqual(step.TransferRoots(), len(ids))
            self.assertTrue(BRepCheck_Analyzer(step.OneShape()).IsValid())
            text = (out / 'assembly.step').read_text()
            for name in ids:
                self.assertIn(f"PRODUCT('{name}'", text)
            data = (out / 'assembly.glb').read_bytes()
            magic, version, size, length, chunk = struct.unpack_from('<4sIII4s', data)
            self.assertEqual((magic, version, size, chunk), (b'glTF', 2, len(data), b'JSON'))
            gltf = json.loads(data[20:20+length])
            nodes = {node['name']: node['mesh'] for node in gltf['nodes']}
            self.assertCountEqual(nodes, ids)
            plate = gltf['meshes'][nodes['plate-1']]
            bounds = [gltf['accessors'][p['attributes']['POSITION']] for p in plate['primitives']]
            for i, want in enumerate([-4, 0, -5]):
                self.assertAlmostEqual(min(a['min'][i] for a in bounds), want, places=5)
            for i, want in enumerate([-2, .05, -3]):
                self.assertAlmostEqual(max(a['max'][i] for a in bounds), want, places=5)

    def test_reject_bad_inputs_before_export(self):
        for case in ('duplicate', 'wall', 'zero', 'nan', 'sling', 'fictional'):
            with self.subTest(case=case), tempfile.TemporaryDirectory() as temp:
                cad = fixture()
                leg = cad['members'][0]
                if case == 'duplicate':
                    cad['members'].append(leg)
                elif case == 'wall':
                    leg['wall'] = .5
                elif case == 'zero':
                    leg['a'] = leg['b']
                elif case == 'nan':
                    leg['diameter'] = math.nan
                elif case == 'sling':
                    cad['recipe']['slingLength'] = 1
                elif case == 'fictional':
                    cad['fictional'] = False
                out = Path(temp) / 'bad'
                with self.assertRaises(ValueError):
                    solid.export(cad, out)
                self.assertFalse(out.exists())


if __name__ == '__main__':
    unittest.main()
