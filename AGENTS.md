# AGENTS.md

Methorium compiles installation procedures (`*.seq.json`) into three.js animations. The Procedure is the single source of truth; the timeline, viewer and any export are compiled from it.

## Read first
- `docs/GLOSSARY.md`: what each term means. Use these words in code, UI and commits.
- `docs/DOMAIN_MODEL.md`: how the terms relate and which invariants hold.
- `docs/ARCHITECTURE.md`: modules, data flow, boundaries.
- `docs/CODING_STANDARDS.md`: how this repo implements the model.
- `docs/adr/`: decisions; 0005 makes pacing errors block export.
Each topic lives in one file. If a doc is wrong, fix that doc; do not restate it elsewhere.

## Prove your work
- `npm test`: schema, compiler, evaluator and boundary tests.
- `npm run build`: strict type check and production build.
- `npm run screenshot` after `npm run build`: headless frames in `screenshots/` for visual review.
There is no CI yet. Run both commands before you commit and name the result in the commit body (`Evidence: npm test 137/137, npm run build ok`).

## Boundaries
- `src/core` imports neither three.js nor DOM code, and uses no clock or randomness. `tests/boundaries.test.ts` enforces this.
- Renderers apply `SceneState`; they hold no procedure logic.
- AI paths, when added, return Procedure patches plus an assumptions list. Nothing else.
- A new action or asset comes with its schema, compile rule, evaluate rule, tests and a render builder.

## Clean room
Do not add code, models, textures, footage, fonts or captions from reference films, studios or third-party demo kits. Re-implement techniques from our own notes.

## Data
Samples are fictional and say so. Never commit a real company's procedures, drawings, vessel names, client names or project data.

## When you are corrected
Turn the correction into a check (test, schema rule, type) the same day. Prefer that over more prose here.
