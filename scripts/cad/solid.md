# Optional offline OCCT solids

Run from the repository root. This adapter reads a **bare fictional Cad JSON** from the jacket generator, not a Procedure, Recipe, simulation or saved workspace. Do not install Python packages globally. The viewer, build and npm tests do not use Python or OCCT.

```sh
# One-time setup. Tested on Apple silicon with /opt/homebrew/bin/python3.11.
work=$(mktemp -d)
python3.11 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install --only-binary=:all: cadquery-ocp-novtk==7.9.3.1.1

# Everything below runs offline.
"$py" tests/test_solids.py
"$py" scripts/cad/solid.py /path/to/jacket.cad.json --out "$work/jacket"
ls -lh "$work/jacket"
```

For an air-gapped install, on a matching OS, architecture and Python version, run `python3.11 -m pip download --only-binary=:all: -d wheels cadquery-ocp-novtk==7.9.3.1.1`, transfer `wheels/` and add `--no-index --find-links wheels` to the install command. No VTK, build123d or network service is required.

`--out` must be a **new directory**. Copy the four outputs together. Coordinates are local to the jacket base centre, not world placement or mean sea level. Frames are right-handed.

- `assembly.step`: separate analytic STEP products, names = IDs, millimetres `(1000x, -1000z, 1000y)` = east, north, up.
- `assembly.brep`: exact OCCT compound in the same axes and numeric millimetres. Native BREP has no unit or name metadata. `manifest.json` maps each ID to its **zero-based direct child** `brepIndex` before any reordering by other software.
- `assembly.glb`: triangulated preview, named nodes, metres `(x, y, z)` = east, up, south, matching the input. Meshing uses 2 mm linear and 0.2 rad angular deflection settings. Use STEP or BREP for measurement.
- `manifest.json`: fictional source ID, recipe, frames and parts. Use `parts[].id` across revisions, not array offsets or face numbers. Every `members[].id` is retained verbatim (unique ASCII letters, digits, `.`, `_`, `:`, `-`). Reserved context IDs: `plate-1` to `plate-4`, `sling-1` to `sling-4`, `spreader-1` to `spreader-4`, `hoist`, `boom`, `barge`.

## Interpretation

The adapter consumes validated generator output; it does not regenerate the jacket or verify the whole source schema. Each member is a hollow circular cylinder from `a` to `b` using its own diameter and radial wall. Four square mudmat plates use `baseBay`, `mudmat` and `matThickness` and rise from y=0 in lift-point order (−x/−z, +x/−z, +x/+z, −x/+z). The default 44 members give 59 solids. Sum **member and plate only** for gross steel. Ends are square to the axes. Overlaps are intentional: no coping, joint deductions, welds, clearances or clash checks.

The rest is original illustrative context, not fabrication geometry, simulation input or a verified lift arrangement. Four straight Ø0.12 m slings of `slingLength` run to a centred hook; four Ø0.36 m spreader rails intersect them halfway up. An 8 m hoist and simple Ø1.6 m boom from `(0,15,-40)` show the lead. The crane vessel and fittings are omitted. A fixed 90 × 28 × 8 m barge envelope has its deck at y=0; it does not resize to fit larger jackets. Do not use the scene for construction or lift approval.

## Focus variants

For **Save variant** files, build the Rust CLI and use the explicit variant option. Use the Python environment above and an unused destination.

```sh
cargo build --release --locked --manifest-path engine-rs/Cargo.toml --bin methorium
"$py" scripts/cad/solid.py --parts /path/to/jacket.parts.json --out "$work/edited"
```

The script calls Rust on a snapshot, then uses each member and plate from that result. The manifest records the original variant, resolved dimensions, dry mass in tonnes and centre of gravity in the viewer frame in metres. Only the 44 members and four plates contribute to the default steel total. All 59 solids remain in the export. See [ADR 0013](../../docs/adr/0013-focus-part-variants.md).

For an edited **CAD manifest** from the linked editor, use the ordinary positional input without `--parts`. The same release CLI rebuilds the edits and rejects stale resolved fields before exporting. The OCCT manifest describes geometry only. Retain the separate Procedure and simulation manifests for analysis. See [linked lift](../../docs/handoff/linked-lift.md).

## Build mode

To omit illustrative rigging, boom and barge, use `--jacket-only`. An applied Build manifest contains `edits.frame.edges`. The linked path asks native Rust to regenerate the members and plates, including the drawn connections, and compares them to the incoming geometry before export.

```sh
"$py" scripts/cad/solid.py screenshots/build/cad.json --jacket-only --out "$work/custom"
```

The optional [Build host](../../docs/handoff/jacket-build.md) also exposes this export under Files. It serves just the generated app on a random IPv4 loopback port. It accepts same-origin JSON with explicit edits, verifies the source through the same CLI and creates the ZIP in temporary storage. It does not serve files from the working directory. Stop with Control-C.
