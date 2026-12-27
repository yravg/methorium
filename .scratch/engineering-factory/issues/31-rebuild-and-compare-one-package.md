# 31 · Rebuild and compare one package

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 31

**Location** — Compare → Rebuild package

**Blocked by** — 05, 14, 28, 29, 30

**Status** — Needed · local proposal

**Difficulty** — 9.8/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 2.0, coupling 2.0, verification 2.0, consequence 2.0, operations 1.8.

## What to build

As a lead engineer, I want to rerun a coordinated package without leaking the issued answer. Freeze the source manifest and mode. Rebuild, reopen and compare sheets, title fields and calculation controls. Toggle raw, difference and registered views. Show lineage, engine versions and adapter identity.

## Acceptance criteria

- [ ] Use a two-sheet fixture with one changed source. Cancel, restart, retry and verify that only dependent outputs change. Compare UI and MCP outcomes.
- [ ] A renamed reference duplicate, late worker, missing page or altered control blocks the affected score. Retain the prior attempt and offer a new review.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.

## Test and stop condition

Run a fictional integration fixture through Compare → Rebuild package. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Assisted covers review only. No issue, deployment or external delivery.

## Related evidence

C060, C064, C065 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.
