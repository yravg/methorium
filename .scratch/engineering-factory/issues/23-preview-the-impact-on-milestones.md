# 23 · Preview the impact on milestones

**Location** — Register > Schedule preview

**Story** — 23 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 16

**Status** — Needed · local proposal

**Difficulty** — 6.4/10.0. Calendars and partial mappings require explicit review.

**Contributions** — source uncertainty 1.3, coupling 1.5, verification 1.3, consequence 1.2, operations 1.1.

## What to build

As a planner, I want to link a finding or delayed technical approval to a schedule milestone and compare recovery scenarios so that I can see timing consequences before changing the live schedule.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Register.
- [ ] Change a calendar and approval date on a fixture. Verify dependency effects, source dates and a reversible comparison.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. No live baseline changes or external commitments. Hold ambiguous activity matches.

See [review matrix](../../../docs/engineering/review-matrix.md) row 23 for the control, negative test and stop condition.
