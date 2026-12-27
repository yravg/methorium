# 20 · Measure runs and investigate scores

**Location** — Factory > Runs, Metrics and Scorers

**Story** — 20 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 05, 18

**Status** — Needed · local proposal

**Difficulty** — 6.3/10.0. Averages across different test modes are misleading.

**Contributions** — source uncertainty 1.1, coupling 1.4, verification 1.6, consequence 1.2, operations 1.0.

## What to build

As a quality lead, I want to inspect per-worker elapsed time, cost, inputs, retries, failures and exact versus diagnostic metrics by revision so that I can trace a score to its denominator and evidence.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Factory.
- [ ] Mix replay, blind and assisted outputs in a fixture. Verify filtered cohorts, abstentions and extra pages remain visible.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. No composite approval score. Hide inaccessible source content and keep failed jobs in totals.

See [review matrix](../../../docs/engineering/review-matrix.md) row 20 for the control, negative test and stop condition.
