# 12 · Verify upending stage histories

**Location** — Analysis > Upending

**Story** — 12 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 11

**Status** — Needed · local proposal

**Difficulty** — 9.8/10.0. Multibody, hydrodynamic and structural effects require separate qualification.

**Contributions** — source uncertainty 2.0, coupling 2.0, verification 2.0, consequence 2.0, operations 1.8.

## What to build

As a marine engineer, I want to link each stage to a solved attitude, ballast, vents, flooding, environment, crane motion, clearances, hook histories and transfer events so that I can separate physical results from a camera illustration.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Analysis.
- [ ] Use reviewed stage data with a release, absent hook and a printed rounding discrepancy. Verify each state and the complete time history against the independent case.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. Stop on an incomplete flooding model, unknown transfer condition or unresolved convergence. No fallback loads.

## Research evidence

C053 tests the wet fraction, first moment, dry energy and reversal guard for an ideal hinge. A solver event must stay separate from an approved Procedure Step. Require a signed mapping between each event and its source time series, coordinates, frame, units and revision before comparing a hook or sling load. Missing vessel motion or tank state keeps the case on hold.

See [review matrix](../../../docs/engineering/review-matrix.md) row 12 for the control, negative test and stop condition.
