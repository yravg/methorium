"""Render a Methorium bake bundle in Blender (ADR 0010).

    blender -b --factory-startup -P blender/methorium_render.py -- BUNDLE.json OUT_DIR
        [--engine eevee|cycles|cycles-cpu] [--res 1920x1080] [--samples N] [--frames A:B] [--stills 0,450,900]
        [--blend]  (also save OUT_DIR/scene.blend)

This file holds no procedure logic. Every pose comes from the bundle that
`methorium bake` (engine-rs) writes; this script only builds meshes from actor
params, keys the given poses frame by frame, lights the scene and renders.
Methorium world: x east, y up, z south. Blender: X east, Y north, Z up.
"""

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

# --------------------------------------------------------------------------- arguments

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
if len(argv) < 2:
    sys.exit(__doc__)
BUNDLE, OUT = argv[0], argv[1]
opts = {"engine": "eevee", "res": "1920x1080", "samples": None, "frames": None, "stills": None, "blend": False}
i = 2
while i < len(argv):
    key = argv[i].lstrip("-")
    if key == "blend":
        opts["blend"] = True
        i += 1
        continue
    opts[key] = argv[i + 1]
    i += 2

with open(BUNDLE) as f:
    B = json.load(f)
assert B["format"] == "methorium-bake/1", B.get("format")
os.makedirs(OUT, exist_ok=True)


def W(p):
    """Methorium (x, y, z) -> Blender (X, Y, Z)."""
    if isinstance(p, dict):
        return Vector((p["x"], -p["z"], p["y"]))
    return Vector((p[0], -p[2], p[1]))


def yaw(deg):
    return math.radians(deg)


# --------------------------------------------------------------------------- look
# Colours follow the "engineering-isometric" style in src/render/styles.ts.

PALETTE = {
    "hull": "#5d6672",
    "deck": "#c3c8cf",
    "crane": "#e0a526",
    "steel": "#d4572a",
    "mudmat": "#7a3418",
    "barge": "#6f7c8a",
    "wire": "#2a2f36",
    "rigging": "#2a6fdb",
    "target": "#1f9d55",
    "accent": "#1f9d55",
    "seabed": "#b8a888",
    "water": "#7fb4d6",
}


def srgb(hexstr):
    h = hexstr.lstrip("#")
    c = [int(h[k : k + 2], 16) / 255 for k in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


_mats = {}


def mat(name, metallic=0.0, roughness=0.55):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = srgb(PALETTE[name])
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = srgb(PALETTE[name])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    _mats[name] = m
    return m


# --------------------------------------------------------------------------- scene reset

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
col = scene.collection


def obj(name, data=None, parent=None):
    o = bpy.data.objects.new(name, data)
    col.objects.link(o)
    if parent is not None:
        o.parent = parent
    return o


def box_mesh(name, size, centre=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(centre) @ Matrix.Diagonal((*size, 1.0)))
    bm.to_mesh(me)
    bm.free()
    return me


def plane_mesh(name, size, z):
    me = bpy.data.meshes.new(name)
    h = size / 2
    me.from_pydata([(-h, -h, z), (h, -h, z), (h, h, z), (-h, h, z)], [], [(0, 1, 2, 3)])
    return me


def add_strut(bm, a, b, d, segments=10):
    """A cylinder of diameter d from a to b into bmesh bm."""
    a, b = Vector(a), Vector(b)
    v = b - a
    L = v.length
    if L < 1e-6:
        return
    rot = v.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    m = Matrix.Translation((a + b) / 2) @ rot
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=d / 2, radius2=d / 2, depth=L, matrix=m)


def mesh_from(name, build, material):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build(bm)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    return me


def unit_rod(name, d, material):
    """Rod of length 1 along +Z from the origin; scale Z to stretch it."""
    def build(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=d / 2, radius2=d / 2, depth=1.0, matrix=Matrix.Translation((0, 0, 0.5)))
    o = obj(name, mesh_from(name, build, material))
    o.rotation_mode = "QUATERNION"
    return o


# --------------------------------------------------------------------------- animation keys

N = B["frameCount"]
FRAMES = B["frames"]


def key(o, path, values_per_frame, width):
    """Key a property on every frame in one go (fast path, no per-key operator calls)."""
    if o.animation_data is None:
        o.animation_data_create()
    if o.animation_data.action is None:
        o.animation_data.action = bpy.data.actions.new(o.name + "Action")
    act = o.animation_data.action
    for idx in range(width):
        fc = act.fcurve_ensure_for_datablock(o, path, index=idx)
        fc.keyframe_points.add(len(values_per_frame))
        co = []
        for f, v in enumerate(values_per_frame):
            co += [f + 1, v[idx]]
        fc.keyframe_points.foreach_set("co", co)
        fc.keyframe_points.foreach_set("interpolation", [0] * len(values_per_frame))  # CONSTANT: exact per frame
        fc.update()


def key_rod(o, ends):
    """ends: list of (a, b) Blender vectors per frame."""
    locs, rots, scales = [], [], []
    for a, b in ends:
        v = b - a
        L = max(v.length, 1e-4)
        q = v.normalized().to_track_quat("Z", "Y") if v.length > 1e-6 else Vector((0, 0, 1)).to_track_quat("Z", "Y")
        locs.append(tuple(a))
        rots.append(tuple(q))
        scales.append((1.0, 1.0, L))
    key(o, "location", locs, 3)
    key(o, "rotation_quaternion", rots, 4)
    key(o, "scale", scales, 3)


# --------------------------------------------------------------------------- actors

actors = B["actors"]
site = B["site"]
depth = site["waterDepth"]

for aid, a in actors.items():
    asset = a["asset"]
    if asset == "vessel.crane-vessel":
        p, c = a["params"], a["params"]["crane"]
        pl = a["placement"]
        root = obj(aid)
        root.location = W((pl["x"], 0, pl["z"]))
        root.rotation_euler = (0, 0, yaw(pl["heading"]))
        fb, deck_top = p["freeboard"], p["freeboard"] + c["pedestalHeight"]
        hull = obj(aid + ".hull", box_mesh(aid + ".hull", (p["loa"], p["beam"], p["depth"]), (0, 0, fb - p["depth"] / 2)), root)
        hull.data.materials.append(mat("hull", 0.3, 0.6))
        deck = obj(aid + ".deck", box_mesh(aid + ".deck", (p["loa"] * 0.98, p["beam"] * 0.96, 0.4), (0, 0, fb + 0.2)), root)
        deck.data.materials.append(mat("deck"))
        house = obj(aid + ".house", box_mesh(aid + ".house", (p["loa"] * 0.14, p["beam"] * 0.8, 16), (p["loa"] * 0.38, 0, fb + 8)), root)
        house.data.materials.append(mat("deck"))
        ped = c["pedestal"]

        def build_ped(bm, ped=ped, fb=fb, h=c["pedestalHeight"]):
            bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=7, radius2=6, depth=h, matrix=Matrix.Translation((ped["x"], -ped["z"], fb + h / 2)))

        obj(aid + ".pedestal", mesh_from(aid + ".pedestal", build_ped, mat("crane", 0.2, 0.45)), root)

        # Revolving part: an empty at the slew centre, turned to the absolute slew angle each frame.
        sc = B["cranes"][aid]
        rev = obj(aid + ".revolving")
        rev.location = W((sc[0], 0, sc[1]))
        cab = obj(aid + ".cab", box_mesh(aid + ".cab", (16, 14, 10), (-3, 0, deck_top + 5)), rev)
        cab.data.materials.append(mat("crane", 0.2, 0.45))
        R, tip_z = c["workingRadius"], c["boomTipElevation"]
        tip = Vector((R, 0, tip_z))

        def build_boom(bm, tip=tip, deck_top=deck_top):
            for s in (-3, 3):
                add_strut(bm, (5, -s, deck_top + 6), (tip.x, -s * 0.3, tip.z), 1.4)
            # lattice diagonals between the two chords
            n = 12
            for k in range(n):
                u0, u1 = k / n, (k + 1) / n
                a0 = Vector((5, 3, deck_top + 6)).lerp(Vector((tip.x, 0.9, tip.z)), u0)
                b1 = Vector((5, -3, deck_top + 6)).lerp(Vector((tip.x, -0.9, tip.z)), u1)
                add_strut(bm, a0, b1, 0.35, 6)

        obj(aid + ".boom", mesh_from(aid + ".boom", build_boom, mat("crane", 0.2, 0.45)), rev)

        def build_aframe(bm, deck_top=deck_top, tip=tip):
            add_strut(bm, (-8, 0, deck_top + 10), (-6, 0, deck_top + 22), 1.2)

        obj(aid + ".aframe", mesh_from(aid + ".aframe", build_aframe, mat("crane", 0.2, 0.45)), rev)

        def build_pendant(bm, deck_top=deck_top, tip=tip):
            add_strut(bm, (-6, 0, deck_top + 22), tip, 0.3, 6)

        obj(aid + ".pendant", mesh_from(aid + ".pendant", build_pendant, mat("wire", 0.8, 0.35)), rev)
        rev.rotation_mode = "XYZ"
        key(rev, "rotation_euler", [(0.0, 0.0, yaw(fr["cranes"][aid]["slew"])) for fr in FRAMES], 3)

        hook = obj(aid + ".hook", box_mesh(aid + ".hook", (2.4, 2.4, 3.2), (0, 0, 1.6)))
        hook.data.materials.append(mat("wire", 0.8, 0.35))
        key(hook, "location", [tuple(W(fr["cranes"][aid]["hook"])) for fr in FRAMES], 3)

        wire = unit_rod(aid + ".wire", 0.35, mat("wire", 0.8, 0.35))
        ends = []
        for fr in FRAMES:
            cr = fr["cranes"][aid]
            th = yaw(cr["slew"])
            tip_w = W((sc[0], 0, sc[1])) + Vector((math.cos(th) * R, math.sin(th) * R, tip_z))
            ends.append((W(cr["hook"]) + Vector((0, 0, 3.2)), tip_w))
        key_rod(wire, ends)

    elif asset == "vessel.cargo-barge":
        p = a["params"]
        g = obj(aid)
        g.rotation_euler = (0, 0, yaw(a["placement"]["heading"]))
        hull = obj(aid + ".hull", box_mesh(aid + ".hull", (p["loa"], p["beam"], p["freeboard"] + 3), (0, 0, (p["freeboard"] - 3) / 2)), g)
        hull.data.materials.append(mat("barge", 0.3, 0.6))
        key(g, "location", [tuple(W((fr["barges"][aid][0], 0, fr["barges"][aid][1]))) for fr in FRAMES], 3)

    elif asset == "structure.jacket":
        p = a["params"]
        H, top, base, levels, D, mm = p["height"], p["topBay"], p["baseBay"], p["levels"], p["legDiameter"], p["mudmat"]

        def corner(y, i, H=H, top=top, base=base):
            u = y / H
            hx = (base[0] * (1 - u) + top[0] * u) / 2
            hz = (base[1] * (1 - u) + top[1] * u) / 2
            sx = 1 if i in (0, 3) else -1
            sz = 1 if i < 2 else -1
            return Vector((sx * hx, -sz * hz, y))

        ys = [H * k / (levels - 1) for k in range(levels)]

        resolved = B.get("jacketGeometry")

        def build_jacket(bm):
            if resolved:
                for member in resolved["members"]:
                    add_strut(bm, W(member["a"]), W(member["b"]), member["diameter"], 16)
                return
            for i in range(4):
                add_strut(bm, corner(0, i), corner(H, i), D, 16)
            for y in ys:
                for i in range(4):
                    add_strut(bm, corner(y, i), corner(y, (i + 1) % 4), D * 0.55)
            for k in range(len(ys) - 1):
                for i in range(4):
                    j = (i + 1) % 4
                    add_strut(bm, corner(ys[k], i), corner(ys[k + 1], j), D * 0.45)
                    add_strut(bm, corner(ys[k], j), corner(ys[k + 1], i), D * 0.45)

        g = obj(aid)
        obj(aid + ".frame", mesh_from(aid + ".frame", build_jacket, mat("steel", 0.35, 0.5)), g)
        for i in range(4):
            c0 = corner(0, i)
            side, thick = mm, 0.8
            if resolved:
                plate = resolved["plates"][i]
                c0 = W(plate["center"])
                side, thick = plate["side"], plate["thickness"]
            m1 = obj(f"{aid}.mudmat{i}", box_mesh(f"{aid}.mudmat{i}", (side, side, thick), (c0.x, c0.y, thick / 2)), g)
            m1.data.materials.append(mat("mudmat"))
            cH = corner(H, i)
            lp = obj(f"{aid}.liftpoint{i}", box_mesh(f"{aid}.liftpoint{i}", (1.2, 1.2, 1.6), (cH.x, cH.y, H + 0.8)), g)
            lp.data.materials.append(mat("accent"))
        key(g, "location", [tuple(W(fr["loads"][aid]["base"])) for fr in FRAMES], 3)
        if "pose" in FRAMES[0]["loads"][aid]:
            # World XYZW (east, up, south) to Blender WXYZ (east, north, up).
            g.rotation_mode = "QUATERNION"
            rotations = [fr["loads"][aid]["pose"]["rotation"] for fr in FRAMES]
            key(g, "rotation_quaternion", [(w, x, -z, y) for x, y, z, w in rotations], 4)
        else:
            g.rotation_mode = "XYZ"
            key(g, "rotation_euler", [(0.0, 0.0, yaw(fr["loads"][aid]["yaw"])) for fr in FRAMES], 3)

    elif asset == "rigging.sling-4":
        for k in range(4):
            rod = unit_rod(f"{aid}.leg{k}", 0.25, mat("rigging", 0.1, 0.5))
            key_rod(rod, [(W(fr["rigging"][aid]["hook"]), W(fr["rigging"][aid]["ends"][k])) for fr in FRAMES])

# --------------------------------------------------------------------------- environment

EXTENT = 1200.0
sea = obj("sea", plane_mesh("sea", EXTENT * 40, 0.0))
m = bpy.data.materials.new("water")
m.use_nodes = True
nt = m.node_tree
bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = srgb("#1f5f86")
bsdf.inputs["Roughness"].default_value = 0.12
bsdf.inputs["Specular IOR Level"].default_value = 0.25
bsdf.inputs["Alpha"].default_value = 0.6
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 0.08
noise.inputs["Detail"].default_value = 6
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.08
nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
if hasattr(m, "surface_render_method"):
    m.surface_render_method = "BLENDED"
sea.data.materials.append(m)

seabed = obj("seabed", plane_mesh("seabed", EXTENT * 40, -depth))
sb = mat("seabed", 0.0, 0.95)
snt = sb.node_tree
n2 = snt.nodes.new("ShaderNodeTexNoise")
n2.inputs["Scale"].default_value = 0.2
b2 = snt.nodes.new("ShaderNodeBump")
b2.inputs["Strength"].default_value = 0.25
snt.links.new(n2.outputs["Fac"], b2.inputs["Height"])
snt.links.new(b2.outputs["Normal"], snt.nodes["Principled BSDF"].inputs["Normal"])
seabed.data.materials.append(sb)

# Set-down target box on the seabed, sized from the jacket like the viewer draws it.
jacket = next((a for a in actors.values() if a["asset"] == "structure.jacket"), None)
if jacket:
    t = site["target"]
    th = yaw(t.get("heading", 0))
    fwd, side = Vector((math.cos(th), math.sin(th), 0)), Vector((-math.sin(th), math.cos(th), 0))
    hx = (jacket["params"]["mudmat"] + jacket["params"]["baseBay"][0]) / 2
    hz = (jacket["params"]["mudmat"] + jacket["params"]["baseBay"][1]) / 2
    c0 = W((t["x"], -depth + 0.15, t["z"]))
    pts = [c0 + fwd * u + side * v for u, v in ((hx, hz), (-hx, hz), (-hx, -hz), (hx, -hz))]

    def build_target(bm):
        for k in range(4):
            add_strut(bm, pts[k], pts[(k + 1) % 4], 0.35, 6)
        add_strut(bm, c0 - fwd * 3, c0 + fwd * 3, 0.35, 6)
        add_strut(bm, c0 - side * 3, c0 + side * 3, 0.35, 6)

    tm = mat("target", 0.0, 0.4)
    tm.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = srgb(PALETTE["target"])
    tm.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.0
    obj("target", mesh_from("target", build_target, tm))

# Sky and sun.
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
wn = world.node_tree
try:
    sky = wn.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_elevation = math.radians(38)
    sky.sun_rotation = math.radians(215)
    wn.links.new(sky.outputs["Color"], wn.nodes["Background"].inputs["Color"])
    wn.nodes["Background"].inputs["Strength"].default_value = 0.08
except Exception as e:  # older sky API: fall back to a flat light sky
    print("sky fallback:", e)
    wn.nodes["Background"].inputs["Color"].default_value = (0.75, 0.82, 0.9, 1)
sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = 2.2
sun_data.angle = math.radians(1.5)
sun = obj("sun", sun_data)
sun.rotation_euler = (math.radians(52), 0, math.radians(215 - 90))

# --------------------------------------------------------------------------- camera
# Fixed framing that holds every pose in the film. The shot system (cuts, moves per Step)
# is the next piece of work; see docs/handoff/rust-blender.md.

pts = []
for fr in FRAMES[:: max(1, N // 200)]:
    for cid, cr in fr["cranes"].items():
        pts.append(W(cr["hook"]))
        sc, ca = B["cranes"][cid], actors[cid]["params"]["crane"]
        th = yaw(cr["slew"])
        pts.append(W((sc[0], 0, sc[1])) + Vector((math.cos(th) * ca["workingRadius"], math.sin(th) * ca["workingRadius"], ca["boomTipElevation"] + 4)))
    for b in fr["barges"].values():
        pts.append(W((b[0], 0, b[1])))
    for ld in fr["loads"].values():
        pts.append(W(ld["base"]))
for aid, a in actors.items():
    if "placement" in a:
        pl = a["placement"]
        r = a["params"]["loa"] / 2
        pts += [W((pl["x"] + r, 0, pl["z"])), W((pl["x"] - r, 0, pl["z"]))]
    if a["asset"] == "vessel.crane-vessel":
        pts.append(Vector((B["cranes"][aid][0], -B["cranes"][aid][1], a["params"]["crane"]["boomTipElevation"])))
pts.append(W((site["target"]["x"], -depth, site["target"]["z"])))
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
centre = (lo + hi) / 2
radius = (hi - lo).length / 2

cam_data = bpy.data.cameras.new("camera")
cam_data.lens = 35
cam_data.clip_start = 1
cam_data.clip_end = 6000
cam = obj("camera", cam_data)
scene.camera = cam
az, el = math.radians(-50), math.radians(30)
d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))
right = Vector((0, 0, 1)).cross(d).normalized()
up = d.cross(right)
tan_v = cam_data.sensor_width * 9 / 16 / 2 / cam_data.lens * 0.92
tan_h = cam_data.sensor_width / 2 / cam_data.lens * 0.92
# nearest camera distance that keeps every point inside the frame with a margin
for _ in range(3):  # fit, then re-centre on the projected extent, and fit again
    dist = max(max((p - centre).dot(d) + abs((p - centre).dot(right)) / tan_h, (p - centre).dot(d) + abs((p - centre).dot(up)) / tan_v) for p in pts)
    eye = centre + d * dist
    xs = [(p - centre).dot(right) / (dist - (p - centre).dot(d)) for p in pts]
    ys = [(p - centre).dot(up) / (dist - (p - centre).dot(d)) for p in pts]
    centre = centre + right * ((max(xs) + min(xs)) / 2 * dist) + up * ((max(ys) + min(ys)) / 2 * dist)
cam.location = centre + d * dist
cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()

# --------------------------------------------------------------------------- captions and HUD
# Flat text in front of the camera, so the film needs no font tools outside Blender.
# Captions come from the compiled Timeline (start/end on the screen clock).

FPS = B["fps"]
HUD_DEPTH = 2.0
half_w = cam_data.sensor_width / 2 / cam_data.lens * HUD_DEPTH
half_h = half_w * 9 / 16


def flat(name, color, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = color
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = color
    if alpha < 1.0:
        tr = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix = nt.nodes.new("ShaderNodeMixShader")
        mix.inputs["Fac"].default_value = alpha
        nt.links.new(tr.outputs[0], mix.inputs[1])
        nt.links.new(em.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
    else:
        nt.links.new(em.outputs[0], out.inputs["Surface"])
    return m


TEXT = flat("hud-text", (1, 1, 1, 1))
MUTED = flat("hud-muted", (0.75, 0.8, 0.86, 1))
PLATE = flat("hud-plate", (0.02, 0.03, 0.05, 1), 0.62)


def hud_text(name, body, x, y, size, material, align="LEFT"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.align_x = align
    cu.materials.append(material)
    o = obj(name, cu, cam)
    o.location = (x, y, -HUD_DEPTH)
    o.visible_shadow = False
    return o


def plate(name, x0, y0, x1, y1):
    me = bpy.data.meshes.new(name)
    z = -HUD_DEPTH - 0.001
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
    me.materials.append(PLATE)
    o = obj(name, me, cam)
    o.visible_shadow = False
    return o


def show_between(o, f0, f1):
    """Visible on frames f0..f1-1 only (constant keys)."""
    for f, hidden in ((1, True), (f0, False), (f1, True)):
        if f < 1:
            continue
        o.hide_render = hidden
        o.keyframe_insert("hide_render", frame=f)
        o.hide_viewport = hidden
        o.keyframe_insert("hide_viewport", frame=f)


pad = half_h * 0.06
cap_size = half_h * 0.075
bpy.context.view_layer.update()
for c in B["captions"]:
    f0, f1 = int(round(c["start"] * FPS)) + 1, int(round(c["end"] * FPS)) + 1
    t = hud_text("caption." + c["stepId"], c["text"], -half_w + pad * 2, -half_h + pad * 2.2, cap_size, TEXT)
    bpy.context.view_layer.update()
    w = t.dimensions.x
    p = plate("caption-plate." + c["stepId"], -half_w + pad, -half_h + pad, -half_w + pad * 3 + w, -half_h + pad * 3.4 + cap_size)
    show_between(t, f0, f1)
    show_between(p, f0, f1)

title = hud_text("title", B["title"], -half_w + pad * 2, half_h - pad * 2.6, cap_size * 0.7, MUTED)
for st in B["steps"]:
    f0, f1 = int(round(st["start"] * FPS)) + 1, int(round(st["end"] * FPS)) + 1
    o = hud_text("stepno." + st["id"], f"Step {st['index'] + 1} of {len(B['steps'])}", half_w - pad * 2, half_h - pad * 2.6, cap_size * 0.7, MUTED, "RIGHT")
    show_between(o, f0, f1 if st is not B["steps"][-1] else N + 1)

if "pose" in next(iter(FRAMES[0]["loads"].values()), {}):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import lift_display
    if opts.get("reference"):
        with open(opts["reference"]) as src:
            reference = json.load(src)
        lift_display.pair(reference, B, cam, (W, obj, key, unit_rod, key_rod, mesh_from, add_strut,
                                           box_mesh, flat, hud_text, plate))
    else:
        plate("lift-panel", -half_w+pad, half_h-pad*10.4, -half_w+pad*10.7, half_h-pad*3.35)
        lift_display.readings(B, "Lift", hud_text, -half_w+pad*1.6, half_h-pad*4.6, pad*.82, TEXT)

# --------------------------------------------------------------------------- render settings

rw, rh = (int(x) for x in opts["res"].split("x"))
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = rw, rh, 100
r.fps = B["fps"]
scene.frame_start, scene.frame_end = 1, N
if opts["frames"]:
    a0, a1 = (int(x) for x in opts["frames"].split(":"))
    scene.frame_start, scene.frame_end = a0, a1
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
r.filepath = os.path.join(OUT, "frames", "f_")
try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.8
except Exception as e:
    print("colour look fallback:", e)

if opts["engine"] in ("cycles","cycles-cpu"):
    r.engine = "CYCLES"
    if opts["engine"] == "cycles-cpu":
        scene.cycles.device = "CPU"
    else:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = "GPU"
    scene.cycles.samples = int(opts["samples"] or 64)
    scene.cycles.use_denoising = True
else:
    r.engine = "BLENDER_EEVEE"
    ee = scene.eevee
    ee.taa_render_samples = int(opts["samples"] or 32)
    for attr, val in (("use_raytracing", True), ("use_shadows", True), ("use_gtao", True), ("shadow_pool_size", "1024")):
        if hasattr(ee, attr):
            setattr(ee, attr, val)

if opts["blend"]:
    scene.frame_set(min(N, round(float(opts.get("open-at", 0))*FPS)+1))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.overlay.show_overlays = False
                area.spaces.active.shading.color_type = "MATERIAL"
                area.spaces.active.shading.background_type = "WORLD"
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "scene.blend"))

if opts["stills"]:
    os.makedirs(os.path.join(OUT, "stills"), exist_ok=True)
    for t in (float(x) for x in opts["stills"].split(",")):
        f = min(N, int(round(t * B["fps"])) + 1)
        scene.frame_set(f)
        r.filepath = os.path.join(OUT, "stills", f"t{t:07.2f}.png")
        bpy.ops.render.render(write_still=True)
        print("still", r.filepath)
else:
    bpy.ops.render.render(animation=True)
print("done", scene.frame_start, scene.frame_end)
