# 22 · Work across docked engineering windows

**Location** — Workspace > Window menu and command palette

**Story** — 22 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 01

**Status** — Needed · local proposal

**Difficulty** — 6.7/10.0. The global workspace behaviour requires shared navigation state.

**Contributions** — source uncertainty 0.8, coupling 1.8, verification 1.4, consequence 1.1, operations 1.6.

## What to build

As an engineer, I want to open numbered screens with favourites, floating, docking, minimize, maximize, resize and a stable r= link so that I can compare evidence on multiple displays and return to the same view.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Workspace.
- [ ] Test reload, keyboard focus, reduced width and colour-independent statuses. Lock permanent screen numbers against reuse.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Do not allocate an ID already used by another branch or expose evidence data in a URL.

See [review matrix](../../../docs/engineering/review-matrix.md) row 22 for the control, negative test and stop condition.
