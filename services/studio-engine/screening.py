"""Pure stdlib screening helpers for Wave 3F (W-S09 CFD convergence & W-S10 Joint FEA hot-spot)."""

from __future__ import annotations


def evaluate_mesh_convergence(
    coarse_peak_kn: float,
    medium_peak_kn: float,
    fine_peak_kn: float,
    threshold_pct: float = 3.0,
) -> dict:
    """Evaluate coarse/medium/fine transient CFD mesh convergence (W-S09 · FM-25)."""
    if fine_peak_kn <= 0 or medium_peak_kn <= 0 or coarse_peak_kn <= 0:
        return {"ok": False, "error": "Peak force values must be strictly positive."}
    fine_vs_medium_pct = abs(fine_peak_kn - medium_peak_kn) / fine_peak_kn * 100.0
    fine_vs_coarse_pct = abs(fine_peak_kn - coarse_peak_kn) / fine_peak_kn * 100.0
    converged = fine_vs_medium_pct < threshold_pct
    return {
        "ok": True,
        "fictional": True,
        "fine_vs_medium_delta_pct": round(fine_vs_medium_pct, 2),
        "fine_vs_coarse_delta_pct": round(fine_vs_coarse_pct, 2),
        "threshold_pct": threshold_pct,
        "converged": converged,
        "status": "PASS" if converged else "WARN",
    }


def evaluate_joint_hotspot(
    stress_04t_mpa: float,
    stress_14t_mpa: float,
    nominal_mpa: float,
    min_jacobian: float = 0.40,
    force_residual: float = 2.4e-4,
    moment_residual: float = 3.1e-4,
) -> dict:
    """DNV-RP-C203 0.4t / 1.4t linear hot-spot extrapolation + mesh quality gate (W-S10 · FM-28/29)."""
    if nominal_mpa <= 0:
        return {"ok": False, "error": "Nominal brace stress must be strictly positive."}
    hot_spot_mpa = 1.4 * stress_04t_mpa - 0.4 * stress_14t_mpa
    scf = hot_spot_mpa / nominal_mpa
    jacobian_pass = min_jacobian >= 0.30
    force_pass = force_residual < 1e-3
    moment_pass = moment_residual < 1e-3
    if not jacobian_pass or force_residual >= 5e-3 or moment_residual >= 5e-3:
        gate_status = "FAIL"
    elif not force_pass or not moment_pass:
        gate_status = "WARN"
    else:
        gate_status = "PASS"
    return {
        "ok": True,
        "fictional": True,
        "hot_spot_mpa": round(hot_spot_mpa, 2),
        "scf": round(scf, 3),
        "jacobian_pass": jacobian_pass,
        "force_residual_pass": force_pass,
        "moment_residual_pass": moment_pass,
        "gate_status": gate_status,
    }
