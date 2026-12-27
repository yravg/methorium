# 28 · Recover and verify paper viewports

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 28

**Location** — Sheet manager → Viewports

**Blocked by** — 27

**Status** — Needed · local proposal

**Difficulty** — 9.0/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 1.9, coupling 1.9, verification 2.0, consequence 1.7, operations 1.5.

## What to build

As a drafter, I want to see which model objects survive the true paper clip. Compare the layout table with entity ownership. Show source handles, view centre and target, twist, paper scale, clip vertices and frozen layers. Locate orphan entities.

## Acceptance criteria

- [ ] Recover an omitted viewport from an unambiguous owner. Reopen a clipped rotated fixture and verify three anchors and one excluded corner against an independent plot.
- [ ] Ambiguous ownership or a missing clip must prevent an exact claim. Show a diagnostic outline and offer source repair.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.

## Test and stop condition

Run a fictional integration fixture through Sheet manager → Viewports. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Auto covers review only. No issue, deployment or external delivery.

## Related evidence

C057, C064 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.

C067 at 5b07baa checks fictional inputs at the research boundary. The connected user workflow remains open.
