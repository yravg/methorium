# 08 · Restore a native plotting environment

**Location** — Sheet manager > Page setup

**Story** — 8 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 02

**Status** — Needed · local proposal

**Difficulty** — 8.4/10.0. Rendering fidelity depends on CAD runtime and external resources.

**Contributions** — source uncertainty 2.0, coupling 1.6, verification 1.8, consequence 1.4, operations 1.6.

## What to build

As a CAD lead, I want to validate layouts, units, Xrefs, fonts, SHX files, blocks, scales, lineweights and plot styles before plotting so that a missing dependency is visible before issue.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Sheet manager.
- [ ] Open a multi-layout fixture with a missing font and missing reference. Restore them and verify paper bounds, layer state and viewport transforms in a pinned plotter.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Automate preparation and negative tests. A specialist must validate the underlying assumptions and the result. Block a parity claim on substitutions or unsupported entities. Preserve the native original untouched.

## Evidence on the topic branch

At `b925439` difficulty is 9.0/10 given the source and validation requirements. The metric structural deck reader produces three DXF views. Plot environment restoration and engineering annotation remain open. See the engineering library handoff for tests. UI acceptance remains open.

At `eea38f3`, global offset members and segmented tubes are included in the CAD reader. The review CLI exports a separate shell drawing. The private comparison checks border-relative placement as well as sizes. Named sections, native host printing and stage-specific content remain open. Difficulty stays at 9.0/10 due to the need for object, rendering and source verification.

## Structured CAD check

C055 restricts title identity, positive aligned extents and annotation anchors. Derive dimensions from geometry before accepting an echoed value. Check the approved sheet count and view family independently. Retain original media boxes and a separate normalized diagnostic. Render from the reopened CAD, including viewport transforms. A mismatched page box must fail the exact score. Never promote a reference-informed rebuild to a holdout.

C056 checks dated evidence and profile compatibility. Require independent sheet routing and calibrated viewport placement before accepting a layout.

C057 checks untwisted paper coordinates and title exclusion. C060 exposes the check over MCP. Compare against an independently plotted sheet before accepting placement.

C062 exports a calibrated plate fixture. C064 checks ordered sheet IDs and body RGB independently of boilerplate. Supply verified IDs before asserting completeness.

See [review matrix](../../../docs/engineering/review-matrix.md) row 08 for the control, negative test and stop condition.
