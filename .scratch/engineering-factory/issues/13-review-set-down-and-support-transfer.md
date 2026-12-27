# 13 · Review set-down and support transfer

**Location** — Analysis > Set-down

**Story** — 13 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 12

**Status** — Needed · local proposal

**Difficulty** — 9.6/10.0. Crosses geotechnical, survey and structural domains.

**Contributions** — source uncertainty 2.0, coupling 1.9, verification 2.0, consequence 2.0, operations 1.7.

## What to build

As a foundation engineer, I want to connect target grid, bathymetry, tolerances, soil basis, mudmat and foundation checks to the last Step so that the last visible position is never mistaken for acceptance.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Analysis.
- [ ] Change seabed revision and confirm support transfer and affected drawings are invalidated. Check handoff against a reviewed reference case.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. Stop without survey and foundation evidence. Require a discipline reviewer.

See [review matrix](../../../docs/engineering/review-matrix.md) row 13 for the control, negative test and stop condition.
