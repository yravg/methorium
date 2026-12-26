# Engineering Factory for Methorium

Design proposal · 26 December 2026

**Start with a planned deliverable.** An engineer selects a line in the deliverables register and chooses **New run → Find precedents and missing inputs**. The first result answers three questions. What was issued on comparable work? Where is the supporting evidence? What still needs an engineer's decision on this job?

The pattern comes from [Warp's walkthrough at 46:19](https://www.youtube.com/watch?v=xOApfT-zMQ0&t=2779s) and the [Open Factory Spec](https://github.com/warpdotdev/open-factory-spec). Warp's [definition](https://github.com/warpdotdev/open-factory-spec/blob/main/docs/factory.md) and [worker model](https://github.com/warpdotdev/open-factory-spec/blob/main/docs/workers.md) are useful references. The design below is a Methorium proposal. No Warp service, account, cloud runner or specification compatibility is required.

## A first run an engineer could use

Take a fictional planned jacket installation Procedure. The engineer chooses its register row and a project-specific design basis. Snapshot the register file, revision, sheet and row. Check whether another title has the same number. A conflict stops routing until document control resolves it. If clear, find previous packages across permitted projects and show their applicability separately from their issue status.

```text
Register row + current project basis
              |
       Resolve identity ── conflict ──> Document control
              |
     Select evidence and record assumptions
              |
              +-- Native drawings   CAD title block, sheet, units, external references
              +-- Calculations      model input, report, load case and result version
              +-- Specifications   applicable clause, revision, exceptions
              +-- Materials        MR lines, MTO quantities, TBE deviations, vendor data
              +-- Procedure        steps, cited drawings and unresolved assumptions
              |
      Independent consistency checks
              |
    Engineer reviews one revision-bound package
              |
        Accept a Proposal or request a change
```

Only run relevant branches. A materials-only request does not need film rendering. For a Procedure, record an accepted edit as a Proposal against the exact Procedure version, then compile and recheck the existing gates. A model cannot write a Procedure, silently change an Assumed value, approve a design or clear an export block. A reviewer can reject a precedent without rejecting the current run.

If a drawing changes, show the affected calculation inputs, material lines and Procedure Steps. Keep the prior package readable. Mark dependent results stale and reuse only results whose complete set of inputs and tool versions still match.

## What belongs on each surface

| Surface | First useful interaction |
|---|---|
| New run | Pick a project, register snapshot, one row or package, permitted sources and requested outputs. Preview the work and the references before dispatch. |
| Runs | Open the live record, filter held work, inspect dependencies or compare two runs side by side. Retrying a stage keeps the original attempt. |
| Blueprint | Read a graph with parallel branches and review points. Selecting a node opens Config, Runs, evidence, inputs and outputs. Clicking a drawing opens CAD with the selected sheet and revision intact. |
| Workers | See each specialist's input contract, model or deterministic tool, permitted data, output contract, time limit and reviewer. |
| Automations | A register revision or replacement file proposes a change review. Coalesce repeated events by project, document, revision and content hash. Default to manual starts. |
| Scores and Scorers | Show each rule, its evidence, pass, fail or unknown, and which rule prevented progress. A high aggregate cannot cancel a missing revision or failed calculation. |
| Metrics | Track unique registered documents, matching revisions, verified page references, native source coverage, open holds by cause, reviewer corrections and elapsed review time. Show the denominator and snapshot date. |
| Benchmarks | Replay a frozen set of previous packages with their answers hidden. Compare the current method, a simple baseline and a proposed model on identical data. |
| Self-improvement | Turn an accepted correction into a proposed rule, test or training example. Show regressions and require review to promote a version. Keep rollback available. |
| Factory definition | Version the blueprint, worker contracts, allowed transitions and mandatory checks. Show diffs and offer a dry run before enabling a change. |
| Factory settings | Set project access, storage roots, allowed models, budgets, retention and reviewer roles. Keep credentials outside versioned definitions. |

The UI can group these into **Work** (New run, Runs, Metrics), **Design** (Blueprint, Workers, Automations), **Quality** (Scores, Benchmarks, Self-improvement) and **Administration** (Definition, Settings). Preserve CAD as the main drawing surface. A run should deep-link to the relevant sheet or Step and return to the same evidence pane. Reuse the host's permanent screen identifiers and window behaviour when adding real screens.

## Implementation sequence

1. **Read-only review preview, available in this branch.** Use `scripts/engineering/library.py` for local register indexing and `run.py` for deterministic previews. `history.py` replays a snapshot, checks each recorded result, keeps distinct versions in a private SQLite database and reports the number of rows with candidates, page markers and open holds. These tools do not execute the proposed checks. The private pilot also extracts PDF pages, reads native drawing text and ranks candidate precedents. A page containing a number and revision is a lead for a reviewer. The first occurrence can be a cover letter.
2. **Local runner, proposed.** Store private SQLite tables for definitions, runs, attempts, evidence, artifacts, findings and review decisions. A run has an immutable ID, a parent run ID for retries, an input fingerprint and a definition version. Append transitions with a monotonic sequence. A worker claims an attempt with an expiring lease, writes to a temporary directory and publishes a verified result once. An interrupted attempt cannot become a completed package. The UI reads a run summary and a stream of events.
3. **Engineering checks, proposed.** Require a current project basis before any calculations. Validate reference identity, revision, scale, units, coordinate frame, drawing dependencies, issue status and scope. Flag missing support, contradictory values and unmatched MTO lines. Put independent checks after generation. Human reviewers control applicability, acceptance and issue decisions.
4. **Controlled learning, proposed.** Start with retrieval and a title classifier. Keep facts, dimensions, acceptance criteria and live revision states in the source library. Split benchmarks by document family, phase and project, including cancelled, stale, incomplete and confusingly similar cases. Measure top-three relevant precedents, wrong-revision rate, unsupported claims, per-class recall and reviewer effort. Never use held-out corrections for training until a new test set is frozen.

## Reuse existing work carefully

The current branch already has [linked CAD, Simulation and Procedure](../adr/0011-upstream-cad-simulation.md), [separate physical studies](../adr/0012-transient-impact-and-local-solids.md) and [export gates](../adr/0005-export-gated-by-pacing-verification.md). Separate work at `29585bf` includes `docs/ASSISTANT.md`, `docs/REVIEW_RECORD.md` and `docs/EXPORT_POLICY.md`. Inspect with `git show 29585bf:docs/REVIEW_RECORD.md`. The review record is session-scoped. Its file checks and explicit limitations are useful for a future durable run record. The separate workspace integration has a revision-aware host contract in `src/viewer/lab/wsContract.ts`. Check the integration revision before joining it. Keep private source material out of the fictional viewer, browser storage and public assets.

**First acceptance test.** Run the same fictional input twice and get the same evidence fingerprint. Change one drawing revision and see the dependent output held. Give two different titles one number and see both source rows with no automatic selection. Remove the PDF and retry without losing the previous record. An engineer should be able to inspect every claim, reject a precedent and resume without touching unrelated work.
