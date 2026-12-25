"""Fictional CAD jacket: linear suspended self-weight, not sling or joint design."""

import argparse
import json
import math
import subprocess
import sys
from pathlib import Path

from mesh import check, geometry, mesh, point, positive, run

E = 210e9
G = 9.80665


def deck(nodes, cells, areas, supports, weights, out):
    lines = ["*NODE,NSET=ALLN"]
    lines.extend(f"{i},{x:.12g},{y:.12g},{z:.12g}" for i, (x, y, z) in nodes.items())
    lines += ["*MATERIAL,NAME=STEEL", "*ELASTIC", f"{E:.6E},0.3"]
    # Numeric set names only. Never interpolate user text into Gmsh or CCX input.
    for k, area in enumerate(dict.fromkeys(areas.values())):
        lines.append(f"*ELEMENT,TYPE=T3D2,ELSET=TUBE{k}")
        lines.extend(f"{e},{a},{b}" for e, (a, b, m) in cells.items() if areas[m] == area)
        lines += [f"*SOLID SECTION,ELSET=TUBE{k},MATERIAL=STEEL", f"{area:.12E}"]
    lines += ["*ELSET,ELSET=BARS", *[str(e) for e in cells], "*BOUNDARY"]
    lines += [f"{i},1,3" for i in supports]
    lines += ["*STEP", "*STATIC", "*CLOAD"]
    lines += [f"{i},2,{-w:.12E}" for i, w in weights.items() if w]
    lines += ["*NODE PRINT,NSET=ALLN", "U,RF", "*EL PRINT,ELSET=BARS", "S", "*END STEP"]
    (out / "model.inp").write_text("\n".join(lines) + "\n")


def read_dat(path, nodes, cells):
    u, forces = {}, {}
    stress = {e: [] for e in cells}
    section = None
    for line in path.read_text().splitlines():
        row = line.split()
        if not row:
            continue
        if not row[0].isdigit():
            section = row[0]
            continue
        i = int(row[0])
        numbers = list(map(float, row[1:]))
        check(all(map(math.isfinite, numbers)), "non-finite result")
        if section == "stresses":
            stress[i].append(numbers[1:])
        elif section in ("displacements", "forces"):
            check(len(numbers) == 3, "incomplete nodal vector")
            (u if section == "displacements" else forces)[i] = numbers
    check(u.keys() == forces.keys() == nodes.keys(), "incomplete CCX nodes")
    check(all(len(samples) == 8 for samples in stress.values()), "incomplete T3D2 stress output")
    return u, forces, stress


def truss(nodes, cells, areas, supports, weights, out):
    deck(nodes, cells, areas, supports, weights, out)
    log = run(["ccx", "model"], out)
    check("Job finished" in log and "singular" not in log.lower(), "CCX failed: see ccx.log")
    u, forces, stress = read_dat(out / "model.dat", nodes, cells)
    # RF is the internal nodal resultant. Subtract the applied CLOAD at restrained DOFs.
    reactions = [(forces[i][0], forces[i][1] + weights[i], forces[i][2]) for i in supports]
    load = sum(weights.values())
    imbalance = math.dist([sum(axis) for axis in zip(*reactions)], (0, load, 0)) / load
    check(imbalance < 1e-5, "support force balance failed")
    axial = {}
    internal = {i: [0.0, 0.0, 0.0] for i in nodes}
    for e, (a, b, name) in cells.items():
        length = math.dist(nodes[a], nodes[b])
        x, y, z = direction = [(q - p) / length for p, q in zip(nodes[a], nodes[b])]
        # CCX expands a T3D2 to a brick. Average n^T S n over its eight points.
        values = [
            xx * x * x + yy * y * y + zz * z * z + 2 * (xy * x * y + xz * x * z + yz * y * z)
            for xx, yy, zz, xy, xz, yz in stress[e]
        ]
        axial[e] = sum(values) / len(values)
        predicted = E * sum(d * (q - p) for d, p, q in zip(direction, u[a], u[b])) / length
        check(
            math.isclose(axial[e], predicted, rel_tol=2e-4, abs_tol=100),
            f"stress-strain consistency failed on element {e}: {axial[e]} vs {predicted} Pa",
        )
        for k, d in enumerate(direction):
            component = areas[name] * axial[e] * d
            internal[a][k] -= component
            internal[b][k] += component
    # Independently assemble the bar forces and check each joint's equilibrium.
    for i in nodes:
        internal[i][1] += weights[i]
    for i, reaction in zip(supports, reactions):
        internal[i] = [f - r for f, r in zip(internal[i], reaction)]
    residual = max(math.hypot(*v) for v in internal.values()) / load
    check(residual < 1e-5, "member force equilibrium failed")
    return u, axial, reactions, imbalance, residual


def xyz(values, scale):
    return {k: v * scale for k, v in zip("xyz", values)}


def solve(cad, daf, out):
    check(positive(daf) >= 1, "DAF must be at least one")
    coords, lines, areas, rho, mat_volume = geometry(cad)
    nodes, cells, ids = mesh(coords, lines, out)
    feet = [ids[i] for i in range(4)]
    supports = [ids[i] for i in range(len(nodes) - 4, len(nodes))]
    volumes = {i: mat_volume if i in feet else 0 for i in nodes}
    for a, b, m in cells.values():
        half = areas[m] * math.dist(nodes[a], nodes[b]) / 2
        volumes[a] += half
        volumes[b] += half
    volume = sum(volumes.values())
    check(
        math.isclose(volume, positive(cad["volume"]), rel_tol=1e-6)
        and math.isclose(volume * rho, positive(cad["mass"]), rel_tol=1e-6),
        "CAD volume or mass mismatch",
    )
    # CAD mats have a centroid above their lumped load point. Restore it for the CoG check.
    moment = (
        sum(v * nodes[i][1] for i, v in volumes.items())
        + 4 * mat_volume * cad["recipe"]["matThickness"] / 2
    )
    check(math.dist(point(cad["cog"]), (0, moment / volume, 0)) < 1e-5, "CAD centre of gravity mismatch")
    weights = {i: v * rho * 1000 * G * daf for i, v in volumes.items()}
    u, axial, reactions, imbalance, residual = truss(nodes, cells, areas, supports, weights, out)
    disp = {i: math.hypot(*v) * 1000 for i, v in u.items()}
    members = []
    for name in areas:
        ids = [e for e, (_, _, m) in cells.items() if m == name]
        peak = max((axial[e] for e in ids), key=abs)
        movement = max(disp[i] for e in ids for i in cells[e][:2])
        members.append(
            {"id": name, "stressMPa": peak / 1e6, "displacementMm": movement, "elements": ids}
        )
    versions = subprocess.check_output(
        ["dpkg-query", "-W", "-f=${Package} ${Version}\n", "gmsh", "calculix-ccx"], text=True
    )
    return {
        "fictional": True,
        "id": cad["id"],
        "recipe": cad["recipe"],
        "method": "gmsh-calculix",
        "debianPackages": dict(line.split() for line in versions.splitlines()),
        "elasticModulusPa": E,
        "gravityMS2": G,
        "loadCase": "suspended-gravity",
        "daf": daf,
        "appliedWeightKN": sum(weights.values()) / 1000,
        "mesh": {"nodes": len(nodes), "elements": len(cells)},
        "reactionsKN": [xyz(v, 0.001) for v in reactions],
        "maxJointResidualRatio": residual,
        "relativeForceImbalance": imbalance,
        "maxAbsStressMPa": max(map(abs, axial.values())) / 1e6,
        "maxDisplacementMm": max(disp.values()),
        "members": members,
        "nodes": [
            {"id": i, "positionM": xyz(p, 1), "displacementMm": xyz(u[i], 1000)}
            for i, p in nodes.items()
        ],
        "elements": [
            {"id": e, "nodes": [a, b], "memberId": m, "stressMPa": axial[e] / 1e6}
            for e, (a, b, m) in cells.items()
        ],
        "limitations": [
            "Fictional linear static screening only. All four lift points fixed in XYZ; not slings.",
            "Axial pin joints; no bending, joint stresses, buckling or capacity checks.",
            "Lumped dry weight including mudmats. No buoyancy, current, contact or dynamics.",
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cad", type=Path, nargs="?", default=Path("cad.json"))
    parser.add_argument("output", type=Path, nargs="?", default=Path("fea"))
    parser.add_argument("--daf", default="1.0", help="static load multiplier >= 1 (default: 1)")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    result = args.output / "result.json"
    check(args.cad.resolve() != result.resolve(), "input and output must differ")
    result.unlink(missing_ok=True)
    data = solve(json.loads(args.cad.read_text()), float(args.daf), args.output)
    tmp = result.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    tmp.replace(result)
    print(
        f"{result}: {len(data['members'])} members; {data['maxAbsStressMPa']:.6g} MPa peak axial, "
        f"{data['maxDisplacementMm']:.6g} mm max displacement"
    )


if __name__ == "__main__":
    try:
        main()
    except (
        ValueError,
        KeyError,
        TypeError,
        OSError,
        OverflowError,
        StopIteration,
        subprocess.SubprocessError,
    ) as err:
        sys.exit(f"FEA failed: {err}")
