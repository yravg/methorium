import { describe, expect, it } from "vitest";
import {
  formatStabilityKpi,
  parseExportResponse,
  parseMujocoResponse,
  renderExportCardHtml,
  renderStabilityPanelHtml,
} from "../src/viewer/shell/studioTryBuild";

describe("Wave 3C Studio Try it & Build it presentation helpers", () => {
  it("parses passing MuJoCo response and formats KPI + summary HTML", () => {
    const state = parseMujocoResponse(
      200,
      {
        ok: true,
        model_name: "studio-jacket",
        stable: true,
        peak_tilt_deg: 2.35,
        lateral_slip_m: 0.042,
        residual_oscillation_deg: 0.18,
        settle_time_s: 1.65,
        lateral_force_kn: 50,
        checks: { tilt_pass: true, slip_pass: true, oscillation_pass: true },
      },
      "studio-jacket",
      50,
    );
    expect(state.kind).toBe("pass");
    expect(formatStabilityKpi(state)).toEqual({ text: "PASS · 2.4°", tone: "ok" });
    const html = renderStabilityPanelHtml(state);
    expect(html).toContain("PASS · STABLE");
    expect(html).toContain("1.65 s");
    expect(html).toContain("2.35°");
    expect(html).toContain("0.18°");
    expect(html).toContain("st-mujoco-rerun");
  });

  it("parses failing MuJoCo thresholds accurately without hiding failures", () => {
    const state = parseMujocoResponse(
      200,
      {
        ok: true,
        model_name: "tall-frame",
        stable: false,
        peak_tilt_deg: 14.2,
        lateral_slip_m: 0.12,
        residual_oscillation_deg: 2.4,
        settle_time_s: 2.0,
        lateral_force_kn: 250,
        checks: { tilt_pass: false, slip_pass: true, oscillation_pass: false },
      },
      "tall-frame",
      250,
    );
    expect(state.kind).toBe("fail");
    expect(formatStabilityKpi(state)).toEqual({ text: "FAIL · 14.2°", tone: "fail" });
    const html = renderStabilityPanelHtml(state);
    expect(html).toContain("FAIL · UNSTABLE");
    expect(html).toContain("✕ Tilt < 10°");
    expect(html).toContain("✕ Osc. < 1.5°");
  });

  it("renders honest offline/error state instead of fabricating stability or export success", () => {
    const errStability = parseMujocoResponse(200, { ok: false, error: "mujoco not installed" }, "m1", 50);
    expect(errStability.kind).toBe("error");
    expect(formatStabilityKpi(errStability).tone).toBe("warn");
    expect(renderStabilityPanelHtml(errStability)).toContain("TEST UNAVAILABLE");

    const errExport = parseExportResponse(404, { detail: "Compiled STEP not found." }, "m1");
    expect(errExport.kind).toBe("error");
    const errHtml = renderExportCardHtml(errExport);
    expect(errHtml).toContain("EXPORT FAILED");
    expect(errHtml).toContain("No files were fabricated");
  });

  it("renders Build it success card with relative file links and FICTIONAL SAMPLE provenance badge", () => {
    const state = parseExportResponse(
      200,
      {
        ok: true,
        model_name: "studio-demo",
        step_name: "studio-demo.step",
        fictional: true,
        provenance: "FICTIONAL SAMPLE",
        solver_step_rel: "services/solvers/input/studio-demo.step",
        seq_rel: "samples/generated/studio-demo.seq.json",
        cad_autoload_url: "/?mode=cad&step=studio-demo.step",
        procedure_url: "/?mode=procedure&seq=generated/studio-demo.seq.json",
      },
      "studio-demo",
    );
    expect(state.kind).toBe("success");
    const html = renderExportCardHtml(state);
    expect(html).toContain("EXPORTED");
    expect(html).toContain("FICTIONAL SAMPLE");
    expect(html).toContain("services/solvers/input/studio-demo.step");
    expect(html).toContain("samples/generated/studio-demo.seq.json");
    expect(html).toContain("/?mode=cad&amp;step=studio-demo.step");
  });
});
