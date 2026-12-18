# cad-swarm-player

Standalone full-Rust (`eframe` / `egui`) **DXF + live-stream multi-cursor CAD swarm player** designed to pair with pure-Rust open-source CAD apps (**LoriCAD**, **OpenCADStudio**, **SolidCraft**) and **Freefall** (`walidboulanouar/freefall`) voice/screen control on macOS.

## Quick start (native Rust)

```bash
cargo run --release
```

What you get immediately:
- Loads a built-in real mechanical drawing (`Precision_Drive_H48.dxf` — longitudinal shaft assembly, end flange Section B-B, splined hub D-D, bearing seat C-C, 45° section hatching, dimensions, and BOM table).
- Animates **4–32 parallel glowing agent cursors** (`CD-01`..`CD-32`) with curved Bézier flight trails across 4 phases (`LAYOUT / AXES` → `SOLIDS / FEATURES` → `SECTION HATCHING` → `DIMENSIONS / BOM`).
- Click **Export DXF** (or run `cargo run --release -- --generate-sample Precision_Drive_H48.dxf`) to write a real R12 ASCII `.dxf` file that opens cleanly in **LoriCAD**, **OpenCADStudio**, **SolidCraft**, AutoCAD, or QCAD.
- Drag-and-drop **any `.dxf` file** onto the window (or pass `--dxf path/to/file.dxf`) to replay it with the multi-cursor swarm.

## Wire up live streaming (TCP JSONL on `127.0.0.1:7890`)

Keep `cad-swarm-player` running, then stream real entities into it from another terminal:

```bash
# Test a simulated Freefall voice command live:
python3 bridge/freefall_cad_mcp.py demo-voice "Draft a 12-bolt flange OD 190mm"

# Or stream any real .dxf saved by LoriCAD / OpenCADStudio / SolidCraft:
python3 bridge/freefall_cad_mcp.py stream-dxf Precision_Drive_H48.dxf
```

## Pairing with Freefall + a pure-Rust CAD app

1. **Install Freefall** (`walidboulanouar/freefall`) on macOS (`make app` or the DMG release) and grant Accessibility + Screen Recording permissions to `Freefall.app`.
2. **Start your pure-Rust CAD app with MCP enabled**:
   - **LoriCAD**: `cargo run --release -p loricad-app` + `loricad-mcp`
   - **OpenCADStudio**: `OpenCADStudio --mcp`
   - **SolidCraft**: `solidcraft --control 7878` + `solidcraft-cli mcp --connect 127.0.0.1:7878`
3. **Connect Freefall**:
   - Put Freefall in **Private mode** scoped to your CAD window (or drive via MCP) so you can hold `Control + Space` and speak drafting instructions.
   - Whenever the Rust CAD app writes or exports the updated `.dxf`, run `bridge/freefall_cad_mcp.py stream-dxf <file.dxf>` (or emit JSONL `add_entity` messages directly to `127.0.0.1:7890`) so `cad-swarm-player` animates the real geometry live.

## Live JSONL protocol (`127.0.0.1:7890`)

Each newline-delimited JSON object matches `StreamMessage` in `src/model.rs`:

```json
{"op":"reset","title":"Shaft_Assembly.dxf"}
{"op":"add_entity","layer":"AXES","phase":"layout_axes","geometry":{"kind":"line","x1":0,"y1":0,"x2":200,"y2":0,"dashed":true}}
{"op":"add_entity","layer":"FLANGE","phase":"solids_features","geometry":{"kind":"circle","cx":100,"cy":0,"r":45}}
{"op":"set_status","text":"Committed to LoriCAD MCP"}
```

## Changes after the first build (18 Dec 2026)

- **Compile fix.** `step_swarm` hit 4 borrow-checker errors (`E0499`) in `src/app.rs`
  (it was written without a Rust toolchain); it now collects the new position/state and
  writes them back after the agent state borrow ends. `cargo build --release` passes.
- **Port fallback.** If the listen port (7890) is taken, the stream listener tries the next
  ports (7891, 7892 …) and the ribbon/footer show the address actually bound.
- **`--screenshot <png>` / `--screenshot-delay <secs>`.** After the delay the app grabs its
  own framebuffer (egui screenshot) and writes a PNG, then closes — used for verification.
- **App bundle.** `scripts/make-app.sh` installs `~/Applications/CadSwarmPlayer.app`
  (needed to open it via Finder or computer-use tools).
- **stdio MCP proxy in the bridge.** `bridge/freefall_cad_mcp.py mcp` is a small MCP server
  (tools: `draw_line`, `draw_circle`, `add_hatch`, `add_text`, `reset`, `export_dxf`, `status`).
  Each drawing call is mirrored to the running player (TCP JSONL) and applied to a headless
  SolidCraft session (`solidcraft-cli mcp --headless`, found via `$SOLIDCRAFT_CLI` or PATH).
- **Lossless DXF export merge.** SolidCraft's `sketch.export_dxf` intentionally omits construction
  geometry and has no sketch `TEXT` entity (`drawing.export` is for 3D-projected drawing sheets).
  `export_dxf` now exports SolidCraft's real parametric profile geometry first and injects the
  recorded centerlines (`AXES`), radial hatches (`HATCH`), and annotations (`DIM`) into the DXF
  `ENTITIES` section before streaming the complete `.dxf` back into the player (and works in
  `--no-backend` mode too).

```bash
# terminal 1: the player (port shown in the footer)
cargo run --release

# any MCP client: point it at the bridge (stdio)
python3 bridge/freefall_cad_mcp.py --port 7890 mcp --allow-path /tmp
```

MCP client config (e.g. Claude Code / Cursor):

```json
{ "mcpServers": { "cad-swarm": { "command": "python3",
  "args": ["/Users/ricodmarlon/Developer/github/yravg/Methorium/cad-swarm-player/bridge/freefall_cad_mcp.py",
           "--port", "7890", "mcp", "--allow-path", "/tmp"] } } }
```
