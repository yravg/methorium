# cad-swarm-player & `seq-to-dxf`

Standalone full-Rust (`eframe` / `egui`) **DXF + live-stream multi-cursor CAD swarm player** and **Methorium `.seq.json` → 2D AutoCAD/ZWCAD Method-Statement DXF compiler**, paired with **SolidCraft** (`solidcraft-cli mcp --headless`), **LoriCAD**, **OpenCADStudio**, and **Freefall** (`walidboulanouar/freefall`).

## Quick start (native Rust & macOS `.app`)

```bash
# Open directly on a Methorium procedure (.seq.json) with live step & sheet switcher
cargo run --release -- --seq ../samples/jacket-lift.seq.json --step s3 --sheet combined --duration 11

# Or build & install ~/Applications/CadSwarmPlayer.app (auto-stops stale instances)
./scripts/make-app.sh
open ~/Applications/CadSwarmPlayer.app
```

## Compile Methorium `.seq.json` procedures to AutoCAD/ZWCAD A3 `.dxf` sheets

`seq_to_dxf` links `methorium-engine` (`../engine-rs`) directly so crane slew centre, working radius, boom angle, two-block margin, 4-leg sling angles, rigging drop, CoG envelope, barge grillage/sea-fastening, waterline, seabed target box, SWL utilisation `%`, and domain `Findings` match the 3D timeline compiler bit-for-bit:

```bash
# Compile Step s3 (lift-off & 5 m hold) Lift Elevation to A3 DXF + stream live to running player:
cargo run --release -- --compile-seq ../samples/jacket-lift.seq.json \
  --step s3 --sheet elevation --out /tmp/jacket-s3-elevation.dxf --stream

# Compile all 10 steps as Combined (Elevation + Barge Deck/Slew Plan) sheets:
cargo run --release -- --compile-seq ../samples/jacket-lift.seq.json \
  --step all --sheet combined --out-dir /tmp/jacket-sheets

# Compile in 1:1 true millimetre model space (1 m = 1000 mm) for 1:1 AutoCAD DIST / PDF diffing:
cargo run --release -- --compile-seq ../samples/jacket-lift.seq.json \
  --step s3 --sheet deck-plan --space model-mm --scale 1:500 --out /tmp/jacket-s3-model.dxf
```

Each exported `.dxf` includes:
- Full `HEADER` (`$ACADVER = AC1009`, `$EXTMIN`/`$EXTMAX`, `$LIMMIN`/`$LIMMAX`, `$LTSCALE`, `$TEXTSTYLE = ENGINEERING`)
- Full `TABLES` (`LTYPE` with `CONTINUOUS`, `CENTER`, `HIDDEN`, `PHANTOM`; 12 named `LAYER` records with standard AutoCAD ACI colors; `STYLE` with `ENGINEERING` width factor `0.85`)
- ISO A3 border (`420 × 297 mm`, `1..8` / `A..F` grid zones), Lift & SWL Utilisation schedule, Notes & Assumed-Values legend, Rigging/Equipment BOM table, bottom-up Revision block, and Title block (`FICTIONAL SAMPLE` enforced inside the repository; optional `<name>.cad.json` sidecar supported for local untracked validation pilots).

## Live streaming & MCP server (`bridge/freefall_cad_mcp.py`)

```bash
# Compile & live-stream a .seq.json step via the Python bridge (auto-discovers player port):
python3 bridge/freefall_cad_mcp.py compile-seq ../samples/jacket-lift.seq.json --step s3 --sheet combined --out /tmp/s3.dxf

# Stream any existing .dxf file live:
python3 bridge/freefall_cad_mcp.py stream-dxf /tmp/s3.dxf

# Run as an MCP server (2D mechanical tools + 3D SolidCraft + compile_seq_dxf):
python3 bridge/freefall_cad_mcp.py mcp --allow-path /tmp
```
