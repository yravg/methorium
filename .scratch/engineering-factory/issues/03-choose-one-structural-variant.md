# 03 · Choose one structural variant

**Location** — Model tree > Compare variants

**Story** — 3 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 02

**Status** — Next · local proposal

**Difficulty** — 7.1/10.0. Native readers can omit objects and confuse coordinate systems.

**Contributions** — source uncertainty 1.8, coupling 1.4, verification 1.5, consequence 1.6, operations 0.8.

## What to build

As a structural engineer, I want to inspect the assembly hierarchy, visible alternatives, counts, bounds, transforms, units and omitted branches, then confirm one configuration so that two valid submodels cannot be silently combined.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Model tree.
- [ ] Load two visible variants and a renamed duplicate. Change the selected variant, reopen and verify only dependent results became stale.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Require engineering confirmation of the structural basis. Stop on missing axes or broken transforms.

See [review matrix](../../../docs/engineering/review-matrix.md) row 03 for the control, negative test and stop condition.
