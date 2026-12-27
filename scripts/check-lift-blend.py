"""Reopen either Blender scene and check saved keys against the source bakes."""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

directory = Path(sys.argv[sys.argv.index("--") + 1])
scene = bpy.context.scene
objects = scene.objects
paired = "Edited.jacket" in objects


def world(p):
    return Vector((p["x"], -p["z"], p["y"]))


def number(name, expected):
    columns = {}
    for obj in objects:
        if obj.name.startswith(name + ".") and not obj.hide_render:
            assert not obj.hide_viewport
            col = int(obj.name.split(".")[2])
            assert col not in columns
            columns[col] = obj.data.body
    actual = "".join(columns[i] for i in sorted(columns))
    assert actual == expected, (scene.frame_current, name, actual, expected)


for label in (["Original", "Edited"] if paired else ["Edited"]):
    bake = json.loads((directory / (label.lower() + ".json")).read_text())
    load = objects[label + ".jacket" if paired else "jacket"]
    prefix = label if paired else "Lift"
    assert scene.frame_end == len(bake["frames"])
    for t in (0, 20, 21, 21.5, 24, 34, 40, 50, 58, 58.8, 59, 69, 74):
        i = round(t * bake["fps"])
        scene.frame_set(i + 1)
        frame = bake["frames"][i]
        state = frame["loads"]["jacket"]
        rig = frame["rigging"]["slings"]
        pose = state["pose"]
        x, y, z, w = pose["rotation"]
        assert (load.location - world(state["base"])).length < 2e-5
        assert (Vector(load.rotation_quaternion) - Vector((w, x, -z, y))).length < 1e-6
        number(prefix + ".tilt", f"{pose['tiltDeg']:.3f}")
        for k, tension in enumerate(pose["tensions"]):
            number(f"{prefix}.T{k+1}", f"{tension:.2f}")
            if state["support"] == "hook":
                lp = world(bake["jacketGeometry"]["liftPoints"][k])
                end = world(rig["ends"][k])
                assert (load.matrix_local @ lp - end).length < 5e-5
                rod = objects[f"{label}.sling{k+1}" if paired else f"slings.leg{k}"]
                assert (rod.location - world(rig["hook"])).length < 5e-5
                assert (rod.matrix_local @ Vector((0, 0, 1)) - end).length < 5e-5
    print(label, "saved keys, attachments and live displays agree")
