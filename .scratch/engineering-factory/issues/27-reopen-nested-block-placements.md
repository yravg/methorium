# 27 · Reopen nested block placements

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 27

**Location** — Sheet manager → Block tree

**Blocked by** — 02, 08

**Status** — Needed · local proposal

**Difficulty** — 8.4/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 1.7, coupling 1.8, verification 1.9, consequence 1.6, operations 1.4.

## What to build

As a CAD engineer, I want to trace a misplaced item through its complete chain of block instances. Expand a selected instance, highlight its placements and inspect base point, scale, mirror, rotation, extrusion and external dependencies. Save a separate editable candidate.

## Acceptance criteria

- [ ] Reopen two mirrored placements of one nested fixture with a nonzero base point. Compare the independent world coordinates and instance identities.
- [ ] A cycle or absent definition marks each affected instance unresolved. Show its parent chain and allow relinking.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.

## Test and stop condition

Run a fictional integration fixture through Sheet manager → Block tree. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Auto covers review only. No issue, deployment or external delivery.

## Related evidence

C057 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.

C067 at 5b07baa checks fictional inputs at the research boundary. The connected user workflow remains open.
