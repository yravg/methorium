"""Check the actual Files menu archive against the linked Rust CAD manifest."""
import json
import math
from pathlib import Path
import sys
import tempfile
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/cad"))
from compare_ijo import read_step

folder = Path("screenshots/build")
cad = json.loads((folder/"cad.json").read_text())
with zipfile.ZipFile(folder/"jacket-assembly.zip") as archive:
    manifest = json.loads(archive.read("manifest.json"))
    expected = {p["id"] for p in cad["members"] + cad["plates"]}
    assert len(expected) == 35
    assert {p["id"] for p in manifest["parts"]} == expected
    assert archive.read("assembly.glb")[:4] == b"glTF"
    assert len(archive.read("assembly.brep")) > 1000
    with tempfile.TemporaryDirectory() as tmp:
        step = Path(tmp)/"assembly.step"
        step.write_bytes(archive.read("assembly.step"))
        solids = read_step(step)
        assert len(solids) == len(expected)
        volume = sum(v for v, _ in solids)
        assert math.isclose(volume / 1e9, cad["volume"], rel_tol=1e-8)
        center = [sum(v * c[i] for v, c in solids)/volume for i in range(3)]
        cog = cad["cog"]
        assert math.dist(center, [1000*cog["x"], -1000*cog["z"], 1000*cog["y"]]) < 1e-4
        print("Verified", len(solids), "STEP solids, gross volume and centroid")
