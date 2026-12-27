# 25 · Qualify another discipline and file family

**Location** — Factory definition > Discipline profiles

**Story** — 25 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 02, 10, 20

**Status** — Needed · local proposal

**Difficulty** — 7.9/10.0. Each domain has distinct modelling and acceptance rules.

**Contributions** — source uncertainty 2.0, coupling 1.5, verification 1.6, consequence 1.6, operations 1.2.

## What to build

As a discipline lead, I want to register one additional engineering workflow with its own source roles, units, native importer, deliverables, checks and reviewer so that the same app can support other disciplines without borrowing unsuitable lift rules.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Factory definition.
- [ ] Run a piping isometric and material take-off example. Verify line numbers, revision, units and quantities. Reject rules from a structural profile.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Do not mark a discipline supported without a tested package and independent checker. Keep unsupported inputs indexed only.

See [review matrix](../../../docs/engineering/review-matrix.md) row 25 for the control, negative test and stop condition.
