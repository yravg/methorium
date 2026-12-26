# Proposed engineering relationships

The [glossary](../GLOSSARY.md), [current domain model](../DOMAIN_MODEL.md) and [implementation standards](../CODING_STANDARDS.md) remain authoritative in their own areas. This proposal leaves those files unchanged.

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
