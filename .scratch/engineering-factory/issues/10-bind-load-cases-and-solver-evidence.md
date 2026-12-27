# 10 · Bind load cases and solver evidence

**Location** — Analysis > Case manager

**Story** — 10 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 03, 06

**Status** — Needed · local proposal

**Difficulty** — 8.3/10.0. Requires engineering-specific adapters and independent fixtures.

**Contributions** — source uncertainty 1.9, coupling 1.6, verification 1.7, consequence 1.9, operations 1.2.

## What to build

As an analysis engineer, I want to bind a specific structure, WCR, load cases, solver version, settings, input decks and outputs to one revision so that I can distinguish a solved case from a template or screenshot.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Analysis.
- [ ] Import two similarly named decks and a result with the wrong model digest. Show the mismatch, preserve the original and accept only the matching case.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. Reject missing units, undocumented assumptions, failed convergence or unverified applicability.

See [review matrix](../../../docs/engineering/review-matrix.md) row 10 for the control, negative test and stop condition.
