# 11 · Check lifting reactions and rigging

**Location** — Analysis > Lifting

**Story** — 11 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 10, 04

**Status** — Needed · local proposal

**Difficulty** — 9.4/10.0. Coupled structural and rigging assumptions are safety critical.

**Contributions** — source uncertainty 2.0, coupling 1.8, verification 2.0, consequence 2.0, operations 1.6.

## What to build

As a lifting engineer, I want to review lift points, hook geometry, sling topology, joint and member checks, CoG cases and governing loads with the design basis attached so that I can challenge each reaction and gear selection independently.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Analysis.
- [ ] Compare a reviewed benchmark across every reaction, governing case, units and rounding. Remove one required connection and verify withheld results.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. No operational release. Require competent review, confirmed constraints, chart basis, component data and factors.

## Research evidence

C054 tests planar moments, equal and opposite reactions, link slackness, wetting bounds and asymmetric projections. Keep signs and frame metadata explicit. Check aligned dimension values after native conversion, including a vertical extent and a rotated nested insert. A converted drawing with a zeroed dimension must fail review. No simulated pose may populate an approved stage history.

C058 computes static force and moment residuals for supplied link tensions. C060 exposes it over MCP. Require independent coordinates and dynamic evidence before using calculated reactions.

C063 compares a single forced hinge against an independent integration. Require measured forcing and a validated coupled model before project use.

See [review matrix](../../../docs/engineering/review-matrix.md) row 11 for the control, negative test and stop condition.
