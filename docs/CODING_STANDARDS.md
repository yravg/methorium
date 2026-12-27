# Coding standards

How this repo implements the domain model. Short on purpose; tests enforce what they can. This file is a proposal until Enrico accepts it.

- TypeScript strict with `noUncheckedIndexedAccess`. No `any` in `src/`; tests may use loose types when they mutate raw sample JSON. ESM only. Node 22+.
- `src/core`: pure functions. No IO, no `Date`, no `Math.random`, no three.js, no DOM. `tests/boundaries.test.ts` checks this.
- Units: every numeric domain value uses an alias from `src/core/units.ts` (`Metres`, `Tonnes`, `Degrees`, `Minutes`, `Seconds`). Conversions live in that file.
- Schema: one zod schema per Asset and per Action in `src/core/schema.ts`, all `.strict()` so misspelt fields fail. Types come from `z.output`, never written by hand twice.
- Actions: an Action needs four parts in the same change: schema, entry in `ASSET_ACTIONS`, compile rule, and tests. If it moves something new, also an evaluate rule and a render builder.
- Motion: tracks are keyed in screen seconds; segment easing comes from `src/core/easing.ts` only.
- Pacing: every threshold lives in `src/core/pacing/thresholds.ts` and nowhere else. Values marked "project" there are our own defaults and may be tuned; "standard" values change only with a new decision record. A fix for a pacing result adds screen time, changes text or changes Pace. It never trims audio or shortens a motion.
- Errors: domain problems are Findings with a stable `code`; pacing problems are Pacing results with a stable `ruleId`. Exceptions are for programmer errors only.
- Styles: colour, camera angle, line and light values live in `src/render/styles.ts`. Builders read them from the Style; they do not hard-code look values.
- Assets: built from primitives in `src/render/assets.ts`. No downloaded model files.
- Tests: write the failing test first for a new rule or calculation. Each invariant in `DOMAIN_MODEL.md` that can be tested has a test.
- Comments: say why, not what. No comment that excuses a workaround; fix it or record it as an open item.
- Dependencies: a new runtime dependency needs an ADR line or Enrico's OK.
- No CI workflows in this repo for now. `npm test` and `npm run build` are run by hand before each commit.

## Engineering review code (proposed)

- Keep private decks, workbooks, donor plots, adapters and identifiers outside Git. Commit fictional counterexamples. Run the catalog check and both Python suites listed in AGENTS.md.
- At the native parser boundary require the declared unit system. Preserve unsupported section and orientation states. Keep the source ordinal even when two members have the same endpoints.
- Test an independent control through the public reader or export path. For a CAD round trip reopen the file and check identity as well as coordinates. For a workbook compare independently recalculated cells including residuals. Declare which source values were transcribed.
- Keep exact agreement, rounding compatibility and missing evidence separate. Do not let a renderer, model response or template enable issue. For the MCP build comparison pass independently prepared source_parts and require source_matched.
- Update the [engineering review matrix](engineering/review-matrix.md) when a control, ticket, capability or stop condition changes. Workshop evidence and application integration require separate checks.
- For [package reproduction](engineering/reproduction.md), compare immutable attempt IDs and input digests before accepting worker output. Preserve native coordinates before applying display transforms. Verify plot identity before measuring registration offsets. Exercise the same hold cases through UI and MCP with fictional inputs.
