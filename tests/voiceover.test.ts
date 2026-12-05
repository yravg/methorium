import { describe, expect, it } from "vitest";
import {
  compile,
  DEFAULT_THRESHOLDS,
  parseVoiceOver,
  voiceOverSegments,
  type VoiceOverManifest,
} from "../src/core";
// @ts-expect-error plain ESM script without type declarations
import { segmentsFromJson } from "../scripts/voiceover.mjs";
import { parsed, rawSample } from "./helpers";

/** A manifest in the shape `yravg-vo render` writes (STANDARD.md 1.5), with made-up durations. */
function manifestFor(durations: Record<string, number>, overrides: Partial<{ standard: string; leadIn: number }> = {}) {
  const p = parsed();
  return {
    standard: overrides.standard ?? "1.1.0",
    profile: {
      name: "training",
      engine: "kokoro",
      voice: { id: "am_michael", lang: "en-us" },
      encoding: { format: "mp3", bitrate: "40k", channels: 1, lead_in: overrides.leadIn ?? 0.25, peak_dbfs: -1 },
    },
    items: voiceOverSegments(p)
      .filter((s) => s.id in durations)
      .map((s) => ({ id: s.id, text: s.text, spoken: s.text, duration: durations[s.id]! })),
  };
}

function ok(input: unknown): VoiceOverManifest {
  const r = parseVoiceOver(input);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.manifest;
}

const ALL = Object.fromEntries(parsed().steps.map((s) => [s.id, 3]));

describe("voice-over segments", () => {
  it("one segment per step, id = step id, text = narration or title", () => {
    const raw = rawSample();
    raw.steps[1].narration = "The four slings go onto the lift points.";
    const segs = voiceOverSegments(parsed(raw));
    expect(segs).toHaveLength(10);
    expect(segs[0]).toEqual({ id: "s1", text: "Cargo barge moored alongside crane vessel" });
    expect(segs[1]).toEqual({ id: "s2", text: "The four slings go onto the lift points." });
  });

  it("the CLI script writes exactly what the core writes", () => {
    const raw = rawSample();
    raw.steps[4].narration = "Slew ninety degrees.";
    expect(segmentsFromJson(raw)).toEqual(voiceOverSegments(parsed(raw)));
  });
});

describe("parseVoiceOver", () => {
  it("accepts a standard 1.x manifest", () => {
    expect(parseVoiceOver(manifestFor(ALL)).ok).toBe(true);
  });

  it("refuses another major version", () => {
    const r = parseVoiceOver(manifestFor(ALL, { standard: "2.0.0" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]!.path).toBe("standard");
  });

  it("refuses a manifest without durations", () => {
    const m = manifestFor(ALL) as any;
    delete m.items[0].duration;
    expect(parseVoiceOver(m).ok).toBe(false);
  });
});

describe("compile with a voice-over", () => {
  it("without a voice-over nothing changes and the timeline has no narration", () => {
    const { timeline } = compile(parsed());
    expect(timeline.narration).toEqual([]);
  });

  it("a long clip lengthens its shot; the whole clip and its tail fit before the cut", () => {
    const base = compile(parsed()).timeline;
    const { timeline, findings, pacing } = compile(parsed(), DEFAULT_THRESHOLDS, { voiceOver: ok(manifestFor({ ...ALL, s4: 20 })) });
    expect(findings.filter((f) => f.code.startsWith("voiceover"))).toEqual([]);
    const s4 = timeline.steps.find((s) => s.id === "s4")!;
    const n4 = timeline.narration.find((n) => n.stepId === "s4")!;
    // speech starts 0.3 s after the cut, clip (with its 0.25 s lead-in) starts 0.05 s after
    expect(n4.speechStart - s4.start).toBeCloseTo(DEFAULT_THRESHOLDS.narrationLeadInSeconds, 9);
    expect(n4.clipStart - s4.start).toBeCloseTo(0.05, 9);
    expect(n4.speechSeconds).toBeCloseTo(19.75, 9);
    // yravgVoiceOver rule 3.4: scene >= clip + 0.7 s, measured from the clip start
    expect(s4.end - n4.clipStart).toBeGreaterThanOrEqual(n4.clipSeconds + 0.7 - 1e-9);
    expect(timeline.duration).toBeGreaterThan(base.duration);
    // fixes add time, never trim: no motion got shorter
    for (const s of timeline.steps) {
      const b = base.steps.find((x) => x.id === s.id)!;
      expect(s.motionEnd - s.motionStart).toBeCloseTo(b.motionEnd - b.motionStart, 9);
    }
    expect(pacing.filter((r) => r.severity === "error")).toEqual([]);
    expect(pacing.some((r) => r.ruleId.startsWith("narration"))).toBe(false);
  });

  it("measured narration reaches the pacing plan", () => {
    const { timeline } = compile(parsed(), DEFAULT_THRESHOLDS, { voiceOver: ok(manifestFor(ALL)) });
    expect(timeline.narration).toHaveLength(10);
    expect(timeline.narration.every((n) => n.clip === `${n.stepId}.mp3`)).toBe(true);
  });

  it("a lead-in longer than the narration lead-in keeps the clip inside its shot", () => {
    const { timeline } = compile(parsed(), DEFAULT_THRESHOLDS, { voiceOver: ok(manifestFor(ALL, { leadIn: 0.6 })) });
    for (const n of timeline.narration) {
      const s = timeline.steps.find((x) => x.id === n.stepId)!;
      expect(n.clipStart).toBeGreaterThanOrEqual(s.start - 1e-9);
      expect(n.speechStart - n.clipStart).toBeCloseTo(0.6, 9);
    }
  });

  it("a stale clip is an error and is not played", () => {
    const m = manifestFor(ALL);
    m.items[2]!.text = "Old wording of step three";
    const { timeline, findings } = compile(parsed(), DEFAULT_THRESHOLDS, { voiceOver: ok(m) });
    expect(findings).toContainEqual(expect.objectContaining({ code: "voiceover-stale", stepId: "s3", severity: "error" }));
    expect(timeline.narration.some((n) => n.stepId === "s3")).toBe(false);
  });

  it("a missing clip warns; an unknown clip warns", () => {
    const m = manifestFor({ ...ALL, s5: undefined as unknown as number });
    m.items = m.items.filter((i) => i.id !== "s5");
    m.items.push({ id: "s99", text: "x", spoken: "x", duration: 1 });
    const { findings } = compile(parsed(), DEFAULT_THRESHOLDS, { voiceOver: ok(m) });
    expect(findings).toContainEqual(expect.objectContaining({ code: "voiceover-missing", stepId: "s5", severity: "warning" }));
    expect(findings).toContainEqual(expect.objectContaining({ code: "voiceover-unknown-clip", severity: "warning" }));
  });

  it("a clip no longer than its lead-in is an error", () => {
    const { findings } = compile(parsed(), DEFAULT_THRESHOLDS, { voiceOver: ok(manifestFor({ ...ALL, s1: 0.25 })) });
    expect(findings).toContainEqual(expect.objectContaining({ code: "voiceover-empty", stepId: "s1" }));
  });
});
