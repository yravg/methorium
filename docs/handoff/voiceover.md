# Handoff: voice-over link to yravgVoiceOver

## Continue prompt

```
Repo: Methorium, local path ~/Developer/github/yravg/Methorium, branch main (remote origin = github.com/yravg/methorium, NOT pushed yet, see "Open decisions").
Sibling repo: ~/Developer/github/yravg/yravgVoiceOver (private, branch main, one local commit ahead of origin: lexicon offshore-installation, standard 1.1.0).
Read first: AGENTS.md, docs/adr/0009-voice-over-from-yravgvoiceover.md, this file.
Next step: render the real Kokoro voice for the sample and check it in the viewer:
  1. Python 3.10+ and ffmpeg on PATH (e.g. `uv venv -p 3.12 .venv-vo && . .venv-vo/bin/activate && pip install -e ../yravgVoiceOver`, `brew install ffmpeg`).
  2. `yravg-vo fetch` (Kokoro-82M, ~350 MB from GitHub releases, sha256-pinned).
  3. `npm run voiceover -- render samples/jacket-lift.seq.json` -> public/vo/sample-jacket-lift/.
  4. `npm run dev`, press Play, listen; check the pacing badge stays "pass" and no clip is cut.
Checks that must pass: `npm test` (151/151), `npm run build`, `npm run e2e:voiceover` (0 errors, s3Ended true, seeksWhilePlaying 0), and in yravgVoiceOver `pytest` (7/7).
```

## Status

| Item | State | Evidence |
|---|---|---|
| Core link: `parseVoiceOver`, `voiceOverSegments`, `matchVoiceOver` (`src/core/voiceover.ts`) | done | `tests/voiceover.test.ts`, 12 tests |
| Step `narration` field (defaults to title); sample has 2 narration lines (s3, s8) | done | `src/core/schema.ts`, `samples/jacket-lift.seq.json` |
| Shot planner grows a shot to `0.3 s + speech + 0.7 s` (yravgVoiceOver rule 3.4); motions never shortened | done | voiceover test "a long clip lengthens its shot" |
| Measured narration in the pacing plan (`durationSource: "measured"`) | done | `buildPacingPlan`, gate `pass` with clips linked |
| Stale / empty / missing / unknown clip findings | done | voiceover tests |
| Viewer playback `src/viewer/narration.ts` (one media element, seek only on entry/jump, clip never stopped early, unlock on first click) | done | e2e below |
| `npm run voiceover -- segments|render` (`scripts/voiceover.mjs`) | done; `render` not run here (no Python 3.10 / ffmpeg / model on this Mac) | script output equals core in tests |
| yravgVoiceOver lexicon `offshore-installation`, standard 1.1.0, "Used by Methorium" | done, local commit | `pytest` 7/7 |
| Real Kokoro render of the sample | open | needs the steps in the continue prompt |
| Push both repos | open | waiting for Enrico |

### E2E evidence (5 Dec 2026)

Real Chrome via playwright-core against `vite preview`, 1600 × 900, stand-in clips made with macOS `say` in the manifest shape (Kokoro was not available), files served from `dist/vo/`:

- No voice-over: film 74.0 s, note "No voice-over rendered", 0 errors.
- With voice-over: film 77.83 s (s3's 7.24 s line lengthened its shot), gate `pass`, 0 page/console errors, `scrollWidth` 1600 = `innerWidth`.
- Play, click step 3: s3 played 0 → 7.237 s and fired `ended` (not cut), s4 started 0.93 s later; 0 seeks while a clip played.
- First Play pressed mid-clip: seek to 0.62 s applied after metadata load, clip still playing 1.5 s later at 2.07 s.
- Bugs found and fixed on the way: player paused a clip when the film clock left its window (cut the last 0.09 s); unlock pause raced the first clip; a seek before metadata load was dropped.

Re-run: `npm run build`, put clips in `dist/vo/sample-jacket-lift/` (copy `public/vo/sample-jacket-lift/` after a render), then `npm run e2e:voiceover` (set `CHROME_PATH` if Chrome is elsewhere). Stand-in clips: `say -o <id>.wav --data-format=LEI16@22050 "<text>"` per segment, copied as `<id>.mp3`, with a manifest whose `profile.encoding.lead_in` is 0.

## Open decisions

1. **Push Methorium.** `origin` has only an "Initial commit" (LICENSE + README) that is not in this history. Recommendation: `git pull --rebase` is not possible across unrelated histories, so either `git merge origin/main --allow-unrelated-histories` (keeps both) or force-push this history (drops the GitHub README stub). Recommend the merge. The earlier commit-email question (placeholder `enrico.marlon@users.noreply.github.com`) is still open.
2. **Push yravgVoiceOver 1.1.0.** Private repo, one commit. Recommend push.
3. **Accept ADR 0009** (proposed).
4. **Stale clip in the gate.** A stale clip is a compile error, but the viewer badge shows only pacing results. Recommend the export path checks both (ADR 0005 already requires every export path to call the gate).

## Known limits

- Sound effects (Web Audio), speed control (`playbackRate`), per-word caption timing and render verification of the mixed audio are not built.
- yravgVoiceOver is private with no licence file; Methorium (public, Apache-2.0) must not copy its code. The link is the `manifest.json` file contract only.
- No Indonesian voice yet (on the yravgVoiceOver roadmap).

## Not checked

- Real Kokoro audio, its pronunciation of the sample lines, and iOS Safari playback.
