# Engineering library and review runs

> **Continue prompt**
> Resume Methorium on branch `codex/engineering-library`. Read `AGENTS.md`, this handoff and `docs/design/engineering-factory.md`. Verify the private run 001 record as described below. Start with the open configuration and transfer questions in the review register. Look for current evidence before preparing a separate revision. Preserve the original drafts, the UI worktree and the distinction between historical records and current design inputs. No automated issue or training on unchecked results. Keep all operational data outside Git. Run `python3 -m unittest discover -s scripts/engineering`, `npm test` and `npm run build`. Inspect the staged files before pushing the topic branch.

## Status on 26 December 2026

| Area | State | Evidence |
|---|---|---|
| Register search, native and technical procurement discovery, page references, title conflicts | Done for initial scope | `6edbfb6` in `scripts/engineering`. Synthetic regression tests include empty files, revision differences and out-of-scope titles. |
| Review previews and local history | Done for read-only use | `6edbfb6` replays inputs and compares the recorded output, groups identical snapshots, preserves changed inputs and reports coverage. Live checks in `history-r00.json` and `verify-r00.log`. |
| Private Drive snapshot and transfers | Done for the selected wave | The one-off copy and extraction job finished, all selected paths returned Drive IDs and the refreshed master matched the remote checksum. See `transfer-status.json` and `finish-wave.log`. Per-file cloud verification of the wider collection remains open. |
| Supervised run 001 and package replay | Done for review | `629bb9c` adds the local verifier. The private delivery and synced copy reproduced the same metrics and file checks. See `verify/drive-report.log` and `verify/receipts.json` under the private run. Python 27/27, app tests 289/289 and production build passed. |
| Private title models | Part open | Reload results under `types/` and `pilot/`. Use the linear baseline for suggestions. The routing adapter gave different predictions immediately after training and after reload. Two reloads agreed. No deployment. |
| Autonomous execution, UI, review decisions and promotion | Open | [Design proposal](../design/engineering-factory.md) at `6edbfb6`. The supervised package was authored separately using private sources. No automatic design, model training on this package, app integration or field release. |

## Reproduce

From the checkout, use Python 3.9+ with SQLite FTS5. The synthetic tests use the standard library. Building an index also requires openpyxl. Use Node 22+ with dependencies installed for app checks.

```sh
python3 -m unittest discover -s scripts/engineering
npm test
npm run build
```

The owner machine holds all private source mapping, scores, adapters and Drive IDs under `~/.local/share/methorium/engineering`. The read-only search needs only the private index. Never move this directory into a checkout. Review the frozen snapshot before opening a new revision.

```sh
V="$HOME/.local/share/methorium/engineering"
S="$PWD/scripts/engineering"
export PYTHONPATH="$S"
cat "$V/transfer-status.json"
tail -5 "$V/finish-wave.log"
(cd "$V" && shasum -a 256 -c r00.sha256 && python3 verify_final.py)
python3 "$S/library.py" "$V" --find "installation procedure" --limit 3
python3 "$S/history.py" "$V" --list
python3 "$S/history.py" "$V" --record "$V/output/Run previews.jsonl" | diff - "$V/history-r00.json"
```

The last command performs an idempotent replay into `review-history.sqlite`. For a single input, `python3 scripts/engineering/run.py /absolute/path/to/request.json` accepts an object with `item`, `references` and `conflict`. See `test_run.py` for fictional fields. A hold records missing or contradictory evidence. Review readiness never grants issue authority.

### Supervised package

The local alias `$V/runs/001-r00` points to the private run. From the checkout, after setting `V` and `S` above, run

```sh
R="$V/runs/001-r00"
(cd "$R" && shasum -a 256 -c verify/record.sha256)
python3 "$S/verify_package.py" "$R"/delivery/*-Run-record-R00.json
cat "$R/verify/drive-report.log"
```

To restore on another computer, download the whole private `Methorium/ENGINEERING FACTORY/001 - *` folder, including `Native review files`, into a new private directory. Keep relative names intact. Compare the record with a trusted copy and pass its path to the verifier. It replays the embedded review inputs in memory and checks listed files against their lengths and hashes. It does not authenticate a replaced manifest, inspect extra files, regenerate designs or verify the applicability of references.

Start with the workbook, the source index and the review PDFs. The source index gives Drive links, original paths, archive members and digests. Historical identity matches still require a human applicability check. Private `map_case.py`, `procedure.py`, `companions.py`, `sheets.py`, `build.mjs` and `make_record.py` document the authoring process. They target the frozen paths. Copy them to a new location and change output paths, revision labels and source links before any rerun. The delivered DXFs and CSVs are the review references. Ignore intermediate conversions in the verification directory.

To restore the source index, retrieve the private workbooks from the paths and digests in `output/Register sources.csv`. Recreate the layout with `config.py` and `sources.json` in the private directory. Verify the sheet mappings, including status and revision columns, against each new workbook. Copy `books/`, `layouts.json` and a SQLite backup of `survey.sqlite` to a **new private directory**. Run `python3 "$S/library.py" /absolute/path/to/new-directory` using Python with openpyxl. This replaces that directory's generated index and CSV. Never rebuild over the frozen snapshot. The local model environment is at `~/.unsloth/studio/unsloth_studio/bin/python`. The private `training_scope.py`, `type_model.py`, `pilot.py`, `replay_types.py` and `replay.py` describe filtering, training and evaluation. Use the active versions and avoid superseded runs.

## Next work

1. Review the current asset inventory, survey control and document governing the transfer. Record a source, revision, location and independent reviewer for each resolution in a new copy. Leave absent measurements empty. Use the latest register for changes. The one-off transfer is complete. Verify future waves against separate receipts.
2. Work from `output/Review first.csv` and `output/Read first.md`. Resolve duplicate identities with document control. Review a complete Procedure, its native drawing, the corresponding issued PDF and the current basis. Check title blocks, attachments, units, external references and applicability independently. Keep a new snapshot separate. Do not infer a drawing revision from file dates, a page token or a register status.
3. Decide whether to expand review or add a runner first. Prefer reviewed, revision-specific evidence and a frozen human-scored benchmark before enabling worker execution. Compare against the simple classifier. A real reviewer should confirm each correction before training.

## Known gaps

Source discovery uses paths, codes, selected workbook sheets and cached cells. It can miss records and include false positives. Mixed archives and ambiguous folders need review. Empty sources and parser timeouts are recorded privately. Full geometry interpretation, OCR, calculation validation, remote checksums for every file, benchmark performance on a new project, restoration on another computer and a production-scale worker system remain unverified. The app build passes with an existing large chunk warning. No changes were made to the viewer, Rust engine or renderers.
