# 09 · Edit a linked sheet and dimension

**Location** — Drawing > Viewport tools

**Story** — 9 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 07, 08

**Status** — Needed · local proposal

**Difficulty** — 8.0/10.0. Associative dimensions must survive geometry changes.

**Contributions** — source uncertainty 1.5, coupling 1.9, verification 1.6, consequence 1.6, operations 1.4.

## What to build

As a drafter, I want to place plan, elevation, section and detail views with snap, datum, layers, dimensions, leaders, symbols, notes, revision clouds and a title block so that I can repair a drawing while keeping model links.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Drawing.
- [ ] Move a viewport, update the driving parameter and check dimension anchoring, clipping, collisions and undo after save and reopen.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. Stop if an override conceals a changed measurement or loses scale. Keep a visible discrepancy.

See [review matrix](../../../docs/engineering/review-matrix.md) row 09 for the control, negative test and stop condition.
