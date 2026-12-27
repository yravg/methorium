# 15 · Prepare an engineering procurement pack

**Location** — Procurement engineering > Technical pack

**Story** — 15 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 02

**Status** — Needed · local proposal

**Difficulty** — 6.9/10.0. Mapping item identities and unit conventions needs discipline review.

**Contributions** — source uncertainty 1.7, coupling 1.3, verification 1.3, consequence 1.5, operations 1.1.

## What to build

As a procurement engineer, I want to link MR, MTO, technical bid evaluation, specifications, datasheets and substitutions to affected components so that technical requirements survive revision without commercial data being ingested.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Procurement engineering.
- [ ] Change a material grade, run a quantity delta and review a technical deviation. Verify commercial fields and unrelated correspondence stay excluded.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Require discipline approval for technical substitution. Block automatic purchasing or award.

See [review matrix](../../../docs/engineering/review-matrix.md) row 15 for the control, negative test and stop condition.
