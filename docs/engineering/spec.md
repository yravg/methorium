# Methorium Engineering Factory

Proposal for review · Local ticket drafts · 26 December 2026

## Problem statement

An engineer needs to turn one controlled deliverable request into a coordinated drawing set, technical calculations and a Procedure. A package can have the right number of sheets while losing the last operation. A second model can look independent because the filename changed. A spreadsheet can contain several valid weights for different purposes. These errors should be visible before an engineer relies on the work.

## Solution

Start with **Register → New run**. Select a revision and scope. The source drawer reveals native attachments, unresolved references, possible duplicates and conflicting variants. An engineer chooses the applicable basis. A split view connects the model, calculation and ordered Steps to the plotted sheet. Selecting a discrepancy focuses the associated evidence. A correction produces a proposed patch and a visible list of stale outputs. Run only the affected checks. The issued original and frozen model prediction remain intact.

Start with one fictional end-to-end demonstration. Select an existing register row, bind one native assembly, correct a missing final Step, recompile the drawing map, recompute one affected test calculation and inspect a before-and-after result. Prove cancellation and stale-state handling before extending the workflow.

## User stories

1. As a document controller, I want to select one MDR or MEDR row and revision, choose new design, blind benchmark or historical replay and bind the drawing, Procedure and calculations so that every output has a traceable source and purpose.
2. As a document controller, I want to inventory selected PDF attachments and archives before opening them, recover native inputs by hash and quarantine reference deliverables so that a drawing inside a PDF is findable without leaking answers.
3. As a structural engineer, I want to inspect the assembly hierarchy, visible alternatives, counts, bounds, transforms, units and omitted branches, then confirm one configuration so that two valid submodels cannot be silently combined.
4. As an installation engineer, I want to insert, split, move, pair or undo Steps, map distinct analysis stages and recompile linked sheets and calculations so that a missing last Step is detected before export.
5. As a checker, I want to seal an input manifest and predictions, then reveal the reference with synchronized zoom, overlay and ink difference views so that I can locate lost information without rewarding blank margins.
6. As a weight engineer, I want to select a versioned WCR, map gross mass and coordinates, inspect exclusions, convert axes and compare both bases and rounding policies so that transport supports and pile weights cannot become suspended mass.
7. As a designer, I want to pick a component or dimension and jump to the corresponding native object, cell, Step, calculation case and sheet viewport so that I can audit a number without searching unrelated folders.
8. As a CAD lead, I want to validate layouts, units, Xrefs, fonts, SHX files, blocks, scales, lineweights and plot styles before plotting so that a missing dependency is visible before issue.
9. As a drafter, I want to place plan, elevation, section and detail views with snap, datum, layers, dimensions, leaders, symbols, notes, revision clouds and a title block so that I can repair a drawing while keeping model links.
10. As an analysis engineer, I want to bind a specific structure, WCR, load cases, solver version, settings, input decks and outputs to one revision so that I can distinguish a solved case from a template or screenshot.
11. As a lifting engineer, I want to review lift points, hook geometry, sling topology, joint and member checks, CoG cases and governing loads with the design basis attached so that I can challenge each reaction and gear selection independently.
12. As a marine engineer, I want to link each stage to a solved attitude, ballast, vents, flooding, environment, crane motion, clearances, hook histories and transfer events so that I can separate physical results from a camera illustration.
13. As a foundation engineer, I want to connect target grid, bathymetry, tolerances, soil basis, mudmat and foundation checks to the last Step so that the last visible position is never mistaken for acceptance.
14. As a discipline engineer, I want to produce a revisioned workbook, editable report and PDF with formulas, case links, appendices, contents and template styles so that someone else can reproduce the numbers and the pagination.
15. As a procurement engineer, I want to link MR, MTO, technical bid evaluation, specifications, datasheets and substitutions to affected components so that technical requirements survive revision without commercial data being ingested.
16. As a checker, I want to anchor a redline to a revision, sheet, Step or calculation field and record disposition with author and date so that a change has a named reviewer and visible history.
17. As a document controller, I want to check selected output completeness, authorization, revision history, signatures, recipients, revocation and distribution scope so that review drafts cannot be confused with issued work.
18. As a lead engineer, I want to expand one registered scope into drawing, calculation, Procedure, film, procurement and review branches with declared inputs and responsibilities so that I know which output to rerun after a change.
19. As an administrator, I want to preview a versioned trigger, access policy, model, compute budget, retry limit and change diff before enabling a run so that I can automate repeatable work without hidden side effects.
20. As a quality lead, I want to inspect per-worker elapsed time, cost, inputs, retries, failures and exact versus diagnostic metrics by revision so that I can trace a score to its denominator and evidence.
21. As a model steward, I want to turn a consented correction into a candidate example, group related geometry, retrain locally and compare against unopened benchmarks so that a better score reflects independent performance.
22. As an engineer, I want to open numbered screens with favourites, floating, docking, minimize, maximize, resize and a stable r= link so that I can compare evidence on multiple displays and return to the same view.
23. As a planner, I want to link a finding or delayed technical approval to a schedule milestone and compare recovery scenarios so that I can see timing consequences before changing the live schedule.
24. As an installation lead, I want to compare synchronized equipment positions, camera views, warnings, captions and draft field packs against the same solved case so that the team can distinguish a visual study from validated playback.
25. As a discipline lead, I want to register one additional engineering workflow with its own source roles, units, native importer, deliverables, checks and reviewer so that the same app can support other disciplines without borrowing unsuitable lift rules.

## Implementation decisions

- The accepted glossary and Procedure contract remain in force. The [proposed domain extension](domain.md) describes the new identities and review states. The [engine assessment](engine.md) covers implementation options. Work from the [existing inventory](capabilities.json) before adding a duplicate tool.
- Reuse the current compilation and validation boundary. Keep CAD and solver adapters outside the deterministic core. Persist immutable run inputs and output digests in the private project store. Return AI suggestions as Procedure patches and assumptions. The engineer chooses whether to apply a patch.
- Make the source panel, Steps, calculations and sheets views of one revision. Show reviewer identity, status, units, affected branches and source location at the point of use. Require explicit transitions between historical replay, blind testing, post-comparison work and new design.
- Keep specialist tools in contextual inspectors. Use permanent screen numbers, a favourite star, window management, shareable screen navigation and keyboard equivalents. Do not encode project data in a shareable URL. No screen numbers are reserved by these drafts.
- Extend the system alongside current review flows. Migrate only one family after tests prove parity. Retain legacy readers and previously saved reviews until the last dependent workflow and rollback path have been checked.

## Native review workflow

Use the [review matrix](review-matrix.md) for the proposed controls and failure paths. Start with tickets 01, 02, 03, 04, 06 and 07 using one fictional member and two revisions. The engineer traces a changed section through the assembly, subtotal and sheet. A superseded input must make the old result stale. Cancellation restores the prior selection without changing the original. Extend to a second family only after the first complete round trip. Keep older readers until every migrated record has source links and a verified replay.

## Testing decisions

Test through the engineer's workflow. Enter a known fixture at the register, save, reload and compare the emitted package and review record. Retain a separate failure fixture for each ticket. Mirror the existing schema, linked compilation, golden parity, review history and file exchange tests. Include missing and extra pages, unsupported native entities, wrong units, negative coordinates, duplicate geometry, supersession, missing hooks, stale results, empty permissions and repeated clicks.

An independent checker owns the accepted calculation oracles and tolerances. Keep raw-versus-rounded, label-versus-value, coordinates-versus-camera and artifact-versus-rendered-output scores separate. Freeze the original metric contract before unblinding. Include skipped pages and withheld results in coverage. No automated score grants permission to issue.

## Ticket order and difficulty

These are initial engineering estimates from 0.0 to 10.0. Rate source and format uncertainty, coupling, verification effort, consequences of error and operational complexity from 0 to 2 points each. Add the five contributions and record one decimal. Revisit after the first measured fixture. **Auto** means reversible implementation, local tests and reports within the current scope. **Assisted** means the model can prepare diagnostics and tests while a specialist validates the underlying method. Both stop at a ticket's explicit boundary. The score does not grant release authority.

| Workflow | Difficulty | Mode | Blocked by | Priority |
|---|---:|---|---|---|
| [01 · Start from a controlled register row](../../.scratch/engineering-factory/issues/01-start-from-a-controlled-register-row.md) | 4.6 | Auto | None | Next |
| [02 · Inspect native evidence inside containers](../../.scratch/engineering-factory/issues/02-inspect-native-evidence-inside-containers.md) | 6.4 | Auto | 01 | Next |
| [03 · Choose one structural variant](../../.scratch/engineering-factory/issues/03-choose-one-structural-variant.md) | 7.1 | Auto | 02 | Next |
| [04 · Correct an incomplete Step and stage map](../../.scratch/engineering-factory/issues/04-correct-an-incomplete-step-and-stage-map.md) | 5.8 | Auto | 01 | Next |
| [05 · Inspect a held-out run side by side](../../.scratch/engineering-factory/issues/05-inspect-a-held-out-run-side-by-side.md) | 5.9 | Auto | 01 | Next |
| [06 · Trace weight and centre of gravity](../../.scratch/engineering-factory/issues/06-trace-weight-and-centre-of-gravity.md) | 7.3 | Auto | 02 | Next |
| [07 · Find a source from a drawing object](../../.scratch/engineering-factory/issues/07-find-a-source-from-a-drawing-object.md) | 6.7 | Auto | 03, 04 | Needed |
| [08 · Restore a native plotting environment](../../.scratch/engineering-factory/issues/08-restore-a-native-plotting-environment.md) | 8.4 | Assisted | 02 | Needed |
| [09 · Edit a linked sheet and dimension](../../.scratch/engineering-factory/issues/09-edit-a-linked-sheet-and-dimension.md) | 8.0 | Assisted | 07, 08 | Needed |
| [10 · Bind load cases and solver evidence](../../.scratch/engineering-factory/issues/10-bind-load-cases-and-solver-evidence.md) | 8.3 | Assisted | 03, 06 | Needed |
| [11 · Check lifting reactions and rigging](../../.scratch/engineering-factory/issues/11-check-lifting-reactions-and-rigging.md) | 9.4 | Assisted | 10, 04 | Needed |
| [12 · Verify upending stage histories](../../.scratch/engineering-factory/issues/12-verify-upending-stage-histories.md) | 9.8 | Assisted | 11 | Needed |
| [13 · Review set-down and support transfer](../../.scratch/engineering-factory/issues/13-review-set-down-and-support-transfer.md) | 9.6 | Assisted | 12 | Needed |
| [14 · Produce a traceable calculation book](../../.scratch/engineering-factory/issues/14-produce-a-traceable-calculation-book.md) | 7.8 | Auto | 06, 10 | Needed |
| [15 · Prepare an engineering procurement pack](../../.scratch/engineering-factory/issues/15-prepare-an-engineering-procurement-pack.md) | 6.9 | Auto | 02 | Needed |
| [16 · Review and close a finding](../../.scratch/engineering-factory/issues/16-review-and-close-a-finding.md) | 6.5 | Auto | 04, 05 | Needed |
| [17 · Package a controlled issue candidate](../../.scratch/engineering-factory/issues/17-package-a-controlled-issue-candidate.md) | 8.6 | Assisted | 09, 14, 16 | Needed |
| [18 · Inspect a multi-output blueprint](../../.scratch/engineering-factory/issues/18-inspect-a-multi-output-blueprint.md) | 6.8 | Auto | 01, 04 | Needed |
| [19 · Control factory policies and automations](../../.scratch/engineering-factory/issues/19-control-factory-policies-and-automations.md) | 7.6 | Auto | 18 | Needed |
| [20 · Measure runs and investigate scores](../../.scratch/engineering-factory/issues/20-measure-runs-and-investigate-scores.md) | 6.3 | Auto | 05, 18 | Needed |
| [21 · Evaluate a proposed model improvement](../../.scratch/engineering-factory/issues/21-evaluate-a-proposed-model-improvement.md) | 8.1 | Assisted | 16, 20 | Needed |
| [22 · Work across docked engineering windows](../../.scratch/engineering-factory/issues/22-work-across-docked-engineering-windows.md) | 6.7 | Auto | 01 | Needed |
| [23 · Preview the impact on milestones](../../.scratch/engineering-factory/issues/23-preview-the-impact-on-milestones.md) | 6.4 | Auto | 16 | Needed |
| [24 · Rehearse a verified Procedure](../../.scratch/engineering-factory/issues/24-rehearse-a-verified-procedure.md) | 7.7 | Auto | 04, 10 | Needed |
| [25 · Qualify another discipline and file family](../../.scratch/engineering-factory/issues/25-qualify-another-discipline-and-file-family.md) | 7.9 | Auto | 02, 10, 20 | Needed |

Next means proposed first, without a promised date. Start with 01. After it passes, 02, 04, 05, 18 and 22 have no remaining prerequisite. Prioritize 02, 04 and 05 for the first review path. A proposed milestone is not a deployed feature.

## Out of scope

No issue-tracker publication, commercial procurement, production approvals, live schedule edits, external training uploads, unattended engineering release, compliance claim or licensed-software purchase. Original project material remains outside version control.

## Further notes

The [factory proposal](../design/engineering-factory.md) covers navigation and run concepts. The UI workshop is independent. Adapt its mock-ups only after checking the actual integrated revision. Recheck changes in baseline, workspace and demonstration branches before estimating implementation effort.

## Package reproduction

See the [reproduction PRD](reproduction.md) for the revision policy, native replay and reconstruction workflow and the next seven proposed tickets.
