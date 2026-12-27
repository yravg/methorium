# 30 · Explain a calculation discrepancy

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 30

**Location** — Calculations → Difference inspector

**Blocked by** — 06, 10, 26

**Status** — Needed · local proposal

**Difficulty** — 9.2/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 2.0, coupling 1.8, verification 2.0, consequence 2.0, operations 1.4.

## What to build

As a analysis engineer, I want to distinguish rounding effects from a missing component or coordinate convention. Select a field, trace source rows and frame, display the signed residual and rounding interval, propose a change with a reason and rerun affected fields.

## Acceptance criteria

- [ ] Use independent unrounded components and a separately rounded display table. Change one component and verify the mass and first moments against hand-computed controls.
- [ ] Unknown frame, unverified formula or zero total leaves the calculation unresolved. Keep a rounding-compatible difference visible.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.

## Test and stop condition

Run a fictional integration fixture through Calculations → Difference inspector. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Assisted covers review only. No issue, deployment or external delivery.

## Related evidence

C065 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.
