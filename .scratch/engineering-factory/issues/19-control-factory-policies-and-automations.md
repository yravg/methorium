# 19 · Control factory policies and automations

**Location** — Factory > Automations, Definition and Settings

**Story** — 19 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 18

**Status** — Needed · local proposal

**Difficulty** — 7.6/10.0. Persistent triggers need permissions and recovery semantics.

**Contributions** — source uncertainty 1.2, coupling 1.7, verification 1.6, consequence 1.5, operations 1.6.

## What to build

As an administrator, I want to preview a versioned trigger, access policy, model, compute budget, retry limit and change diff before enabling a run so that I can automate repeatable work without hidden side effects.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Factory.
- [ ] Replay a duplicate event, revoke access halfway and exceed the budget. Verify idempotent cancellation, logging and rollback.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop at policy boundaries, external writes, new costs or lost approval. No auto-deployment.

See [review matrix](../../../docs/engineering/review-matrix.md) row 19 for the control, negative test and stop condition.
