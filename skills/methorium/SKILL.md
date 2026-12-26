---
name: methorium
description: "Use for Methorium (also typed methroium) capability audits, engineering factory benchmarks, product specs, difficulty scoring, vertical tickets and controlled implementation. Tracks working, experimental, next and missing features across branches."
---

# Methorium

Find the actual checkout with git rev-parse --show-toplevel. In a linked worktree check git worktree list before assuming which source or feature set is present. Start with AGENTS.md and docs/handoff/engineering-library.md. For a catalogue query use the engineering-library checkout that contains this skill. Run the following from its root.

```sh
python3 skills/methorium/scripts/catalog.py check
python3 skills/methorium/scripts/catalog.py list
python3 skills/methorium/scripts/catalog.py next
```

The implementation inventory is docs/engineering/capabilities.json. The proposed workflow lives in docs/engineering/spec.md. Individual proposals live in .scratch/engineering-factory/issues. Use the path reported by the catalogue. Never use a feature branch as evidence that main has its functionality. Verify its commit and inspect its tests. Cite the actual revision and evidence. Reconcile new branches and owner corrections before treating a record as current.

## Choose the work

- **What exists or what is next?** Report baseline, feature branch, research only, next, needed and blocked separately. For a named capability return the path, evidence limit, dependencies and next check. “Coming soon” is ordering, with no implied date or release commitment.
- **Spec or tickets**. Follow the spec-and-tickets playbook of mattpo-mode if installed. Reuse the existing glossary and standards, put proposed relationships in the domain proposal, then define the user outcome, numbered stories, test boundary, exclusions and risks. Use one demonstrable workflow per ticket, with a stable ID, location, controls, acceptance checks, dependency edges, failure behaviour, proof, difficulty, automation boundary and stop condition. Keep tracker publishing separate from writing the local drafts.
- **Automode**. Choose the best supported reversible path within the user's current scope. Work on the first unblocked outcome, state assumptions, test a negative case first, implement, verify through the same public boundary, and record findings. Stop only the dependent path when evidence is missing. Continue independent work. A high score alone does not require permission. Do not imply engineering sign-off, field issue, data sharing or deployment. Honour explicit directions and repository publication rules.
- **Benchmark**. Use docs/engineering/engine.md and the private run index in the handoff. Isolate raw attachments, separate original replay, withheld predictions and later diagnostics. Lock inputs, executable versions, model, prompts, outputs and denominator before revealing originals. Treat an exact duplicate model under a new name as overlap. Count abstentions and unmatched pages. Keep missing values unknown. Report model predictions, deterministic calculations, retrieved data and human work separately.
- **Implementation**. A Procedure remains the editable source. AI proposes Procedure patches and assumptions. Keep CAD evidence, review decisions and published issue status distinct. Preserve the TypeScript and Rust parity requirement, review gating and native source boundaries in AGENTS.md.

## Record and verify

Use the rubric in docs/engineering/spec.md. Record difficulty with one decimal from 0.0 to 10.0 and give the reason. Record expected versus actual behaviour, fixture, command, version and revision. A successful import, a rendered view and an approved result are three distinct claims. Update the inventory and related ticket with fresh evidence. Move a proposal to implemented only on the verified revision. Keep company content and actual models in the private run folder. Report spec coverage and standards conformance separately, including untested paths. Run the catalogue check and relevant project tests. Leave a portable handoff.
