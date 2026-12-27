# PaliCAD product study · R00

## Continue prompt

> In github.com/yravg/methorium on codex/palicad-study, read AGENTS.md, this file, docs/product/palicad.md and ADR 0011. This branch contains a proposal only. If implementation is requested, start RV-01 with the real keyboard selection test on the fictional linked jacket. Compare 3f6b713 with the WS2 parts adapter at 2fdf6e6 before deciding what to reuse. Preserve unrelated branches and the untracked .ignore. Require npm test, npm run build and npm run test:lab. Check stale, missing and duplicate IDs before persisting anything. Do not merge WS2 wholesale or add a kernel dependency for this work.

| Area | State | Evidence |
| --- | --- | --- |
| Requirements and references | Done | e442fdb · [23 linked observations and five stories](../product/palicad.md). Public kernel ca87788ea1f7819b4d526cfc87da515084994f5f. |
| Baseline | Done for sample | 3f6b713 · 289 tests, production build with chunk warning, browser lab at 1440/768/390. CAD selection lost on switching to Simulation. |
| Branch comparison | Part open | 2fdf6e6 isolated archive · production build and 87 WS tests passed. Same selection persisted until apply. No merge, full integration audit or release. |
| Visual evidence | Done locally | 991 sampled frames, 10 contact sheets, 23 timed stills, 24 page captures and 14 interaction states. Board uses all timed stills and page captures plus six interaction states. Zoom and filters checked at 360/768/1440. |
| Implementation | Open | RV-01 to RV-05 are proposals. No native PaliCAD, Dart/Wasm runtime, user study, new Rust or film checks. |

## Reproduce

Use Node 24+ and the lockfile. Run the checks above. Open `npm run dev` at `/?mode=cad`. Focus the model and press `]`. Verify leg-1 in the status line, then switch to Simulation. Count `.ml-pin` before and after. Use the PRD table for the Leg wall and Undo checks. For WS2, use a separate checkout at 2fdf6e6, build, then run `WS_PARTS_BROWSER=1 npm test -- tests/ws*.test.ts`. In Agent preview `leg wall 65 mm`, confirm once, close the panel with Close and open Review.

The offline board and inventory live under `~/Documents/Methorium/PaliCAD-R00/`. Open `Methorium-PaliCAD-R00.html` directly. Extract `PaliCAD-Methorium_Captures_R00.zip` into an empty directory for the JPEGs, sheets and SHA256 list. Private working files are in `.reanimate/palicad/` on the study Mac. The isolated WS2 archive is under `~/.local/share/methorium/engineering/palicad/R00/ws2/`. The linked Markdown is the portable source. Without the local board, use the 23 timestamp links and the browser steps above. Do not commit the video, captions, reference captures or third-party code.

## Decision

Recommend review metadata outside the Procedure. Confirm the host integration plan before RV-02. A session revision alone cannot establish that two files share inputs. Keep the old review readable and its run unavailable on mismatch. Application verification and engineering approval remain separate.

CaptureAll derives from Robo Capture by Jay / RoboLabs (robonuggets.com), CC BY 4.0.
