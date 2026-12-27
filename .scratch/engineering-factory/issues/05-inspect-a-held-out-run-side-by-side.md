# 05 · Inspect a held-out run side by side

**Location** — Benchmarks > Compare

**Story** — 5 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 01

**Status** — Next · local proposal

**Difficulty** — 5.9/10.0. Requires ordering, identity and deterministic page rendering.

**Contributions** — source uncertainty 1.1, coupling 1.1, verification 1.6, consequence 1.2, operations 0.9.

## What to build

As a checker, I want to seal an input manifest and predictions, then reveal the reference with synchronized zoom, overlay and ink difference views so that I can locate lost information without rewarding blank margins.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Benchmarks.
- [ ] Compare equal pages, a moved note, an extra page and a missing page. Verify the denominator and exact hashes after reopening.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop scoring an unsealed run or reused source family. No technical approval from similarity.

See [review matrix](../../../docs/engineering/review-matrix.md) row 05 for the control, negative test and stop condition.
