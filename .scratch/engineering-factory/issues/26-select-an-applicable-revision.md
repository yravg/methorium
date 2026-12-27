# 26 · Select an applicable revision

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 26

**Location** — Register → Revision basis

**Blocked by** — 01

**Status** — Needed · local proposal

**Difficulty** — 7.6/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 1.8, coupling 1.4, verification 1.5, consequence 1.7, operations 1.2.

## What to build

As a document controller, I want to continue from an earlier issue while seeing which deliverables require as-built evidence. Select work basis and show the register row, issue date, revision, status, requirement source and provisional reason. Persist the decision and offer change history.

## Acceptance criteria

- [ ] Import Example Rev.01-1~6.dwg. Show revision 01 and sheet range 1 through 6 as hints pending register confirmation. Hold repeated markers, reversed ranges and unsupported suffixes for inspection.
- [ ] Pair a missing required drawing with an approved calculation that needs no as-built. Restore the drawing and reopen the selection. The calculation stays unchanged.
- [ ] Unknown requirements and two files with conflicting bytes retain a review hold. Display both sources and request a basis.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.
- [ ] Open Drawing-12 A1 with a matching PDF and an embedded Drawing-13 A1. Keep the visual candidate available. Quarantine the member even when several copies of the parent contain the same mismatch. Compare phase, number and revision to the native title before allowing a relink.
- [ ] Try an older matching attachment. Show its actual revision and create a separate provisional attempt. Never relabel or overwrite the required control.

## Test and stop condition

Run a fictional integration fixture through Register → Revision basis. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Assisted covers review only. No issue, deployment or external delivery.

## Related evidence

C056 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.

C067 at 5b07baa checks fictional inputs at the research boundary. The connected user workflow remains open.
