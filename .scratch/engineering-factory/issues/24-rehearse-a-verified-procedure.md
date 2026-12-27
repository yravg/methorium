# 24 · Rehearse a verified Procedure

**Location** — Procedure > Rehearsal and film

**Story** — 24 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 04, 10

**Status** — Needed · local proposal

**Difficulty** — 7.7/10.0. Renderer and solver timelines need unambiguous synchronization.

**Contributions** — source uncertainty 1.4, coupling 1.9, verification 1.6, consequence 1.6, operations 1.2.

## What to build

As an installation lead, I want to compare synchronized equipment positions, camera views, warnings, captions and draft field packs against the same solved case so that the team can distinguish a visual study from validated playback.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Procedure.
- [ ] Switch from solved to illustrative data and back. Verify matching case hashes, playback, pacing and watermarks on exported frames.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Block any verified label on stale or unsupported data. Respect pacing and narration requirements.

C059 and C060 enable review of a parts inventory from all three stages. Use the [3D Build workflow](../../../docs/engineering/build-review.md) for local reconstruction, with motion and procedure acceptance still open.

C061 supports articulated display chains. Verify a posed GLB with an independent importer and keep the Procedure unchanged.

See [review matrix](../../../docs/engineering/review-matrix.md) row 24 for the control, negative test and stop condition.
