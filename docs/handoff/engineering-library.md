# Engineering library and review runs

> **Continue prompt**
> Resume Methorium on branch `codex/engineering-library`. Read `AGENTS.md`, this file, then `docs/design/engineering-factory.md`. Verify the latest private transfer receipt and replay the frozen review history. Work through the conflicts and missing source evidence in a separate revision. Do not change the UI worktree, accept design assumptions, auto-issue a document or commit any operational data. Run `python3 -m unittest discover -s scripts/engineering`, `npm test`, and `npm run build`. Check the staged files for private content before pushing the topic branch.

## Status on 26 December 2026

| Area | State | Evidence |
|---|---|---|
| Register search, native and technical procurement discovery, page references, title conflicts | Done for initial scope | `6edbfb6` in `scripts/engineering`. Synthetic regression tests include empty files, revision differences and out-of-scope titles. |
| Review previews and local history | Done for read-only use | `6edbfb6` replays inputs and compares the recorded output, groups identical snapshots, preserves changed inputs and reports coverage. Live checks in `history-r00.json` and `verify-r00.log`. |
| Private Drive snapshot and transfers | Part open | See `verified-drive-r00.json`, `r00.sha256`, `transfer-status.json` and `finish-wave.log` in the private directory. Check current status before assuming completion. |
| Private title models | Part open | Reload results under `types/` and `pilot/`. Use the linear baseline for suggestions. The routing adapter gave different predictions immediately after training and after reload. Two reloads agreed. No deployment. |
| Factory execution, UI, review decisions and promotion | Open | [Design proposal](../design/engineering-factory.md) at `6edbfb6`. No automatic engineering, external model inference, application integration or export. |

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

To restore the source index, retrieve the private workbooks from the paths and digests in `output/Register sources.csv`. Recreate the layout with `config.py` and `sources.json` in the private directory. Verify the sheet mappings, including status and revision columns, against each new workbook. Copy `books/`, `layouts.json` and a SQLite backup of `survey.sqlite` to a **new private directory**. Run `python3 "$S/library.py" /absolute/path/to/new-directory` using Python with openpyxl. This replaces that directory's generated index and CSV. Never rebuild over the frozen snapshot. The local model environment is at `~/.unsloth/studio/unsloth_studio/bin/python`. The private `training_scope.py`, `type_model.py`, `pilot.py`, `replay_types.py` and `replay.py` describe filtering, training and evaluation. Use the active versions and avoid superseded runs.

## Next work

1. Inspect the current transfer state, the exact remaining list and the one-off finalizer PID in `finish-wave.pid`. It monitors the frozen selection, makes at most one further copy pass, extracts additional PDF text and refreshes the master CSV only on complete Drive ID coverage with an unchanged prior master. It does not run on a schedule. If interrupted, inspect outstanding errors and running jobs before restarting with `(cd "$V" && python3 start_wave.py)` in the owner's desktop session. The wrapper assumes the original worktree location. An existing `PAUSE` file stops the finalizer at its next guard. It cannot stop original copy jobs already in progress. Drive desktop IDs do not verify remote content. Verify additional files against receipts. Reconcile earlier versions without overwriting them.
2. Work from `output/Review first.csv` and `output/Read first.md`. Resolve duplicate identities with document control. Review a complete Procedure, its native drawing, the corresponding issued PDF and the current basis. Check title blocks, attachments, units, external references and applicability independently. Keep a new snapshot separate. Do not infer a drawing revision from file dates, a page token or a register status.
3. Decide whether to expand review or add a runner first. Prefer reviewed, revision-specific evidence and a frozen human-scored benchmark before enabling worker execution. Compare against the simple classifier. A real reviewer should confirm each correction before training.

## Known gaps

Source discovery uses paths, codes, selected workbook sheets and cached cells. It can miss records and include false positives. Mixed archives and ambiguous folders need review. Empty sources and parser timeouts are recorded privately. Full geometry interpretation, OCR, calculation validation, remote checksums for every file, benchmark performance on a new project, restoration on another computer and a production-scale worker system remain unverified. The app build passes with an existing large chunk warning. No changes were made to the viewer, Rust engine or renderers.
