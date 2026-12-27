# 17 · Package a controlled issue candidate

**Location** — Deliverables > Preflight

**Story** — 17 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 09, 14, 16

**Status** — Needed · local proposal

**Difficulty** — 8.6/10.0. Identity, permissions and irreversible distribution require independent controls.

**Contributions** — source uncertainty 1.7, coupling 1.8, verification 1.8, consequence 2.0, operations 1.3.

## What to build

As a document controller, I want to check selected output completeness, authorization, revision history, signatures, recipients, revocation and distribution scope so that review drafts cannot be confused with issued work.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Deliverables.
- [ ] Try a stale calculation, missing reviewer, withdrawn signature and duplicate retry. Verify a draft is available and release remains blocked.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. Require all applicable engineering gates and explicit authorized external release. No actual send in the fixture.

See [review matrix](../../../docs/engineering/review-matrix.md) row 17 for the control, negative test and stop condition.
