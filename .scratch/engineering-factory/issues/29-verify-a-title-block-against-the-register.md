# 29 · Verify a title block against the register

**Parent** — [Reproduction PRD](../../../docs/engineering/reproduction.md) · Story 29

**Location** — Sheet manager → Title fields

**Blocked by** — 26, 27

**Status** — Needed · local proposal

**Difficulty** — 8.1/10.0. The score reflects the source and verification work in the demonstration below.

**Contributions** — source uncertainty 1.7, coupling 1.6, verification 1.8, consequence 1.8, operations 1.2.

## What to build

As a checker, I want to compare title attributes and revision history before accepting a plotted sheet. Select a title cell to inspect its instance attribute, register value, font and measured bounds. Preview a correction to a copy and replot.

## Acceptance criteria

- [ ] Round-trip sheet 02 of 11 and revision 00 with two near-identical layouts. Verify the leading zeros, text, position and complete history.
- [ ] Wrong sheet identity, overflow or a substituted font keeps the field unresolved. Never synthesize a signature or approval.
- [ ] Reopen the saved run and compare its source digest, revision and visible outcome with the original evidence. Verify cancellation leaves the previous result intact.

## Test and stop condition

Run a fictional integration fixture through Sheet manager → Title fields. Retain the input manifest, independent expected result, actual result and screenshot. Test the rejection through the same action. Stop at the unresolved state above. Assisted covers review only. No issue, deployment or external delivery.

## Related evidence

C055, C064 in the [catalogue](../../../docs/engineering/capabilities.json). End-to-end UI acceptance is untested.

See the [review matrix](../../../docs/engineering/review-matrix.md) for the rejection case.
