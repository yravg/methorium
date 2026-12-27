# 06 · Trace weight and centre of gravity

**Location** — Calculations > Weight basis

**Story** — 6 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 02

**Status** — Next · local proposal

**Difficulty** — 7.3/10.0. Small basis and convention differences move every downstream result.

**Contributions** — source uncertainty 1.8, coupling 1.3, verification 1.5, consequence 1.8, operations 0.9.

## What to build

As a weight engineer, I want to select a versioned WCR, map gross mass and coordinates, inspect exclusions, convert axes and compare both bases and rounding policies so that transport supports and pile weights cannot become suspended mass.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Calculations.
- [ ] Recompute independent hand fixtures with mixed units, negative offsets and an excluded component. Show unrounded results and rendered cells separately.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Hold on missing cells, uncertain scope, ambiguous factors or unverified frame transformation. Require independent checking.

## Evidence on the topic branch

At `b925439` difficulty is 7.0/10 given the source and validation requirements. The review CLI computes mass and signed first moments, then exports linked formula sheets. Workbook parity does not establish the correct engineering basis. See the engineering library handoff for tests. UI acceptance remains open.

See [review matrix](../../../docs/engineering/review-matrix.md) row 06 for the control, negative test and stop condition.
