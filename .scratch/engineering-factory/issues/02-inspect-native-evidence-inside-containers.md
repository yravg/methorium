# 02 · Inspect native evidence inside containers

**Location** — Sources > Discover attachments

**Story** — 2 in the [proposed specification](../../../docs/engineering/spec.md)

**Blocked by** — 01

**Status** — Next · local proposal

**Difficulty** — 6.4/10.0. Recursive provenance and duplicate handling span multiple formats.

**Contributions** — source uncertainty 1.7, coupling 1.2, verification 1.3, consequence 1.2, operations 1.0.

## What to build

As a document controller, I want to inventory selected PDF attachments and archives before opening them, recover native inputs by hash and quarantine reference deliverables so that a drawing inside a PDF is findable without leaking answers.

## Acceptance and proof

- [ ] Complete the workflow with a named fixture, a source revision and a visible result in Sources.
- [ ] With a fictional container, verify the native, transmittal, changed revision, unsafe name and nested archive take distinct routes. Repeat without duplicates.
- [ ] Verify failure through the same user action. Record the actual postcondition, fixture, command, environment, revision and remaining limitations.
- [ ] Check keyboard access, explicit units where applicable and status without relying solely on colour.

## Automation and stop condition

Use automode for local edits and reversible checks inside the current authorization. Stop extraction on uncertain ownership, unsupported compression, path escape or decompression limit.

See [review matrix](../../../docs/engineering/review-matrix.md) row 02 for the control, negative test and stop condition.
