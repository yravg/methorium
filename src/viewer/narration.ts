import { parseVoiceOver, type TimedNarration, type VoiceOverManifest } from "../core";

/**
 * Fetch `vo/<procedure id>/manifest.json` (written by `npm run voiceover -- render`).
 * A missing or invalid manifest means a silent film, never a crash.
 */
export async function loadVoiceOver(procedureId: string): Promise<{ manifest?: VoiceOverManifest; base: string; note: string }> {
  const base = `./vo/${procedureId}/`;
  // The private distribution deliberately ships without narration assets.
  if (import.meta.env.MODE === "private") return { base, note: "No voice-over rendered" };
  try {
    const res = await fetch(`${base}manifest.json`, { cache: "no-cache" });
    if (!res.ok) return { base, note: "No voice-over rendered" };
    const r = parseVoiceOver(await res.json());
    if (!r.ok) return { base, note: `Voice-over refused: ${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}` };
    const v = r.manifest.profile.voice;
    return { manifest: r.manifest, base, note: `Voice-over ${r.manifest.profile.name ?? "profile"} · ${v?.id ?? "voice"} · standard ${r.manifest.standard}` };
  } catch {
    return { base, note: "No voice-over rendered" };
  }
}

/** Below this, an entry offset is treated as the clip start and no seek is made. */
const ENTRY_SEEK_MIN = 0.25;

/**
 * One media element for all narration, following yravgVoiceOver STANDARD.md section 3
 * (re-implemented from the rules, no code copied):
 *  1. never re-seek a clip while it plays; seek only on entry into a clip or on a jump;
 *  2. sound effects, when added, go through Web Audio, never a second media element;
 *  3. unlock audio in the first user gesture;
 *  4. scene length = max(animation, narration + 0.7 s) is enforced by the compiler, not here;
 *  5. a speed control, when added, sets playbackRate.
 */
export function createNarrationPlayer(items: TimedNarration[], base: string) {
  const audio = new Audio();
  audio.preload = "auto";
  let current: TimedNarration | undefined;
  let unlocked = false;

  const at = (t: number) => items.find((n) => t >= n.clipStart && t < n.clipStart + n.clipSeconds);

  function start(n: TimedNarration, t: number, force: boolean): void {
    if (current !== n) {
      audio.src = `${base}${n.clip}`;
      current = n;
    }
    audio.muted = false; // a pending unlock() sees this and leaves the clip playing
    const offset = t - n.clipStart;
    if (force || offset > ENTRY_SEEK_MIN) seekWhenReady(n, offset);
    void audio.play().catch(() => undefined);
  }

  /** A seek made before the clip's metadata loads is dropped by browsers; apply it on load, plus the time spent waiting. */
  function seekWhenReady(n: TimedNarration, offset: number): void {
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      audio.currentTime = offset;
      return;
    }
    const asked = performance.now();
    audio.addEventListener(
      "loadedmetadata",
      () => {
        if (current !== n) return;
        const waited = audio.paused ? 0 : (performance.now() - asked) / 1000;
        audio.currentTime = Math.min(offset + waited, n.clipSeconds);
      },
      { once: true },
    );
  }

  return {
    /** Call from the first click or key press. */
    unlock(): void {
      if (unlocked || items.length === 0) return;
      unlocked = true;
      audio.src = `${base}${items[0]!.clip}`;
      audio.muted = true;
      void audio
        .play()
        .catch(() => undefined)
        .finally(() => {
          if (!audio.muted) return; // a real clip started meanwhile
          audio.pause();
          audio.muted = false;
          current = undefined;
        });
    },
    /**
     * Every frame while the film plays. Starts a clip when its window is entered; never seeks a
     * playing clip and never stops one early. The media clock starts a few frames after the film
     * clock, so a clip still sounding after its window closes is left to finish: the shot's
     * 0.7 s voice-over tail is there for exactly this.
     */
    tick(t: number): void {
      const n = at(t);
      if (n && n !== current) start(n, t, false);
    },
    /** Scrub, step click or resume: the one place a playing position is set. */
    jump(t: number, playing: boolean): void {
      audio.pause();
      const n = at(t);
      current = undefined;
      if (playing && n) start(n, t, true);
    },
    pause(): void {
      audio.pause();
    },
  };
}
