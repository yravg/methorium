# 32 · Audit reproduction across a project phase

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 32

**Location** — Runs → Scope

**Blocked by** — 20, 25, 31

**Status** — Needed · local proposal

**Difficulty** — 9.7/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 2.0, coupling 1.9, verification 2.0, consequence 1.9, operations 1.9.

## What to build

As a project engineer, I want to find every remaining source and verification gap by discipline. Group scope by project, phase, discipline and document identity. Drill down to rejected, provisional, missing and exact results. Export the unresolved register with source locators.

## Acceptance criteria

- [ ] Use two phases sharing a document number, an embedded duplicate and an eligible procurement record. Reconcile unique counts to the frozen register and reopen the saved filters.
- [ ] Unmapped records or incomplete scope prevent a whole-project pass. Preserve unknowns and allow review of exclusions.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.

## Test and stop condition

Run a fictional integration fixture through Runs → Scope. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Assisted covers review only. No issue, deployment or external delivery.

## Related evidence

C056, C064 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.
