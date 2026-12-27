# 18 · Inspect a multi-output blueprint

**Location** — Factory > Blueprint and Workers

**Story** — 18 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 01, 04

**Status** — Needed · local proposal

**Difficulty** — 6.8/10.0. Dependency isolation and replay must be deterministic.

**Contributions** — source uncertainty 1.1, coupling 1.8, verification 1.4, consequence 1.1, operations 1.4.

## What to build

As a lead engineer, I want to expand one registered scope into drawing, calculation, Procedure, film, procurement and review branches with declared inputs and responsibilities so that I know which output to rerun after a change.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Factory.
- [ ] Fork a fictional run, fail one branch and show affected descendants, unchanged siblings, cancellation and resumable checkpoints.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Reject cycles, unknown workers or missing declared outputs. Publishing stays manual.

See [review matrix](../../../docs/engineering/review-matrix.md) row 18 for the control, negative test and stop condition.
