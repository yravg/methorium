"""Run after test:parts with a release Rust CLI and the optional OCCT environment."""
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/cad"))
from OCP.BRep import BRep_Builder
from OCP.BRepTools import BRepTools
from OCP.TopoDS import TopoDS_Iterator, TopoDS_Shape
from compare_ijo import read_step, props
from solid import parts


class VariantExport(unittest.TestCase):
    def test_export(self):
        files = Path("screenshots/parts")
        src = files / "jacket.parts.json"
        raw = json.loads(src.read_text())
        self.assertEqual(set(raw["edits"]), {"brace-1-1-a", "plate-2"})
        cad = json.loads(subprocess.check_output(["engine-rs/target/release/methorium", "parts", src]))
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / "solids"
            subprocess.run([sys.executable, "scripts/cad/solid.py", "--parts", src, "--out", out],
                           check=True, stdout=subprocess.DEVNULL)
            manifest = json.loads((out / "manifest.json").read_text())
            self.assertEqual(manifest["variant"], raw)
            results = read_step(out / "assembly.step")
            self.assertEqual(len(results), 59)
            # STEP traversal order can differ from the native compound's direct children.
            shape = TopoDS_Shape()
            self.assertTrue(BRepTools.Read_s(shape, str(out / "assembly.brep"), BRep_Builder()))
            children = TopoDS_Iterator(shape)
            named, unmatched = {}, list(results)
            text = (out / "assembly.step").read_text()
            for i, part in enumerate(manifest["parts"]):
                self.assertEqual(i, part["brepIndex"])
                self.assertIn(f"PRODUCT('{part['id']}'", text)
                self.assertTrue(children.More())
                v, c = named[part["id"]] = props(children.Value())
                match = next((pair for pair in unmatched if math.dist(c, pair[1]) <= 1e-4
                              and math.isclose(v, pair[0], rel_tol=1e-8)), None)
                self.assertIsNotNone(match, part["id"])
                unmatched.remove(match)
                children.Next()
            self.assertFalse(children.More())
            self.assertFalse(unmatched)
            steel = [named[name] for name in cad["volumes"]]
            self.assertEqual(len(steel), 48)
            volume = sum(v for v, _ in steel)
            center = [sum(v * c[i] for v, c in steel) / volume for i in range(3)]
            cog = cad["cog"]
            self.assertLess(math.dist(center, [1000*cog["x"], -1000*cog["z"], 1000*cog["y"]]), 1e-4)
            self.assertAlmostEqual(volume / 1e9, cad["volume"], places=7)
            for name, v in cad["volumes"].items():
                self.assertAlmostEqual(named[name][0]/1e9, v, places=7)
            for name, file in [("plate-2", "plate.step"), ("brace-1-1-a", "brace.step")]:
                (v, c), = read_step(files / file)
                self.assertAlmostEqual(v / named[name][0], 1, places=8)
                self.assertLess(math.dist(c, named[name][1]), 1e-4)
            linked = files / "lift.cad.json"
            linked_out = Path(temp) / "linked"
            subprocess.run([sys.executable, "scripts/cad/solid.py", linked, "--out", linked_out],
                           check=True, stdout=subprocess.DEVNULL)
            self.assertEqual(json.loads((linked_out / "manifest.json").read_text()),manifest)
            stale = json.loads(linked.read_text())
            stale["plates"][1]["side"] = 6
            invalid = Path(temp) / "invalid.json"
            invalid.write_text(json.dumps(stale))
            rejected = subprocess.run([sys.executable, "scripts/cad/solid.py", invalid, "--out", Path(temp)/"bad"],
                                      capture_output=True,text=True)
            self.assertNotEqual(rejected.returncode,0)
            self.assertIn("stale linked CAD",rejected.stderr)
            print(f"Verified {len(results)} solids, {cad['mass']:.6f} t, CoG {cog}")
        cad["plates"].pop()
        with self.assertRaises(ValueError):
            list(parts(cad))


if __name__ == "__main__":
    unittest.main()
