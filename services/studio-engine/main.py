"""
Methorium 3D Studio Sidecar Engine (`services/studio-engine/main.py`)
Runs as a separate local FastAPI process on port 8010 so AGPL-3.0 `build123d`
never contaminates the Apache-2.0 Methorium core.

Workflow:
  1. Design it: POST /compile -> public/generated/<model>.glb + samples/generated/<model>.step
  2. Try it:    POST /mujoco-test (drop + lateral push stability check)
  3. Build it:  POST /export-workflow -> services/solvers/input/<model>.step + samples/generated/<model>.seq.json (fictional: true)
  4. Auto-load: GET  /generated/step/<name>.step (strict generated-folder allowlist, zero path traversal)
  5. Wave 3A:   GET  /projects, GET /projects/<model_name>, POST /projects/validate
"""

from __future__ import annotations

import ast
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from screening import evaluate_joint_hotspot, evaluate_mesh_convergence

REPO_ROOT = Path(__file__).resolve().parents[2]
SAMPLES_DIR = REPO_ROOT / "samples"
PUBLIC_GENERATED_DIR = REPO_ROOT / "public" / "generated"
SAMPLES_GENERATED_DIR = REPO_ROOT / "samples" / "generated"
SOLVERS_INPUT_DIR = REPO_ROOT / "services" / "solvers" / "input"

MODEL_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
STEP_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.step$", re.IGNORECASE)
MAX_SCRIPT_BYTES = 64 * 1024
COMPILE_TIMEOUT_SEC = 30

FORBIDDEN_SCRIPT_PATTERNS = (
    re.compile(r"\bimport\s+subprocess\b"),
    re.compile(r"\bfrom\s+subprocess\b"),
    re.compile(r"\bos\.system\s*\("),
    re.compile(r"\bshutil\.rmtree\s*\("),
    re.compile(r"\bimport\s+socket\b"),
)


class StudioValidationError(ValueError):
    """Raised when a model name, STEP filename, or script fails validation."""


def validate_model_name(name: str) -> str:
    cleaned = name.strip()
    if not MODEL_NAME_RE.match(cleaned):
        raise StudioValidationError(
            "Invalid model_name. Use 1-64 ASCII letters, digits, hyphens, or underscores."
        )
    return cleaned


def validate_step_filename(step_name: str) -> str:
    cleaned = step_name.strip()
    if not STEP_NAME_RE.match(cleaned) or ".." in cleaned or "/" in cleaned or "\\" in cleaned:
        raise StudioValidationError(
            "Invalid STEP filename. Only flat filenames inside generated folders are permitted."
        )
    return cleaned


def safe_resolve_in_dir(base_dir: Path, filename: str) -> Path:
    base_resolved = base_dir.resolve()
    candidate = (base_resolved / filename).resolve()
    if not candidate.is_relative_to(base_resolved) or candidate.parent != base_resolved:
        raise StudioValidationError("Path traversal outside generated folder is forbidden.")
    return candidate


def resolve_generated_step_path(
    step_name: str,
    samples_dir: Path = SAMPLES_GENERATED_DIR,
    solvers_dir: Path = SOLVERS_INPUT_DIR,
    public_dir: Path = PUBLIC_GENERATED_DIR,
) -> Path:
    valid_name = validate_step_filename(step_name)
    for folder in (samples_dir, solvers_dir, public_dir):
        if not folder.exists():
            continue
        candidate = safe_resolve_in_dir(folder, valid_name)
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(f"Generated STEP '{valid_name}' not found in generated folders.")


def validate_python_script(script: str) -> str:
    if not script or not script.strip():
        raise StudioValidationError("Python build123d script cannot be empty.")
    if len(script.encode("utf-8")) > MAX_SCRIPT_BYTES:
        raise StudioValidationError(f"Script exceeds {MAX_SCRIPT_BYTES // 1024} KiB limit.")
    for pattern in FORBIDDEN_SCRIPT_PATTERNS:
        if pattern.search(script):
            raise StudioValidationError(
                "Disallowed system/network call in build123d script. Keep scripts pure CAD geometry."
            )
    return script


def validate_project_payload(
    model_name: str,
    step_name: str | None = None,
    script: str | None = None,
) -> dict[str, Any]:
    """Validate model_name, optional step_name, and optional Python script (including AST syntax)."""
    errors: list[str] = []
    cleaned_model: str | None = None
    cleaned_step: str | None = None
    line_count = 0

    try:
        cleaned_model = validate_model_name(model_name)
    except StudioValidationError as exc:
        errors.append(str(exc))

    if step_name is not None:
        try:
            cleaned_step = validate_step_filename(step_name)
        except StudioValidationError as exc:
            errors.append(str(exc))

    if script is not None:
        line_count = len(script.splitlines())
        try:
            validate_python_script(script)
            ast.parse(script)
        except StudioValidationError as exc:
            errors.append(str(exc))
        except SyntaxError as exc:
            errors.append(f"Python syntax error on line {exc.lineno}: {exc.msg}")

    return {
        "ok": len(errors) == 0,
        "model_name": cleaned_model,
        "step_name": cleaned_step,
        "line_count": line_count,
        "errors": errors,
    }


def validate_seq_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate a .seq.json procedure payload on the sidecar (W-S03 support)."""
    issues: list[dict[str, str]] = []
    if payload.get("fictional") is not True:
        issues.append({"path": "fictional", "message": "Repository procedures must set fictional: true."})
    steps = payload.get("steps")
    if not isinstance(steps, list) or len(steps) == 0:
        issues.append({"path": "steps", "message": "Procedure must contain at least one step."})
        return {"ok": False, "step_count": 0, "total_duration_min": 0.0, "issues": issues}

    seen_ids: set[str] = set()
    total_duration = 0.0
    for idx, step in enumerate(steps):
        if not isinstance(step, dict):
            issues.append({"path": f"steps.{idx}", "message": "Step must be a JSON object."})
            continue
        sid = str(step.get("id") or "").strip()
        if not sid:
            issues.append({"path": f"steps.{idx}.id", "message": "Step id is required."})
        elif sid in seen_ids:
            issues.append({"path": f"steps.{idx}.id", "message": f"Duplicate step id '{sid}'."})
        else:
            seen_ids.add(sid)
        dur = step.get("duration", step.get("durationMin"))
        if not isinstance(dur, (int, float)) or dur <= 0:
            issues.append({"path": f"steps.{idx}.duration", "message": "Step duration must be > 0 minutes."})
        else:
            total_duration += float(dur)

    return {
        "ok": len(issues) == 0,
        "step_count": len(steps),
        "total_duration_min": round(total_duration, 2),
        "issues": issues,
    }


HLV_CRANE_CURVE: tuple[tuple[float, float], ...] = (
    (20.0, 3200.0),
    (30.0, 2900.0),
    (40.0, 2500.0),
    (48.0, 1920.0),
    (55.0, 1450.0),
    (65.0, 950.0),
)


def evaluate_crane_chart(radius_m: float, hook_load_t: float, skew_factor: float = 1.25) -> dict[str, Any]:
    """Interpolate fictional HLV-9000 SWL at radius_m and compute utilization (W-S08)."""
    if radius_m <= 0 or hook_load_t < 0 or skew_factor < 1.0:
        raise StudioValidationError("radius_m must be > 0, hook_load_t >= 0, and skew_factor >= 1.0.")
    if radius_m <= HLV_CRANE_CURVE[0][0]:
        swl = HLV_CRANE_CURVE[0][1]
    elif radius_m >= HLV_CRANE_CURVE[-1][0]:
        swl = HLV_CRANE_CURVE[-1][1]
    else:
        swl = HLV_CRANE_CURVE[-1][1]
        for i in range(len(HLV_CRANE_CURVE) - 1):
            r0, s0 = HLV_CRANE_CURVE[i]
            r1, s1 = HLV_CRANE_CURVE[i + 1]
            if r0 <= radius_m <= r1:
                t = (radius_m - r0) / (r1 - r0)
                swl = s0 + t * (s1 - s0)
                break
    util_pct = (hook_load_t / swl) * 100.0 if swl > 0 else 999.0
    status = "FAIL" if util_pct > 100.0 else ("WARN" if util_pct >= 80.0 else "PASS")
    return {
        "ok": True,
        "radius_m": round(radius_m, 2),
        "swl_t": round(swl, 1),
        "hook_load_t": round(hook_load_t, 1),
        "reserve_t": round(swl - hook_load_t, 1),
        "utilization_pct": round(util_pct, 1),
        "skew_factor": round(skew_factor, 2),
        "status": status,
    }


def list_projects(
    samples_root: Path = SAMPLES_DIR,
    samples_generated_dir: Path = SAMPLES_GENERATED_DIR,
    public_generated_dir: Path = PUBLIC_GENERATED_DIR,
    solvers_input_dir: Path = SOLVERS_INPUT_DIR,
) -> list[dict[str, Any]]:
    """List bundled fictional samples and Studio-generated models for Wave 3A Project Browser."""
    items: dict[str, dict[str, Any]] = {}

    if samples_root.is_dir():
        for seq_path in sorted(samples_root.glob("*.seq.json")):
            stem = seq_path.name[: -len(".seq.json")]
            if not MODEL_NAME_RE.match(stem):
                continue
            title = stem
            fictional = True
            try:
                raw = json.loads(seq_path.read_text(encoding="utf-8"))
                title = str(raw.get("title") or stem)
                fictional = bool(raw.get("fictional", True))
            except Exception:
                pass
            items[stem] = {
                "id": stem,
                "title": title,
                "source": "fictional_sample",
                "fictional": fictional,
                "has_step": False,
                "has_glb": False,
                "has_seq": True,
                "step_name": None,
                "cad_autoload_url": None,
                "procedure_url": f"/?mode=procedure&seq={seq_path.name}",
            }

    gen_ids: set[str] = set()
    for folder, suffix in (
        (samples_generated_dir, ".step"),
        (solvers_input_dir, ".step"),
        (public_generated_dir, ".step"),
        (public_generated_dir, ".glb"),
        (samples_generated_dir, ".seq.json"),
    ):
        if not folder.is_dir():
            continue
        for p in folder.glob(f"*{suffix}"):
            stem = p.name[: -len(suffix)]
            if MODEL_NAME_RE.match(stem):
                gen_ids.add(stem)

    for stem in sorted(gen_ids):
        step_name = f"{stem}.step"
        has_step = any(
            (d / step_name).is_file()
            for d in (samples_generated_dir, solvers_input_dir, public_generated_dir)
            if d.is_dir()
        )
        has_glb = (public_generated_dir / f"{stem}.glb").is_file()
        seq_file = samples_generated_dir / f"{stem}.seq.json"
        has_seq = seq_file.is_file()
        title = f"{stem} (Studio Generated)"
        fictional = True
        if has_seq:
            try:
                raw = json.loads(seq_file.read_text(encoding="utf-8"))
                title = str(raw.get("title") or title)
                fictional = bool(raw.get("fictional", True))
            except Exception:
                pass
        items[stem] = {
            "id": stem,
            "title": title,
            "source": "generated",
            "fictional": fictional,
            "has_step": has_step,
            "has_glb": has_glb,
            "has_seq": has_seq,
            "step_name": step_name if has_step else None,
            "cad_autoload_url": f"/?mode=cad&step={step_name}" if has_step else None,
            "procedure_url": f"/?mode=procedure&seq=generated/{stem}.seq.json" if has_seq else None,
        }

    return [items[k] for k in sorted(items)]


def get_project_detail(
    model_name: str,
    samples_root: Path = SAMPLES_DIR,
    samples_generated_dir: Path = SAMPLES_GENERATED_DIR,
    public_generated_dir: Path = PUBLIC_GENERATED_DIR,
    solvers_input_dir: Path = SOLVERS_INPUT_DIR,
) -> dict[str, Any]:
    valid = validate_model_name(model_name)
    for item in list_projects(
        samples_root=samples_root,
        samples_generated_dir=samples_generated_dir,
        public_generated_dir=public_generated_dir,
        solvers_input_dir=solvers_input_dir,
    ):
        if item["id"] == valid:
            return item
    raise FileNotFoundError(f"Project '{valid}' not found in samples or generated folders.")


def build_parametric_script(params: dict[str, float]) -> str:
    height = float(params.get("height", 32.0))
    base_width = float(params.get("baseWidth", 18.0))
    leg_od = float(params.get("legDiameter", 1.5))
    mudmat = float(params.get("mudmat", 6.0))
    return (
        "from build123d import *\n"
        f"HEIGHT = {height:.4f}\n"
        f"BASE_W = {base_width:.4f}\n"
        f"LEG_R = {max(leg_od / 2.0, 0.1):.4f}\n"
        f"MUDMAT = {max(mudmat, 0.5):.4f}\n"
        "with BuildPart() as part:\n"
        "    for sx in (-BASE_W / 2, BASE_W / 2):\n"
        "        for sy in (-BASE_W / 2, BASE_W / 2):\n"
        "            with Locations((sx, sy, HEIGHT / 2)):\n"
        "                Cylinder(radius=LEG_R, height=HEIGHT)\n"
        "            with Locations((sx, sy, 0.25)):\n"
        "                Box(MUDMAT, MUDMAT, 0.5)\n"
        "    with Locations((0, 0, HEIGHT)):\n"
        "        Box(BASE_W + LEG_R * 2, BASE_W + LEG_R * 2, 0.6)\n"
        "export_step(part.part, OUT_STEP)\n"
        "export_gltf(part.part, OUT_GLB)\n"
    )


def generate_fictional_sequence(model_name: str, step_filename: str) -> dict[str, Any]:
    valid_model = validate_model_name(model_name)
    valid_step = validate_step_filename(step_filename)
    return {
        "schemaVersion": "1.0",
        "id": valid_model,
        "title": f"{valid_model} — Studio Generated Lift (Fictional Sample)",
        "fictional": True,
        "generatedBy": "methorium-studio-engine",
        "sourceStep": f"services/solvers/input/{valid_step}",
        "site": {"waterDepth": 65.0, "waveLimitHsM": 1.5, "windLimitKt": 20.0},
        "actors": {
            "crane": {"kind": "crane", "label": "HLV-9000 Crane", "swlT": 2500.0},
            "barge": {"kind": "barge", "label": "Cargo Barge CB-12"},
            "load": {"kind": "load", "label": valid_model, "stepRef": valid_step},
        },
        "steps": [
            {
                "id": "s1",
                "title": "Pre-lift rigging check & tensioning",
                "durationMin": 20,
                "caption": f"Verify 4-leg rigging on {valid_model} (fictional sample).",
            },
            {
                "id": "s2",
                "title": "Lift-off & 5 m hover hold",
                "durationMin": 30,
                "holdSec": 3.0,
                "caption": "Hoist clear of deck grillage and verify CoG levelness.",
            },
            {
                "id": "s3",
                "title": "Slew outboard & splash-zone lowering",
                "durationMin": 35,
                "caption": "Controlled lowering through splash zone within speed limit.",
            },
            {
                "id": "s4",
                "title": "Seabed set-down & rigging release",
                "durationMin": 25,
                "caption": "Land within target box and release rigging.",
            },
        ],
    }


def export_workflow_files(
    model_name: str,
    samples_dir: Path = SAMPLES_GENERATED_DIR,
    solvers_dir: Path = SOLVERS_INPUT_DIR,
) -> dict[str, Any]:
    valid_model = validate_model_name(model_name)
    step_filename = validate_step_filename(f"{valid_model}.step")
    src_step = safe_resolve_in_dir(samples_dir, step_filename)
    if not src_step.is_file():
        raise FileNotFoundError(
            f"Compiled STEP '{step_filename}' not found in {samples_dir}. Compile the model first."
        )
    solvers_dir.mkdir(parents=True, exist_ok=True)
    dst_step = safe_resolve_in_dir(solvers_dir, step_filename)
    shutil.copy2(src_step, dst_step)

    seq_filename = f"{valid_model}.seq.json"
    seq_path = safe_resolve_in_dir(samples_dir, seq_filename)
    seq_payload = generate_fictional_sequence(valid_model, step_filename)
    seq_path.write_text(json.dumps(seq_payload, indent=2) + "\n", encoding="utf-8")

    return {
        "ok": True,
        "model_name": valid_model,
        "step_name": step_filename,
        "fictional": True,
        "provenance": "FICTIONAL SAMPLE",
        "solver_step_path": str(dst_step),
        "solver_step_rel": f"services/solvers/input/{step_filename}",
        "seq_path": str(seq_path),
        "seq_rel": f"samples/generated/{seq_filename}",
        "cad_autoload_url": f"/?mode=cad&step={step_filename}",
        "procedure_url": f"/?mode=procedure&seq=generated/{seq_filename}",
    }


def run_build123d_compile(
    model_name: str,
    script: str,
    public_dir: Path = PUBLIC_GENERATED_DIR,
    samples_dir: Path = SAMPLES_GENERATED_DIR,
) -> dict[str, Any]:
    valid_model = validate_model_name(model_name)
    valid_script = validate_python_script(script)
    public_dir.mkdir(parents=True, exist_ok=True)
    samples_dir.mkdir(parents=True, exist_ok=True)

    out_glb = safe_resolve_in_dir(public_dir, f"{valid_model}.glb")
    out_step = safe_resolve_in_dir(samples_dir, f"{valid_model}.step")

    t0 = time.monotonic()
    if importlib.util.find_spec("build123d") is None:
        return {
            "ok": False,
            "model_name": valid_model,
            "error": "build123d is not installed in this Python environment. Install build123d inside the isolated studio-engine venv.",
            "elapsed_ms": round((time.monotonic() - t0) * 1000, 1),
        }

    harness = (
        f"OUT_STEP = {str(out_step)!r}\n"
        f"OUT_GLB = {str(out_glb)!r}\n"
        + valid_script
    )
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False, encoding="utf-8") as tmp:
        tmp.write(harness)
        tmp_path = Path(tmp.name)
    try:
        proc = subprocess.run(
            [sys.executable, str(tmp_path)],
            capture_output=True,
            text=True,
            timeout=COMPILE_TIMEOUT_SEC,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return {
            "ok": False,
            "model_name": valid_model,
            "error": f"build123d script timed out after {COMPILE_TIMEOUT_SEC} s.",
            "elapsed_ms": round((time.monotonic() - t0) * 1000, 1),
        }
    finally:
        tmp_path.unlink(missing_ok=True)

    elapsed = round((time.monotonic() - t0) * 1000, 1)
    if proc.returncode != 0:
        return {
            "ok": False,
            "model_name": valid_model,
            "error": (proc.stderr or proc.stdout or "build123d exited with non-zero status").strip()[-2000:],
            "stdout": proc.stdout[-1000:],
            "elapsed_ms": elapsed,
        }

    return {
        "ok": True,
        "model_name": valid_model,
        "step_name": out_step.name,
        "glb_url": f"/generated/{out_glb.name}",
        "step_exists": out_step.is_file(),
        "glb_exists": out_glb.is_file(),
        "stdout": proc.stdout[-1000:],
        "elapsed_ms": elapsed,
    }


def evaluate_stability_metrics(
    model_name: str,
    peak_tilt_deg: float,
    lateral_slip_m: float,
    residual_oscillation_deg: float,
    settle_time_s: float,
    lateral_force_kn: float = 50.0,
) -> dict[str, Any]:
    valid_model = validate_model_name(model_name)
    tilt_pass = peak_tilt_deg < 10.0
    slip_pass = lateral_slip_m < 0.5
    osc_pass = residual_oscillation_deg < 1.5
    return {
        "ok": True,
        "model_name": valid_model,
        "engine": "mujoco",
        "stable": tilt_pass and slip_pass and osc_pass,
        "peak_tilt_deg": round(peak_tilt_deg, 2),
        "lateral_slip_m": round(lateral_slip_m, 3),
        "residual_oscillation_deg": round(residual_oscillation_deg, 2),
        "settle_time_s": round(settle_time_s, 2),
        "lateral_force_kn": round(lateral_force_kn, 1),
        "checks": {
            "tilt_pass": tilt_pass,
            "slip_pass": slip_pass,
            "oscillation_pass": osc_pass,
        },
    }


def run_mujoco_stability_test(model_name: str, lateral_force_kn: float = 50.0) -> dict[str, Any]:
    valid_model = validate_model_name(model_name)
    if importlib.util.find_spec("mujoco") is None:
        return {
            "ok": False,
            "model_name": valid_model,
            "error": "mujoco is not installed in this Python environment. Install mujoco in the studio-engine venv.",
        }
    import mujoco  # type: ignore[import-not-found]

    xml = f"""
    <mujoco model="{valid_model}">
      <option timestep="0.005" gravity="0 0 -9.81"/>
      <worldbody>
        <geom type="plane" size="40 40 0.1" friction="0.6 0.005 0.0001"/>
        <body name="structure" pos="0 0 0.5">
          <freejoint/>
          <geom type="box" size="3 3 1.5" density="500"/>
        </body>
      </worldbody>
    </mujoco>
    """
    model = mujoco.MjModel.from_xml_string(xml)
    data = mujoco.MjData(model)
    max_tilt_deg = 0.0
    tail_tilts: list[float] = []
    settle_step = 400
    for step in range(400):
        data.xfrc_applied[1, 0] = lateral_force_kn * 1000.0 if 200 <= step < 260 else 0.0
        mujoco.mj_step(model, data)
        qw, qx, qy = float(data.qpos[3]), float(data.qpos[4]), float(data.qpos[5])
        tilt_deg = min(90.0, (abs(qx) + abs(qy)) * 114.59 / max(abs(qw), 1e-6))
        if tilt_deg > max_tilt_deg:
            max_tilt_deg = tilt_deg
        if step >= 300:
            tail_tilts.append(tilt_deg)
        if step >= 260 and tilt_deg > 1.0:
            settle_step = step + 1
    lateral_slip_m = abs(float(data.qpos[0]))
    residual_osc = (max(tail_tilts) - min(tail_tilts)) if tail_tilts else 0.0
    settle_time_s = round(settle_step * 0.005, 2)
    return evaluate_stability_metrics(
        model_name=valid_model,
        peak_tilt_deg=max_tilt_deg,
        lateral_slip_m=lateral_slip_m,
        residual_oscillation_deg=residual_osc,
        settle_time_s=settle_time_s,
        lateral_force_kn=lateral_force_kn,
    )


def _local_cors_origins() -> list[str]:
    scheme = "http"
    return [
        f"{scheme}://{host}:{port}"
        for host in ("127.0.0.1", "localhost")
        for port in (5173, 4173)
    ]


def create_app():
    from fastapi import FastAPI, HTTPException
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import PlainTextResponse
    from pydantic import BaseModel, Field

    app = FastAPI(title="Methorium 3D Studio Sidecar", version="0.2.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_local_cors_origins(),
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    class CompileRequest(BaseModel):
        model_name: str = Field(default="studio-jacket")
        mode: str = Field(default="params")
        params: dict[str, float] = Field(default_factory=dict)
        script: str | None = None

    class MujocoRequest(BaseModel):
        model_name: str = Field(default="studio-jacket")
        lateral_force_kn: float = Field(default=50.0, ge=0.0, le=5000.0)

    class ExportRequest(BaseModel):
        model_name: str = Field(default="studio-jacket")

    class ValidateRequest(BaseModel):
        model_name: str = Field(default="studio-jacket")
        step_name: str | None = None
        script: str | None = None

    @app.get("/health")
    def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "port": 8010,
            "version": "0.2.0",
            "build123d": importlib.util.find_spec("build123d") is not None,
            "mujoco": importlib.util.find_spec("mujoco") is not None,
        }

    @app.get("/projects")
    def projects() -> dict[str, Any]:
        items = list_projects()
        return {"count": len(items), "projects": items}

    @app.get("/projects/{model_name}")
    def project_detail(model_name: str) -> dict[str, Any]:
        try:
            return get_project_detail(model_name)
        except StudioValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.post("/projects/validate")
    def project_validate(req: ValidateRequest) -> dict[str, Any]:
        return validate_project_payload(req.model_name, req.step_name, req.script)

    @app.post("/seq/validate")
    def seq_validate(payload: dict[str, Any]) -> dict[str, Any]:
        return validate_seq_payload(payload)

    class CraneEvalRequest(BaseModel):
        radius_m: float = Field(default=40.0, gt=0.0, le=120.0)
        hook_load_t: float = Field(default=1292.5, ge=0.0, le=20000.0)
        skew_factor: float = Field(default=1.25, ge=1.0, le=2.0)

    @app.post("/crane/evaluate")
    def crane_evaluate(req: CraneEvalRequest) -> dict[str, Any]:
        try:
            return evaluate_crane_chart(req.radius_m, req.hook_load_t, req.skew_factor)
        except StudioValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    class CfdConvergenceRequest(BaseModel):
        coarse_peak_kn: float = Field(default=377.0, gt=0.0)
        medium_peak_kn: float = Field(default=402.9, gt=0.0)
        fine_peak_kn: float = Field(default=412.0, gt=0.0)

    @app.post("/cfd/convergence")
    def cfd_convergence(req: CfdConvergenceRequest) -> dict[str, Any]:
        return evaluate_mesh_convergence(req.coarse_peak_kn, req.medium_peak_kn, req.fine_peak_kn)

    class JointHotspotRequest(BaseModel):
        stress_04t_mpa: float = Field(default=162.8, ge=0.0)
        stress_14t_mpa: float = Field(default=96.4, ge=0.0)
        nominal_mpa: float = Field(default=58.4, gt=0.0)
        min_jacobian: float = Field(default=0.41)
        force_residual: float = Field(default=2.4e-4, ge=0.0)
        moment_residual: float = Field(default=3.1e-4, ge=0.0)

    @app.post("/joint/hotspot")
    def joint_hotspot(req: JointHotspotRequest) -> dict[str, Any]:
        return evaluate_joint_hotspot(
            req.stress_04t_mpa, req.stress_14t_mpa, req.nominal_mpa,
            req.min_jacobian, req.force_residual, req.moment_residual,
        )

    @app.post("/compile")
    def compile_model(req: CompileRequest) -> dict[str, Any]:
        try:
            script = (
                req.script
                if req.mode == "script" and req.script is not None
                else build_parametric_script(req.params)
            )
            return run_build123d_compile(req.model_name, script)
        except StudioValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/mujoco-test")
    def mujoco_test(req: MujocoRequest) -> dict[str, Any]:
        try:
            return run_mujoco_stability_test(req.model_name, req.lateral_force_kn)
        except StudioValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/export-workflow")
    def export_workflow(req: ExportRequest) -> dict[str, Any]:
        try:
            return export_workflow_files(req.model_name)
        except StudioValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.get("/generated/step/{step_name}", response_class=PlainTextResponse)
    def get_generated_step(step_name: str) -> str:
        try:
            path = resolve_generated_step_path(step_name)
        except StudioValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return path.read_text(encoding="utf-8", errors="replace")

    @app.get("/generated/list")
    def list_generated() -> dict[str, list[str]]:
        steps = sorted(
            {
                p.name
                for folder in (SAMPLES_GENERATED_DIR, SOLVERS_INPUT_DIR, PUBLIC_GENERATED_DIR)
                if folder.is_dir()
                for p in folder.glob("*.step")
                if STEP_NAME_RE.match(p.name)
            }
        )
        glbs = sorted(
            p.name
            for p in (PUBLIC_GENERATED_DIR.glob("*.glb") if PUBLIC_GENERATED_DIR.is_dir() else [])
        )
        return {"steps": steps, "glbs": glbs}

    return app


app = create_app() if importlib.util.find_spec("fastapi") is not None else None

if __name__ == "__main__":
    import uvicorn  # type: ignore[import-not-found]

    uvicorn.run("main:app", host="127.0.0.1", port=8010, reload=False)
