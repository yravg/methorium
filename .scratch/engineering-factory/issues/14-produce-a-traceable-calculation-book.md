# 14 · Produce a traceable calculation book

**Location** — Deliverables > Calculation book

**Story** — 14 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 06, 10

**Status** — Needed · local proposal

**Difficulty** — 7.8/10.0. Office fields, fonts and section breaks vary by renderer.

**Contributions** — source uncertainty 1.7, coupling 1.8, verification 1.6, consequence 1.5, operations 1.2.

## What to build

As a discipline engineer, I want to produce a revisioned workbook, editable report and PDF with formulas, case links, appendices, contents and template styles so that someone else can reproduce the numbers and the pagination.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Deliverables.
- [ ] Repeat on a fictional package with missing appendix, changed precision and a broken link. Verify formula results and page-by-page differences.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Watermark incomplete evidence and omit signatures. Never fill gaps from a reference answer.

See [review matrix](../../../docs/engineering/review-matrix.md) row 14 for the control, negative test and stop condition.
