import { describe, expect, it } from "vitest";
import { checkPacing } from "../../src/core/pacing/checks";
import { find, goodPlan, ids } from "./fixtures";
import { withThresholds } from "../../src/core/pacing/thresholds";

describe("good plan", () => {
  it("produces no results", () => {
    expect(checkPacing(goodPlan())).toEqual([]);
  });

  it("is deterministic", () => {
    const a = JSON.stringify(checkPacing(goodPlan()));
    const b = JSON.stringify(checkPacing(goodPlan()));
    expect(a).toBe(b);
  });
});

describe("plan structure", () => {
  it("rejects an unknown shot reference instead of crashing", () => {
    const p = goodPlan();
    p.motions[0]!.shotId = "nope";
    expect(ids(checkPacing(p))).toEqual(["plan-invalid:error"]);
  });

  it("flags a gap between shots", () => {
    const p = goodPlan();
    p.shots[1]!.start = 6.5;
    expect(find(checkPacing(p), "shots-not-contiguous")?.severity).toBe("error");
  });

  it("flags a last shot that stops before the plan ends", () => {
    const p = goodPlan();
    p.duration = 19;
    expect(find(checkPacing(p), "shots-not-contiguous")?.message).toMatch(/plan lasts 19/);
  });
});

describe("motion finishes before the cut", () => {
  it("errors when a motion runs past the cut and says how much is seen", () => {
    const p = goodPlan();
    p.motions[0]!.end = 6.9;
    const r = find(checkPacing(p), "motion-cut-off");
    expect(r?.severity).toBe("error");
    expect(r?.message).toMatch(/86%|87%/);
    expect(r?.measured).toBeCloseTo(0.9, 6);
  });

  it("errors when a motion ends exactly at the cut (no settle)", () => {
    const p = goodPlan();
    p.motions[0]!.end = 6;
    const r = find(checkPacing(p), "motion-settle");
    expect(r?.severity).toBe("error");
    expect(r?.measured).toBeCloseTo(0, 6);
  });

  it("errors below half of the settle target and warns between half and the target", () => {
    const p = goodPlan();
    p.motions[0]!.end = 5.8;
    expect(find(checkPacing(p), "motion-settle")?.severity).toBe("error");
    p.motions[0]!.end = 5.65;
    expect(find(checkPacing(p), "motion-settle")?.severity).toBe("warning");
    p.motions[0]!.end = 5.5;
    expect(find(checkPacing(p), "motion-settle")).toBeUndefined();
  });

  it("asks for a longer settle when the end state is the point of the shot", () => {
    const p = goodPlan();
    p.motions[2]!.end = 17.4;
    const r = find(checkPacing(p), "motion-settle");
    expect(r?.severity).toBe("warning");
    expect(r?.limit).toBe(1);
  });

  it("warns when the first motion starts right at the cut", () => {
    const p = goodPlan();
    p.motions[1]!.start = 6;
    const r = find(checkPacing(p), "motion-pre-roll");
    expect(r?.severity).toBe("warning");
    expect(r?.subject.id).toBe("mb");
  });

  it("warns on a motion too short to see", () => {
    const p = goodPlan();
    p.motions[0]!.end = p.motions[0]!.start + 0.1;
    expect(find(checkPacing(p), "motion-too-short")?.severity).toBe("warning");
  });

  it("errors on a motion that belongs to a different shot's time range", () => {
    const p = goodPlan();
    p.motions[0]!.start = 7;
    p.motions[0]!.end = 8;
    expect(find(checkPacing(p), "motion-outside-shot")?.severity).toBe("error");
  });
});

describe("narration fits inside the shot", () => {
  it("errors when audio runs past the cut and reports the share that is heard", () => {
    const p = goodPlan();
    p.narration[0]!.durationSeconds = 6.2;
    const r = find(checkPacing(p), "narration-outside-shot");
    expect(r?.severity).toBe("error");
    expect(r?.message).toMatch(/only 90% is heard/);
  });

  it("errors when the tail is under 0.25 s, warns under 0.5 s", () => {
    const p = goodPlan();
    p.narration[0]!.durationSeconds = 5.4;
    expect(find(checkPacing(p), "narration-tail")?.severity).toBe("error");
    p.narration[0]!.durationSeconds = 5.2;
    expect(find(checkPacing(p), "narration-tail")?.severity).toBe("warning");
    p.narration[0]!.durationSeconds = 5.0;
    expect(find(checkPacing(p), "narration-tail")).toBeUndefined();
  });

  it("warns when narration starts on the cut", () => {
    const p = goodPlan();
    p.narration[0]!.start = 0;
    expect(find(checkPacing(p), "narration-lead-in")?.severity).toBe("warning");
  });

  it("notes an estimated duration", () => {
    const p = goodPlan();
    p.narration[0]!.durationSource = "estimated";
    expect(find(checkPacing(p), "narration-duration-estimated")?.severity).toBe("info");
  });

  it("warns when a caption that repeats the narration lingers long after it", () => {
    const p = goodPlan();
    p.narration[0]!.durationSeconds = 2;
    p.texts[0]!.mirrorsNarration = true;
    const r = find(checkPacing(p), "caption-narration-sync");
    expect(r?.severity).toBe("warning");
  });
});

describe("reading time", () => {
  it("errors when text is visible for less than the hard limit", () => {
    const p = goodPlan();
    p.texts[1]!.text = "Slew the crane to the installation side now"; // 43 chars
    p.texts[1]!.end = 8; // 2 s -> 21.5 cps
    p.shots[1]!.end = 12;
    const r = find(checkPacing(p), "text-reading-time");
    expect(r?.severity).toBe("error");
    expect(r?.message).toMatch(/21\.5 characters per second/);
  });

  it("warns between 17 and 20 characters per second and states the figure", () => {
    const p = goodPlan();
    p.texts[1]!.text = "Slew the crane to installation"; // 30 chars, 5 words
    p.texts[1]!.end = 6 + 1.6; // 18.75 cps; 5 words need 1.5 s at the hard rate and 1.875 s at the target rate
    const r = find(checkPacing(p), "text-reading-time");
    expect(r?.severity).toBe("warning");
    expect(r?.message).toMatch(/18\.8 characters per second/);
    expect(r?.limit).toBeCloseTo(1.875, 6);
  });

  it("applies the 5/6 s minimum to very short text", () => {
    const p = goodPlan();
    p.texts.push({ id: "l1", role: "label", text: "Hook", start: 7, end: 7.6 });
    const r = checkPacing(p).find((x) => x.subject.id === "l1");
    expect(r?.severity).toBe("error");
  });

  it("gives a first-appearance label an extra second", () => {
    const p = goodPlan();
    p.texts.push({ id: "l1", role: "label", text: "Crane vessel", start: 7, end: 8.4, firstAppearance: true });
    const r = checkPacing(p).find((x) => x.subject.id === "l1");
    expect(r?.severity).toBe("warning");
    p.texts[3]!.end = 9.2;
    expect(checkPacing(p).find((x) => x.subject.id === "l1")).toBeUndefined();
  });

  it("does not check HUD text", () => {
    const p = goodPlan();
    p.texts.push({ id: "h1", role: "hud", text: "1,150 t", start: 7, end: 7.1 });
    expect(checkPacing(p).find((x) => x.subject.id === "h1")).toBeUndefined();
  });

  it("uses the author's extra reading time", () => {
    const p = goodPlan();
    p.texts[1]!.extraReadSeconds = 4.5;
    expect(find(checkPacing(p), "text-reading-time")?.severity).toBe("warning");
  });

  it("warns when text stays up longer than 7 s", () => {
    const p = goodPlan();
    p.texts.push({ id: "l1", role: "callout", text: "Spreader bar", start: 1, end: 9 });
    expect(find(checkPacing(p), "text-too-long")?.subject.id).toBe("l1");
  });

  it("warns on a caption that cannot fit two lines of 42", () => {
    const p = goodPlan();
    p.texts[0]!.text = "x".repeat(60) + " " + "y".repeat(40);
    expect(find(checkPacing(p), "text-too-many-characters")?.severity).toBe("warning");
  });
});

describe("caption sequence", () => {
  it("errors when two captions overlap", () => {
    const p = goodPlan();
    p.texts[0]!.end = 6.5;
    expect(find(checkPacing(p), "caption-overlap")?.severity).toBe("error");
  });

  it("allows a label to overlap a caption", () => {
    const p = goodPlan();
    p.texts.push({ id: "l1", role: "label", text: "Barge alongside", start: 1, end: 4, firstAppearance: true });
    expect(find(checkPacing(p), "caption-overlap")).toBeUndefined();
  });

  it("warns on a gap that is neither 2 frames nor at least half a second", () => {
    const p = goodPlan();
    p.texts[0]!.end = 5.8; // 0.2 s gap
    expect(find(checkPacing(p), "caption-gap-flicker")?.severity).toBe("warning");
    p.texts[0]!.end = 6 - 2 / 25;
    expect(find(checkPacing(p), "caption-gap-flicker")).toBeUndefined();
    p.texts[0]!.end = 5.4; // 0.6 s gap
    expect(find(checkPacing(p), "caption-gap-flicker")).toBeUndefined();
  });

  it("warns when a caption crosses a cut", () => {
    const p = goodPlan();
    p.texts[0]!.end = 7;
    p.texts[1]!.start = 7;
    expect(find(checkPacing(p), "caption-straddles-cut")?.subject.id).toBe("ca");
  });
});

describe("minimum dwell", () => {
  /** Move the a|b boundary so that shot a lasts `len` seconds. */
  function shortenShotA(p: ReturnType<typeof goodPlan>, len: number): void {
    p.shots[0]!.end = len;
    p.shots[1]!.start = len;
    p.texts.find((t) => t.id === "ca")!.end = len;
    p.texts.find((t) => t.id === "cb")!.start = len;
  }

  it("errors on a shot below the fixed minimum when nothing more specific explains it", () => {
    const p = goodPlan();
    p.narration = [];
    p.motions = p.motions.filter((m) => m.shotId !== "a");
    shortenShotA(p, 0.8);
    p.texts = p.texts.filter((t) => t.id !== "ca");
    const r = checkPacing(p).find((x) => x.ruleId === "shot-dwell");
    expect(r?.severity).toBe("error");
    expect(r?.message).toMatch(/floor sets it/);
  });

  it("names audio as the binding part when narration starts on the cut and leaves too little room", () => {
    const p = goodPlan();
    p.motions = p.motions.filter((m) => m.shotId !== "a");
    p.narration[0] = { id: "na", shotId: "a", text: "x", start: 0, durationSeconds: 4.5, durationSource: "measured" };
    shortenShotA(p, 5.2);
    const r = checkPacing(p).find((x) => x.ruleId === "shot-dwell");
    expect(r?.severity).toBe("warning");
    expect(r?.message).toMatch(/audio sets it/);
    expect(r?.limit).toBeCloseTo(5.3, 6);
  });

  it("sums the reading time of every text that appears in one shot", () => {
    const p = goodPlan();
    p.narration = [];
    p.motions = p.motions.filter((m) => m.shotId !== "a");
    shortenShotA(p, 3.5);
    p.texts.push({ id: "l1", role: "label", text: "Crane vessel", start: 0, end: 3.5, firstAppearance: true });
    p.texts.push({ id: "k1", role: "callout", text: "Spreader bar", start: 0, end: 3.5 });
    const r = checkPacing(p).filter((x) => x.ruleId === "shot-dwell");
    expect(r).toHaveLength(1);
    expect(r[0]?.severity).toBe("error");
    expect(r[0]?.message).toMatch(/reading sets it/);
    expect(r[0]?.limit).toBeCloseTo(2.1 + 5 / 6 + 5 / 6, 3);
  });

  it("does not repeat a motion problem that the motion rules already report", () => {
    const p = goodPlan();
    p.motions[0]!.end = 6.9;
    const r = checkPacing(p);
    expect(r.some((x) => x.ruleId === "motion-cut-off")).toBe(true);
    expect(r.some((x) => x.ruleId === "shot-dwell")).toBe(false);
  });

  it("adds time for every extra subject the viewer must follow", () => {
    const p = goodPlan();
    p.narration = [];
    p.motions = [
      { id: "m1", shotId: "a", kind: "actor", subject: "jacket", start: 0.6, end: 4.5 },
      { id: "m2", shotId: "a", kind: "camera", subject: "camera", start: 0.6, end: 4.5 },
      { id: "m3", shotId: "a", kind: "actor", subject: "barge", start: 0.6, end: 4.5 },
      ...p.motions.slice(1),
    ];
    // motion needs 4.5 + 0.5 settle + 2 * 0.25 = 5.5 s; the shot is 5.2 s
    p.shots[0]!.end = 5.2;
    p.shots[1]!.start = 5.2;
    p.texts[0]!.end = 5.2;
    p.texts[1]!.start = 5.2;
    const r = checkPacing(p).filter((x) => x.ruleId === "shot-dwell" && x.shotId === "a");
    expect(r).toHaveLength(1);
    expect(r[0]?.severity).toBe("warning");
    expect(r[0]?.limit).toBeCloseTo(5.5, 6);
  });
});

describe("transitions do not eat dwell", () => {
  it("measures a shot between two dissolves on its clean window only", () => {
    const p = goodPlan();
    p.shots[1]!.transitionIn = { kind: "dissolve", duration: 1 };
    p.shots[2]!.transitionIn = { kind: "dissolve", duration: 1 };
    // shot b is 6 s on the timeline but 5 s clean (0.5 s lost each side)
    p.motions[1]!.end = 10.8; // clean end is 11.5 -> settle 0.7 s, fine
    expect(find(checkPacing(p), "motion-settle")).toBeUndefined();
    p.motions[1]!.end = 11.3; // 0.2 s before the clean end
    expect(find(checkPacing(p), "motion-settle")?.severity).toBe("error");
    p.motions[1]!.end = 11.8; // inside the outgoing dissolve
    expect(find(checkPacing(p), "motion-cut-off")?.severity).toBe("error");
  });

  it("shrinks the dwell budget by the transition time", () => {
    const p = goodPlan();
    p.narration = [{ id: "nb", shotId: "b", text: "x", start: 6.9, durationSeconds: 4.2, durationSource: "measured" }];
    expect(find(checkPacing(p), "narration-tail")).toBeUndefined();
    p.shots[2]!.transitionIn = { kind: "dissolve", duration: 1.2 };
    // clean end of shot b moves from 12 to 11.4: audio ends at 11.1 -> 0.3 s tail
    expect(find(checkPacing(p), "narration-tail")?.severity).toBe("warning");
  });

  it("warns when a motion starts while the shot is still fading in", () => {
    const p = goodPlan();
    p.shots[1]!.transitionIn = { kind: "dissolve", duration: 2 };
    p.motions[1]!.start = 6.2;
    expect(find(checkPacing(p), "motion-under-transition")?.severity).toBe("warning");
  });
});

describe("thresholds are configurable", () => {
  it("accepts overrides", () => {
    const p = goodPlan();
    p.motions[0]!.end = 5.65;
    expect(find(checkPacing(p, withThresholds({ settleSeconds: 0.25 })), "motion-settle")).toBeUndefined();
  });
});

describe("worked example from pacing-spec.md", () => {
  it("gives 5.375 s for a shot with a 9-word caption, a first-appearance label, 4 s of narration and two moving subjects", async () => {
    const { requiredDwell } = await import("../../src/core/pacing/dwell");
    const { cleanWindows } = await import("../../src/core/pacing/windows");
    const { DEFAULT_THRESHOLDS } = await import("../../src/core/pacing/thresholds");
    const p = goodPlan();
    p.texts = [
      { id: "c", role: "caption", text: "Lift the jacket clear of the barge for checks", start: 0, end: 6 }, // 45 chars, 9 words
      { id: "l", role: "label", text: "Crane vessel", start: 0, end: 6, firstAppearance: true },
    ];
    p.motions = [
      { id: "m1", shotId: "a", kind: "actor", subject: "jacket", start: 0.6, end: 3.5 },
      { id: "m2", shotId: "a", kind: "camera", subject: "camera", start: 0.6, end: 3.5 },
    ];
    const win = cleanWindows(p)[0]!;
    const d = requiredDwell(p, win, p.motions, p.narration, DEFAULT_THRESHOLDS, "target");
    expect(d.reading).toBeCloseTo(3.375 + 2.0, 6);
    expect(d.audio).toBeCloseTo(4.8, 6);
    expect(d.motion).toBeCloseTo(4.25, 6);
    expect(d.required).toBeCloseTo(5.375, 6);
    expect(d.binding).toBe("reading");
  });
});
