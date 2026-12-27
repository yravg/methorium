# 01 · Start from a controlled register row

**Location** — Register > New run

**Story** — 1 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — None

**Status** — Next · local proposal

**Difficulty** — 4.6/10.0. Matching across register dialects can alias revisions.

**Contributions** — source uncertainty 1.2, coupling 0.9, verification 0.9, consequence 0.8, operations 0.8.

## What to build

As a document controller, I want to select one MDR or MEDR row and revision, choose new design, blind benchmark or historical replay and bind the drawing, Procedure and calculations so that every output has a traceable source and purpose.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Register.
- [ ] Pick two revisions sharing a number. Reopen the saved run and check the exact selected keys, mode and owner.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop on ambiguous keys, denied access or an absent revision.

See [review matrix](../../../docs/engineering/review-matrix.md) row 01 for the control, negative test and stop condition.
