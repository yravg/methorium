# Handoff: voice-over link to yravgVoiceOver

## Continue prompt

```
Repo: github.com/yravg/methorium, local ~/Developer/github/yravg/Methorium, branch main (pushed).
Sibling: github.com/yravg/yravgVoiceOver (private), local ~/Developer/github/yravg/yravgVoiceOver, branch main (pushed, standard 1.1.0).
Read first: AGENTS.md, docs/adr/0009-voice-over-from-yravgvoiceover.md, this file.
State: the voice-over link is built and verified with the real Kokoro voice. Current work moved to docs/handoff/rust-blender.md
(camera and shot system, then render verification with ffmpeg; see ADR 0005 and the plan pack).
To render the voice again (audio is not committed, public/vo/ is gitignored):
  cd ../yravgVoiceOver && uv venv -p 3.12 .venv && uv pip install -p .venv/bin/python -e ".[dev]" imageio-ffmpeg
  ln -sf "$(.venv/bin/python -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())')" .venv/bin/ffmpeg
  PATH="$PWD/.venv/bin:$PATH" yravg-vo fetch            # Kokoro-82M, ~350 MB, sha256-pinned
  cd ../Methorium && PATH="$PWD/../yravgVoiceOver/.venv/bin:$PATH" npm run voiceover -- render samples/jacket-lift.seq.json
Checks that must pass: npm test (151/151), npm run build, npm run e2e:voiceover after a build with clips
(0 errors, s3Ended true, s4Played true, seeksWhilePlaying 0), and in yravgVoiceOver: .venv/bin/python -m pytest (7/7).
```

## Status

| Item | State | Evidence |
|---|---|---|
| Core link: `parseVoiceOver`, `voiceOverSegments`, `matchVoiceOver` (`src/core/voiceover.ts`) | done | `tests/voiceover.test.ts`, 12 tests; commit 3cc0d8a |
| Step `narration` field (defaults to title); sample has 2 narration lines (s3, s8) | done | `src/core/schema.ts`, `samples/jacket-lift.seq.json` |
| Shot planner grows a shot to `0.3 s + speech + 0.7 s` (yravgVoiceOver rule 3.4); motions never shortened | done | voiceover test "a long clip lengthens its shot" |
| Measured narration in the pacing plan (`durationSource: "measured"`) | done | gate `pass` with the real clips |
| Stale / empty / missing / unknown clip findings | done | voiceover tests |
| Viewer playback `src/viewer/narration.ts` (one media element, seek only on entry/jump, clip never stopped early, unlock on first click) | done | e2e below |
| `npm run voiceover -- segments|render` (`scripts/voiceover.mjs`, `-m` / `YRAVG_VO_MODELS` for the model folder) | done | real render below |
| `npm run e2e:voiceover` (`scripts/e2e-voiceover.mjs`) | done | report below |
| yravgVoiceOver lexicon `offshore-installation`, standard 1.1.0, "Used by Methorium" | done, pushed | yravgVoiceOver 6a066f5, pytest 7/7 |
| Real Kokoro render of the sample | done | 10 clips in 6.4 s on CPU, profile `training`, voice `am_michael` |
| Push both repos | done | methorium aac39b6 (merge with the GitHub initial commit, local README/LICENSE kept), yravgVoiceOver 6a066f5 |

### E2E evidence (5 Dec 2026, real Kokoro clips)

Real Chrome via playwright-core against `vite preview`, 1600 x 900, clips served from `dist/vo/`:

- Spoken text (`yravg-vo preview`): "hold 5 m clear" -> "five metres", "Slew 90°" -> "90 degrees", "3 m above seabed" -> "3 metres".
- Clip lengths (s): s1 3.34, s2 2.51, s3 9.44, s4 2.34, s5 3.11, s6 1.91, s7 2.47, s8 5.84, s9 1.38, s10 1.38.
- No voice-over: film 74.0 s, note "No voice-over rendered", 0 errors.
- With voice-over: film 80.68 s, note "Voice-over training · am_michael · standard 1.1.0", gate `pass`, 0 page/console errors, `scrollWidth` 1600 = `innerWidth`.
- Play, click step 3: s3 played 0 -> 9.445 s and fired `ended` (whole clip heard), s4 started 0.62 s later; 0 seeks while a clip played.
- First Play pressed mid-clip: entry seek applied after metadata load; clip still playing 1.5 s later at 2.38 s.
- Bugs found and fixed on the way (stand-in clips first): the player paused a clip when the film clock left its window (cut the last 0.09 s); the unlock pause raced the first clip; a seek before metadata load was dropped.

## Open decisions

1. **Commit email.** Methorium commits use the placeholder `enrico.marlon@users.noreply.github.com`, which GitHub does not link to an account. Give the real noreply address (`<id>+<user>@users.noreply.github.com`) to fix it from the next commit on.
2. **Accept ADR 0009** (proposed).
3. **Stale clip in the gate.** A stale clip is a compile error, but the viewer badge shows only pacing results. Recommend the export path checks both (ADR 0005 already requires every export path to call the gate).
4. **Hosted demo audio.** `public/vo/` is gitignored, so a hosted build has no voice unless the render runs in its build step or the clips are committed (about 190 kB for the sample). Recommend rendering in the build step when a hosted demo exists.

## Known limits

- Sound effects (Web Audio), speed control (`playbackRate`), per-word caption timing and render verification of the mixed audio are not built.
- yravgVoiceOver is private with no licence file; Methorium (public, Apache-2.0) must not copy its code. The link is the `manifest.json` file contract only.
- No Indonesian voice yet (on the yravgVoiceOver roadmap).

## Known failures

- 5 Dec 2026: 1 of 3 `npm run e2e:voiceover` runs reported `s3Ended false` right after a "port 4181 in use" failure; a probe in the same session showed s3 playing 0 -> 9.44 s and ending, and the next two runs passed. Treat a single `s3Ended false` as flaky; re-run once before debugging the player.

## Not checked

- Listening by a person (pronunciation was checked as text, not by ear) and iOS Safari playback.
- `git status` shows `.gitignore` (one line) and `.ignore` changed by the graft code indexer, not by this work; left uncommitted.
