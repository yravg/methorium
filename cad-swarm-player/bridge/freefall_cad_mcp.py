#!/usr/bin/env python3
"""
Freefall -> Real Rust CAD (SolidCraft / LoriCAD / OpenCADStudio) + CAD Swarm Player bridge (v0.3.0).

Capabilities:
1. Auto-Port Discovery:
   Reads `/tmp/cad-swarm-player-endpoint.json` written by `cad-swarm-player` (or probes
   `127.0.0.1:7890..7899` via a non-destructive `{"op":"ping"}` handshake) when `--port 0`
   (the default) is used—so you never hit stale-port mismatches.

2. Richer 2D Mechanical MCP Tools (mirrored live to player + executed in SolidCraft):
   - `draw_line`, `draw_circle`, `draw_arc`, `draw_polyline`
   - `draw_bolt_circle` (N holes on a pitch circle + optional dashed PCD centerline in one call)
   - `add_hatch` (radial section hatching)
   - `add_dimension` (extension lines, dimension line with ticks, and formatted label)
   - `add_text`, `set_pacing`, `reset`, `export_dxf`, `status`

3. Real 3D Parametric SolidCraft Workflow:
   - `extrude`: finishes active sketch and runs `solid.extrude` (new/join/cut/intersect, nested holes kept)
   - `export_step`: writes real 3D `.step` / `.stl` / `.glb` / `.3mf` via SolidCraft `file.export`
   - `export_view_dxf`: projects the 3D B-rep solid from an orthographic camera (`iso`, `front`, `top`,
     `right`, or custom `yaw`/`pitch`, `fov: 0`) via `file.export_view_dxf`, parses `LINE` + `LWPOLYLINE`
     curves, and streams the 3D projection live into `cad-swarm-player`!
"""

from __future__ import annotations

import argparse
import glob
import json
import math
import os
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any


ENDPOINT_FILENAME = "cad-swarm-player-endpoint.json"


def candidate_endpoint_files() -> list[Path]:
    paths = [Path(tempfile.gettempdir()) / ENDPOINT_FILENAME, Path("/tmp") / ENDPOINT_FILENAME]
    uniq: list[Path] = []
    for p in paths:
        if p not in uniq:
            uniq.append(p)
    return uniq


def probe_player_port(host: str, port: int, timeout: float = 0.35) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.sendall(b'{"op":"ping"}\n')
        return True
    except OSError:
        return False


def resolve_player_endpoint(host: str, port: int) -> tuple[str, int]:
    """
    If `port > 0`, return `(host, port)` directly.
    If `port == 0` (auto), check `/tmp/cad-swarm-player-endpoint.json` first and verify
    the socket accepts `ping`; otherwise scan `7890..7899` (highest active or first active).
    """
    if port > 0:
        return host, port

    for ep in candidate_endpoint_files():
        if ep.exists():
            try:
                data = json.loads(ep.read_text(encoding="utf-8"))
                addr = str(data.get("addr", ""))
                if ":" in addr:
                    ep_host, ep_port_s = addr.rsplit(":", 1)
                    ep_port = int(ep_port_s)
                    if probe_player_port(ep_host, ep_port):
                        return ep_host, ep_port
            except (OSError, ValueError, json.JSONDecodeError):
                pass

    # Fallback scan across 7890..7899 (prefer newest bound port if stale ones exist,
    # or first reachable port from 7890 upward when clean).
    reachable: list[int] = []
    for cand_port in range(7890, 7900):
        if probe_player_port(host, cand_port):
            reachable.append(cand_port)
    if reachable:
        # The player binds sequentially from 7890 upward when earlier ports are occupied,
        # so the highest reachable port in a contiguous block is the newest live window.
        return host, reachable[-1]

    return host, 7890


def send_jsonl(host: str, port: int, messages: list[dict[str, Any]], delay_s: float = 0.0) -> tuple[str, int]:
    resolved_host, resolved_port = resolve_player_endpoint(host, port)
    with socket.create_connection((resolved_host, resolved_port), timeout=5.0) as sock:
        for msg in messages:
            line = (json.dumps(msg, separators=(",", ":")) + "\n").encode("utf-8")
            sock.sendall(line)
            if delay_s > 0.0:
                time.sleep(delay_s)
    return resolved_host, resolved_port


def parse_ascii_dxf_basic(dxf_path: Path) -> list[dict[str, Any]]:
    """
    ASCII DXF entity extractor for streaming to `cad-swarm-player`.
    Supports LINE, CIRCLE, ARC, LWPOLYLINE, POLYLINE/VERTEX, TEXT, and MTEXT
    (covering both `sketch.export_dxf` and 3D `file.export_view_dxf`).
    """
    lines = dxf_path.read_text(encoding="utf-8", errors="ignore").splitlines()
    pairs: list[tuple[int, str]] = []
    for i in range(0, len(lines) - 1, 2):
        try:
            pairs.append((int(lines[i].strip()), lines[i + 1].strip()))
        except ValueError:
            continue

    in_entities = False
    out: list[dict[str, Any]] = []
    i = 0
    while i < len(pairs):
        code, val = pairs[i]
        if code == 0 and val == "SECTION" and i + 1 < len(pairs) and pairs[i + 1] == (2, "ENTITIES"):
            in_entities = True
            i += 2
            continue
        if code == 0 and val == "ENDSEC" and in_entities:
            break
        if not in_entities:
            i += 1
            continue

        if code == 0:
            etype = val
            j = i + 1
            while j < len(pairs) and pairs[j][0] != 0:
                j += 1
            chunk = pairs[i + 1 : j]
            kv = {c: v for c, v in chunk}
            layer = kv.get(8, "0")
            ltype_upper = kv.get(6, "").upper()
            is_dashed = "CENTER" in ltype_upper or "DASH" in ltype_upper or "HIDDEN" in ltype_upper

            if etype == "LINE":
                out.append(
                    {
                        "op": "add_entity",
                        "layer": layer,
                        "geometry": {
                            "kind": "line",
                            "x1": float(kv.get(10, 0.0)),
                            "y1": float(kv.get(20, 0.0)),
                            "x2": float(kv.get(11, 0.0)),
                            "y2": float(kv.get(21, 0.0)),
                            "dashed": is_dashed,
                        },
                    }
                )
            elif etype == "CIRCLE":
                out.append(
                    {
                        "op": "add_entity",
                        "layer": layer,
                        "geometry": {
                            "kind": "circle",
                            "cx": float(kv.get(10, 0.0)),
                            "cy": float(kv.get(20, 0.0)),
                            "r": float(kv.get(40, 1.0)),
                        },
                    }
                )
            elif etype == "ARC":
                out.append(
                    {
                        "op": "add_entity",
                        "layer": layer,
                        "geometry": {
                            "kind": "arc",
                            "cx": float(kv.get(10, 0.0)),
                            "cy": float(kv.get(20, 0.0)),
                            "r": float(kv.get(40, 1.0)),
                            "start_deg": float(kv.get(50, 0.0)),
                            "end_deg": float(kv.get(51, 90.0)),
                        },
                    }
                )
            elif etype == "LWPOLYLINE":
                closed = (int(kv.get(70, "0") or 0) & 1) != 0
                pts: list[dict[str, float]] = []
                pending_x: float | None = None
                for c, v in chunk:
                    if c == 10:
                        try:
                            pending_x = float(v)
                        except ValueError:
                            pending_x = None
                    elif c == 20 and pending_x is not None:
                        try:
                            pts.append({"x": pending_x, "y": float(v)})
                        except ValueError:
                            pass
                        pending_x = None
                if len(pts) >= 2:
                    out.append(
                        {
                            "op": "add_entity",
                            "layer": "AXES" if is_dashed and layer == "0" else layer,
                            "geometry": {"kind": "polyline", "points": pts, "closed": closed},
                        }
                    )
            elif etype == "POLYLINE":
                closed = (int(kv.get(70, "0") or 0) & 1) != 0
                pts = []
                cursor = j
                while cursor < len(pairs):
                    if pairs[cursor][0] == 0 and pairs[cursor][1] == "SEQEND":
                        cursor += 1
                        while cursor < len(pairs) and pairs[cursor][0] != 0:
                            cursor += 1
                        break
                    if pairs[cursor][0] == 0 and pairs[cursor][1] == "VERTEX":
                        v_end = cursor + 1
                        while v_end < len(pairs) and pairs[v_end][0] != 0:
                            v_end += 1
                        v_kv = {c: v for c, v in pairs[cursor + 1 : v_end]}
                        pts.append({"x": float(v_kv.get(10, 0.0)), "y": float(v_kv.get(20, 0.0))})
                        cursor = v_end
                    else:
                        cursor += 1
                if len(pts) >= 2:
                    out.append(
                        {
                            "op": "add_entity",
                            "layer": layer,
                            "geometry": {"kind": "polyline", "points": pts, "closed": closed},
                        }
                    )
                i = cursor
                continue
            elif etype in ("TEXT", "MTEXT") and kv.get(1):
                content = (
                    kv[1]
                    .replace("\\P", " ")
                    .replace("%%C", "Ø")
                    .replace("%%P", "±")
                )
                out.append(
                    {
                        "op": "add_entity",
                        "layer": layer,
                        "geometry": {
                            "kind": "text",
                            "x": float(kv.get(10, 0.0)),
                            "y": float(kv.get(20, 0.0)),
                            "height": float(kv.get(40, 4.0)),
                            "content": content,
                        },
                    }
                )
            i = j
        else:
            i += 1
    return out


def demo_voice_command(host: str, port: int, prompt: str) -> None:
    """Simulates a Freefall voice command streaming a parametric flange directly into cad-swarm-player."""
    msgs: list[dict[str, Any]] = [
        {"op": "reset", "title": "Freefall_Voice_Flange.dxf"},
        {"op": "set_pacing", "target_duration_secs": 8.0},
        {"op": "set_status", "text": f"Freefall voice -> {prompt}"},
        {
            "op": "add_entity",
            "layer": "AXES",
            "phase": "layout_axes",
            "geometry": {"kind": "line", "x1": -110, "y1": 0, "x2": 110, "y2": 0, "dashed": True},
        },
        {
            "op": "add_entity",
            "layer": "AXES",
            "phase": "layout_axes",
            "geometry": {"kind": "line", "x1": 0, "y1": -110, "x2": 0, "y2": 110, "dashed": True},
        },
    ]

    for r in (95.0, 82.0, 58.0, 32.0):
        msgs.append(
            {
                "op": "add_entity",
                "layer": "FLANGE",
                "phase": "solids_features",
                "geometry": {"kind": "circle", "cx": 0, "cy": 0, "r": r},
            }
        )

    for k in range(12):
        ang = k * math.tau / 12.0
        msgs.append(
            {
                "op": "add_entity",
                "layer": "FASTENERS",
                "phase": "solids_features",
                "geometry": {
                    "kind": "circle",
                    "cx": round(70.0 * math.cos(ang), 3),
                    "cy": round(70.0 * math.sin(ang), 3),
                    "r": 5.5,
                },
            }
        )

    for k in range(32):
        ang = k * math.tau / 32.0
        msgs.append(
            {
                "op": "add_entity",
                "layer": "HATCH",
                "phase": "section_hatching",
                "geometry": {
                    "kind": "line",
                    "x1": round(34.0 * math.cos(ang), 3),
                    "y1": round(34.0 * math.sin(ang), 3),
                    "x2": round(56.0 * math.cos(ang), 3),
                    "y2": round(56.0 * math.sin(ang), 3),
                    "dashed": False,
                },
            }
        )

    msgs.append(
        {
            "op": "add_entity",
            "layer": "DIM",
            "phase": "dimensions_bom",
            "geometry": {
                "kind": "text",
                "x": -85,
                "y": -118,
                "height": 6.5,
                "content": "FLANGE Ø190 / 12xØ11 PCD140 — FREEFALL LIVE",
            },
        }
    )

    r_host, r_port = send_jsonl(host, port, msgs, delay_s=0.025)
    print(f"Streamed {len(msgs)} live CAD events to {r_host}:{r_port}")


# ---------------------------------------------------------------------------
# stdio MCP proxy: 2D mechanical drafting + 3D SolidCraft extrude/STEP/view-DXF
# ---------------------------------------------------------------------------

CLI_CANDIDATE_GLOBS = (
    ".local/bin/solidcraft-cli",
    "Downloads/solidcraft-cli/*/solidcraft-cli",
    "Applications/solidcraft-cli/*/solidcraft-cli",
)


def find_solidcraft_cli() -> str | None:
    """Find the solidcraft-cli binary: $SOLIDCRAFT_CLI, PATH, or ~/.local/bin."""
    env = os.environ.get("SOLIDCRAFT_CLI")
    if env and Path(env).exists():
        return env
    for d in os.environ.get("PATH", "").split(os.pathsep):
        if not d:
            continue
        cand = Path(d) / "solidcraft-cli"
        if cand.exists():
            return str(cand)
    for pattern in CLI_CANDIDATE_GLOBS:
        hits = sorted(glob.glob(str(Path.home() / pattern)))
        if hits:
            return hits[-1]
    return None


def find_cad_swarm_binary() -> str | None:
    """Find compiled cad-swarm-player binary (worktree target/, $CAD_SWARM_BIN, or ~/Applications)."""
    env = os.environ.get("CAD_SWARM_BIN")
    if env and Path(env).exists():
        return env
    crate_root = Path(__file__).resolve().parent.parent
    candidates = [
        crate_root / "target" / "release" / "cad-swarm-player",
        crate_root / "target" / "debug" / "cad-swarm-player",
        Path.home() / "Applications" / "CadSwarmPlayer.app" / "Contents" / "MacOS" / "cad-swarm-player",
    ]
    for c in candidates:
        if c.exists():
            return str(c)
    return None


def run_seq_to_dxf_compiler(
    seq_path: Path,
    step_id: str | None = None,
    sheet: str = "elevation",
    scale: str | None = None,
    space: str = "sheet-mm",
    cad_sidecar: Path | None = None,
    out_path: Path | None = None,
    out_dir: Path | None = None,
    allow_local_non_fictional: bool = False,
) -> dict[str, Any]:
    bin_path = find_cad_swarm_binary()
    if not bin_path:
        raise RuntimeError(
            "cad-swarm-player binary not found; run `cargo build --release` in cad-swarm-player first"
        )
    argv = [
        bin_path,
        "--compile-seq",
        str(seq_path),
        "--sheet",
        sheet,
        "--space",
        space,
        "--json",
    ]
    if step_id:
        argv += ["--step", step_id]
    if scale:
        argv += ["--scale", scale]
    if cad_sidecar:
        argv += ["--cad-sidecar", str(cad_sidecar)]
    if out_path:
        argv += ["--out", str(out_path)]
    elif out_dir:
        argv += ["--out-dir", str(out_dir)]
    if allow_local_non_fictional:
        argv.append("--allow-local-non-fictional")
    proc = subprocess.run(argv, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr.strip() or proc.stdout.strip() or "seq-to-dxf failed")
    return json.loads(proc.stdout.strip())


class SolidCraftBackend:
    """MCP client over `solidcraft-cli mcp --headless` (stdio JSON-RPC)."""

    def __init__(self, cli_path: str | None, allow_paths: list[str], enabled: bool = True):
        self.cli_path = cli_path
        self.allow_paths = allow_paths
        self.enabled = enabled and bool(cli_path)
        self.error = None if self.enabled else "solidcraft-cli not found (set --solidcraft-cli)"
        self.proc: subprocess.Popen[str] | None = None
        self._id = 0
        self.sketch_id: int | None = None
        self.last_sketch_id: int | None = None
        self.body_count: int = 0

    def _next_id(self) -> int:
        self._id += 1
        return self._id

    def start(self) -> None:
        if self.proc is not None or not self.enabled:
            return
        argv = [self.cli_path, "mcp", "--headless"]
        for path in self.allow_paths:
            argv += ["--allow-path", path]
        self.proc = subprocess.Popen(
            argv,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            bufsize=1,
        )
        self._request(
            "initialize",
            {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "freefall-cad-bridge", "version": "0.3.0"},
            },
        )
        self._notify("notifications/initialized")

    def _notify(self, method: str, params: dict | None = None) -> None:
        assert self.proc and self.proc.stdin
        msg: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            msg["params"] = params
        self.proc.stdin.write(json.dumps(msg) + "\n")
        self.proc.stdin.flush()

    def _request(self, method: str, params: dict) -> dict:
        assert self.proc and self.proc.stdin and self.proc.stdout
        mid = self._next_id()
        self.proc.stdin.write(
            json.dumps({"jsonrpc": "2.0", "id": mid, "method": method, "params": params}) + "\n"
        )
        self.proc.stdin.flush()
        while True:
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError("solidcraft-cli exited")
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue
            if msg.get("id") == mid:
                return msg

    def call_tool(self, name: str, arguments: dict) -> dict:
        resp = self._request("tools/call", {"name": name, "arguments": arguments})
        if "error" in resp:
            err = resp["error"]
            raise RuntimeError(f"{name}: {err.get('message', err) if isinstance(err, dict) else err}")
        result = resp.get("result", {})
        content = result.get("content") or []
        text = content[0].get("text", "") if content and isinstance(content[0], dict) else ""
        return {"isError": bool(result.get("isError")), "text": text}

    def command(self, command_id: str, params: dict) -> dict:
        out = self.call_tool("call_command", {"id": command_id, "params": params})
        if out["isError"]:
            raise RuntimeError(out["text"][:500])
        try:
            return json.loads(out["text"])
        except json.JSONDecodeError:
            return {"text": out["text"]}

    def ensure_sketch(self, plane: str = "XY") -> int:
        self.start()
        if self.sketch_id is None:
            r = self.command("sketch.create", {"plane": plane, "name": "SwarmSketch"})
            sid = int(r.get("sketch", (self.last_sketch_id or 0) + 1))
            self.sketch_id = sid
            self.last_sketch_id = sid
        return self.sketch_id

    def finish_sketch_if_open(self) -> None:
        if self.sketch_id is not None:
            try:
                self.command("sketch.finish", {})
            except Exception:  # noqa: BLE001
                pass
            self.sketch_id = None

    def reset(self) -> str:
        self.sketch_id = None
        self.last_sketch_id = None
        self.body_count = 0
        if not self.enabled:
            return self.error or "backend disabled"
        try:
            self.start()
            self.command("file.new", {})
            return "SolidCraft: new design"
        except Exception as e:  # noqa: BLE001
            return f"SolidCraft reset note: {e}"

    def close(self) -> None:
        if self.proc is not None:
            try:
                self.proc.terminate()
            except Exception:  # noqa: BLE001
                pass
            self.proc = None


def build_review(parts):
    """Prepare local, display-only solids for the global 3D Build panel."""
    import math

    def number(value):
        return type(value) in (float, int) and abs(value) <= 100000 and math.isfinite(value)

    if not isinstance(parts, list) or not 1 <= len(parts) <= 2000:
        raise ValueError("Expected 1–2000 parts")
    names = set()
    for part in parts:
        if not isinstance(part, dict) or set(part) - {"id", "shape", "diameter", "a", "b", "hinge"}:
            raise ValueError("Invalid part")
        name = part.get("id")
        if not isinstance(name, str) or not name.strip() or len(name) > 100 or name in names:
            raise ValueError("Invalid or duplicate id")
        if "hinge" in part:
            hinge = part["hinge"]
            if not isinstance(hinge, dict) or set(hinge) - {"axis","pivot","stop","parent"}:
                raise ValueError("Invalid hinge")
            pivot, stop = hinge.get("pivot"), hinge.get("stop")
            if (hinge.get("axis") not in ("X","Y","Z") or not number(stop) or not 0 < abs(stop) <= 180
                    or not isinstance(pivot,list) or len(pivot)!=3 or not all(map(number,pivot))
                    or ("parent" in hinge and hinge["parent"] not in names)):
                raise ValueError("Invalid hinge or parent order")
        names.add(name)
        a, b = part.get("a"), part.get("b")
        for point in (a, b):
            if not isinstance(point, list) or len(point) != 3 or not all(map(number, point)):
                raise ValueError("Invalid coordinate")
        diameter = part.get("diameter")
        if part.get("shape") == "tube" and number(diameter) and 0 < diameter <= 10000 and a != b:
            continue
        if part.get("shape") == "box" and "diameter" not in part and all(x != y for x, y in zip(a, b)):
            continue
        raise ValueError("Invalid geometry")
    return {"parts": parts, "count": len(parts), "units": "m", "up": "Y", "may_issue": False}


def review_diagnostic(name, args):
    from importlib.util import module_from_spec, spec_from_file_location

    root = Path(__file__).resolve().parents[2] / "scripts" / "engineering"
    kind = "viewport" if name == "methorium_viewport" else "rigging_balance"
    spec = spec_from_file_location(kind, root / (kind + ".py"))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    if kind == "viewport":
        return module.inspect_window(**args)
    columns = module.wrench_columns(args["links"], args["centroid"])
    values = module.residual(columns, args["tensions"], args["weight"])
    return {"force": values[:3], "moment": values[3:], "may_issue": False}


def diagnostic_tool(name, description, fields, optional=()):
    number = {"type": "number"}
    schemas = [number]
    for _ in range(3):
        schemas.append({"type": "array", "items": schemas[-1], "maxItems": 10000})
    return {
        "name": name, "description": description,
        "inputSchema": {"type": "object", "additionalProperties": False, "required": [k for k in fields if k not in optional],
                        "properties": {key: schemas[depth] for key, depth in fields.items()}},
    }


MCP_TOOLS: list[dict[str, Any]] = [
    diagnostic_tool("methorium_viewport",
                    "Project model XY anchors into a top viewport. Optional target XY and counterclockwise twist_deg. Subtract model_center in rotated display coordinates. Distances in mm. Paper [w,h], window and title [left,bottom,w,h]. Reject clipped points.",
                    dict(paper=1, window=1, model_center=1, view_height=0, anchors=2, title=1, target=1, twist_deg=0),
                    optional=("target", "twist_deg")),
    diagnostic_tool("methorium_balance",
                    "Check static residuals only. Supply attachment-to-hook XYZ pairs and centroid in metres, tensions and gravity weight in kN. Z up. No capacity or approval.",
                    dict(links=3, centroid=1, tensions=1, weight=0)),
    {
        "name": "methorium_build",
        "description": "Validate display parts for 3D Build. Supply independent source_parts to require exact ordered agreement. Import the returned parts array in the viewer. Metres, Y up. Tube endpoints plus diameter or opposite box corners. No files written.",
        "inputSchema": {
            "type": "object", "additionalProperties": False, "required": ["parts"],
            "properties": {field: {
                "type": "array", "minItems": 1, "maxItems": 2000,
                "items": {
                    "type": "object", "required": ["id", "shape", "a", "b"], "additionalProperties": False,
                    "properties": {
                        "id": {"type": "string", "maxLength": 100},
                        "shape": {"enum": ["tube", "box"]},
                        "hinge": {
                            "type": "object", "additionalProperties": False,
                            "required": ["axis","pivot","stop"],
                            "description": "Bind pose pivot in metres, signed stop in degrees, optional earlier parent ID",
                            "properties": {
                                "axis": {"enum": ["X","Y","Z"]}, "parent": {"type":"string"},
                                "pivot": {"type":"array","minItems":3,"maxItems":3,"items":{"type":"number"}},
                                "stop": {"type":"number","minimum":-180,"maximum":180,"not":{"const":0}},
                            },
                        },
                        "diameter": {"type": "number", "exclusiveMinimum": 0, "maximum": 10000},
                        **{key: {"type": "array", "minItems": 3, "maxItems": 3,
                                 "items": {"type": "number"}} for key in ("a", "b")},
                    },
                },
            } for field in ("parts", "source_parts")},
        },
    },
    {
        "name": "draw_line",
        "description": "Draw a real line: mirrored to cad-swarm-player and drawn in SolidCraft's sketch (sketch.line).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "x1": {"type": "number"},
                "y1": {"type": "number"},
                "x2": {"type": "number"},
                "y2": {"type": "number"},
                "layer": {
                    "type": "string",
                    "description": "player layer; AXES/CENTER/BORDER -> LAYOUT, HATCH -> SECTION, DIM/BOM/TEXT -> DIMENSIONS, else SOLIDS",
                },
                "dashed": {
                    "type": "boolean",
                    "description": "dashed centerline; treated as construction geometry in SolidCraft",
                },
            },
            "required": ["x1", "y1", "x2", "y2"],
        },
    },
    {
        "name": "draw_circle",
        "description": "Draw a real circle: mirrored to cad-swarm-player and drawn in SolidCraft's sketch (sketch.circle.center).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "cx": {"type": "number"},
                "cy": {"type": "number"},
                "r": {"type": "number"},
                "layer": {"type": "string"},
                "construction": {"type": "boolean", "default": False},
            },
            "required": ["cx", "cy", "r"],
        },
    },
    {
        "name": "draw_arc",
        "description": "Draw a circular arc (CCW from start_deg to end_deg): mirrored to cad-swarm-player and drawn in SolidCraft (sketch.arc.center_point).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "cx": {"type": "number"},
                "cy": {"type": "number"},
                "r": {"type": "number"},
                "start_deg": {"type": "number", "description": "CCW start angle in degrees from +X"},
                "end_deg": {"type": "number", "description": "CCW end angle in degrees from +X"},
                "layer": {"type": "string"},
                "construction": {"type": "boolean", "default": False},
            },
            "required": ["cx", "cy", "r", "start_deg", "end_deg"],
        },
    },
    {
        "name": "draw_polyline",
        "description": "Draw a multi-vertex open or closed polyline profile: mirrored to cad-swarm-player and drawn in SolidCraft (sketch.line).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "points": {
                    "type": "array",
                    "items": {"type": "array", "items": {"type": "number"}, "minItems": 2, "maxItems": 2},
                    "minItems": 2,
                    "description": "List of [x, y] vertices in mm",
                },
                "closed": {"type": "boolean", "default": False},
                "layer": {"type": "string"},
                "construction": {"type": "boolean", "default": False},
            },
            "required": ["points"],
        },
    },
    {
        "name": "draw_bolt_circle",
        "description": "Draw a full bolt-hole circle pattern (N holes on a pitch circle + optional PCD centerline/crosshairs) in a single atomic batch.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "cx": {"type": "number"},
                "cy": {"type": "number"},
                "pcd_radius": {"type": "number", "description": "Pitch circle radius in mm"},
                "hole_radius": {"type": "number", "description": "Radius of each bolt hole in mm"},
                "count": {"type": "integer", "default": 8, "description": "Number of equally spaced bolt holes"},
                "start_deg": {"type": "number", "default": 0.0},
                "include_axes": {"type": "boolean", "default": True, "description": "Also add PCD construction circle and center crosshairs"},
                "layer": {"type": "string", "default": "FASTENERS"},
            },
            "required": ["cx", "cy", "pcd_radius", "hole_radius", "count"],
        },
    },
    {
        "name": "add_hatch",
        "description": "Add radial section hatching: mirrored to cad-swarm-player (SECTION HATCHING phase), added as construction lines in SolidCraft, and merged on DXF export.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "cx": {"type": "number"},
                "cy": {"type": "number"},
                "r_inner": {"type": "number"},
                "r_outer": {"type": "number"},
                "count": {"type": "integer", "default": 32},
            },
            "required": ["cx", "cy", "r_inner", "r_outer"],
        },
    },
    {
        "name": "add_dimension",
        "description": "Add a mechanical linear dimension (extension lines, dimension line with ticks, and label) mirrored to DIMENSIONS / BOM and merged on DXF export.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "x1": {"type": "number"},
                "y1": {"type": "number"},
                "x2": {"type": "number"},
                "y2": {"type": "number"},
                "offset": {"type": "number", "description": "Signed perpendicular offset of the dimension line from (x1,y1)->(x2,y2)"},
                "orientation": {
                    "type": "string",
                    "enum": ["horizontal", "vertical", "aligned"],
                    "default": "horizontal",
                },
                "label": {"type": "string", "description": "Optional custom label (e.g. 'Ø190 ±0.05'); auto-computed in mm if omitted"},
                "text_height": {"type": "number", "default": 4.5},
            },
            "required": ["x1", "y1", "x2", "y2", "offset"],
        },
    },
    {
        "name": "add_text",
        "description": "Add a text annotation or BOM note (DIMENSIONS / BOM phase in cad-swarm-player, merged on DXF export).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "x": {"type": "number"},
                "y": {"type": "number"},
                "height": {"type": "number", "default": 6.0},
                "content": {"type": "string"},
                "layer": {"type": "string", "default": "DIM"},
            },
            "required": ["x", "y", "content"],
        },
    },
    {
        "name": "extrude",
        "description": "Finish the active 2D sketch and extrude it into a real 3D parametric B-rep solid in SolidCraft (solid.extrude; nested inner loops automatically become holes).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "distance": {"type": "number", "description": "Extrusion thickness/depth in mm"},
                "direction": {
                    "type": "string",
                    "enum": ["positive", "negative", "symmetric"],
                    "default": "positive",
                },
                "operation": {
                    "type": "string",
                    "enum": ["new", "join", "cut", "intersect"],
                    "default": "new",
                },
                "name": {"type": "string", "description": "Optional feature/body name"},
            },
            "required": ["distance"],
        },
    },
    {
        "name": "export_step",
        "description": "Export the current 3D SolidCraft design to a real STEP (.step/.stp), STL (.stl), GLB (.glb), or 3MF (.3mf) file via SolidCraft file.export.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "Destination .step / .stl / .glb / .3mf path inside an allowed folder"},
            },
            "required": ["path"],
        },
    },
    {
        "name": "export_view_dxf",
        "description": "Project the 3D SolidCraft solid from an orthographic camera ('iso', 'front', 'top', 'right', or custom yaw/pitch) to a 2D view DXF and stream the projected lines live into cad-swarm-player.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "Destination .dxf path inside an allowed folder"},
                "preset": {
                    "type": "string",
                    "enum": ["iso", "front", "top", "right", "custom"],
                    "default": "iso",
                },
                "yaw": {"type": "number", "description": "Custom camera yaw in degrees (used when preset='custom')"},
                "pitch": {"type": "number", "description": "Custom camera pitch in degrees (used when preset='custom')"},
                "distance": {"type": "number", "default": 400.0},
                "target": {
                    "type": "array",
                    "items": {"type": "number"},
                    "minItems": 3,
                    "maxItems": 3,
                    "description": "Optional [x, y, z] camera target (defaults to [0, 0, 0])",
                },
            },
            "required": ["path"],
        },
    },
    {
        "name": "export_dxf",
        "description": "Export the 2D SolidCraft sketch to a real .dxf file, merge construction centerlines/hatches/dimensions/text, and stream the complete drawing into cad-swarm-player.",
        "inputSchema": {
            "type": "object",
            "properties": {"path": {"type": "string", "description": ".dxf path inside an allowed folder"}},
            "required": ["path"],
        },
    },
    {
        "name": "set_pacing",
        "description": "Configure target-duration auto-pacing in cad-swarm-player (e.g. 11 seconds for any entity count, or null/0 for manual speed slider).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "target_duration_secs": {"type": ["number", "null"], "description": "Target playback duration in seconds (e.g. 11.0), or null to disable"},
            },
        },
    },
    {
        "name": "reset",
        "description": "Clear cad-swarm-player and start a fresh SolidCraft design.",
        "inputSchema": {"type": "object", "properties": {"title": {"type": "string"}}},
    },
    {
        "name": "compile_seq_dxf",
        "description": "Compile a Methorium .seq.json installation procedure step into a scaled 2D AutoCAD/ZWCAD Method-Statement A3 DXF sheet (with 12 ACI layers, CENTER/HIDDEN/PHANTOM TABLES, crane boom/radius, 4-leg sling angles, CoG envelope, grillage/sea-fastening, waterline/seabed target box, SWL utilisation box, BOM, and title block) and draft it live in cad-swarm-player.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "seq_path": {"type": "string", "description": "Path to .seq.json procedure file"},
                "step_id": {"type": "string", "description": "Step id (e.g. 's3', 's6', 's8') or 'all'"},
                "sheet": {
                    "type": "string",
                    "enum": ["elevation", "deck-plan", "combined"],
                    "default": "elevation",
                },
                "scale": {"type": "string", "description": "Optional 'auto' or '1:500'"},
                "space": {
                    "type": "string",
                    "enum": ["sheet-mm", "model-mm"],
                    "default": "sheet-mm",
                },
                "cad_sidecar": {"type": "string", "description": "Optional path to <name>.cad.json sidecar"},
                "out_path": {"type": "string", "description": "Optional output .dxf file path"},
                "out_dir": {"type": "string", "description": "Optional output directory when compiling multiple steps"},
                "stream": {"type": "boolean", "default": True},
                "allow_local_non_fictional": {"type": "boolean", "default": False},
            },
            "required": ["seq_path"],
        },
    },
    {
        "name": "status",
        "description": "Report resolved player host:port, SolidCraft backend health, active sketch/body state, and mirrored entity counts.",
        "inputSchema": {"type": "object", "properties": {}},
    },
]


def _dxf_entity_snippet(ent: dict[str, Any]) -> str:
    """Format a single player-schema entity as ASCII DXF R12 entity records."""
    layer = str(ent.get("layer", "0"))
    geom = ent.get("geometry", {})
    kind = geom.get("kind")
    if kind == "line":
        ltype = "6\nCENTER\n" if geom.get("dashed") else ""
        return (
            f"0\nLINE\n8\n{layer}\n{ltype}"
            f"10\n{float(geom['x1']):.4f}\n20\n{float(geom['y1']):.4f}\n"
            f"11\n{float(geom['x2']):.4f}\n21\n{float(geom['y2']):.4f}\n"
        )
    if kind == "circle":
        return (
            f"0\nCIRCLE\n8\n{layer}\n"
            f"10\n{float(geom['cx']):.4f}\n20\n{float(geom['cy']):.4f}\n"
            f"40\n{float(geom['r']):.4f}\n"
        )
    if kind == "arc":
        return (
            f"0\nARC\n8\n{layer}\n"
            f"10\n{float(geom['cx']):.4f}\n20\n{float(geom['cy']):.4f}\n"
            f"40\n{float(geom['r']):.4f}\n"
            f"50\n{float(geom['start_deg']):.4f}\n51\n{float(geom['end_deg']):.4f}\n"
        )
    if kind == "polyline":
        pts = geom.get("points") or []
        if len(pts) < 2:
            return ""
        flag = 1 if geom.get("closed") else 0
        out = [f"0\nPOLYLINE\n8\n{layer}\n66\n1\n70\n{flag}\n"]
        for pt in pts:
            out.append(f"0\nVERTEX\n8\n{layer}\n10\n{float(pt['x']):.4f}\n20\n{float(pt['y']):.4f}\n")
        out.append("0\nSEQEND\n")
        return "".join(out)
    if kind == "text":
        return (
            f"0\nTEXT\n8\n{layer}\n"
            f"10\n{float(geom['x']):.4f}\n20\n{float(geom['y']):.4f}\n"
            f"40\n{float(geom.get('height', 6.0)):.4f}\n1\n{geom['content']}\n"
        )
    return ""


def inject_dxf_entities(dxf_path: Path, extra_entities: list[dict[str, Any]]) -> int:
    """
    Append construction/hatch/dimension/text entities into the ENTITIES section
    of a SolidCraft-exported ASCII DXF file right before ENDSEC.
    """
    if not extra_entities:
        return 0
    snippet = "".join(_dxf_entity_snippet(e) for e in extra_entities)
    if not snippet:
        return 0
    raw = dxf_path.read_text(encoding="utf-8", errors="ignore")
    newline = "\r\n" if "\r\n" in raw else "\n"
    lines = raw.splitlines()
    in_entities = False
    insert_at: int | None = None
    i = 0
    while i + 1 < len(lines):
        code = lines[i].strip()
        val = lines[i + 1].strip()
        if code == "0" and val == "SECTION" and i + 3 < len(lines):
            if lines[i + 2].strip() == "2" and lines[i + 3].strip() == "ENTITIES":
                in_entities = True
                i += 4
                continue
        if in_entities and code == "0" and val == "ENDSEC":
            insert_at = i
            break
        i += 2
    if insert_at is None:
        return 0
    extra_lines = snippet.rstrip("\n").split("\n")
    merged = lines[:insert_at] + extra_lines + lines[insert_at:]
    dxf_path.write_text(newline.join(merged) + newline, encoding="utf-8")
    return len(extra_entities)


def write_r12_dxf(dxf_path: Path, entities: list[dict[str, Any]]) -> None:
    """Write a standalone ASCII DXF R12 file (used when SolidCraft backend is off)."""
    body = "".join(_dxf_entity_snippet(e) for e in entities)
    content = (
        "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n"
        "0\nSECTION\n2\nENTITIES\n"
        f"{body}"
        "0\nENDSEC\n0\nEOF\n"
    )
    dxf_path.write_text(content, encoding="utf-8")


def build_dimension_entities(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    offset: float,
    orientation: str = "horizontal",
    label: str | None = None,
    text_height: float = 4.5,
) -> list[dict[str, Any]]:
    """Build extension lines, dimension line with architectural ticks, and centered label."""
    orient = orientation.lower()
    if orient == "horizontal":
        dim_y = (y1 if offset >= 0 else min(y1, y2)) + offset if offset < 0 else max(y1, y2) + offset
        d1x, d1y = x1, dim_y
        d2x, d2y = x2, dim_y
        meas = abs(x2 - x1)
    elif orient == "vertical":
        dim_x = (min(x1, x2) + offset) if offset < 0 else (max(x1, x2) + offset)
        d1x, d1y = dim_x, y1
        d2x, d2y = dim_x, y2
        meas = abs(y2 - y1)
    else:
        dx, dy = x2 - x1, y2 - y1
        meas = math.hypot(dx, dy)
        if meas < 1e-6:
            nx, ny = 0.0, 1.0
        else:
            nx, ny = -dy / meas, dx / meas
        d1x, d1y = x1 + nx * offset, y1 + ny * offset
        d2x, d2y = x2 + nx * offset, y2 + ny * offset

    text = label if label else f"{meas:.1f}"
    tick = max(text_height * 0.45, 1.5)

    def _line(ax: float, ay: float, bx: float, by: float) -> dict[str, Any]:
        return {
            "op": "add_entity",
            "layer": "DIM",
            "phase": "dimensions_bom",
            "geometry": {
                "kind": "line",
                "x1": round(ax, 4),
                "y1": round(ay, 4),
                "x2": round(bx, 4),
                "y2": round(by, 4),
                "dashed": False,
            },
        }

    mid_x = (d1x + d2x) * 0.5
    mid_y = (d1y + d2y) * 0.5
    approx_half_w = len(text) * text_height * 0.28

    if orient == "vertical":
        tx = mid_x + text_height * 0.45
        ty = mid_y - text_height * 0.5
    else:
        tx = mid_x - approx_half_w
        ty = mid_y + text_height * 0.35

    return [
        _line(x1, y1, d1x, d1y),
        _line(x2, y2, d2x, d2y),
        _line(d1x, d1y, d2x, d2y),
        _line(d1x - tick * 0.7, d1y - tick * 0.7, d1x + tick * 0.7, d1y + tick * 0.7),
        _line(d2x - tick * 0.7, d2y - tick * 0.7, d2x + tick * 0.7, d2y + tick * 0.7),
        {
            "op": "add_entity",
            "layer": "DIM",
            "phase": "dimensions_bom",
            "geometry": {
                "kind": "text",
                "x": round(tx, 4),
                "y": round(ty, 4),
                "height": text_height,
                "content": text,
            },
        },
    ]


VIEW_CAMERA_PRESETS: dict[str, tuple[float, float]] = {
    "iso": (45.0, 35.264),
    "front": (0.0, 0.0),
    "top": (0.0, 90.0),
    "right": (90.0, 0.0),
}


class BridgeState:
    def __init__(self, host: str, port: int, backend: SolidCraftBackend):
        self.host = host
        self.port = port
        self.last_resolved: tuple[str, int] | None = None
        self.backend = backend
        self.mirrored = 0
        self.profiles: list[dict[str, Any]] = []
        self.annotations: list[dict[str, Any]] = []

    def mirror(self, messages: list[dict[str, Any]], delay_s: float = 0.0) -> int:
        self.last_resolved = send_jsonl(self.host, self.port, messages, delay_s=delay_s)
        self.mirrored += len(messages)
        return len(messages)

    def handle(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        backend = self.backend
        notes: list[str] = []

        if name in ("methorium_viewport", "methorium_balance"):
            return review_diagnostic(name, args)
        if name == "methorium_build":
            if "parts" not in args or set(args) - {"parts", "source_parts"}:
                raise ValueError("Expected parts and optional source_parts")
            result = build_review(args["parts"])
            if "source_parts" in args:
                source = build_review(args["source_parts"])
                if source["parts"] != result["parts"]:
                    raise ValueError("Part order, identity, geometry or hinge differs from source")
                result["source_matched"] = True
            return result

        if name == "draw_line":
            x1, y1 = float(args["x1"]), float(args["y1"])
            x2, y2 = float(args["x2"]), float(args["y2"])
            layer = str(args.get("layer", "GEOMETRY"))
            dashed = bool(args.get("dashed", False))
            msg = {
                "op": "add_entity",
                "layer": layer,
                "geometry": {"kind": "line", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "dashed": dashed},
            }
            self.mirror([msg])
            if dashed:
                self.annotations.append(msg)
            else:
                self.profiles.append(msg)
            if backend.enabled:
                try:
                    backend.ensure_sketch()
                    backend.command("sketch.line", {"points": [[x1, y1], [x2, y2]], "construction": dashed})
                    notes.append("SolidCraft: sketch.line")
                except Exception as e:  # noqa: BLE001
                    notes.append(f"SolidCraft error: {e}")
            else:
                notes.append(backend.error or "backend off")
            return {"ok": True, "tool": name, "notes": notes}

        if name == "draw_circle":
            cx, cy, r = float(args["cx"]), float(args["cy"]), float(args["r"])
            construction = bool(args.get("construction", False))
            layer = str(args.get("layer", "AXES" if construction else "GEOMETRY"))
            msg = {
                "op": "add_entity",
                "layer": layer,
                "geometry": {"kind": "circle", "cx": cx, "cy": cy, "r": r},
            }
            self.mirror([msg])
            if construction:
                self.annotations.append(msg)
            else:
                self.profiles.append(msg)
            if backend.enabled:
                try:
                    backend.ensure_sketch()
                    backend.command(
                        "sketch.circle.center",
                        {"center": [cx, cy], "radius": r, "construction": construction},
                    )
                    notes.append("SolidCraft: sketch.circle.center")
                except Exception as e:  # noqa: BLE001
                    notes.append(f"SolidCraft error: {e}")
            return {"ok": True, "tool": name, "notes": notes}

        if name == "draw_arc":
            cx, cy, r = float(args["cx"]), float(args["cy"]), float(args["r"])
            start_deg = float(args["start_deg"])
            end_deg = float(args["end_deg"])
            construction = bool(args.get("construction", False))
            layer = str(args.get("layer", "AXES" if construction else "GEOMETRY"))
            msg = {
                "op": "add_entity",
                "layer": layer,
                "geometry": {
                    "kind": "arc",
                    "cx": cx,
                    "cy": cy,
                    "r": r,
                    "start_deg": start_deg,
                    "end_deg": end_deg,
                },
            }
            self.mirror([msg])
            if construction:
                self.annotations.append(msg)
            else:
                self.profiles.append(msg)
            if backend.enabled:
                try:
                    backend.ensure_sketch()
                    a0 = math.radians(start_deg)
                    a1 = math.radians(end_deg)
                    sx, sy = round(cx + r * math.cos(a0), 6), round(cy + r * math.sin(a0), 6)
                    ex, ey = round(cx + r * math.cos(a1), 6), round(cy + r * math.sin(a1), 6)
                    backend.command(
                        "sketch.arc.center_point",
                        {
                            "center": [cx, cy],
                            "start": [sx, sy],
                            "end": [ex, ey],
                            "clockwise": False,
                            "construction": construction,
                        },
                    )
                    notes.append("SolidCraft: sketch.arc.center_point")
                except Exception as e:  # noqa: BLE001
                    notes.append(f"SolidCraft error: {e}")
            return {"ok": True, "tool": name, "notes": notes}

        if name == "draw_polyline":
            raw_pts = args["points"]
            if len(raw_pts) < 2:
                raise ValueError("draw_polyline requires at least 2 points")
            closed = bool(args.get("closed", False))
            construction = bool(args.get("construction", False))
            layer = str(args.get("layer", "AXES" if construction else "GEOMETRY"))
            pts_xy = [[float(p[0]), float(p[1])] for p in raw_pts]
            msg = {
                "op": "add_entity",
                "layer": layer,
                "geometry": {
                    "kind": "polyline",
                    "points": [{"x": p[0], "y": p[1]} for p in pts_xy],
                    "closed": closed,
                },
            }
            self.mirror([msg])
            if construction:
                self.annotations.append(msg)
            else:
                self.profiles.append(msg)
            if backend.enabled:
                try:
                    backend.ensure_sketch()
                    backend.command(
                        "sketch.line",
                        {"points": pts_xy, "closed": closed, "construction": construction},
                    )
                    notes.append(f"SolidCraft: sketch.line ({len(pts_xy)} pts, closed={closed})")
                except Exception as e:  # noqa: BLE001
                    notes.append(f"SolidCraft error: {e}")
            return {"ok": True, "tool": name, "points": len(pts_xy), "closed": closed, "notes": notes}

        if name == "draw_bolt_circle":
            cx, cy = float(args["cx"]), float(args["cy"])
            pcd_r = float(args["pcd_radius"])
            hole_r = float(args["hole_radius"])
            count = int(args["count"])
            if count < 1:
                raise ValueError("count must be >= 1")
            start_deg = float(args.get("start_deg", 0.0))
            include_axes = bool(args.get("include_axes", True))
            layer = str(args.get("layer", "FASTENERS"))

            msgs: list[dict[str, Any]] = []
            batch_cmds: list[dict[str, Any]] = []

            if include_axes:
                span = pcd_r + hole_r * 2.5
                axis_entities = [
                    {
                        "op": "add_entity",
                        "layer": "AXES",
                        "phase": "layout_axes",
                        "geometry": {"kind": "line", "x1": cx - span, "y1": cy, "x2": cx + span, "y2": cy, "dashed": True},
                    },
                    {
                        "op": "add_entity",
                        "layer": "AXES",
                        "phase": "layout_axes",
                        "geometry": {"kind": "line", "x1": cx, "y1": cy - span, "x2": cx, "y2": cy + span, "dashed": True},
                    },
                    {
                        "op": "add_entity",
                        "layer": "AXES",
                        "phase": "layout_axes",
                        "geometry": {"kind": "circle", "cx": cx, "cy": cy, "r": pcd_r},
                    },
                ]
                msgs.extend(axis_entities)
                self.annotations.extend(axis_entities)
                batch_cmds.append(
                    {"command": "sketch.circle.center", "params": {"center": [cx, cy], "radius": pcd_r, "construction": True}}
                )

            hole_msgs: list[dict[str, Any]] = []
            for k in range(count):
                ang = math.radians(start_deg) + k * math.tau / count
                hx = round(cx + pcd_r * math.cos(ang), 4)
                hy = round(cy + pcd_r * math.sin(ang), 4)
                h_msg = {
                    "op": "add_entity",
                    "layer": layer,
                    "geometry": {"kind": "circle", "cx": hx, "cy": hy, "r": hole_r},
                }
                hole_msgs.append(h_msg)
                batch_cmds.append(
                    {"command": "sketch.circle.center", "params": {"center": [hx, hy], "radius": hole_r}}
                )

            msgs.extend(hole_msgs)
            self.profiles.extend(hole_msgs)
            self.mirror(msgs)

            if backend.enabled:
                try:
                    backend.ensure_sketch()
                    r = backend.call_tool("batch", {"commands": batch_cmds})
                    if r["isError"]:
                        notes.append(f"SolidCraft batch error: {r['text'][:200]}")
                    else:
                        notes.append(f"SolidCraft: {count} bolt holes on PCD Ø{pcd_r * 2:.1f}")
                except Exception as e:  # noqa: BLE001
                    notes.append(f"SolidCraft error: {e}")
            return {"ok": True, "tool": name, "holes": count, "streamed": len(msgs), "notes": notes}

        if name == "add_hatch":
            cx, cy = float(args["cx"]), float(args["cy"])
            r_in = float(args["r_inner"])
            r_out = float(args["r_outer"])
            count = int(args.get("count", 32) or 32)
            msgs = []
            lines: list[list[list[float]]] = []
            for k in range(count):
                ang = k * math.tau / count
                x1 = round(cx + r_in * math.cos(ang), 3)
                y1 = round(cy + r_in * math.sin(ang), 3)
                x2 = round(cx + r_out * math.cos(ang), 3)
                y2 = round(cy + r_out * math.sin(ang), 3)
                msgs.append(
                    {
                        "op": "add_entity",
                        "layer": "HATCH",
                        "geometry": {"kind": "line", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "dashed": False},
                    }
                )
                lines.append([[x1, y1], [x2, y2]])
            self.mirror(msgs)
            self.annotations.extend(msgs)
            if backend.enabled:
                try:
                    backend.ensure_sketch()
                    r = backend.call_tool(
                        "batch",
                        {
                            "commands": [
                                {"command": "sketch.line", "params": {"points": pts, "construction": True}}
                                for pts in lines
                            ]
                        },
                    )
                    if r["isError"]:
                        notes.append(f"SolidCraft batch error: {r['text'][:200]}")
                    else:
                        notes.append(f"SolidCraft: {len(lines)} construction lines (merged on DXF export)")
                except Exception as e:  # noqa: BLE001
                    notes.append(f"SolidCraft error: {e}")
            return {"ok": True, "tool": name, "count": count, "notes": notes}

        if name == "add_dimension":
            dim_ents = build_dimension_entities(
                x1=float(args["x1"]),
                y1=float(args["y1"]),
                x2=float(args["x2"]),
                y2=float(args["y2"]),
                offset=float(args["offset"]),
                orientation=str(args.get("orientation", "horizontal")),
                label=args.get("label"),
                text_height=float(args.get("text_height", 4.5)),
            )
            self.mirror(dim_ents)
            self.annotations.extend(dim_ents)
            return {
                "ok": True,
                "tool": name,
                "entities": len(dim_ents),
                "notes": ["dimension mirrored to player + queued for DXF export merge"],
            }

        if name == "add_text":
            x, y = float(args["x"]), float(args["y"])
            height = float(args.get("height", 6.0))
            content = str(args["content"])
            layer = str(args.get("layer", "DIM"))
            msg = {
                "op": "add_entity",
                "layer": layer,
                "geometry": {"kind": "text", "x": x, "y": y, "height": height, "content": content},
            }
            self.mirror([msg])
            self.annotations.append(msg)
            return {"ok": True, "tool": name, "notes": ["mirrored to player + queued for DXF export merge"]}

        if name == "extrude":
            distance = float(args["distance"])
            direction = str(args.get("direction", "positive"))
            operation = str(args.get("operation", "new"))
            feat_name = args.get("name")
            if not backend.enabled:
                raise RuntimeError(backend.error or "SolidCraft backend is disabled")
            backend.start()
            backend.finish_sketch_if_open()
            ext_params: dict[str, Any] = {
                "distance": distance,
                "direction": direction,
                "operation": operation,
            }
            if feat_name:
                ext_params["name"] = str(feat_name)
            res = backend.command("solid.extrude", ext_params)
            if operation == "new":
                backend.body_count += 1
            self.mirror(
                [
                    {
                        "op": "set_status",
                        "text": f"SolidCraft 3D: solid.extrude {distance}mm ({direction}, {operation})",
                    }
                ]
            )
            return {"ok": True, "tool": name, "solidcraft": res}

        if name == "export_step":
            path = Path(str(args["path"])).expanduser()
            path.parent.mkdir(parents=True, exist_ok=True)
            if not backend.enabled:
                raise RuntimeError(backend.error or "SolidCraft backend is disabled")
            backend.start()
            backend.finish_sketch_if_open()
            res = backend.command("file.export", {"path": str(path)})
            size = path.stat().st_size if path.exists() else 0
            self.mirror(
                [
                    {
                        "op": "set_status",
                        "text": f"Exported 3D CAD -> {path.name} ({size} bytes)",
                    }
                ]
            )
            return {"ok": True, "tool": name, "path": str(path), "size_bytes": size, "solidcraft": res}

        if name == "export_view_dxf":
            path = Path(str(args["path"])).expanduser()
            path.parent.mkdir(parents=True, exist_ok=True)
            if not backend.enabled:
                raise RuntimeError(backend.error or "SolidCraft backend is disabled")
            preset = str(args.get("preset", "iso")).lower()
            if preset in VIEW_CAMERA_PRESETS:
                yaw, pitch = VIEW_CAMERA_PRESETS[preset]
            else:
                yaw = float(args.get("yaw", 45.0))
                pitch = float(args.get("pitch", 35.264))
            dist = float(args.get("distance", 400.0))
            target_raw = args.get("target") or [0.0, 0.0, 0.0]
            target = [float(target_raw[0]), float(target_raw[1]), float(target_raw[2])]

            backend.start()
            backend.finish_sketch_if_open()
            camera = {"target": target, "yaw": yaw, "pitch": pitch, "distance": dist, "fov": 0}
            res = backend.command("file.export_view_dxf", {"path": str(path), "camera": camera})
            ents = parse_ascii_dxf_basic(path)
            self.mirror(
                [
                    {"op": "reset", "title": f"{path.name} ({preset.upper()} 3D VIEW)"},
                    {
                        "op": "set_status",
                        "text": f"SolidCraft 3D View DXF ({preset}): {len(ents)} projected curves",
                    },
                ]
                + ents
            )
            return {
                "ok": True,
                "tool": name,
                "path": str(path),
                "preset": preset,
                "camera": camera,
                "entities": len(ents),
                "solidcraft": res,
            }

        if name == "export_dxf":
            path = Path(str(args["path"])).expanduser()
            path.parent.mkdir(parents=True, exist_ok=True)
            if backend.enabled:
                if backend.sketch_id is None and backend.last_sketch_id is None:
                    backend.ensure_sketch()
                export_params: dict[str, Any] = {"path": str(path)}
                if backend.sketch_id is None and backend.last_sketch_id is not None:
                    export_params["sketch"] = backend.last_sketch_id
                try:
                    backend.command("sketch.export_dxf", export_params)
                except Exception:  # noqa: BLE001
                    backend.command("sketch.export_dxf", {"path": str(path)})
                solidcraft_count = len(parse_ascii_dxf_basic(path))
                merged_count = inject_dxf_entities(path, self.annotations)
            else:
                write_r12_dxf(path, self.profiles + self.annotations)
                solidcraft_count = 0
                merged_count = len(self.profiles) + len(self.annotations)
            ents = parse_ascii_dxf_basic(path)
            self.mirror([{"op": "reset", "title": path.name}] + ents)
            return {
                "ok": True,
                "tool": name,
                "path": str(path),
                "solidcraft_entities": solidcraft_count,
                "merged_annotations": merged_count,
                "entities": len(ents),
                "streamed": len(ents) + 1,
            }

        if name == "set_pacing":
            secs = args.get("target_duration_secs")
            val = float(secs) if secs is not None and float(secs) > 0.5 else None
            self.mirror([{"op": "set_pacing", "target_duration_secs": val}])
            return {"ok": True, "tool": name, "target_duration_secs": val}

        if name == "reset":
            title = str(args.get("title", "MCP_Live_Drawing.dxf"))
            self.profiles.clear()
            self.annotations.clear()
            self.mirror([{"op": "reset", "title": title}])
            note = backend.reset()
            return {"ok": True, "tool": name, "title": title, "notes": [note]}

        if name == "compile_seq_dxf":
            seq_p = Path(str(args["seq_path"])).expanduser()
            sidecar_p = Path(str(args["cad_sidecar"])).expanduser() if args.get("cad_sidecar") else None
            out_p = Path(str(args["out_path"])).expanduser() if args.get("out_path") else None
            out_d = Path(str(args["out_dir"])).expanduser() if args.get("out_dir") else None
            res = run_seq_to_dxf_compiler(
                seq_path=seq_p,
                step_id=args.get("step_id"),
                sheet=str(args.get("sheet", "elevation")),
                scale=args.get("scale"),
                space=str(args.get("space", "sheet-mm")),
                cad_sidecar=sidecar_p,
                out_path=out_p,
                out_dir=out_d,
                allow_local_non_fictional=bool(args.get("allow_local_non_fictional", False)),
            )
            if bool(args.get("stream", True)) and res.get("sheets"):
                last_sheet = res["sheets"][-1]
                dxf_written = Path(str(last_sheet["path"]))
                ents = parse_ascii_dxf_basic(dxf_written)
                m = last_sheet.get("metrics", {})
                status_txt = (
                    f"{dxf_written.name} • 1:{int(m.get('scale_denom', 500))} • "
                    f"R={m.get('working_radius_m', 0):.1f}m • "
                    f"SWL {m.get('swl_utilisation_pct', 0):.1f}% • {m.get('findings_status', 'OK')}"
                )
                self.mirror(
                    [
                        {"op": "reset", "title": dxf_written.name},
                        {"op": "set_status", "text": status_txt},
                    ]
                    + ents
                )
            return res

        if name == "status":
            r_host, r_port = resolve_player_endpoint(self.host, self.port)
            reachable = probe_player_port(r_host, r_port)
            return {
                "ok": True,
                "player": f"{r_host}:{r_port}",
                "player_reachable": reachable,
                "port_mode": "auto" if self.port == 0 else "fixed",
                "mirrored": self.mirrored,
                "profiles": len(self.profiles),
                "annotations": len(self.annotations),
                "backend": "solidcraft-cli" if backend.enabled else backend.error,
                "cad_swarm_bin": find_cad_swarm_binary(),
                "sketch_id": backend.sketch_id,
                "bodies_extruded": backend.body_count,
            }

        raise ValueError(f"unknown tool: {name}")


def _mcp_reply(obj: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def serve_mcp(host: str, port: int, cli_path: str | None, allow_paths: list[str], use_backend: bool) -> int:
    backend = SolidCraftBackend(cli_path, allow_paths, enabled=use_backend)
    state = BridgeState(host, port, backend)
    try:
        for raw in sys.stdin:
            line = raw.strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue
            method = msg.get("method")
            mid = msg.get("id")
            if method == "initialize":
                params = msg.get("params") or {}
                _mcp_reply(
                    {
                        "jsonrpc": "2.0",
                        "id": mid,
                        "result": {
                            "protocolVersion": params.get("protocolVersion") or "2025-06-18",
                            "capabilities": {"tools": {}},
                            "serverInfo": {"name": "cad-swarm-bridge", "version": "0.3.0"},
                            "instructions": (
                                "Always draft CAD drawings using these MCP tools rather than clicking screen pixels. "
                                "2D sketching: reset, draw_line, draw_circle, draw_arc, draw_polyline, draw_bolt_circle, "
                                "add_hatch, add_dimension, add_text, export_dxf. "
                                "3D modeling in SolidCraft: extrude (turns the sketch into a 3D B-rep solid, keeping holes), "
                                "export_step (.step/.stl/.glb), and export_view_dxf (projects an orthographic 3D view 'iso', "
                                "'front', 'top', or 'right' to DXF and animates it live in cad-swarm-player)."
                            ),
                        },
                    }
                )
            elif method == "notifications/initialized" or (mid is None and method is not None):
                continue
            elif method == "ping":
                _mcp_reply({"jsonrpc": "2.0", "id": mid, "result": {}})
            elif method == "tools/list":
                _mcp_reply({"jsonrpc": "2.0", "id": mid, "result": {"tools": MCP_TOOLS}})
            elif method == "tools/call":
                params = msg.get("params") or {}
                name = str(params.get("name", ""))
                args = params.get("arguments") or {}
                try:
                    result = state.handle(name, args)
                    _mcp_reply(
                        {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {
                                "content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}],
                                "isError": False,
                            },
                        }
                    )
                except Exception as e:  # noqa: BLE001
                    _mcp_reply(
                        {
                            "jsonrpc": "2.0",
                            "id": mid,
                            "result": {
                                "content": [{"type": "text", "text": f"{type(e).__name__}: {e}"}],
                                "isError": True,
                            },
                        }
                    )
            elif mid is not None:
                _mcp_reply(
                    {
                        "jsonrpc": "2.0",
                        "id": mid,
                        "error": {"code": -32601, "message": f"method not found: {method}"},
                    }
                )
    finally:
        backend.close()
    return 0


def parse_port_arg(val: str) -> int:
    if val.strip().lower() in ("auto", "0"):
        return 0
    return int(val)


def main() -> int:
    parser = argparse.ArgumentParser(description="Freefall + Rust CAD Swarm live bridge (v0.3.0)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument(
        "--port",
        type=parse_port_arg,
        default=0,
        help="Player TCP port (default: 'auto' / 0 — reads /tmp/cad-swarm-player-endpoint.json or scans 7890..7899)",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_dxf = sub.add_parser("stream-dxf", help="Stream a real .dxf file into cad-swarm-player")
    p_dxf.add_argument("dxf_file", type=Path)
    p_dxf.add_argument("--delay", type=float, default=0.005, help="Delay between entities (seconds)")

    p_demo = sub.add_parser("demo-voice", help="Simulate a Freefall voice command streaming live")
    p_demo.add_argument("prompt", nargs="?", default="Draft a 12-bolt flange OD 190mm")

    p_seq = sub.add_parser("compile-seq", help="Compile a Methorium .seq.json step to A3 .dxf and stream live")
    p_seq.add_argument("seq_file", type=Path)
    p_seq.add_argument("--step", default=None, help="Step id (e.g. s3, s6, s8) or 'all'")
    p_seq.add_argument("--sheet", default="elevation", choices=["elevation", "deck-plan", "combined"])
    p_seq.add_argument("--scale", default=None, help="'auto' or '1:500'")
    p_seq.add_argument("--space", default="sheet-mm", choices=["sheet-mm", "model-mm"])
    p_seq.add_argument("--cad-sidecar", type=Path, default=None)
    p_seq.add_argument("--out", type=Path, default=None)
    p_seq.add_argument("--out-dir", type=Path, default=None)
    p_seq.add_argument("--no-stream", action="store_true")
    p_seq.add_argument("--allow-local-non-fictional", action="store_true")

    p_mcp = sub.add_parser("mcp", help="stdio MCP server: 2D mechanical tools + 3D SolidCraft + Methorium seq-to-dxf")
    p_mcp.add_argument("--solidcraft-cli", default=None, help="path to solidcraft-cli (default: auto-detect)")
    p_mcp.add_argument("--allow-path", action="append", default=[], help="folder SolidCraft may write to (repeatable)")
    p_mcp.add_argument("--no-backend", action="store_true", help="mirror to the player only, no SolidCraft")

    args = parser.parse_args()
    if args.cmd == "stream-dxf":
        ents = parse_ascii_dxf_basic(args.dxf_file)
        msgs = [{"op": "reset", "title": args.dxf_file.name}] + ents
        r_host, r_port = send_jsonl(args.host, args.port, msgs, delay_s=args.delay)
        print(f"Streamed {len(ents)} entities from {args.dxf_file} -> {r_host}:{r_port}")
        return 0

    if args.cmd == "demo-voice":
        demo_voice_command(args.host, args.port, args.prompt)
        return 0

    if args.cmd == "compile-seq":
        res = run_seq_to_dxf_compiler(
            seq_path=args.seq_file,
            step_id=args.step,
            sheet=args.sheet,
            scale=args.scale,
            space=args.space,
            cad_sidecar=args.cad_sidecar,
            out_path=args.out,
            out_dir=args.out_dir,
            allow_local_non_fictional=args.allow_local_non_fictional,
        )
        if not args.no_stream and res.get("sheets"):
            last_sheet = res["sheets"][-1]
            dxf_written = Path(str(last_sheet["path"]))
            ents = parse_ascii_dxf_basic(dxf_written)
            r_host, r_port = send_jsonl(
                args.host,
                args.port,
                [{"op": "reset", "title": dxf_written.name}] + ents,
                delay_s=0.004,
            )
            print(f"Compiled & streamed {len(ents)} entities ({dxf_written}) -> {r_host}:{r_port}")
        else:
            print(json.dumps(res, indent=2))
        return 0

    if args.cmd == "mcp":
        cli = args.solidcraft_cli or find_solidcraft_cli()
        allow = args.allow_path or [os.getcwd(), "/tmp", str(Path.home() / "Downloads")]
        return serve_mcp(args.host, args.port, cli, allow, not args.no_backend)

    return 1


if __name__ == "__main__":
    sys.exit(main())
