import { z } from "zod";
import type { Procedure, Step } from "./schema";
import type { Finding } from "./timeline";
import type { Seconds } from "./units";

/**
 * Link to the yravg voice-over standard (github.com/yravg/yravgVoiceOver, STANDARD.md).
 * Methorium does not synthesise speech. It writes the segments file that `yravg-vo render`
 * reads, and reads back the manifest.json that the render writes. The manifest is a file
 * contract, so any voice engine that writes the same shape can stand in. See ADR 0009.
 */
export const VOICE_OVER_STANDARD_MAJOR = 1;

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, "standard must be MAJOR.MINOR.PATCH");

export const VoiceOverManifest = z
  .object({
    standard: semver,
    profile: z
      .object({
        name: z.string().optional(),
        voice: z.object({ id: z.string(), lang: z.string() }).passthrough().optional(),
        /** Silence the renderer puts before the first word of every clip. */
        encoding: z.object({ lead_in: z.number().nonnegative().default(0) }).passthrough(),
      })
      .passthrough(),
    items: z
      .array(
        z
          .object({
            id: z.string().min(1),
            /** The text as written (what Methorium sent). */
            text: z.string(),
            /** The text as spoken after the lexicons. */
            spoken: z.string(),
            /** Clip length in seconds, lead-in included. */
            duration: z.number().positive(),
          })
          .passthrough(),
      )
      .min(1),
  })
  .passthrough();

export type VoiceOverManifest = z.output<typeof VoiceOverManifest>;

/** One rendered narration clip, ready for timing. */
export interface VoiceOverClip {
  id: string;
  text: string;
  spoken: string;
  /** Whole clip, lead-in included. */
  clipSeconds: Seconds;
  /** Silence at the start of the clip. */
  leadIn: Seconds;
  /** From the first word to the end of the clip. */
  speechSeconds: Seconds;
}

/** The line spoken over a Step: its `narration` if given, else its title. */
export function narrationText(step: Step): string {
  return step.narration ?? step.title;
}

/** The input for `yravg-vo render`: one `{id, text}` per Step, clip id = Step id. */
export function voiceOverSegments(p: Procedure): { id: string; text: string }[] {
  return p.steps.map((s) => ({ id: s.id, text: narrationText(s) }));
}

export type VoiceOverParse =
  | { ok: true; manifest: VoiceOverManifest }
  | { ok: false; issues: { path: string; message: string }[] };

/** Validate unknown JSON as a voice-over manifest of a supported standard. Never throws. */
export function parseVoiceOver(input: unknown): VoiceOverParse {
  const r = VoiceOverManifest.safeParse(input);
  if (!r.success) {
    return { ok: false, issues: r.error.issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message })) };
  }
  const major = Number(r.data.standard.split(".")[0]);
  if (major !== VOICE_OVER_STANDARD_MAJOR) {
    return {
      ok: false,
      issues: [
        {
          path: "standard",
          message: `voice-over standard ${r.data.standard} is not ${VOICE_OVER_STANDARD_MAJOR}.x; re-render with a supported yravg-vo or update ADR 0009`,
        },
      ],
    };
  }
  return { ok: true, manifest: r.data };
}

export interface VoiceOverMatch {
  /** Clips by Step id. Only clips whose text matches the Step's current line. */
  clips: Map<string, VoiceOverClip>;
  findings: Finding[];
}

/**
 * Pair manifest clips with Steps. A clip whose text no longer matches its Step is stale:
 * it would say the wrong words, so it is dropped and reported as an error.
 */
export function matchVoiceOver(p: Procedure, m: VoiceOverManifest): VoiceOverMatch {
  const leadIn = m.profile.encoding.lead_in;
  const byId = new Map(m.items.map((it) => [it.id, it]));
  const clips = new Map<string, VoiceOverClip>();
  const findings: Finding[] = [];
  for (const step of p.steps) {
    const it = byId.get(step.id);
    if (!it) {
      findings.push({
        severity: "warning",
        code: "voiceover-missing",
        stepId: step.id,
        message: `No voice-over clip for step ${step.id}; it plays silent. Re-render the segments file.`,
      });
      continue;
    }
    const expected = narrationText(step);
    if (it.text !== expected) {
      findings.push({
        severity: "error",
        code: "voiceover-stale",
        stepId: step.id,
        message: `Voice-over clip ${step.id} says "${it.text}" but the step now reads "${expected}". Re-render it.`,
      });
      continue;
    }
    if (!(it.duration > leadIn)) {
      findings.push({
        severity: "error",
        code: "voiceover-empty",
        stepId: step.id,
        message: `Voice-over clip ${step.id} is ${it.duration} s, no longer than its ${leadIn} s lead-in.`,
      });
      continue;
    }
    clips.set(step.id, {
      id: it.id,
      text: it.text,
      spoken: it.spoken,
      clipSeconds: it.duration,
      leadIn,
      speechSeconds: it.duration - leadIn,
    });
  }
  const stepIds = new Set(p.steps.map((s) => s.id));
  for (const it of m.items) {
    if (!stepIds.has(it.id)) {
      findings.push({
        severity: "warning",
        code: "voiceover-unknown-clip",
        message: `Voice-over clip ${it.id} matches no step; it is ignored.`,
      });
    }
  }
  return { clips, findings };
}
