# 04 · Correct an incomplete Step and stage map

**Location** — Procedure > Step table > Sheet map

**Story** — 4 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 01

**Status** — Next · local proposal

**Difficulty** — 5.8/10.0. A Step, a sheet and a calculation stage have different identities.

**Contributions** — source uncertainty 0.9, coupling 1.5, verification 1.1, consequence 1.4, operations 0.9.

## What to build

As an installation engineer, I want to insert, split, move, pair or undo Steps, map distinct analysis stages and recompile linked sheets and calculations so that a missing last Step is detected before export.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Procedure.
- [ ] Start with an omitted Step, two stages on one sheet and one unassigned action. Apply a patch, undo it and verify the stale set and findings each time.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop if a Step lacks an Actor, valid Action or stable reference. Never infer an operational action from a drawing label.

See [review matrix](../../../docs/engineering/review-matrix.md) row 04 for the control, negative test and stop condition.
