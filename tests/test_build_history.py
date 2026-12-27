"""Round-trip two saved Build revisions through native Rust and OCCT."""
from pathlib import Path
import json
import math
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/cad"))
from compare_ijo import read_step

folder = Path("screenshots/build-history")
engine = "engine-rs/target/release/methorium"
history = json.loads((folder / "jacket.history.json").read_text())
assert history["cursor"] == 5
masses = []
with tempfile.TemporaryDirectory() as temp:
    for i, name in enumerate(("before", "after"), history["cursor"]):
        state = history["states"][i]
        manifest = folder / (name + ".cad.json")
        cad = json.loads(manifest.read_text())
        assert cad["edits"]["frame"]["edges"] == [[m["a"], m["b"]] for m in state["tubes"]]
        assert cad["members"][4]["id"] == "brace-1-10"
        assert math.isclose(cad["members"][4]["b"]["y"], 44 * 2 / 3)
        out = Path(temp) / name
        subprocess.run([sys.executable, "scripts/cad/solid.py", manifest, "--jacket-only", "--out", out],
                       check=True, stdout=subprocess.DEVNULL)
        solids = read_step(out / "assembly.step")
        assert len(solids) == 49
        volume = sum(v for v, _ in solids)
        masses.append(volume * state["recipe"]["density"] / 1e9)
        assert math.isclose(masses[-1], cad["mass"], rel_tol=1e-8)
        center = [sum(v * c[k] for v, c in solids) / volume for k in range(3)]
        cog = cad["cog"]
        assert math.dist(center, [1000*cog["x"], -1000*cog["z"], 1000*cog["y"]]) < 1e-4
        bake = out / "lift.json"
        subprocess.run([engine, "bake", folder/(name+".seq.json"), "--cad", manifest,
                        "--sim", folder/(name+".sim.json"), "-o", bake], check=True)
        bundle = json.loads(bake.read_text())
        assert bundle["jacketGeometry"]["edits"] == cad["edits"]
        sim = json.loads((folder / (name + ".sim.json")).read_text())
        pose = bundle["frames"][34*bundle["fps"]]["loads"]["jacket"]["pose"]
        assert math.isclose(pose["tiltDeg"], sim["tiltDeg"], abs_tol=1e-8)
        assert math.dist(pose["tensions"], sim["tensions"]) < 1e-8
        print(name, len(solids), "solids", masses[-1], "t")
assert math.isclose(masses[1]-masses[0], (7*7*.060-6*6*.055)*7.85, abs_tol=1e-7)
