import { describe, expect, it } from "vitest";
import { checkPacing } from "../../src/core/pacing/checks";
import { decideGate, resultKey, type ExportOverride } from "../../src/core/pacing/gate";
import { goodPlan } from "./fixtures";
import type { RuleResult } from "../../src/core/pacing/types";

/** One motion cut off and one caption overlap: two errors. */
function planWithTwoErrors() {
  const p = goodPlan();
  p.motions[0]!.end = 6.9; // motion-cut-off
  p.texts[0]!.end = 6.5; // caption-overlap
  return p;
}

const override = (waive: string[], extra: Partial<ExportOverride> = {}): ExportOverride => ({
  waive,
  reason: "Client asked for the fast version; reviewed by hand",
  approvedBy: "reviewer@example.org",
  at: "2026-12-04T10:00:00+07:00",
  ...extra,
});

describe("export gate", () => {
  it("passes with no errors, even with warnings", () => {
    const p = goodPlan();
    p.motions[0]!.end = 5.65; // warning only
    const results = checkPacing(p);
    expect(results.some((r) => r.severity === "warning")).toBe(true);
    expect(decideGate(results).status).toBe("pass");
  });

  it("blocks on any error and lists each one", () => {
    const g = decideGate(checkPacing(planWithTwoErrors()));
    expect(g.status).toBe("blocked");
    expect(g.blockedBy.sort()).toEqual(["caption-overlap@cb", "motion-cut-off@ma"]);
  });

  it("accepts an override that names every error", () => {
    const results = checkPacing(planWithTwoErrors());
    const g = decideGate(results, override(results.filter((r) => r.severity === "error").map(resultKey)));
    expect(g.status).toBe("overridden");
    expect(g.override?.approvedBy).toBe("reviewer@example.org");
  });

  it("refuses an override that leaves one error out", () => {
    const g = decideGate(checkPacing(planWithTwoErrors()), override(["motion-cut-off@ma"]));
    expect(g.status).toBe("blocked");
    expect(g.problems.join(" ")).toMatch(/caption-overlap@cb/);
  });

  it("refuses a blanket wildcard", () => {
    const g = decideGate(checkPacing(planWithTwoErrors()), override(["*"]));
    expect(g.status).toBe("blocked");
  });

  it("refuses an override with a short reason or no name", () => {
    const results = checkPacing(planWithTwoErrors());
    const keys = results.filter((r) => r.severity === "error").map(resultKey);
    expect(decideGate(results, override(keys, { reason: "ok" })).status).toBe("blocked");
    expect(decideGate(results, override(keys, { approvedBy: " " })).status).toBe("blocked");
  });

  it("never lets a failed verification run be waived", () => {
    const failed: RuleResult[] = [
      { ruleId: "verify-probe-failed", severity: "error", subject: { kind: "plan", id: "p" }, message: "x" },
    ];
    const g = decideGate(failed, override(["verify-probe-failed@p"]));
    expect(g.status).toBe("blocked");
    expect(g.problems.join(" ")).toMatch(/cannot be waived/);
  });
});

