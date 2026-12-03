# Domain model

How the terms in `GLOSSARY.md` relate and what must always hold. Implementation detail lives in `CODING_STANDARDS.md`; module layout in `ARCHITECTURE.md`. This file is a proposal until Enrico accepts it.

## Relationships

- A Procedure has one Site, a set of Actors keyed by id, a default Pace and an ordered list of Steps.
- An Actor is one Asset with typed parameters and a list of Assumed values.
- A Step has one Action by one Actor. Depending on the Action it names a Load, a rigging Actor, a target elevation, a slew angle or a plan point.
- An Asset declares the Actions it accepts. In v0.1:

  | Asset | Actions |
  |---|---|
  | `vessel.crane-vessel` | attach, hoist, slew, lower, set-down, release |
  | `vessel.cargo-barge` | sail |
  | `structure.jacket` | none (it is a Load) |
  | `rigging.sling-4` | none (moved by attach and release) |

- A Load has exactly one Support at any time: its Carrier, a crane hook or the seabed.
- Rigging is either hanging from a hook or connecting a hook to a Load's Lift points.
- `compile(Procedure)` gives a Timeline, Findings and Pacing results. `evaluate(Timeline, t)` gives a SceneState. A Style plus a SceneState gives a frame.

## Action semantics (v0.1)

| Action | Effect |
|---|---|
| `sail` | Carrier moves in plan to a point. A Load resting on it moves with it. |
| `attach` | Hook lowers to lift-point height plus rigging drop over the Load; rigging connects at step end. The Load stays on its Carrier. |
| `hoist` | Hook rises by a distance. If rigging connects a landed Load, the Load's Support becomes the hook at step start. Optional Hold after the motion. |
| `slew` | Crane turns to an absolute angle. A hanging Load follows on an arc at the working radius and turns with the crane. |
| `lower` | Hook descends so the Load base (or the hook, if nothing hangs) reaches an elevation. |
| `set-down` | Hook descends until the Load base meets the seabed; Support becomes the seabed at step end. Plan offset from the Target is checked against the tolerance. |
| `release` | Rigging disconnects from a landed Load at step end and hangs from the hook. |

## Invariants

1. `compile` is pure: the same Procedure gives the same Timeline and Findings, byte for byte, and the Procedure is not changed.
2. Every Step's Action is in its Actor's Asset action list, or `compile` returns a Finding. Domain problems never throw.
3. A Load has one Support at a time. While rigging connects it to a hook, every Lift point stays within sling length of the hook.
4. No Load goes below the seabed. A `lower` below the seabed is clamped and gives a Finding.
5. A `set-down` ends within the Step's tolerance of the Target, or a Finding gives the miss in metres.
6. Steps run in order, end to end. Each Step is one Shot: lead-in, motion, settle. The Timeline ends at the last Step's end.
7. Pace changes screen time only. The order of Steps and the procedure minutes never change. The shot planner adds lead-in, settle and reading time and never shortens a motion; the procedure clock stands still during them (`procedureMinutesAt`) and runs during a Hold.
8. A Style never changes a Procedure value or a Timeline.
9. Assumed values are carried into the Timeline and shown in the viewer.
10. Rigging cannot be released while its Load hangs on the hook; a Load cannot be slewed or sailed away from while rigged and still landed.
11. Samples in this repository are fictional and say so (`"fictional": true`).
12. The shipped sample compiles with no pacing errors and no pacing warnings. Any procedure whose pacing results include an error is `blocked` by the export gate (ADR 0005); warnings never block.

Invariants 1 to 7, 9, 10 and 12 have tests in `tests/`. Invariant 11 is enforced by the schema.

## World frame

x east, y up with 0 at mean sea level, z south. Headings and slew angles are degrees, counter-clockwise seen from above, 0 along +x. Vessel-local offsets: x forward of midship, z to starboard of the centreline.
