# 07 · Find a source from a drawing object

**Location** — Selection inspector > Trace

**Story** — 7 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 03, 04

**Status** — Needed · local proposal

**Difficulty** — 6.7/10.0. Persistent cross-format identities are required.

**Contributions** — source uncertainty 1.5, coupling 1.7, verification 1.2, consequence 1.3, operations 1.0.

## What to build

As a designer, I want to pick a component or dimension and jump to the corresponding native object, cell, Step, calculation case and sheet viewport so that I can audit a number without searching unrelated folders.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Selection inspector.
- [ ] Select the same part in plan and elevation. Change an input, reselect and confirm stale links cannot impersonate current evidence.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop on duplicate IDs or a missing revision. Preserve the original when remapping.

See [review matrix](../../../docs/engineering/review-matrix.md) row 07 for the control, negative test and stop condition.
