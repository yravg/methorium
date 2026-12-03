import type { PacingPlan, PlanText, RuleResult } from "./types";
import { DEFAULT_THRESHOLDS, type Thresholds } from "./thresholds";
import { charsPerSecond, countChars, countWords, readingSeconds } from "./text";
import { requiredDwell, settleFor, tailFor } from "./dwell";
import { cleanWindows, EPS, type CleanWindow } from "./windows";

const fmt = (n: number): string => n.toFixed(2);

/** Pure. No clock, no IO. The same plan and thresholds give the same results in the same order. */
export function checkPacing(plan: PacingPlan, cfg: Thresholds = DEFAULT_THRESHOLDS): RuleResult[] {
  const invalid = validatePlan(plan);
  if (invalid.length > 0) return invalid;

  const results: RuleResult[] = [];
  const windows = cleanWindows(plan);
  checkContiguity(plan, results);
  for (const win of windows) {
    checkShotMotions(plan, win, cfg, results);
    checkShotNarration(plan, win, cfg, results);
    checkShotDwell(plan, win, cfg, results);
  }
  checkTexts(plan, cfg, results);
  checkCaptionSequence(plan, cfg, results);
  checkCaptionNarrationSync(plan, cfg, results);
  return results;
}

function validatePlan(plan: PacingPlan): RuleResult[] {
  const problems: string[] = [];
  if (!(plan.fps > 0)) problems.push("fps must be above 0");
  if (plan.shots.length === 0) problems.push("plan has no shots");
  const ids = new Set<string>();
  for (const s of plan.shots) {
    if (ids.has(s.id)) problems.push(`duplicate shot id ${s.id}`);
    ids.add(s.id);
    if (!(s.end > s.start)) problems.push(`shot ${s.id} ends before it starts`);
    if (s.transitionIn && s.transitionIn.duration < 0) problems.push(`shot ${s.id} has a negative transition`);
  }
  plan.shots.forEach((s, i) => {
    if (i > 0 && s.start < (plan.shots[i - 1]?.start ?? 0)) problems.push("shots are not in time order");
  });
  for (const m of plan.motions) {
    if (!ids.has(m.shotId)) problems.push(`motion ${m.id} names unknown shot ${m.shotId}`);
    if (m.end < m.start) problems.push(`motion ${m.id} ends before it starts`);
  }
  for (const n of plan.narration) {
    if (!ids.has(n.shotId)) problems.push(`narration ${n.id} names unknown shot ${n.shotId}`);
    if (!(n.durationSeconds > 0)) problems.push(`narration ${n.id} has no duration`);
  }
  for (const t of plan.texts) {
    if (!(t.end > t.start)) problems.push(`text ${t.id} ends before it starts`);
  }
  return problems.map((message) => ({
    ruleId: "plan-invalid",
    severity: "error",
    subject: { kind: "plan", id: plan.id },
    message,
  }));
}

function checkContiguity(plan: PacingPlan, out: RuleResult[]): void {
  const tol = 0.5 / plan.fps;
  const first = plan.shots[0];
  const last = plan.shots[plan.shots.length - 1];
  if (first && Math.abs(first.start) > tol) {
    out.push({
      ruleId: "shots-not-contiguous",
      severity: "error",
      subject: { kind: "shot", id: first.id },
      shotId: first.id,
      at: first.start,
      message: `First shot starts at ${fmt(first.start)} s, not 0.`,
    });
  }
  for (let i = 1; i < plan.shots.length; i++) {
    const a = plan.shots[i - 1];
    const b = plan.shots[i];
    if (!a || !b) continue;
    if (Math.abs(a.end - b.start) > tol) {
      out.push({
        ruleId: "shots-not-contiguous",
        severity: "error",
        subject: { kind: "shot", id: b.id },
        shotId: b.id,
        at: b.start,
        message: `Shot ${a.id} ends at ${fmt(a.end)} s but ${b.id} starts at ${fmt(b.start)} s.`,
      });
    }
  }
  if (last && Math.abs(last.end - plan.duration) > tol) {
    out.push({
      ruleId: "shots-not-contiguous",
      severity: "error",
      subject: { kind: "shot", id: last.id },
      shotId: last.id,
      at: last.end,
      message: `Last shot ends at ${fmt(last.end)} s but the plan lasts ${fmt(plan.duration)} s.`,
    });
  }
}

function checkShotMotions(plan: PacingPlan, win: CleanWindow, cfg: Thresholds, out: RuleResult[]): void {
  const shotId = win.shot.id;
  const motions = plan.motions.filter((m) => m.shotId === shotId);
  const transition = win.shot.transitionIn?.duration ?? 0;

  for (const m of motions) {
    const subject = { kind: "motion" as const, id: m.id };
    if (m.start < win.shot.start - EPS || m.start >= win.shot.end - EPS) {
      out.push({
        ruleId: "motion-outside-shot",
        severity: "error",
        subject,
        shotId,
        at: m.start,
        message: `Motion ${m.id} starts at ${fmt(m.start)} s, outside shot ${shotId} (${fmt(win.shot.start)}-${fmt(win.shot.end)} s).`,
      });
      continue;
    }
    if (m.end > win.end + EPS) {
      const done = Math.max(0, Math.min(1, (win.end - m.start) / (m.end - m.start)));
      out.push({
        ruleId: "motion-cut-off",
        severity: "error",
        subject,
        shotId,
        at: win.end,
        measured: m.end - win.end,
        limit: 0,
        unit: "s",
        message: `Motion ${m.id} (${m.subject}) ends ${fmt(m.end - win.end)} s after the shot is left; the viewer sees ${Math.round(done * 100)}% of it.`,
        suggestion: `Finish the motion by ${fmt(win.end - settleFor(m, cfg, "target"))} s or extend the shot by ${fmt(m.end + settleFor(m, cfg, "target") - win.end)} s.`,
      });
    } else {
      const settle = win.end - m.end;
      const target = settleFor(m, cfg, "target");
      const floor = settleFor(m, cfg, "floor");
      if (settle < floor - EPS || settle < target - EPS) {
        out.push({
          ruleId: "motion-settle",
          severity: settle < floor - EPS ? "error" : "warning",
          subject,
          shotId,
          at: m.end,
          measured: settle,
          limit: settle < floor - EPS ? floor : target,
          unit: "s",
          message: `Motion ${m.id} (${m.subject}) is still for ${fmt(settle)} s before the cut; ${m.outcome ? "its end state is the point of the shot, so it needs" : "it needs"} ${fmt(target)} s.`,
          suggestion: `Extend the shot by ${fmt(target - settle)} s or end the motion earlier.`,
        });
      }
    }
    if (m.end - m.start < cfg.minMotionSeconds - EPS) {
      out.push({
        ruleId: "motion-too-short",
        severity: "warning",
        subject,
        shotId,
        at: m.start,
        measured: m.end - m.start,
        limit: cfg.minMotionSeconds,
        unit: "s",
        message: `Motion ${m.id} lasts ${fmt(m.end - m.start)} s and reads as a jump.`,
        suggestion: `Make it at least ${fmt(cfg.minMotionSeconds)} s.`,
      });
    }
    if (transition > 0 && m.start < win.start - EPS) {
      out.push({
        ruleId: "motion-under-transition",
        severity: "warning",
        subject,
        shotId,
        at: m.start,
        message: `Motion ${m.id} starts while shot ${shotId} is still fading in (clean from ${fmt(win.start)} s).`,
        suggestion: `Start it at ${fmt(win.start + cfg.preRollSeconds)} s or later.`,
      });
    }
  }

  const inShot = motions.filter((m) => m.start >= win.shot.start - EPS && m.start < win.shot.end - EPS);
  if (inShot.length > 0) {
    const first = inShot.reduce((a, b) => (b.start < a.start ? b : a));
    const preRoll = first.start - win.start;
    if (preRoll < cfg.preRollSeconds - EPS) {
      out.push({
        ruleId: "motion-pre-roll",
        severity: "warning",
        subject: { kind: "motion", id: first.id },
        shotId,
        at: first.start,
        measured: preRoll,
        limit: cfg.preRollSeconds,
        unit: "s",
        message: `Shot ${shotId} starts moving ${fmt(Math.max(0, preRoll))} s after the cut; the viewer needs ${fmt(cfg.preRollSeconds)} s to see the start state.`,
        suggestion: `Delay the first motion by ${fmt(cfg.preRollSeconds - preRoll)} s.`,
      });
    }
  }
}

function checkShotNarration(plan: PacingPlan, win: CleanWindow, cfg: Thresholds, out: RuleResult[]): void {
  const shotId = win.shot.id;
  for (const n of plan.narration.filter((x) => x.shotId === shotId)) {
    const subject = { kind: "narration" as const, id: n.id };
    const end = n.start + n.durationSeconds;
    if (n.durationSource === "estimated") {
      out.push({
        ruleId: "narration-duration-estimated",
        severity: "info",
        subject,
        shotId,
        message: `Narration ${n.id} length (${fmt(n.durationSeconds)} s) is an estimate from the word count. Render-time verification needs the measured audio.`,
      });
    }
    if (n.start < win.start - EPS || end > win.end + EPS) {
      const audible = Math.max(0, Math.min(1, (win.end - n.start) / n.durationSeconds));
      const late = end > win.end + EPS;
      out.push({
        ruleId: "narration-outside-shot",
        severity: "error",
        subject,
        shotId,
        at: late ? win.end : n.start,
        measured: late ? end - win.end : win.start - n.start,
        limit: 0,
        unit: "s",
        message: late
          ? `Narration ${n.id} runs ${fmt(end - win.end)} s past the end of shot ${shotId}; only ${Math.round(audible * 100)}% is heard before the cut.`
          : `Narration ${n.id} starts ${fmt(win.start - n.start)} s before shot ${shotId} is fully on screen.`,
        suggestion: late
          ? `Extend the shot by ${fmt(end + tailFor(cfg, "target") - win.end)} s, shorten the text, or move the start earlier.`
          : `Start the narration at ${fmt(win.start + cfg.narrationLeadInSeconds)} s or later.`,
      });
      continue;
    }
    const tail = win.end - end;
    const tailFloor = tailFor(cfg, "floor");
    if (tail < tailFloor - EPS || tail < cfg.tailWarnSeconds - EPS) {
      out.push({
        ruleId: "narration-tail",
        severity: tail < tailFloor - EPS ? "error" : "warning",
        subject,
        shotId,
        at: end,
        measured: tail,
        limit: tail < tailFloor - EPS ? tailFloor : cfg.tailWarnSeconds,
        unit: "s",
        message: `Narration ${n.id} ends ${fmt(tail)} s before the cut; it needs ${fmt(cfg.tailWarnSeconds)} s of silence after the last word.`,
        suggestion: `Extend the shot by ${fmt(cfg.tailWarnSeconds - tail)} s.`,
      });
    }
    const leadIn = n.start - win.start;
    if (leadIn < cfg.narrationLeadInSeconds - EPS) {
      out.push({
        ruleId: "narration-lead-in",
        severity: "warning",
        subject,
        shotId,
        at: n.start,
        measured: leadIn,
        limit: cfg.narrationLeadInSeconds,
        unit: "s",
        message: `Narration ${n.id} starts ${fmt(leadIn)} s after the cut; ${fmt(cfg.narrationLeadInSeconds)} s lets the viewer settle on the new shot first.`,
        suggestion: `Start it at ${fmt(win.start + cfg.narrationLeadInSeconds)} s.`,
      });
    }
  }
}

function checkShotDwell(plan: PacingPlan, win: CleanWindow, cfg: Thresholds, out: RuleResult[]): void {
  const motions = plan.motions.filter((m) => m.shotId === win.shot.id);
  const narration = plan.narration.filter((n) => n.shotId === win.shot.id);
  const floor = requiredDwell(plan, win, motions, narration, cfg, "floor");
  const target = requiredDwell(plan, win, motions, narration, cfg, "target");
  const clean = win.end - win.start;
  const families: Record<string, RuleResult["ruleId"][]> = {
    motion: ["motion-settle", "motion-cut-off"],
    audio: ["narration-tail", "narration-outside-shot"],
    reading: ["text-reading-time"],
    floor: [],
  };
  const covered = (binding: string, severity: RuleResult["severity"]): boolean =>
    out.some(
      (r) =>
        (families[binding] ?? []).includes(r.ruleId) &&
        (r.shotId === win.shot.id || (r.at !== undefined && r.at >= win.shot.start && r.at < win.shot.end)) &&
        (severity === "warning" || r.severity === "error"),
    );
  const transitions = win.shot.start === win.start && win.shot.end === win.end ? "" : ` (${fmt(win.shot.end - win.shot.start)} s on the timeline minus transitions)`;
  const describe = (d: typeof floor): string =>
    `${d.binding} sets it: floor ${fmt(d.floor)}, reading ${fmt(d.reading)}, audio ${fmt(d.audio)}, motion ${fmt(d.motion)}`;
  if (clean < floor.required - EPS) {
    if (covered(floor.binding, "error")) return;
    out.push({
      ruleId: "shot-dwell",
      severity: "error",
      subject: { kind: "shot", id: win.shot.id },
      shotId: win.shot.id,
      at: win.start,
      measured: clean,
      limit: floor.required,
      unit: "s",
      message: `Shot ${win.shot.id} is on screen alone for ${fmt(clean)} s${transitions}; the minimum is ${fmt(floor.required)} s (${describe(floor)}).`,
      suggestion: `Extend the shot by ${fmt(floor.required - clean)} s (comfortable: ${fmt(target.required - clean)} s), or cut text, narration or motion.`,
    });
  } else if (clean < target.required - EPS) {
    if (covered(target.binding, "warning")) return;
    out.push({
      ruleId: "shot-dwell",
      severity: "warning",
      subject: { kind: "shot", id: win.shot.id },
      shotId: win.shot.id,
      at: win.start,
      measured: clean,
      limit: target.required,
      unit: "s",
      message: `Shot ${win.shot.id} is on screen alone for ${fmt(clean)} s${transitions}; the comfortable length is ${fmt(target.required)} s (${describe(target)}).`,
      suggestion: `Extend the shot by ${fmt(target.required - clean)} s.`,
    });
  }
}

function checkTexts(plan: PacingPlan, cfg: Thresholds, out: RuleResult[]): void {
  for (const t of plan.texts) {
    if (t.role === "hud") continue;
    const subject = { kind: "text" as const, id: t.id };
    const visible = t.end - t.start;
    const floor = readingSeconds(t, cfg, "floor");
    const target = readingSeconds(t, cfg, "target");
    if (visible < floor - EPS || visible < target - EPS) {
      const hard = visible < floor - EPS;
      const cps = charsPerSecond(t);
      const maxChars = Math.floor(visible * cfg.cpsWarn);
      out.push({
        ruleId: "text-reading-time",
        severity: hard ? "error" : "warning",
        subject,
        at: t.start,
        measured: visible,
        limit: hard ? floor : target,
        unit: "s",
        message: `${t.role} ${t.id} is visible for ${fmt(visible)} s (${cps.toFixed(1)} characters per second, ${countWords(t.text)} words); it needs ${fmt(hard ? floor : target)} s.`,
        suggestion: `Show it for ${fmt(target)} s, or shorten it to about ${maxChars} characters.`,
      });
    }
    if (visible > cfg.maxTextSeconds + EPS) {
      out.push({
        ruleId: "text-too-long",
        severity: "warning",
        subject,
        at: t.start,
        measured: visible,
        limit: cfg.maxTextSeconds,
        unit: "s",
        message: `${t.role} ${t.id} stays up for ${fmt(visible)} s; viewers re-read text left on screen past ${cfg.maxTextSeconds} s.`,
        suggestion: "Split it into two captions or remove it earlier.",
      });
    }
    if (t.role === "caption") checkCaptionShape(t, cfg, out);
  }
}

function checkCaptionShape(t: PlanText, cfg: Thresholds, out: RuleResult[]): void {
  const lines = t.text.split(/\r?\n/);
  const tooManyLines = lines.length > cfg.maxLines;
  const longLine = lines.some((l) => Array.from(l).length > cfg.maxCharsPerLine);
  const unbrokenTooLong = lines.length === 1 && countChars(t.text) > cfg.maxCharsPerLine * cfg.maxLines;
  if (tooManyLines || (lines.length > 1 && longLine) || unbrokenTooLong) {
    out.push({
      ruleId: "text-too-many-characters",
      severity: "warning",
      subject: { kind: "text", id: t.id },
      at: t.start,
      measured: countChars(t.text),
      limit: cfg.maxCharsPerLine * cfg.maxLines,
      unit: "chars",
      message: `Caption ${t.id} does not fit ${cfg.maxLines} lines of ${cfg.maxCharsPerLine} characters.`,
      suggestion: "Shorten it or split it across two shots.",
    });
  }
}

function checkCaptionSequence(plan: PacingPlan, cfg: Thresholds, out: RuleResult[]): void {
  const captions = plan.texts.filter((t) => t.role === "caption").sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const cuts = plan.shots.slice(1).map((s) => s.start);
  const frame = 1 / plan.fps;
  for (let i = 0; i < captions.length; i++) {
    const c = captions[i];
    if (!c) continue;
    const cut = cuts.find((b) => b > c.start + EPS && b < c.end - EPS);
    if (cut !== undefined) {
      out.push({
        ruleId: "caption-straddles-cut",
        severity: "warning",
        subject: { kind: "text", id: c.id },
        at: cut,
        message: `Caption ${c.id} stays up across the cut at ${fmt(cut)} s.`,
        suggestion: "End it at the cut and start a new caption in the next shot, or merge the two shots.",
      });
    }
    const next = captions[i + 1];
    if (!next) continue;
    const gap = next.start - c.end;
    if (gap < -EPS) {
      out.push({
        ruleId: "caption-overlap",
        severity: "error",
        subject: { kind: "text", id: next.id },
        at: next.start,
        measured: -gap,
        limit: 0,
        unit: "s",
        message: `Captions ${c.id} and ${next.id} are on screen together for ${fmt(-gap)} s.`,
        suggestion: `End ${c.id} at ${fmt(next.start)} s or start ${next.id} at ${fmt(c.end)} s.`,
      });
    } else if (gap > EPS && gap < cfg.pauseGapSeconds - EPS && Math.abs(gap - cfg.minGapFrames * frame) > 0.5 * frame) {
      out.push({
        ruleId: "caption-gap-flicker",
        severity: "warning",
        subject: { kind: "text", id: next.id },
        at: c.end,
        measured: gap,
        limit: cfg.pauseGapSeconds,
        unit: "s",
        message: `Captions ${c.id} and ${next.id} have a ${fmt(gap)} s gap, which reads as a flicker. Use ${cfg.minGapFrames} frames or at least ${fmt(cfg.pauseGapSeconds)} s.`,
        suggestion: `Close the gap by ending ${c.id} at ${fmt(next.start - cfg.minGapFrames * frame)} s.`,
      });
    }
  }
}

function checkCaptionNarrationSync(plan: PacingPlan, cfg: Thresholds, out: RuleResult[]): void {
  for (const c of plan.texts) {
    if (c.role !== "caption" || !c.mirrorsNarration) continue;
    for (const n of plan.narration) {
      const nEnd = n.start + n.durationSeconds;
      if (c.end <= n.start || c.start >= nEnd) continue;
      const early = n.start - c.start;
      const late = c.end - nEnd;
      if (early > cfg.narrationSyncSeconds + EPS || late > cfg.narrationSyncSeconds + EPS) {
        out.push({
          ruleId: "caption-narration-sync",
          severity: "warning",
          subject: { kind: "text", id: c.id },
          at: c.start,
          measured: Math.max(early, late),
          limit: cfg.narrationSyncSeconds,
          unit: "s",
          message: `Caption ${c.id} is ${early > cfg.narrationSyncSeconds ? `${fmt(early)} s ahead of` : `${fmt(late)} s behind`} the narration it repeats.`,
          suggestion: `Keep the caption within ${cfg.narrationSyncSeconds} s of the spoken words.`,
        });
      }
    }
  }
}
