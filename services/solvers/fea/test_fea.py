"""Synthetic fixtures only. Run inside the solver image."""

import json
import math
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from mesh import geometry, mesh
from solve import solve, truss


def jacket(levels=4, top=(12, 12)):
    r = {
        "fictional": True,
        "id": "sample-jacket-lift",
        "height": 44,
        "levels": levels,
        "baseBay": [22, 22],
        "topBay": list(top),
        "legDiameter": 1.6,
        "legWall": 0.055,
        "braceDiameter": 0.6,
        "braceWall": 0.024,
        "mudmat": 6,
        "matThickness": 0.055,
        "density": 7.85,
        "slingLength": 24,
    }
    faces = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    planes = [
        [
            {"x": x * (11 + (top[0] / 2 - 11) * t), "y": 44 * t, "z": z * (11 + (top[1] / 2 - 11) * t)}
            for x, z in faces
        ]
        for t in (k / (levels - 1) for k in range(levels))
    ]
    members = []
    volume = 4 * 36 * 0.055
    moment = volume * 0.055 / 2

    def add(name, a, b, d=0.6, w=0.024):
        nonlocal volume, moment
        members.append({"id": name, "a": a, "b": b, "diameter": d, "wall": w})
        v = math.pi / 4 * (d * d - (d - 2 * w) ** 2) * math.dist(a.values(), b.values())
        volume += v
        moment += v * (a["y"] + b["y"]) / 2

    for i in range(4):
        j = (i + 1) % 4
        add(f"leg-{i + 1}", planes[0][i], planes[-1][i], 1.6, 0.055)
        for k, p in enumerate(planes):
            add(f"ring-{k + 1}-{i + 1}", p[i], p[j])
            if k:
                add(f"brace-{k}-{i + 1}-a", planes[k - 1][i], p[j])
                add(f"brace-{k}-{i + 1}-b", planes[k - 1][j], p[i])
    return {
        "fictional": True,
        "id": r["id"],
        "recipe": r,
        "liftPoints": planes[-1],
        "bounds": {"min": {"x": -14, "y": 0, "z": -14}, "max": {"x": 14, "y": 44, "z": 14}},
        "members": members,
        "mass": volume * 7.85,
        "volume": volume,
        "cog": {"x": 0, "y": moment / volume, "z": 0},
    }


class SolverTests(unittest.TestCase):
    def test_four_bar_closed_form(self):
        # Four identical inclined bars, fixed top corners and 1 kN at their common apex.
        coords = {0: (-1, 1, -1), 1: (1, 1, -1), 2: (1, 1, 1), 3: (-1, 1, 1), 4: (0, 0, 0)}
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            nodes, cells, ids = mesh(coords, [(i, 4, "bar") for i in range(4)], out)
            supports = [ids[i] for i in range(4)]
            apex = ids[4]
            weights = {i: 1000.0 if i == apex else 0.0 for i in nodes}
            u, axial, reactions, _, _ = truss(nodes, cells, {"bar": 0.01}, supports, weights, out)
            length = math.sqrt(3)
            cosine = 1 / length
            expected_stress = 1000 / (4 * 0.01 * cosine)
            expected_drop = expected_stress * length / (210e9 * cosine)
            print(
                f"Four bars: expected {expected_stress:.9g} Pa, {expected_drop:.9g} m; "
                f"computed {max(axial.values()):.9g} Pa, {-u[apex][1]:.9g} m"
            )
            for stress in axial.values():
                self.assertAlmostEqual(stress / expected_stress, 1, places=5)
            self.assertAlmostEqual(-u[apex][1] / expected_drop, 1, places=5)
            for reaction in reactions:
                self.assertAlmostEqual(reaction[1], 250, places=3)

    def test_level_limits(self):
        for levels, top in [(2, (22, 22)), (10, (10, 14))]:
            with tempfile.TemporaryDirectory() as tmp:
                result = solve(jacket(levels, top), 1, Path(tmp))
                self.assertEqual(result["mesh"]["nodes"], 4 * levels)
                self.assertEqual(result["mesh"]["elements"], 16 * levels - 12)

    def test_bad_geometry(self):
        for edit in [
            lambda c: c.update(fictional=False),
            lambda c: c["liftPoints"].reverse(),
            lambda c: c["bounds"]["min"].update(z=-100),
            lambda c: c["members"][0].update(id=c["members"][1]["id"]),
            lambda c: c["members"][0].update(a=c["members"][1]["b"]),
            lambda c: c["members"][1].update(wall=0),
            lambda c: c["members"][2].update(diameter=float("nan")),
        ]:
            data = jacket()
            edit(data)
            with self.assertRaises(ValueError):
                geometry(data)

    def test_jacket(self):
        data = jacket()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "cad.json").write_text(json.dumps(data))
            cmd = [sys.executable, str(Path(__file__).with_name("solve.py").absolute())]
            results = []
            for daf in [1, 1.15]:
                subprocess.run(cmd + ["--daf", str(daf)], cwd=root, check=True)
                result = json.loads((root / "fea/result.json").read_text())
                results.append(result)
                self.assertEqual(result["mesh"], {"nodes": 16, "elements": 52})
                self.assertEqual(
                    [m["id"] for m in result["members"]], [m["id"] for m in data["members"]]
                )
                for reaction in result["reactionsKN"]:
                    self.assertAlmostEqual(
                        reaction["y"] / (data["mass"] * 9.80665 * daf / 4), 1, places=4
                    )
                self.assertLess(result["maxJointResidualRatio"], 1e-5)
                self.assertGreater(result["maxDisplacementMm"], 0)
                self.assertGreater(result["maxAbsStressMPa"], 0)
                self.assertEqual(len(result["members"][0]["elements"]), 3)
            for key in ["maxDisplacementMm", "maxAbsStressMPa"]:
                self.assertAlmostEqual(results[1][key] / results[0][key], 1.15, places=4)
            data["mass"] += 1
            (root / "cad.json").write_text(json.dumps(data))
            bad = subprocess.run(cmd, cwd=root, check=False, capture_output=True, text=True)
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn("mass mismatch", bad.stderr)
            self.assertFalse((root / "fea/result.json").exists())


if __name__ == "__main__":
    if "--fixture" in sys.argv:
        print(json.dumps(jacket(), indent=2))
    else:
        unittest.main()
