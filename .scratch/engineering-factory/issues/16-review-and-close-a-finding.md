# 16 · Review and close a finding

**Location** — Review > Mark up and assign

**Story** — 16 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 04, 05

**Status** — Needed · local proposal

**Difficulty** — 6.5/10.0. Review records must survive rebasing and stale outputs.

**Contributions** — source uncertainty 1.0, coupling 1.6, verification 1.4, consequence 1.4, operations 1.1.

## What to build

As a checker, I want to anchor a redline to a revision, sheet, Step or calculation field and record disposition with author and date so that a change has a named reviewer and visible history.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Review.
- [ ] Resolve then alter the affected input. Verify the finding reopens and previous evidence and comments persist.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop if reviewer authority is missing. No automatic acceptance of generated work.

See [review matrix](../../../docs/engineering/review-matrix.md) row 16 for the control, negative test and stop condition.
