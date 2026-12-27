# Methorium · Reopen a design review

Product requirements · R00 · 27 December 2026 · Proposal for the existing CAD, Simulation and Procedure workspace

**Build a saved review view first.** A planner investigating a jacket lift should be able to send another reviewer back to the same member, angle and Step, with the evidence that was current at the time. If the design changes, the reviewer should see what changed before trusting the old view.

The practical question is simple. *I was looking at leg-1 during lift-off. What did the thicker wall change, and which results can I still use?* The fictional sample already answers the numerical part. Today the reviewer has to reconstruct the context.

## What worked in the browser

We ran both revisions in isolated Chromium pages. In CAD, focus the jacket and press `]` once. Switch to Simulation. Return to CAD and change Leg wall from 55 to 65 mm, then reopen Simulation. These are displayed values for the fictional four-leg sample at its default settings.

| Browser observation | 55 mm | 65 mm | Interpretation |
| --- | ---: | ---: | --- |
| Dry mass | 713.3 t | 778.3 t | Gross model take-off |
| Centre of gravity height | 19.34 m | 19.56 m | Model-local value |
| Hook load | 820.2 t | 895.1 t | Analytical screen |
| Peak sling tension | 219.2 t | 239.2 t | Analytical screen |
| FEA & CFD | Enabled | Disabled | Old case no longer matches |

On **main at 3f6b713**, the highlighted member count fell from one to zero when switching stages. Entering 850 mm produced a validation error and retained 713.3 t. Undo after the valid 65 mm edit restored the original mass and solver option. The keyboard route, CAD parameters, basic sketch commands, analytical screen, Findings, linked compilation and export gate already exist.

On **feat/ws2-integrate at 2fdf6e6**, the selection survived the stage switch. The local command `leg wall 65 mm` previewed the change while the applied mass stayed at 713.3 t. Confirm advanced the revision, cleared the selection and disabled the old case. Review showed the input change. Its session model clears notes on revision change. Reuse the parts, preview and review work after integration review. The branch remains separate.

**Why this matters.** The wall setting changes all four legs even when just one leg is highlighted. A proposal must name that scope. A preview, an applied design, an analytical estimate and a matching solver result need independent labels. None grants engineering approval.

## PaliCAD and Pali Ijo

[PaliCAD](https://github.com/braydennilsen/PaliCAD) is Brayden Nilsen’s modelling application. The [tutorial](https://youtu.be/dwTxcK2MMz0) demonstrates desktop 0.1.9, direct editing and optional parametric history. The [guide](https://palicad.com/guide/) covers desktop and touch workflows. The [first exercise](https://palicad.com/gettingstarted/) teaches a small part from sketch to export. The tutorial’s right-hand illustrations may be editorial overlays. Only visible controls and described interactions inform this proposal.

[Pali Ijo](https://github.com/braydennilsen/PaliCAD/blob/ca87788ea1f7819b4d526cfc87da515084994f5f/packages/pali_ijo/README.md) is the standalone Dart geometry engine. A boundary representation describes a solid through its faces, edges and vertices. A display mesh approximates surfaces with facets. The kernel offers both, with operations for construction, editing, measurement and file exchange. Its CLI can run outside Flutter. The public repository contains the kernel and project information. The [MIT terms](https://github.com/braydennilsen/PaliCAD/blob/ca87788ea1f7819b4d526cfc87da515084994f5f/packages/pali_ijo/LICENSE) and [third-party notices](https://github.com/braydennilsen/PaliCAD/blob/ca87788ea1f7819b4d526cfc87da515084994f5f/packages/pali_ijo/THIRD_PARTY_NOTICES.txt) cover kernel reuse subject to their terms. The [application](https://github.com/braydennilsen/PaliCAD/blob/ca87788ea1f7819b4d526cfc87da515084994f5f/LICENSE), branding and promotional images have separate rights. App source is absent. The kernel alone does not provide the demonstrated editor, constraint workflow or a guaranteed .pali project reader.

**Decision.** Keep the current TypeScript/Rust path and optional OCCT solids. The first three stories need no new geometry dependency. The pinned kernel documentation reports partial browser support, limitations on multi-file input and STL export in Wasm, unsupported STEP assembly occurrence graphs and some mesh-only CLI operations. These are documented limits. We did not run Dart, Wasm or a native PaliCAD build.

## Evidence and ideas

Each time opens the tutorial at the observed example. The last column is a Methorium proposal. Now is the first experiment, Next is conditional on that experiment, Later needs separate validation and Defer is outside this roadmap.

| Time | Focus | Observed in the walkthrough | Methorium idea | Order |
| --- | --- | --- | --- | --- |
| [02:20](https://youtu.be/dwTxcK2MMz0?t=140) | Parts | A folder tree stays beside the assembly. | Group legs, braces and mats. Selecting a row and picking in the model must resolve to the same ID. | Now |
| [03:35](https://youtu.be/dwTxcK2MMz0?t=215) | Exchange | Import and export sit with the model browser. | Label imported references with source, units and revision. Keep them separate from editable recipe geometry. | Next |
| [04:35](https://youtu.be/dwTxcK2MMz0?t=275) | Planes | A plane has an editable offset. | Offer deck, mean sea level and seabed as named datums. Show the sign and frame. | Next |
| [06:12](https://youtu.be/dwTxcK2MMz0?t=372) | Saved views | The presenter saves a camera pose to the Views list. | Pin an angle to a member, a Step and the exact revision. | Now |
| [06:40](https://youtu.be/dwTxcK2MMz0?t=400) | Section | A translucent plane shows a cut through the box. | Add a reversible waterline cut for Step s6. Keep the full model for calculations. | Next |
| [07:31](https://youtu.be/dwTxcK2MMz0?t=451) | Joints | Joint controls appear by the selected object. | Explore a constrained hinge preview only after the engine owns the motion. | Defer |
| [10:07](https://youtu.be/dwTxcK2MMz0?t=607) | Selection | The active selection tool changes what can be picked. | Let reviewers filter by member, Lift point or datum and cycle through overlaps. | Now |
| [11:18](https://youtu.be/dwTxcK2MMz0?t=678) | Measurement | Two picks produce a distance readout with a guide line. | Begin with named point-to-point distances. Show both endpoints and distinguish centreline distance from surface clearance. | Next |
| [13:28](https://youtu.be/dwTxcK2MMz0?t=808) | Units | A calculator opens beside the Move fields. | Accept explicit length units and preview the normalised input. Reject incompatible dimensions. | Next |
| [19:39](https://youtu.be/dwTxcK2MMz0?t=1179) | Extrusion | The tool offers a modelling mode choice. | Mark sketch studies clearly and require an explicit conversion before anything affects the take-off. | Later |
| [29:49](https://youtu.be/dwTxcK2MMz0?t=1789) | Pipe | A path preview exposes outer and inner diameters. | Sketch a tubular route with OD and wall validation. Keep it outside the structural model until mapped. | Later |
| [32:20](https://youtu.be/dwTxcK2MMz0?t=1940) | Pattern | Repetition previews a count and spacing. | Generate a row of temporary stools from a spacing rule and flag duplicate IDs. | Later |
| [42:31](https://youtu.be/dwTxcK2MMz0?t=2551) | Touch | Positioning and confirming a point are separate on iPad. | Offer an offset crosshair with explicit confirmation for crowded Lift points. | Next |
| [53:08](https://youtu.be/dwTxcK2MMz0?t=3188) | Projection | Sketch profiles overlap in the Project demonstration. | Project a footprint onto a named deck plane and retain its parent revision. | Later |
| [57:04](https://youtu.be/dwTxcK2MMz0?t=3424) | Diagnose | A nearly closed outline is being inspected. | Highlight open endpoints and report unsupported DXF entities before a study. Open lines remain legitimate sheet inputs. | Next |
| [57:17](https://youtu.be/dwTxcK2MMz0?t=3437) | Repair | The Heal panel offers a selected-edge operation. | Show the proposed gap closure, affected IDs and tolerance. Preserve the original and offer Undo. | Later |
| [59:51](https://youtu.be/dwTxcK2MMz0?t=3591) | Parameters | Two named values are linked through a relation. | Start with one named input and its dependent outputs. Defer user formulas until cycles and unit errors have tests. | Now |
| [1:01:42](https://youtu.be/dwTxcK2MMz0?t=3702) | Dimensions | Editing a dimension controls a line. | Let a jacket dimension open its existing recipe field. Label derived dimensions read-only. | Next |
| [1:06:41](https://youtu.be/dwTxcK2MMz0?t=4001) | Constraints | The sketch demonstrates parallel and perpendicular relations. | Test simple alignment hints before committing to a general constraint solver. | Defer |
| [1:11:45](https://youtu.be/dwTxcK2MMz0?t=4305) | History | Sketch and extrusion entries appear under a body. | Display the applied recipe revision and linked results together. | Now |
| [1:12:05](https://youtu.be/dwTxcK2MMz0?t=4325) | Rebuild | A hole appears after revisiting a sketch and advancing the history. | Compare an earlier review with the regenerated design. Require fresh results for changed inputs. | Now |
| [1:15:16](https://youtu.be/dwTxcK2MMz0?t=4516) | Families | The bin generator exposes a long feature history. | Build a fictional four-leg jacket family with explicit parameter bounds and a revision for each alternative. | Later |
| [1:19:45](https://youtu.be/dwTxcK2MMz0?t=4785) | Large models | The presenter orbits a repeated grid. | Benchmark picking and frame time on a fictional assembly before changing renderers. | Later |

## The first review

1. **Planner.** Select leg-1 in CAD and open Simulation. Pin the current angle. Name the pin “Lift-off check” and choose the linked Procedure’s s3 Hold. Review shows the member, Step, model revision and result source together.
2. **Reviewer.** Reopen the saved review on a fresh page. Choose the pin. Restore its CAD angle, then choose Open Step to pause at the start of the s3 Hold. Keep the member ID visible even if the film renderer only draws the jacket as one Actor.
3. **Designer.** Preview 65 mm. Read “All four legs” and compare mass, hook load and matching-run status. Discard leaves the pin current. Apply marks it historical. The previous note remains attached to the old revision.
4. **Reviewer.** Compare revisions. A changed design cannot inherit a green status or a solver field. Choose Create new pin to link the new inputs after inspection. The old pin stays readable.

## Requirements and tests

### RV-01 · Keep the selected member

**First dependency.** Reproduce the main failure, then evaluate the WS2 selection adapter independently. Use the existing model toolbar and Parts list. Both mouse and keyboard must identify the same part. Hover is transient. Escape clears the pin candidate.

**Pass** when CAD → Simulation → CAD preserves leg-1 across a reordered member list. Reject duplicate or missing IDs before rendering a highlight. Editing the applied recipe must clear the live selection or explicitly revalidate it against the new revision. A dirty field must survive a refused navigation. Test the real host as well as the adapter.

### RV-02 · Save a view with its evidence

**Depends on RV-01.** Add Pin view beside Fit and a Saved views list in Review. Save name, stable member ID, view kind, orientation, centre, zoom, linked Procedure ID and Step ID, phase, source revision and optional run identity. Carry snapshot inputs or a reproducible content identity along with the session revision. Two unrelated sessions can both say Rev 1.

**Pass** when a saved review reopens the same view and selection after reload. In a fixed 1440 × 900 viewport the selected endpoints should return within two CSS pixels. On resize preserve orientation and fit the selected member. A matching input with a missing run may restore geometry only. Mark the result unavailable. A different model or Procedure invalidates live navigation. A missing Step never falls back to Step 1. Reject malformed records without losing the open design. Existing reviews without pins load with an empty list.

### RV-03 · Visit the Step and compare revisions

**Depends on RV-02 and the linked compiler.** Add Open Step and Compare in Review. Resolve s3 by ID and its Hold by the compiled Timeline. Pause playback, display the matching Step and show the linked Actor. Changing Pace must still land at the Hold. Show a textual member reference if per-member rendering is unavailable. Do not infer member stress from a group overlay.

**Pass** when Discard leaves every value unchanged, Confirm applies exactly once, and a 65 mm edit reproduces the table above on the same fixture. Reject 850 mm, a stale preview and an ambiguous unit. Undo restores the old inputs. Re-enable a run only after matching its complete inputs. Save and reopen both notes without treating an old note as a current decision. Opening a pin must leave the Procedure, exported film and pacing gate unchanged.

### RV-04 · Inspect a section and measure two points

**Depends on RV-02.** Choose a model-space plane, flip the visible half and reset. Persist the display state. Begin measurement with two named endpoints, show their coordinate frame, units and separation, and allow Escape to cancel. Disable measurement in exploded views. A missing endpoint invalidates the readout.

**Pass** on a fictional 3 m by 4 m right triangle when the straight-line distance reads 5 m before and after orbit. Clipping must never change mass or solver inputs. This is a point measurement only. Swept clearance and contact checks need separate geometry and time validation.

### RV-05 · Check an imported outline

**Independent follow-up.** In 2D draft, list supported and skipped entities, detected units and open endpoints. Let a user zoom to a gap. Leave the source untouched. Use a fictional millimetre DXF containing a deliberate 2 mm gap, a valid open line and an unsupported curve. Expect a 0.002 m gap, an explicit skipped count and no silent repair. Require a separate action for any future repair.

## Delivery and boundaries

| Story | Source / coupling / verification / consequence / operations | Difficulty | Proof and stop condition |
| --- | --- | --- | --- |
| RV-01 | 0.3 / 1.1 / 1.0 / 1.0 / 0.6 | 4.0 | Automated host replay. Stop on ambiguous identity. |
| RV-02 | 1.0 / 1.5 / 1.4 / 1.5 / 0.9 | 6.3 | Automated file round-trip and image check. Stop on stale identity. |
| RV-03 | 1.0 / 1.8 / 1.7 / 1.8 / 1.1 | 7.4 | Automated revision and Timeline tests plus planner review. Stop on mismatched evidence. |
| RV-04 | 1.2 / 1.6 / 1.8 / 1.8 / 1.1 | 7.5 | Geometry specialist reviews fixtures. Stop at named point pairs. |
| RV-05 | 1.6 / 1.1 / 1.4 / 1.1 / 0.9 | 6.1 | Automated DXF fixtures. Stop at diagnosis. |

Estimates use five 0–2 factors from the engineering catalogue rubric. Revisit after the first fixture. RV-01 through RV-03 form the proposed first release candidate for local evaluation. No screen or window is added. Keep the canvas visible, give every action a keyboard path and text status, and use a collapsible inspector at narrow widths.

**Data boundary.** Store optional versioned review metadata with Files → Save review. Keep it outside the Procedure and generated geometry. Persist no array indices, transient face IDs, external paths or hidden model copies. Validate bounded names, finite values, known IDs and supported schema versions. Use the current design for analytical recomputation. Never execute imported expressions. Keep drawings separate until a sketch persistence design is approved.

**Implementation map.** Start in `src/viewer/lab/model.ts`, `workspace.ts` and `design.ts`. Compare WS2’s `wsPartsModel.ts`, `wsEdits.ts` and `wsReviewModel.ts` at 2fdf6e6. Test against `tests/linked.test.ts`, `tests/engineeringLab.test.ts` and `scripts/test-lab.mjs`. Preserve ADR 0011 and ADR 0005. Any new Procedure semantics require TypeScript and Rust parity with golden cases. No new Actions are proposed.

**Pilot target.** Ask five planners to reopen the saved lift-off view without coaching. At least four should reach the correct member and Hold within 30 seconds. All five should identify the stale solver case after the edit. Measure from opening the file to the correct paused Step. Record wrong turns separately. These are proposed thresholds. No user study has run.

**Optional kernel experiment.** Only if a concrete single-part need emerges, run the pinned Dart CLI offline against an original box, hollow tube and plate with one bore. Compare units, volume and bounds against analytical fixtures and the current solid path. Reopen STEP independently, track lost names, representation, runtime and failures. Include a deliberately unsupported geometry and a multi-occurrence assembly. Stop if the model silently becomes a mesh, loses required identities or produces an unreported discrepancy. Keep the experiment separate from the viewer. Require a dependency decision and notice review before integration.

## Evidence scope

The 82-minute walkthrough was sampled at five-second intervals with Reanimate, yielding 991 frames on ten contact sheets. Automatic captions helped locate examples. The 23 linked moments were separately sought in a muted Chromium player. These are tutorial observations, not hands-on tests of PaliCAD. CaptureAll covered the public site, guide, starter exercise, repository and kernel README plus three local app stages at 360, 768 and 1440 pixels. The study excludes signed-in pages, a full visual parity audit, touch-device validation and native engineering verification.

Retain reference images only in the private local study. The repository contains original analysis and timestamp links. Tutorial and product imagery belong to Brayden Nilsen. CaptureAll derives from Robo Capture by Jay / RoboLabs (robonuggets.com), CC BY 4.0.
