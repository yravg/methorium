# Proposed engineering relationships

The [glossary](../GLOSSARY.md), [current domain model](../DOMAIN_MODEL.md) and [implementation standards](../CODING_STANDARDS.md) remain authoritative in their own areas. The review terms and coding guidance in those files remain proposals.

## Identity and relationships

- A run binds a project-local identity, scope, mode, register snapshot, owner and blueprint revision. Reusing the same deliverable number in another project must not join the records.
- A deliverable revision references one or more source revisions. An embedded source records its parent digest, member index, format, member digest and project permission. Extraction never grants rights to train.
- A model assembly has an explicit selected variant and omitted items. Coordinates carry length units, orientation, datum and transformation history. A geometry fingerprint groups exact normalized copies. A discipline reviewer groups related but nonidentical designs.
- A Procedure contains ordered Steps. A Step can span multiple sheets. A sheet can contain multiple Steps. Stage identity belongs to the analysis case and can differ from the Step number. A camera view can exist without an analysis stage.
- A calculation case binds its action, mass basis, input revisions, constraints, model, solver, assumptions and outputs. A plotted value points to its case, units, location and formatting rule. Missing, inapplicable, withheld and numerical zero are distinct.
- Each finding links to affected revisions and its review history. Changing an input invalidates dependent cases, values, drawings, film and review decisions while preserving prior evidence.

## Transitions

Draft → inputs bound → computed or blocked → independent check → review candidate. A rejected finding or input change sends the affected branch back to draft. Cancel and retry create recorded attempts. Issuance belongs to an authorized document-control process. No transition here issues a document.

A blind benchmark locks a split, input list, model, prompts, generation code and output fingerprints before reference access. Revealing a reference closes the trial. Later work receives a new record marked as diagnostic. A fresh test requires genuinely withheld evidence. Replay has its own metric and cannot replace blind generation.

## Ownership

The Procedure owns the sequence. Native design sources own engineering inputs. A qualified computation owns numerical results. A plot configuration owns display precision. A reviewer owns a decision. A run ties these records together without overwriting any of them.

## Source-to-sheet review (proposed)

An assembly member binds its source revision, member ordinal, two joint identifiers, offsets, section group and ordered segments. A section profile can identify a shape while its orientation remains unknown. Persist both states. A derived projection identifies the member, representation, coordinate transform and layout origin. Store geometry and placement evidence independently. A visual estimate of a Stage position is never a hook history.

A ledger row belongs to one calculation condition and identifies the source sheet and cells or the source table and row. Preserve the published control and independently computed value. An exact comparison, a discrepancy consistent with rounding and an unresolved discrepancy are distinct outcomes. Document precision cannot turn missing data into a zero.

A drawing comparison binds the ordered sheet identities, renderer, resolution, title and body regions, input digests and method. Page order alone yields an ordinal diagnostic. Missing or duplicated sheets prevent a completeness claim. Preserve the original denominator when evidence is absent. A run may have exact source fields and no exact sheets.

An interrupted attempt has no completed score. Retry preserves its lineage. A model suggestion must agree with independent source identity and geometry before entering a verified assembly. Review hold remains until a reviewer resolves stale or missing evidence. A model checkpoint decision has no power to issue a drawing.

## Reproduction proposal

Each register row records a separate as-built requirement (required, unnecessary or unknown), its evidence and the issue selected for this purpose. An earlier issue can enter provisional review. Only evidence meeting the stated requirement can resolve that hold. Keep revision labels opaque, including leading zeros. Match by project and phase before document, issue and role.

A layout owns ordered review sheets through verified sheet identities. A viewport references model geometry through its target, view direction, twist, display centre, scale, clip and layer state. A block instance points to one definition and its parent. Cycles, missing definitions and conflicting owners are unresolved. A calculation field references its load case, frame, source terms and independent control. Revising a source invalidates dependent results and prior decisions on those results. A rerun preserves its parent.
