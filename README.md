# Methorium

Methorium turns an installation procedure into a 3D animation that runs in the browser.

You write the procedure as a short JSON step file: who does what, to which load, for how long. Methorium validates the file, compiles it into a timeline, and plays the timeline as a three.js scene. Edits stay small because the step file is the only thing anyone changes. The animation is compiled from it each time.

Scope today: one fictional offshore operation, a 4-leg jacket lifted off a cargo barge by a crane vessel and set down on the seabed. It runs in two style presets, Engineering isometric and Blueprint.

> Every animation is an illustrative sequence, not an engineering analysis. The checks Methorium runs (reach, sling length, set-down tolerance, hook load against crane SWL) help reviewers read the sequence. They do not replace a lift plan, a rigging calculation or marine warranty approval.

## Quick start

Needs Node 22 or later.

```sh
npm install
npm run dev        # viewer at http://localhost:5173
npm test           # schema, compiler and evaluator tests
npm run build      # type check and production build to dist/
```

Viewer URL options: `?style=blueprint`, `?t=50` (open paused at 50 s), `?play=0`.

Headless screenshots (needs a local Chrome or Chromium; set `CHROME_PATH` if it is not `/usr/bin/google-chrome`):

```sh
npm run build && npm run screenshot   # writes screenshots/*.png
```

## The sample procedure

`samples/jacket-lift.seq.json`, all values fictional and marked as assumed where they would normally come from drawings:

| Item | Value |
|---|---|
| Water depth | 38 m, sand |
| Jacket | 4 legs, 44 m tall, base bay 22 × 22 m, top bay 12 × 12 m, 1,150 t |
| Rigging | 4-leg sling set, 24 m slings, 25 t |
| Crane vessel | 160 × 40 m, one revolving crane, SWL 2,500 t at 40 m radius |
| Cargo barge | 90 × 28 m |
| Set-down tolerance | 0.5 m |

Steps:

1. Cargo barge moored alongside the crane vessel (40 min)
2. Rigging connected to 4 lift points (60 min)
3. Lift off barge, hold 5 m clear for load check (15 min + 10 min hold)
4. Barge cast off and moved clear (30 min)
5. Slew 90° to installation side (20 min)
6. Lower through splash zone to −10 m (30 min)
7. Lower to 3 m above seabed (60 min)
8. Set down on mudmats within the 0.5 m target box (20 min)
9. Rigging released (45 min)
10. Hook recovered (20 min)

350 minutes of work play in 74 s: the motions and the hold run at a pace of 0.18 screen seconds per procedure minute (63 s), and the shot planner adds 11 s of lead-in, settle and reading time so no step cuts away mid-motion.

## Voice-over

Narration comes from the yravg voice-over standard ([yravgVoiceOver](https://github.com/yravg/yravgVoiceOver), ADR 0009): offline neural speech, one voice and loudness for every film, offshore pronunciations in a lexicon. Methorium sends one line per Step (`narration`, else the title) and reads back the measured clip lengths, so each shot grows to fit its clip with 0.7 s to spare. Nothing is trimmed.

```sh
# needs Python 3.10+, ffmpeg and yravg-vo on PATH (pip install -e ../yravgVoiceOver; yravg-vo fetch).
# The Kokoro model folder defaults to ../yravgVoiceOver/models; override with -m or YRAVG_VO_MODELS.
# Step-by-step setup with uv: docs/handoff/voiceover.md
npm run voiceover -- render samples/jacket-lift.seq.json     # writes public/vo/sample-jacket-lift/
npm run voiceover -- segments samples/jacket-lift.seq.json   # only print what will be spoken
```

The viewer plays the clips when `public/vo/<procedure id>/manifest.json` exists and shows "No voice-over rendered" otherwise. A clip whose text no longer matches its Step is refused until it is re-rendered.

## A step file in brief

```json
{ "id": "s5", "title": "Slew 90° to installation side",
  "action": "slew", "actor": "hlv", "to": 180, "duration": 20 }
```

Actions in this version: `sail`, `attach`, `hoist`, `slew`, `lower`, `set-down`, `release`. Each asset declares which actions it accepts. The schema is in `src/core/schema.ts`. The compiler also checks pacing (caption reading time, still time before and after each motion, shot length) and the viewer lists the results next to the findings; the sample has none. Domain problems such as a slew while the load is still landed, slings too short for the lift points, or a set-down outside tolerance come back as findings on the step. The compiler does not stop on them.

## Repository layout

```
src/core/      schema, compiler, evaluator; plain TypeScript, no three.js
src/core/pacing/  shot planner, pacing checks, export gate decision
src/render/    parametric three.js assets and style presets
src/viewer/    Vite viewer: play, scrub, captions, HUD, findings
samples/       fictional step files
tests/         schema, compiler, evaluator and boundary tests
docs/          glossary, domain model, architecture, coding standards, ADRs
scripts/       headless screenshot capture
```

Read `docs/GLOSSARY.md` first. Each topic has one document; the others link to it rather than repeat it.

## Data policy

Samples are fictional and say so (`"fictional": true` is required by the schema). Do not commit real company procedures, drawings, vessel names, client names or project data.

## Licence

Apache License 2.0. See `LICENSE` and `NOTICE`.

### Engineering workspace

Open `/?mode=cad` to edit the fictional jacket, draft in metres, inspect exchange files, compare analytical screening with saved solver results, and review the linked Procedure. The unlinked viewer remains at `/`. See [CAD, simulation, native CLI and limitations](docs/adr/0011-upstream-cad-simulation.md). No lift approval or design certification is implied.

### Transient CFD and welded-joint solids

In Simulation, select **Wave slam** (two-phase tube impact), **Mudmat entry** (3D air/water entry), or **Joint FEA** (local axial and bending solids). Open a saved run or reproduce all three grids with `npm run sim:physics -- --study --level fine`. See [results, scope, controls and verification](docs/adr/0012-transient-impact-and-local-solids.md). The cases are fictional, uncoupled and not mesh-converged design loads.
