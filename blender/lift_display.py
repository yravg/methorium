"""Camera-space numerical displays keyed from a Rust bake, with no Python drivers."""
import math
import bpy
from mathutils import Quaternion, Vector


def numeric(text, name, numbers, x, y, size, material, precision):
    # Key the visible glyph per column. Text remains live when the .blend
    # is reopened with scripts disabled. Positions are in camera coordinates.
    strings = [f"{v:.{precision}f}" for v in numbers]
    width = max(map(len, strings))
    strings = [s.rjust(width) for s in strings]
    for i, column in enumerate(zip(*strings)):
        for char in sorted(set(column) - {" "}):
            glyph = text(f"{name}.{i}.{char}", char, x + size * i * .62, y, size, material)
            prev = None
            for frame, value in enumerate(column, 1):
                hidden = char != value
                if hidden != prev:
                    glyph.hide_viewport = glyph.hide_render = hidden
                    glyph.keyframe_insert("hide_viewport", frame=frame)
                    glyph.keyframe_insert("hide_render", frame=frame)
                    prev = hidden


def readings(bundle, prefix, text, x, y, size, material):
    poses = [next(iter(f["loads"].values()))["pose"] for f in bundle["frames"]]
    text(prefix + ".label", "TILT   (deg)", x, y, size * .86, material)
    numeric(text, prefix + ".tilt", [p["tiltDeg"] for p in poses], x + 6 * size, y, size, material, 3)
    for line in range(4):
        row = y - (line + 1) * size * 1.45
        text(f"{prefix}.LP{line+1}", f"LP {line+1}    (t)", x, row, size * .86, material)
        numeric(text, f"{prefix}.T{line+1}", [p["tensions"][line] for p in poses],
                x + 6 * size, row, size, material, 2)


def pair(original, edited, cam, tools):
    W, obj, key, rod, key_rod, mesh_from, add_strut, box_mesh, flat, text, plate = tools
    for field in ("format", "fps", "frameCount", "steps", "procedureId", "site"):
        if original[field] != edited[field]:
            raise ValueError("Comparison timelines disagree on " + field)
    if original["jacketGeometry"]["recipe"] != edited["jacketGeometry"]["recipe"]:
        raise ValueError("Comparison requires a common base recipe")
    # Replace the generated wide shot with a tracking, constant-scale split view.
    scene = bpy.context.scene
    for o in list(scene.collection.objects):
        if o.type not in ("LIGHT", "CAMERA"):
            scene.collection.objects.unlink(o)
    scene.world.color = (.77, .87, .92)
    nodes = scene.world.node_tree
    bg = nodes.nodes["Background"]
    for link in list(bg.inputs["Color"].links):
        nodes.links.remove(link)
    bg.inputs["Color"].default_value = (.80, .93, 1., 1.)
    bg.inputs["Strength"].default_value = 2.0
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 190
    cam.location = (0, -270, 36)
    cam.rotation_euler = (-cam.location).to_track_quat("-Z", "Y").to_euler()
    ink = flat("Ink", (.015, .055, .08, 1))
    panel = flat("Paper", (1.55, 1.7, 1.8, 1))
    contrast = flat("Changed", (1.65, .45, .045, 1))
    def steel(name, color):
        m = bpy.data.materials.new(name)
        m.diffuse_color = color
        m.use_nodes = True
        shader = m.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = color
        shader.inputs["Metallic"].default_value = .16
        shader.inputs["Roughness"].default_value = .45
        return m
    rope_mat = steel("Cable", (.035, .10, .23, 1))
    turn = Quaternion((0, 0, 1), math.radians(-29))
    baseline = [W(next(iter(f["loads"].values()))["base"]) for f in original["frames"]]
    for i, (label, b) in enumerate([("Original", original), ("Edited", edited)]):
        geo = b["jacketGeometry"]
        r = geo["recipe"]
        center = -47 if not i else 47
        scale = 69 / (r["height"] + r["slingLength"])
        root = obj(label + ".tracking")
        root.rotation_mode = "QUATERNION"
        root.rotation_quaternion = turn
        root.scale = (scale,)*3
        key(root, "location", [tuple(Vector((center - 9, 0, -31)) - scale * (turn @ p)) for p in baseline], 3)
        load = obj(label + ".jacket", parent=root)
        loads = [next(iter(f["loads"].values())) for f in b["frames"]]
        key(load, "location", [tuple(W(l["base"])) for l in loads], 3)
        load.rotation_mode = "QUATERNION"
        rotations = [l["pose"]["rotation"] for l in loads]
        key(load, "rotation_quaternion", [(w, x, -z, y) for x, y, z, w in rotations], 4)
        metal = steel(label + ".steel", (.018, .29, .25, 1) if i else (.14, .27, .4, 1))
        changed = edited["jacketGeometry"]["edits"]
        for member in geo["members"]:
            name = label + "." + member["id"]
            def tube(bm, m=member):
                add_strut(bm, W(m["a"]), W(m["b"]), m["diameter"], 16)
            obj(name, mesh_from(name, tube, contrast if member["id"] in changed else metal), load)
        for p in geo["plates"]:
            name = label + "." + p["id"]
            o = obj(name, box_mesh(name, (p["side"], p["side"], p["thickness"]), W(p["center"])), load)
            o.data.materials.append(contrast if p["id"] in changed else metal)
        rigs = [next(iter(f["rigging"].values())) for f in b["frames"]]
        for k in range(4):
            line = rod(f"{label}.sling{k+1}", .20, rope_mat)
            line.parent = root
            key_rod(line, [(W(f["hook"]), W(f["ends"][k])) for f in rigs])
        hook = obj(label + ".hook", box_mesh("hook", (1.5, 1.5, 2.5), (0, 0, 1.25)), root)
        hook.data.materials.append(contrast)
        key(hook, "location", [tuple(W(f["hook"])) for f in rigs], 3)
        text(label + ".title", f"{label}    /    {geo['mass']:.2f} t", center-39, 44, 4.0, ink)
        card = plate(label+".panel", center+14, -11, center+45, 11)
        card.data.materials[0] = panel
        readings(b, label, text, center+17, 7, 2.45, ink)
        numeric(text, label+".elevation", [l["base"]["y"] for l in loads], center+25, -17, 2.5, ink, 2)
        text(label+".base", "Base (m)", center+15, -17, 2.2, ink)
        bottom = [W(p["center"]).to_2d().to_3d() for p in geo["plates"]]
        differences = []
        for x, y, z, w in rotations:
            q = Quaternion((w, x, -z, y))
            levels = [(q @ v).z for v in bottom]
            differences.append(1000 * (max(levels) - min(levels)))
        numeric(text, label+".matDelta", differences, center+29, -21, 2.5, ink, 0)
        text(label+".matText", "Mat dH (mm)", center+15, -21, 2.2, ink)
    text("Basis", "METHORIUM     /     Factored sling estimates in tonnes     /     Flooded steel     /     Quasi-static     /     True tilt", -85, -47, 2.55, ink)
    # A fixed world elevation grid moves past the tracking camera. The line
    # behind each body marks the water surface without hiding submerged parts.
    water = flat("Sea datum", (.2, .65, .93, 1))
    for i, center in enumerate((-47,47)):
        for level in (0, -edited["site"]["waterDepth"]):
            name = f"Datum.{i}.{level}"
            marker = obj(name,box_mesh(name,(49,.065,.14)))
            marker.data.materials.append(water if level == 0 else ink)
            key(marker, "location", [(center-9, 17, -31+(level-p.z)*scale-17*36/270) for p in baseline],3)
    for step in edited["steps"]:
        scene.timeline_markers.new(step["title"], frame=1+round(step["start"]*edited["fps"]))
