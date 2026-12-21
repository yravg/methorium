# cad-swarm-player

Standalone full-Rust (`eframe` / `egui`) **DXF + live-stream multi-cursor CAD swarm player** paired with **SolidCraft** (`solidcraft-cli mcp --headless`), **LoriCAD**, **OpenCADStudio**, and **Freefall** (`walidboulanouar/freefall`) voice/screen control on macOS.

## Quick start (native Rust & macOS `.app`)

```bash
# Run directly (or with target-duration auto-pacing so any drawing finishes in ~11s)
cargo run --release -- --duration 11

# Or build & install ~/Applications/CadSwarmPlayer.app (auto-stops stale instances)
./scripts/make-app.sh
open ~/Applications/CadSwarmPlayer.app
```

What you get immediately:
- Loads a built-in real mechanical drawing (`Precision_Drive_H48.dxf` — longitudinal shaft assembly, end flange Section B-B, splined hub D-D, bearing seat C-C, 45° section hatching, dimensions, and BOM table).
- Animates **4–32 parallel glowing agent cursors** (`CD-01`..`CD-32`) with curved Bézier flight trails across 4 phases (`LAYOUT / AXES` → `SOLIDS / FEATURES` → `SECTION HATCHING` → `DIMENSIONS / BOM`).
- **`⏱ 11s Pace` toggle (`--duration <secs>`)**: Dynamically scales swarm speed so both a 40-entity live sketch and a 2,600-entity full assembly play out smoothly in ~11 seconds.
- **Auto-port endpoint discovery**: Writes the bound `host:port` and PID to `/tmp/cad-swarm-player-endpoint.json` on startup and cleans it up on exit, so `bridge/freefall_cad_mcp.py` finds the live window automatically without `--port` flags.
- Click **Export DXF** (or run `cargo run --release -- --generate-sample Precision_Drive_H48.dxf`) to write a real R12 ASCII `.dxf` file, or drag-and-drop **any `.dxf` file** onto the window to replay it.

## Live streaming & MCP server (`bridge/freefall_cad_mcp.py` v0.3.0)

With `cad-swarm-player` open (no `--port` flag needed — auto-discovered via `/tmp/cad-swarm-player-endpoint.json` or `{"op":"ping"}` probe across `7890..7899`):

```bash
# Test a simulated Freefall voice command live:
python3 bridge/freefall_cad_mcp.py demo-voice "Draft a 12-bolt flange OD 190mm"

# Stream any real .dxf saved by SolidCraft / LoriCAD / OpenCADStudio:
python3 bridge/freefall_cad_mcp.py stream-dxf Precision_Drive_H48.dxf

# Run as an MCP server (auto-discovers player port + solidcraft-cli):
python3 bridge/freefall_cad_mcp.py mcp --allow-path /tmp
```

### MCP tools exposed (`v0.3.0`)

| Tool | What it does |
| :--- | :--- |
| `draw_line`, `draw_circle`, `draw_arc`, `draw_polyline` | Mirrors primitive to `cad-swarm-player` and draws it in SolidCraft (`sketch.line`, `sketch.circle.center`, `sketch.arc.center_point`) |
| `draw_bolt_circle` | Draws `count` bolt holes on `pcd_radius` + optional PCD centerline & crosshairs in one atomic SolidCraft `batch` |
| `add_hatch` | Draws radial section hatching (`SECTION HATCHING` phase + SolidCraft construction lines + DXF export merge) |
| `add_dimension` | Generates extension lines, dimension line with ticks, and formatted label (`DIMENSIONS / BOM` phase + DXF export merge) |
| `add_text` | Places text/BOM notes (`DIMENSIONS / BOM` phase + DXF export merge) |
| `extrude` | Finishes the 2D sketch and runs `solid.extrude` (`new` / `join` / `cut` / `intersect`), keeping nested inner loops as holes |
| `export_step` | Exports the 3D B-rep solid to `.step`, `.stl`, `.glb`, or `.3mf` via SolidCraft `file.export` |
| `export_view_dxf` | Projects the 3D solid from an orthographic camera (`iso`, `front`, `top`, `right`, or custom `yaw`/`pitch`, `fov: 0`) via `file.export_view_dxf` and streams the projected `LINE`/`LWPOLYLINE` curves live into `cad-swarm-player` |
| `export_dxf` | Exports the 2D SolidCraft sketch (`sketch.export_dxf`), merges centerlines/hatches/dimensions/text, and streams it back into the player |
| `set_pacing`, `reset`, `status` | Sets target playback duration, resets player + SolidCraft design, or reports live connection/body status |

### MCP client config (Freefall / Claude Code / Cursor)

```json
{
  "mcpServers": {
    "cad-swarm": {
      "command": "python3",
      "args": [
        "/Users/ricodmarlon/Developer/github/yravg/Methorium/cad-swarm-player/bridge/freefall_cad_mcp.py",
        "mcp",
        "--allow-path",
        "/tmp"
      ]
    }
  }
}
```
