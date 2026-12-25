"""Check the jacket CAD contract and map Gmsh MSH 2.2 line cells to CAD IDs."""

import itertools
import math
import subprocess


def check(ok, message):
    if not ok:
        raise ValueError(message)


def positive(value):
    check(
        type(value) in (float, int) and math.isfinite(value) and value > 0,
        "expected a positive finite number",
    )
    return value


def point(p):
    xyz = tuple(p[k] for k in "xyz")
    check(all(type(x) in (int, float) and math.isfinite(x) for x in xyz), "invalid point")
    return xyz


def geometry(cad):
    r = cad["recipe"]
    check(
        cad["fictional"] is True
        and r["fictional"] is True
        and isinstance(cad["id"], str)
        and cad["id"]
        and cad["id"] == r["id"],
        "expected matching fictional CAD and recipe",
    )
    n = r["levels"]
    check(type(n) is int and 2 <= n <= 10, "expected 2..10 ring planes")
    h, rho, mat, thick, sling = map(
        positive, (r["height"], r["density"], r["mudmat"], r["matThickness"], r["slingLength"])
    )
    bx, bz = map(positive, r["baseBay"])
    tx, tz = map(positive, r["topBay"])
    check(
        r["legDiameter"] <= mat <= min(bx, bz) and sling > math.hypot(tx, tz) / 2,
        "invalid mat or sling dimensions",
    )
    for side, sign, y in [("min", -1, 0), ("max", 1, h)]:
        expected_bounds = (sign * (bx + mat) / 2, y, sign * (bz + mat) / 2)
        check(math.dist(point(cad["bounds"][side]), expected_bounds) < 1e-7, "CAD bounds mismatch")
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    points = [
        (sx * (bx + (tx - bx) * t) / 2, h * t, sz * (bz + (tz - bz) * t) / 2)
        for t in (k / (n - 1) for k in range(n))
        for sx, sz in corners
    ]

    def joint(p):
        ids = [i for i, q in enumerate(points) if math.dist(p, q) < 1e-7]
        check(len(ids) == 1, "point is not a unique recipe joint")
        return ids[0]

    check(
        [joint(point(p)) for p in cad["liftPoints"]] == list(range(4 * n - 4, 4 * n)),
        "lift points must be ordered top corners",
    )
    # Validate the whole topology, not just a count. Mid-X crossings are not joints.
    expected = {}
    for i in range(4):
        leg = list(range(i, 4 * n, 4))
        expected[frozenset((leg[0], leg[-1]))] = leg
        for a in leg:
            b = a - i + (i + 1) % 4
            expected[frozenset((a, b))] = [a, b]
            if a >= 4:
                expected[frozenset((a - 4, b))] = [a - 4, b]
                expected[frozenset((a, b - 4))] = [a, b - 4]
    members = cad["members"]
    check(len(members) == len(expected), "CAD member count mismatch")
    coords, lines, areas = {}, [], {}
    for m in members:
        name = m["id"]
        check(isinstance(name, str) and name and name not in areas, "missing or duplicate member ID")
        a, b = (point(m[k]) for k in ("a", "b"))
        i, j = joint(a), joint(b)
        coords.update({i: a, j: b})
        path = expected.pop(frozenset((i, j)), None)
        check(path, "duplicate or unexpected CAD member")
        kind = "leg" if i % 4 == j % 4 else "brace"
        d, w = positive(m["diameter"]), positive(m["wall"])
        check(
            w < d / 2 and d == r[kind + "Diameter"] and w == r[kind + "Wall"],
            "invalid tube or recipe mismatch",
        )
        areas[name] = math.pi * w * (d - w)
        lines.extend((u, v, name) for u, v in itertools.pairwise(path))
    return coords, lines, areas, rho, mat * mat * thick


def run(args, out):
    log = out / (args[0] + ".log")
    with log.open("w") as stream:
        subprocess.run(args, cwd=out, check=True, stdout=stream, stderr=subprocess.STDOUT, timeout=60)
    text = log.read_text()
    check("Error" not in text and "*ERROR" not in text, f"see {log}")
    return text


def mesh(coords, lines, out):
    geo = [
        f"Point({i + 1}) = {{{x:.16g},{y:.16g},{z:.16g}}};" for i, (x, y, z) in sorted(coords.items())
    ]
    geo.extend(f"Line({k}) = {{{a + 1},{b + 1}}};" for k, (a, b, _) in enumerate(lines, 1))
    geo.append("Transfinite Curve {:} = 2;")  # extra free pin nodes would introduce mechanisms
    (out / "model.geo").write_text("\n".join(geo) + "\n")
    run(["gmsh", "-1", "model.geo", "-format", "msh2", "-o", "model.msh", "-nt", "1"], out)
    msh = (out / "model.msh").read_text().splitlines()

    def rows(section):
        start = msh.index("$" + section) + 1
        return [row.split() for row in msh[start + 1 : start + 1 + int(msh[start])]]

    nodes = {int(i): tuple(map(float, xyz)) for i, *xyz in rows("Nodes")}
    check(len(nodes) == len(coords), "unexpected Gmsh node count")
    ids = {i: next(k for k, q in nodes.items() if math.dist(p, q) < 1e-7) for i, p in coords.items()}
    check(len(set(ids.values())) == len(nodes), "Gmsh merged distinct joints")
    cells = {}
    for row in rows("Elements"):
        eid, typ, nt, *tags = map(int, row)
        if typ == 15:  # point entity
            continue
        check(typ == 1 and nt >= 2 and 1 <= tags[1] <= len(lines), "unexpected mesh cell")
        a, b, name = lines[tags[1] - 1]
        u, v = tags[nt:]
        check({u, v} == {ids[a], ids[b]}, "Gmsh connectivity mismatch")
        cells[eid] = (u, v, name)
    check(len(cells) == len(lines) == len(set(cells.values())), "incomplete mesh")
    return nodes, cells, ids
