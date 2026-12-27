# Reproduce an engineering package

Proposed PRD and UI handoff · 27 December 2026 · Base 064b494 on codex/engineering-library

## Problem statement

A completed project can contain an approved calculation, a later as-built drawing, an earlier editable drawing and an identical attachment with a different name. Engineers need to know which revision they can use, which results they can reproduce and what still needs a decision. Copying a reference back onto the canvas would make a convincing but invalid benchmark.

## Solution

Extend [the existing Factory](spec.md) in the current workspace. Start with a fictional package containing a register, a source model, two drawing revisions, a load ledger and an issued control. The engineer can open a discrepancy, follow it to the original block or cell, change one proposed input and see exactly which pages and results need another check.

1. **Register → New run.** Choose project, phase, discipline, package, deliverable and revision. Show register date, issue status, as-built requirement and the source of that requirement. Default missing policy to unknown. Permit provisional work from a named earlier issue. Never silently substitute it for a required as-built. Keep drawings, calculations, specs, procedures and procurement engineering in scope. Show exclusions and ambiguous records in separate queues. Treat a PDF, its embedded file and the title inside that file as separate evidence. A wrong attachment leaves the PDF available for visual comparison and blocks the native claim.
2. **Run → Sources.** Select historical replay, independent reconstruction or frozen evaluation. Show native attachments and cross-references as a dependency tree. Separate a controlled reference store from generator inputs. Show prior exposure, duplicate content, model training eligibility and reasons for holds. Revoke a frozen claim if an answer was disclosed. Preserve the old result.
3. **Sheet manager → Rebuild.** Use one canvas with model and paper tabs. The left tree follows layout, viewport, block instance and source. The right inspector shows transforms, clip, frozen layers, units, plot setup, title attributes and unsupported entities. Highlight an unresolved object on every affected sheet. A missing parent, recursive insert, guessed scale or fallback font holds the affected result. Support keyboard selection and a text table for each visual comparison.
4. **Calculations → Explain difference.** Select a load case and field. Show source row, component list, formula, sign convention, coordinate frame, unit conversion, full precision, issued precision and residual. Link the corresponding object and Step. Distinguish exact, compatible with rounding, inconsistent and insufficient evidence. An engineer can propose a correction with a reason. Preserve controls and never choose a sign because it improves a score.
5. **Compare → Rerun affected.** Freeze candidate outputs before unlocking controls. Verify ordered sheet identities, reopen editable outputs, compare the original paper size and pixels, then show registered overlays separately. Offer synchronized zoom, blink, difference mask, dimension and title tables. Report missing and extra sheets. Confirm that cancellation retains the last complete revision. Reopen the same run after restart.
6. **Runs → Scope.** Drill from phase totals to individual evidence. Track register rows, distinct identities, matched files, native dependencies, reopened pages, calculated fields and exact comparisons separately. Export a review bundle with manifests, unresolved items, revisions and run history. No copied approvals, stamps, technical issue or automatic client delivery.

## User stories and vertical tickets

Tickets 01–25 stay in force. The [review matrix](review-matrix.md) maps existing controls. Each new ticket below has a positive and negative demonstration, including what the user can do next.

- [26 · Select an applicable revision](../../.scratch/engineering-factory/issues/26-select-an-applicable-revision.md) · 7.6/10.0 · As a document controller, I want to continue from an earlier issue while seeing which deliverables require as-built evidence.
- [27 · Reopen nested block placements](../../.scratch/engineering-factory/issues/27-reopen-nested-block-placements.md) · 8.4/10.0 · As a CAD engineer, I want to trace a misplaced item through its complete chain of block instances.
- [28 · Recover and verify paper viewports](../../.scratch/engineering-factory/issues/28-recover-and-verify-paper-viewports.md) · 9.0/10.0 · As a drafter, I want to see which model objects survive the true paper clip.
- [29 · Verify a title block against the register](../../.scratch/engineering-factory/issues/29-verify-a-title-block-against-the-register.md) · 8.1/10.0 · As a checker, I want to compare title attributes and revision history before accepting a plotted sheet.
- [30 · Explain a calculation discrepancy](../../.scratch/engineering-factory/issues/30-explain-a-calculation-discrepancy.md) · 9.2/10.0 · As an analysis engineer, I want to distinguish rounding effects from a missing component or coordinate convention.
- [31 · Rebuild and compare one package](../../.scratch/engineering-factory/issues/31-rebuild-and-compare-one-package.md) · 9.8/10.0 · As a lead engineer, I want to rerun a coordinated package without leaking the issued answer.
- [32 · Audit reproduction across a project phase](../../.scratch/engineering-factory/issues/32-audit-reproduction-across-a-project-phase.md) · 9.7/10.0 · As a project engineer, I want to find every remaining source and verification gap by discipline.

### Acceptance walkthrough for the first build

1. Import the fictional register through tickets 01 and 26. Show a required as-built drawing with only a prior issue available and a calculation that does not require an as-built. Preview the filename span independently of its revision. Reopen the run and verify both choices survive.
2. In ticket 30 show the two conflicting tables alongside the workbook. Each result links to its own page, cell or table. Leave both candidate values visible even when one agrees exactly. Offer **Request clarification** and **Propose basis**. Store a local draft, with no outbound message.
3. Make a new attempt using a replacement source. In ticket 31 invalidate dependent Steps, plots and calculations only. Cancel once and retry. Verify the prior evidence remains readable. In ticket 32 inspect both attempts from phase scope and export the unresolved decisions.
4. Record a keyboard walkthrough, a screenshot of the unresolved case and a machine-readable result. Test that the same evidence and holds appear in a floating window, on reload and through MCP. Reject an MCP request to approve or silently substitute an issue.

## Implementation decisions

Use the [domain proposal](domain.md) for identities, [glossary](../GLOSSARY.md) for language and [standards](../CODING_STANDARDS.md) for implementation. Share selection and history across existing docked and floating windows. Reuse the permanent screen registry, favourite behaviour and reload URL. Keep a Procedure authoritative for authored Steps. Separate suggestions with assumptions from deterministic geometry and arithmetic. A worker can return evidence or a review hold. It cannot approve work.

The review contract binds project, phase, register row, revision, mode, source digests, dependency graph, engine versions, model and adapter digests, configuration, output digests and score definitions. Each field carries its value, units, origin and missing reason. Use a distinct immutable attempt ID for every rerun and a parent ID for corrections. Bind a decision to the reviewed digest. Any changed dependency invalidates descendants before displaying new results. An interrupted or stale worker cannot overwrite a later attempt.

Expand with a read-only manifest adapter and fictional fixtures. Migrate one package end to end while retaining old review links. Compare old and new paths for identity, order, bounds, discrepancy explanations and hold behaviour. Retire duplicate readers only after a successful reopen, cancellation and rollback drill. Preserve original evidence. MCP and UI must enforce the same permissions and return the same structured results for the same attempt. Do not expose arbitrary filesystem reads.

## Testing decisions

First demonstration pairs ticket 01 with 26. Choose a required as-built drawing that is missing and an approved calculation with no such requirement. Continue provisionally, restore the drawing, rescan and verify that the calculation stays pinned. Then use mirrored nested blocks, a non-rectangular clip, reordered sheets, a missing font, a rounded component ledger and one incorrect coordinate sign. Verify via the user action and independent readers. Exercise denied access, no matches, conflicts, paused work, cancellation, restart, stale results, retries and duplicate inputs.

A 100% package requires complete verified scope, zero missing or extra identities, exact native entity and attribute checks under a declared equivalence policy, exact original plots under a pinned renderer and exact required calculations with independent evidence. Byte identity has its own hash test. A translated overlay, amount within a rounding bound, average ink overlap or model task accuracy never substitutes for a pass. Missing evidence is visible in the denominator. Report shared-template results separately. Disclosed data is never a new blind case.

## Out of scope

Field approval, fabrication or installation instructions, commercial files, copying signatures, reverse fitting to issued values, publishing tickets and deployment. Dynamic validation needs independently supplied histories and qualified review.

## Further notes

For UI development use fictional fixtures only. Start from the existing workbench. Return a gap map against tickets 01–32 with observed behaviour, code path, blocking evidence and the next test. Inspect the private results only in the authorized local engineering workspace.
