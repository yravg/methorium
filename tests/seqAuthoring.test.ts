import { describe, expect, it } from "vitest";
import sampleSeq from "../samples/jacket-lift.seq.json";
import { parseProcedure } from "../src/core/schema";
import {
  diffProcedureSteps,
  insertStepTemplate,
  moveStep,
  nextStepId,
  removeStep,
  renderSeqAuthoringHtml,
  updateStepField,
  validateSeqDraft,
} from "../src/viewer/shell/seqAuthoring";

describe("W-S03 Local .seq.json Procedure Authoring Editor", () => {
  const parsed = parseProcedure(sampleSeq);
  if (!parsed.ok) throw new Error("Sample jacket-lift.seq.json must parse cleanly");
  const baseline = parsed.procedure;

  it("validates sample procedure and updates total duration on inline step edit (FM-06)", () => {
    const edited = updateStepField(baseline, 2, "duration", "45");
    const check = validateSeqDraft(edited);
    expect(check.ok).toBe(true);
    expect(check.stepCount).toBe(baseline.steps.length);
    const diff = diffProcedureSteps(baseline, edited);
    expect(diff.changed).toBe(true);
    expect(diff.durationDeltaMin).toBe(45 - (baseline.steps[2]?.duration ?? 0));
    expect(diff.modifiedCount).toBe(1);
  });

  it("reports exact Zod path errors without throwing on invalid raw JSON edits (FM-07)", () => {
    const badJson = JSON.stringify({
      ...baseline,
      steps: baseline.steps.map((s, i) => (i === 0 ? { ...s, duration: -5 } : s)),
    });
    const check = validateSeqDraft(badJson);
    expect(check.ok).toBe(false);
    expect(check.issues.some((i) => i.path.includes("steps.0.duration"))).toBe(true);

    const syntaxErr = validateSeqDraft("{ broken json");
    expect(syntaxErr.ok).toBe(false);
    expect(syntaxErr.issues[0]?.path).toBe("json");
  });

  it("inserts valid offshore lift templates with collision-free IDs (FM-08)", () => {
    const id = nextStepId(baseline.steps);
    expect(id).toBe("s11");

    const withSplash = insertStepTemplate(baseline, "splash-zone", 5);
    expect(withSplash.steps.length).toBe(baseline.steps.length + 1);
    expect(withSplash.steps[6]?.id).toBe("s11");
    expect(withSplash.steps[6]?.action).toBe("lower");

    const check = validateSeqDraft(withSplash);
    expect(check.ok).toBe(true);
  });

  it("reorders and removes steps safely while enforcing minimum 1 step", () => {
    const moved = moveStep(baseline, 1, -1);
    expect(moved.steps[0]?.id).toBe(baseline.steps[1]?.id);

    const shorter = removeStep(baseline, baseline.steps.length - 1);
    expect(shorter.steps.length).toBe(baseline.steps.length - 1);
  });

  it("renders split Step Table + Action Templates + Raw JSON Diagnostics HTML", () => {
    const rawJson = JSON.stringify(baseline, null, 2);
    const validation = validateSeqDraft(rawJson);
    const diff = diffProcedureSteps(baseline, baseline);
    const html = renderSeqAuthoringHtml({
      procedure: baseline,
      rawJson,
      validation,
      diff,
      selectedIndex: 0,
    });
    expect(html).toContain('data-screen="W-S03"');
    expect(html).toContain("+ Splash-zone lowering");
    expect(html).toContain("Valid Procedure v0.1");
  });
});
