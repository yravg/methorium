# Engineering library and review runs

> **Continue prompt**
> Resume Methorium on codex/engineering-library. Read AGENTS.md, this handoff, skills/methorium/SKILL.md and docs/engineering/reproduction.md. In the UI worktree map existing controls to the review matrix. Implement the fictional walkthrough joining tickets 01 and 26. Keep the drawing provisional and the calculation pinned after reload. A matching PDF with an unrelated attachment must leave native review on hold. Then implement ticket 30 with conflicting tables. Reuse the existing screen registry and workbench. Start with failing tests. Run the checks below, inspect the staged diff and push only the topic branch. Never commit private sources or scores. No technical issue or release.

## Run 2147 and package reproduction

| Area | State | Evidence |
|---|---|---|
| [PRD and tickets](../engineering/reproduction.md) | Local proposal | 5b07baa and fd67f2b add tickets 26–32, difficulty, dependencies and the review contract. The [matrix](../engineering/review-matrix.md) includes the earlier backlog. |
| Register and CAD | Research | 5b07baa adds C067 for provisional selection, nested transforms and viewport ownership. ec3927d adds C068 for sheet ranges and display intervals. abfa484 adds C069 for attachment conflicts. See scripts/engineering/test_report_evidence.py and test_reproduction.py. |
| Private evidence | Partial | The review separates authored output, donor geometry, target-native replay and earlier-revision fallback. Exact drawing and calculation reproduction remains open. No independently unseen package was established. |
| UI, solver and host application | Open | No end-to-end interaction, native host plot, certified calculation, issue, tracker publication or deployment verified here. |

**Next demonstration.** Start with two fictional revisions. A matching parent can remain available when an editable member belongs to another document. Retain the requested identity and create an explicitly provisional earlier attempt. For calculation conflicts show the competing pages, cells and interval separation. A changed digest invalidates the prior decision. Reopen the previous result and check the same holds through MCP. Record screen path, negative test, screenshot and unsupported states in the UI handoff.

**Engineering follow-up.** Check orphan viewport owners, stale sheet labels, clips, fonts and plot styles in the native host. A parameter readback cannot prove an exact plot. Verify independent stage, section orientation, hook and flooding histories before evaluating a coupled model. Use a new revision and fresh package with independent training-exposure evidence. Preserve the disclosed controls. Compare all fixed tasks before promoting a new adapter.

**Private restore.** Open `~/.local/share/methorium/engineering/runs/dwg-2147/Review.html` on the authorized workstation. Alternatively download the ZIPs from the private Engineering Factory folder named `2147 - DWG replay and source review` into an empty directory. Verify each manifest as below. Open review/Review.html. The archives restore the evidence for inspection. Fresh measurements also need the controlled originals, matching local tools, model weights and earlier runs. Use the receipts to locate the source records.

```sh
python3 - <<'PY'
import hashlib, json, pathlib, zipfile
for path in pathlib.Path('.').glob('*.zip'):
    with zipfile.ZipFile(path) as z:
        manifest = json.loads(z.read(path.stem + '.json'))
        assert len(z.namelist()) == len(manifest) + 1
        for name, expected in manifest.items():
            p = pathlib.Path(name)
            assert not p.is_absolute() and '..' not in p.parts
            assert hashlib.sha256(z.read(name)).hexdigest() == expected
        z.extractall('review')
PY
```

**Repo checks.** Run `python3 skills/methorium/scripts/catalog.py check`, `python3 -m unittest discover -s scripts/engineering`, `python3 -m unittest discover -s skills/methorium/scripts`, `npm test` and `npm run build`. Use the engineering Python environment for the full suite and check the skip count. The build has a chunk size warning.

## Native review from Run 728

| Area | State | Evidence |
|---|---|---|
| Ledger and section helpers | Research | `58a5484` added C065 and C066. Formula and analytic fixtures passed. Unequal walls, reference joints, user rotations and cone mass remain outside the verified scope. |
| Traceability | Partial | The [matrix](../engineering/review-matrix.md) maps all 25 local ticket IDs to controls, related capabilities, negative tests and stop conditions. Terms, relationships and code standards are separate proposals. |
| Plotting and actual calculations | Open | This is disclosed calibration. Historic shared paths and estimated Stage positions cannot establish a native-only reproduction. Operational histories, native plot environment and an independent new case remain missing. |

Inspect `~/.local/share/methorium/engineering/runs/native-728/Review.html`, `status.json` and `recalc/Ledger.xlsx`. Keep the source runs 081–100 through 161–180 and the overnight adapter separate. Use only complete records. Ignore the superseded Composite previews whose white background suppressed the historical layer. Compare the explicitly layered Overlay files. Never use these sources as new blind tests.

### Later evidence and next steps

| Area | State | Evidence |
|---|---|---|
| Member geometry | Part open | `20ec390` adds reference joints, chord rotation, sampled flange roots, single-diameter named tubes and inferred taper order. Unequal box walls, unsupported tee and custom profiles and angle placement remain open. No independent native application validation. |
| UI traceability | Workshop only | `20ec390` links the 24 N controls to proposals and checks the references. The fictional offline workshop reports coverage. Application persistence, CAD import, solver bindings and authorizations remain untested. |
| Evaluation | Research only | Transcription of member coordinates, exact source subtotals, printed report fields and ordinal plot scores have different denominators. Score separately. One source was revised after consulting a disclosed report citation. An improved average can hide individual regressions. |

Restore both private archives `Native-728.zip` and `Results-728.zip` into the same empty directory. Open Final.html there. Inspect summary.json, the two archive manifests and the per-run records. For scripts use the original private directory tree. Archives provide selected outputs, measurements and the research adapter. They exclude unselected plots, base weights and original decks. Avoid replaying over existing results. On a new dataset require a fresh source manifest and a fixed blind test before inspecting any target. Review the reference basis and native inputs before the next training cycle. Keep the original adapter available for comparison.

The UI workshop location is `~/Documents/AsideReviews/Methorium UI workshop/Rounds 3 and 4/`. Start with Native-review.html, Native-gaps.csv and docs/handoff/native-evidence.md. The portable summary and evidence boundaries live in [the matrix](../engineering/review-matrix.md). Preserve existing M2 IDs. Next connect the fictional member selection to an independently parsed source and verify stale results after a correction. Recheck reload and rollback before integrating additional paths.

At `20ec390`, 111 engineering tests passed with optional dependencies, six skill tests passed and 293 application tests passed. The production build passed with a chunk size warning. This session inspected the workshop matrix and handoff. Browser interaction results are reported by the workshop session. No installation, issue, formal sign-off or production training promotion.

At `58a5484`, the optional-dependency engineering suite passed 106 tests, the skill suite passed six and the catalog checked 66 capabilities and 25 tickets. The application passed 293 tests and built with a chunk size warning. The default Python skips three optional tests. The independent workshop is a fictional UI exercise, outside this application branch.

## Status on 26 December 2026

| Area | State | Evidence |
|---|---|---|
| Register search, native and technical procurement discovery, page references, title conflicts | Done for initial scope | `6edbfb6` in `scripts/engineering`. Synthetic regression tests include empty files, revision differences and out-of-scope titles. |
| Review previews and local history | Done for read-only use | `6edbfb6` replays inputs and compares the recorded output, groups identical snapshots, preserves changed inputs and reports coverage. Live checks in `history-r00.json` and `verify-r00.log`. |
| Private Drive snapshot and transfers | Done for the selected wave | The one-off copy and extraction job finished, all selected paths returned Drive IDs and the refreshed master matched the remote checksum. See `transfer-status.json` and `finish-wave.log`. Per-file cloud verification of the wider collection remains open. |
| Supervised run 001 and package replay | Done for review | `629bb9c` adds the local verifier. The private delivery and synced copy reproduced the same metrics and file checks. See `verify/drive-report.log` and `verify/receipts.json` under the private run. Python 27/27, app tests 289/289 and production build passed. |
| Run 002 local template inference | Done for review | `e48fed7` checks model hashes and compares the exact generated page strings. Exported adapter replay, private package verification and synced copy verification passed. Python 30/30, app tests 289/289 and production build passed. |
| Historical models and native geometry | Part open | Run 002 remains without an independent acceptance benchmark. Run 003 tested a different withheld target. The assembly choice, native drawing portability, original solver decks and engineering sign-off remain open. |
| 3D Build and batch 141–160 | Part open | `8c78512` adds C057–C060, a global parts inspector, HTML and GLB export and three MCP tools. Exact plots, articulated parts and full equilibrium histories remain open. |
| Dated sources and batch 121–140 | Part open | `665325b` adds C056 and four tests. The private replay checks frozen output and model records. Sheet routing, layout and complete calculations remain open. |
| Structured drafting and batch 101–120 | Part open | `94ba5b8` adds the C055 validator. The private run produced a sealed transfer test and separately labelled post-test studies. |
| Projection and batch 081–100 | Part open | `d835472` adds C054 projection, tension-only and wetting kernels. See private replay below. No production validation. |
| Planar response and batch 061–080 | Part open | `95af413` adds the research integrator, four tests and C053. No coupled lifting solver or production approval. |
| Global offsets and batch 041–060 | Part open | `eea38f3` adds global offset handling, segment binding, tube shells and inertia. See the private replay below. Earlier member counts omitted offset members. All designs are disclosed. No operational release. |
| Review engines and batch 021–040 | Part open | `b925439` adds metric joint and tube readers, DXF review sheets, signed component moments, linked calculation books and same-revision collision rejection. Public CLI and synthetic tests passed. Native printing, independent load validation and app integration are open. |
| Native identity and batch review | Part open | `b3f9ba6` adds a standalone identity filter and fictional regression tests. The private benchmark used it after prediction freeze. Integrating it into source selection remains open. |
| Run 004 adapter experiment | Part open | The local cycle uses the layout validator at `8b2f897`. Initial labels failed the layout parser. A second training cycle increased the weight of the historical layout family. Independent-family testing, real solver equivalence and technical acceptance remain open. See local evidence below. |
| Run 003 private comparison | Done for the recorded scope | `8b2f897` verifies partition and raster evidence, attachment metadata and ordered layout records. Frozen inputs and private metrics stay in the run directory. See the replays below. |
| Model transfer and deterministic controls | Part open | `8b2f897` includes the evaluation helpers. The private model archive replayed in a clean directory with the owner's base weights. Predictions can repeat while disagreeing with the target. A control tied the structured layout task. Independent-family validation and any deployment remain open. |
| Capability tracking and workflow proposals | Done for the inspected revisions | `8b2f897` adds 52 records, 25 local ticket drafts, an engine assessment and a portable skill. 47 engineering tests, 6 skill tests and 289 app tests passed. The production build passed with the existing chunk warning. No external tickets were opened. |
| Private title models | Part open | Reload results under `types/` and `pilot/`. Use the linear baseline for suggestions. The routing adapter gave different predictions immediately after training and after reload. Two reloads agreed. No deployment. |
| Autonomous execution, UI, review decisions and promotion | Open | [Design proposal](../design/engineering-factory.md) at `6edbfb6`. The separate template adapter uses annotated historical examples. The viewer has no model integration or automated release path. |

## Local batch replay for 161–180

| Area | Status | Evidence |
|---|---|---|
| Articulation, calibrated plate outlines, single forced hinge and sheet checks | Part open | `473990e` adds C061–C064. The inspector and offline export share the pose logic. A separate importer checked posed geometry. The motion test covers one prescribed input, without coupled flooding. |
| Reference parity and release | Open | Historical controls and one sealed case. Reference-informed calibration begins separately at 181. No verified end-to-end reproduction, complete calculation set or field validation. |

Restore the private `Run-161-180.zip` under `~/.local/share/methorium/engineering/runs/161-180`. Use Python 3.11+ and run `python3 verify161.py` there. Preserve the neighboring runs 081–100 through 141–160 for original input lookups. Never rerun training over a sealed prediction. For the separate calibration series inspect sibling `overnight-181/Progress.html`, `records/` and the per-cycle result files. Counts come from completed records only. Do not reuse any disclosed case as blind evidence. Keep development adapters isolated.

Run both Python suites above with NumPy, SciPy, OpenCV and ezdxf available. At the feature commit 93 engineering checks and six skill tests passed, the catalog validated, 293 npm tests passed and the build passed with the chunk size warning. Reference video parity, native application plotting, full dynamics and a new independent test of the selected adapter remain unverified. Prioritize independently checked sheet order and stage-specific assembly placement before more parameter fitting.

### Subsequent calibration checks

| Area | Status | Evidence |
|---|---|---|
| Bores and drawing rules | Done for fixtures | `fad6935` checks clearance and reports coverage of fragmented orthogonal line segments in either direction. |
| Top view target and twist | Done for fixtures | `a6b42d4` compares rotated coordinates against ezdxf. No oblique camera or external plotter verification. |
| Slack transition | Part open | `b7bef64` optionally subdivides RK4 steps near sampled switch changes. This can miss short events. Nonmonotonic convergence remains under investigation. |
| Input identity | Part open | `c27ddbd` adds optional source_parts to methorium_build. Require source_matched for model output. Do not derive both arrays from the same model. Existing direct imports do not enforce this check. |

Restore the private Overnight-181 archive beside 161-180 in the overnight-181 directory. Open Final.html and compare closeout.json, fixed/results.json and the selected best PDFs. The fixed challenge is synthetic. An identifier substitution and missing endpoints occurred. The alias experiment did not resolve it. Require an independent normalized inventory and deterministic document fields before a fresh unseen test. Keep prompts, results, local adapter files and source material private. No automated promotion. The watcher and scripts use a fixed historical cutoff. For another cycle use a fresh directory and end time.

The final topic suite passed 99 engineering tests with optional dependencies, six skill tests and 293 npm tests. The catalog and build passed with a size warning on the build. The default Python skips optional checks. No production installation or approval.

## Local batch replay for 141–160

Restore private `Run-141-160.zip` into a fresh folder or use `~/.local/share/methorium/engineering/runs/141-160`. Run `python3 verify141.py` with Python 3.11+ and open `Review.html` and `Build.html` offline. This verifies stored records only. For grading in a copy restore withheld files by ID under withheld/cache and point B, U and Q to batches 121–140, 101–120 and 081–100 respectively. Preserve the lock. Use a new holdout next time.

The first adapter generated sheet records and routing choices with title cues. The second adapter is a separate transcription experiment on fictional parts with dimensions supplied. Neither checkpoint should be promoted. Historical geometry, a draft title and a schematic vessel remain in the compiler. The static pose diagnostic assumes aligned coordinates. Missing dimensions were excluded from the 3D inventory. No field use, approval, automatic release or standalone model reproduction.

At `8c78512`, 84 engineering tests, 6 skill tests, 291 npm tests and the production build passed with chunk warnings. Local browser checks covered WebGL parts, scroll and GLB export. Blender import checked mesh centres only. The recorded reversal check uses our own slider sequence. No reference clip, timing comparison, installed MCP client, deployed main build or native desktop CAD plot was verified. Review `docs/engineering/build-review.md` for the independent fixture and next gates.

## Local batch replay for 121–140

Restore the private Engineering Factory archive `Run-121-140.zip` into a fresh folder or use `~/.local/share/methorium/engineering/runs/121-140`. With Python 3.11+ run `python3 verify121.py` there and open `Review.html` offline. This verifies archived evidence only. For fresh grading in a working copy, point U and Q to the preceding two local batches and restore withheld originals by manifest ID under each respective withheld/cache directory. Keep every disclosed case out of the next holdout.

The new local holdout used a companion drawing with explicit title and citation. Prior cases are regression controls. The adapter proposes a profile and views. Template fallbacks must remain identifiable. Report direct transfers separately from calculations based on displayed components. Conversion warnings, missing site geometry and unverified force histories block issue. Next implement an independent stage and viewport test before expanding training. No application deployment or operational use.

Evidence at `665325b` includes 79 engineering and 6 skill tests, catalog validation, 289 npm tests and a successful build with chunk warnings. Private verification included offline browser checks and extraction into a clean directory. Native desktop CAD fidelity remains untested.

## Local batch replay for 101–120

Restore Run-101-120.zip from the matching private Engineering Factory folder under the local run directory. Use Python 3.11 or newer. The following verifies stored repeat inference, model outputs and CAD evidence in a fresh extraction.

```sh
root="$HOME/.local/share/methorium/engineering/runs"
scratch="$(mktemp -d)"
unzip -q "$root/101-120/Run-101-120.zip" -d "$scratch"
(cd "$scratch" && python3 verify101.py)
python3 -m unittest discover -s scripts/engineering
python3 -m unittest discover -s skills/methorium/scripts
python3 skills/methorium/scripts/catalog.py check
npm test
npm run build
```

Read README.txt and open Review.html locally. The new case is now disclosed and must not be reused for blind evaluation. Never mix the first predictions with post/ outputs. The adapter copied supplied identifiers and dimensions successfully, but the sheet family, number of sheets and source revision were wrong. CAD media bounds lost a point on each axis. No native application plot or issue check. Keep actual project data and models out of Git.

Next implement source revision selection from dependencies, a variable page-count contract and an independent render test using asymmetric fictional geometry. Score classes separately from position and field validation. Avoid fixed page denominators in the prompt. Reject mismatched paper bounds before promotion. Independent source review is still required for all loads, motion and unresolved calculation differences.

## Local batch replay for 081–100

Restore Run-081-100.zip under the matching private directory from the Engineering Factory folder prefixed 081-100. Keep the earlier native evidence in the previous batch. Select Python 3.11 or later. The check reads stored inference replay and verifies the exported evidence without loading a model.

```sh
root="$HOME/.local/share/methorium/engineering/runs"
scratch="$(mktemp -d)"
unzip -q "$root/081-100/Run-081-100.zip" -d "$scratch"
(cd "$scratch" && python3 verify_bundle.py --replay)
python3 -m unittest discover -s scripts/engineering
python3 -m unittest discover -s skills/methorium/scripts
python3 skills/methorium/scripts/catalog.py check
npm test
npm run build
```

The archive README describes the model checkpoint, original library and independent replay. Open Review.html locally. Native review files live in corrected/. The first converter attempt lost vertical linear dimension values. The aligned representation passed the second read, including nested insert angles. Converter handle and block warnings remain. Independent plotting in the native application is untested. The rendered PDF is separate. Compare dimension anchors, scale and geometry against a fictional native print before extending the template. The synthetic asymmetric control overshoots vertical and has no verified time history. No approval, live Procedure changes or operational integration.

## Local batch replay for 061–080

Restore Run-061-080.zip from the private Engineering Factory folder prefixed 061-080. The Evidence folder holds companion native files separately. Use a fresh directory, Python 3.11 or newer and a copy of the original base for inference. The first check compares the archived predictions with stored repeat outputs.

```sh
root="$HOME/.local/share/methorium/engineering/runs"
scratch="$(mktemp -d)"
unzip -q "$root/061-080/Run-061-080.zip" -d "$scratch"
(cd "$scratch" && python3 verify_bundle.py --replay)
python3 -m unittest discover -s scripts/engineering
python3 -m unittest discover -s skills/methorium/scripts
python3 skills/methorium/scripts/catalog.py check
npm test
npm run build
```

Read README.txt for model replay, input boundaries, exceptions and conversion warnings. Review.html is self-contained. The separate plan study follows reference inspection and earns no prediction credit. The previous shell geometry stays in the preceding archive. All cases are disclosed. Do not treat code verification, closed-form energy or smaller time steps as engineering acceptance.

Next implement a fictional multi-view fixture with asymmetric landmarks and a mirrored block. Verify model-to-paper position, plan versus elevation, viewport twist and clipped extents before comparing a new holdout. A stage needs independently identified tank connectivity, hinge or hook trajectories, loads and time origins. Leave unresolved stages on hold. No operational validation, application integration or release was attempted.

## Local batch replay for 041–060

Restore Run-041-060.zip from the private Engineering Factory folder prefixed 041-060 if the local archive is missing. Keep all originals, output hashes, private reports, scores and adapters outside Git. The owner’s local verify/cloud.json lists Drive identifiers. Review.html is offline. Read README.txt in a new extraction. The sealed parser predates the supplemental shell writer. Use the topic checkout for the current CLI.

```sh
root="$HOME/.local/share/methorium/engineering/runs"
py="$HOME/.unsloth/studio/unsloth_studio/bin/python"
scratch="$(mktemp -d)"
unzip -q "$root/041-060/Run-041-060.zip" -d "$scratch"
(cd "$scratch" && "$py" verify_bundle.py)
# Optional model replay with other inference services parked
(cd "$scratch" && ln -s "$root/004-r00/base" base && mkdir -p verify/replay &&
 "$py" replay.py training/adapter && "$py" verify_bundle.py --replay)
```

The continuation finished. No unattended training service is active. A checkpoint reload reproduced the model records. A clean extraction passed the bundle verifier. The adapter and A3 prompt changed together. Templates use other disclosed drawings, with each target excluded from its own donor set. Model labels, deterministic transfer and exact pages are distinct measures. The original comparison failed full reproduction. The native conversion raised handle and block warnings. Rounded polyline comparisons differed. Direct coordinate checks are in verify/precision.json. The browser check decoded all pairs and exercised the calculation and inertia tables. No certified CAD print or field use.

### New engine commands

Use a fresh output path and a reviewed metric deck. Shell generation requires NumPy and ezdxf. The inertia command uses the Python standard library.

```sh
python3 scripts/engineering/review_engines.py shells "$DECK" "$NEW_DXF"
python3 scripts/engineering/review_engines.py inertia "$DECK" "$NEW_JSON"
```

The prior reader matched only a space after MEMBER. Metric global offset cards use a 1 there. Recompute any earlier results before reuse. Local axes fail closed. Tests exercise missing and orphan offsets, compact exponents, segment closure, uniform tubes and the parallel axis theorem. Partial material results are additive and omit unknown sections, trimming and attachments. Physical basis and axis assumptions remain unverified. Next test named profiles, then validate actual rigging and marine load histories against independent engineering evidence. Do not promote the adapter from this regression alone.

## Local batch replay for 021–040

Use the private archive under `~/.local/share/methorium/engineering/runs/021-040` or restore Run-021-040.zip from the private Engineering Factory directory prefixed 021-040. The local verify/cloud.json lists Drive identifiers and file checksums. Preserve the original. Keep originals, extracted geometry, weights, outputs and scores outside Git. Review.html is a self-contained offline comparison. The Evidence directory contains separate reference-only native files. The archive excludes the base weights and original PDFs.

```sh
root="$HOME/.local/share/methorium/engineering/runs"
py="$HOME/.unsloth/studio/unsloth_studio/bin/python"
scratch="$(mktemp -d)"
unzip -q "$root/021-040/Run-021-040.zip" -d "$scratch"
(cd "$scratch" && "$py" verify_bundle.py)
# Optional local MLX reload, with other model services parked
(cd "$scratch" && ln -s "$root/004-r00/base" base && mkdir -p verify/replay &&
 "$py" replay.py training/adapter && "$py" verify_bundle.py --replay)
```

This was a finite checkpoint continuation. The model proposes sheet records and component selections. Code builds geometry, projections, mass properties and static diagnostics. Older examples included component labels from some new drawing cases. Treat all disclosed designs as regressions. The private record distinguishes uncorrected labels, deterministic repairs, source exceptions and the template-only control. Reloaded predictions matched. A fresh archive extraction passed verification. Full scoring needs the private survey and original files. The reviewed outputs failed exact reproduction. No unattended job, production training promotion or operational use.

### Standalone commands from the topic checkout

Use Python 3.11+, ezdxf for frame and XlsxWriter for mass. Use new output paths. The CLI can run independently of the model.

```sh
python3 scripts/engineering/review_engines.py frame "$DECK" "$NEW_DXF"
python3 scripts/engineering/review_engines.py mass "$COMPONENT_JSON" "$NEW_XLSX"
python3 -m unittest discover -s scripts/engineering
```

The frame path reads one metric MN deck, returns millimetre model space and three fitted, unscaled paper views. Section boundaries default to linework for unknown or variable diameters. The batch adds experimental drawing templates and DWG conversions with parser warnings. Use the original DXF for inspection. That batch omitted offset members. Stage kinematics and solids remain unverified. The mass input has rows with row number, name, sheet, gross tonnes, xyz metres and label (BOTH, LIFT_ONLY or SKIP), required row numbers and signs keyed by lift and upend, each +1 or -1 for XY. Z remains unchanged. Recompute after clearing formula caches. Do not rely on stale previews. CLI formula cells were compared to independently recalculated files. A missing source remained on hold.

Next validate offsets, orientation, cross-section segmentation and case-specific inclusions with reviewed fixtures. Confirm source identity against register and cover before accepting a filename. Keep the prior-only control and require independent engineering review of any marine analysis. No native host print, project sign-off or full simulation demonstrated.

## Local batch replay for 005–020

Start with the private archive in `~/.local/share/methorium/engineering/runs/005-020/Run-005-020.zip`. Restore from the identically named file in the private Methorium Engineering Factory folder prefixed 005-020 if necessary. Review.html opens offline. Never commit or publish the archive, extracted data, model, reports or scores. The adjacent Evidence directory contains evaluation-only native archives. Keep them out of model input. The local verify/cloud.json lists the corresponding Drive file IDs and hashes.

On the owner's Mac, use a new working directory. Check the original frozen hashes before using any scripts. The adapter requires the existing 004 base and the installed Unsloth MLX environment. Follow README.txt for other hosts. Keep other inference services parked and check available memory before replay.

```sh
root="$HOME/.local/share/methorium/engineering/runs"
py="$HOME/.unsloth/studio/unsloth_studio/bin/python"
scratch="$(mktemp -d)"
unzip -q "$root/005-020/Run-005-020.zip" -d "$scratch"
cd "$scratch" || exit 1
"$py" verify_bundle.py
ln -s "$root/004-r00/base" base
mkdir -p verify/replay
"$py" replay.py training/adapter && "$py" verify_bundle.py --replay
```

The single pooled training cycle ended. No unattended job is active. The local reload reproduced the model records. The archive passed checksum verification after extraction. The browser test exercised every sheet pair. The original source selection included an archived copy and a mismatched attachment. The evidence separates the corrected comparison from the original plan. One supplied family and a historical layout prior limit the result. Output remains on hold. The native export has conversion warnings and the simplified equilibrium diagnostic has no operational validity. No full marine solver, native print test, production integration or independent approval was completed.

The subsequent batch added a collision test. Enforcing selection across the entire ingestion pipeline remains open. Keep the template-only comparison. Require reviewed coordinate frames, lifting geometry, analysis cases and an independent holdout before considering another model promotion. All disclosed cases are now regression material.

## Reproduce

From the checkout, use Python 3.9+ with SQLite FTS5. The synthetic tests use the standard library. Building an index also requires openpyxl. Use Node 22+ with dependencies installed for app checks.

```sh
python3 -m unittest discover -s scripts/engineering
python3 -m unittest discover -s skills/methorium/scripts
python3 skills/methorium/scripts/catalog.py check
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

### Run 004 model replay

On the owner machine, the private location is `~/.local/share/methorium/engineering/runs/004-r00`. Read `PLAN.json`, `FROZEN.json`, `eval/score.json`, `eval/fields.json` and the offline `Run-004-Review.html`. The private Drive copy is under Engineering Factory, Run 004, Evidence. Restore `Run-004-adapter-replay.zip` into an empty directory, with the exact model revision from the plan in `base/`. Do not put the base or examples into Git. On Apple Silicon use the private Unsloth environment with the MLX runtime. From the extracted directory run the following only when memory is available.

```sh
export HF_HUB_OFFLINE=1
PY="$HOME/.unsloth/studio/unsloth_studio/bin/python"
"$PY" inference.py training/adapter replay.json
cmp replay.json blind/model.json
```

The runtime uses the adapter's saved target modules and scale. This command compares structured output only. The model receives an explicit method family. The prior sheet template and static views, spreadsheet arithmetic and issued report comparison are separate stages. A few repeated labels provide no evidence of generalisation to new jurisdictions or assembly families.

The first attempt and later checkpoints live under the private training directory. The local controller reads ModelBar's parked state, auto-load preference at launch, the running inference engine and macOS pressure. ModelBar does not own the training job. Checkpoints include optimiser state. Pause and recovery under actual pressure still need a controlled test. Never run a second job into the sealed output folder. An existing cycle is not a scheduled retraining service.

**Next engineering experiment.** Group revisions and related copied models into the same partition. Collect genuinely new reviewed examples with a documented load case and a matching native solver input. Compare the adapter with exact row matching and prior sheet transfer. Keep these revealed targets permanently in the diagnostic cohort. No score authorises engineering issue.

### Run 003 private review and replay

Under the owner directory above, open `runs/003-r00/out/Run-003-Review.html` in an offline browser. It contains issued and predicted content. The benchmark workbook next to it separates prediction, template and arithmetic. Keep both private. The cloud copy is in the owner's Engineering Factory folder for Run 003. Its evidence subfolder holds these archives.

- `Run-003-Evidence.zip` contains the private helper sources, environment versions, manifests, extraction index and hashes. Restore in a new private directory. The exact local base model files are required separately.
- `Run-003-Source-index.csv` locates project files by ID, parent and member checksum. Recover permitted originals from their private source links. Use `Upstream-native.zip` and `Prior-runs-native.zip` for earlier inputs. Keep `Held-out-issued.zip` and `Run-003C-issued.zip` in a separate evaluation area. Retain the originals and verify their hashes before opening. These archives include active file formats. Do not run macros or resolve external links automatically.
- `Run-003-FROZEN.json`, `Run-003B-Weights-frozen.json` and `Run-003C-Layout-frozen.json` lock different tests. Use the corresponding comparison files. The drawing count in the first test was supplied. The layout follow-up predicted a stop marker. It used one prior template with repeated labels. The follow-up drawing study is an empty layout compiled after scoring. No new geometry is implied.
- The optional local skill points to this worktree's `skills/methorium`. Its catalogue checks the recorded Git objects, including two separate feature revisions. A shallow clone can lack those objects. Fetch the relevant history or report the missing evidence. Only the recorded source was inspected on other branches. Their tests and production integration were not certified here.

For replay, use the pinned private base and the same Apple Silicon environment. The commands below create a new local directory and start local inference. Run them when memory is available. They do not start a model server or retrain a model.

```sh
export V="$HOME/.local/share/methorium/engineering"
T="$V/runs/003-r00"
PY="$HOME/.unsloth/studio/unsloth_studio/bin/python"
A=$(mktemp -d "$T/replay.XXXXXXXX")
unzip -q "$T/private/Run-003-Local-adapters.zip" -d "$A"
(
  set -e
  cd "$A"
  export HF_HUB_OFFLINE=1 PYTHONPATH=""
  "$PY" model_replay.py blind/[A-Z]*.json --base "$V/base"
  "$PY" weight2.py new-mass.json
  cmp new-mass.json post/newtest/candidate.json
  "$PY" replay_layout.py new-layout.json
  cmp new-layout.json post/layout/prediction.json
)
```

A successful replay proves the stored predictions can be repeated. Compare engineering coverage and ordered plots separately. The next benchmark requires a new, unrelated family with a checked configuration, design basis, solver inputs, plot resources, output set and agreed reviewer. A new identifier alone does not make a result independent.

### Run 002 model replay

Use the owner machine and the private directory above. The record and adapter are separate from the earlier routing experiments. The local base must match the hashes in the bundle. The model script is optional for the app build. It requires the owner's MLX Python environment on Apple silicon.

```sh
R="$V/runs/002-r00"
(cd "$R" && shasum -a 256 -c verify/record.sha256)
python3 "$S/verify_package.py" "$R"/delivery/*record.json
diff "$R/verify/local-replay.log" "$R/verify/drive-replay.log"
PY="$HOME/.unsloth/studio/unsloth_studio/bin/python"
target=$(cat "$R/verify/target.txt")
cat "$R/bundle/README.md"
"$PY" "$S/model_replay.py" "$R/bundle/$target" --base "$V/base"
```

For recovery, download the whole private `Methorium/ENGINEERING FACTORY/002 - *` folder, preserving `Native files and evidence`. Verify the trusted record, then unpack `Run-002-Local-model.zip` outside Git. Follow its README for the target replay. Restore the original base separately from the owner's local backup. A differently quantised base has a different hash.

The template family and page slots are provided. The adapter supplies layout labels, page groupings, captions and review questions. The arranged sheets use historical panels and a separately extracted title frame. The CAD files contain projected linework with sampled curves. The arithmetic uses the displayed source precision and separate deterministic formulas. The historical replay compares selected original pages at 72 dpi, with annotations disabled. The first experiment informed later tuning. Treat the recurring page text as a template test, and reserve genuinely unseen engineering for independent evaluation.

See the private `verify/scores.json`, `verify/final.log`, `verify/cad-audit.log` and `verify/book.log`. The frozen working scripts are `examples.py`, `train.py`, `generate.py`, `replay.py`, `native_read.py`, `extract_views.py`, `drawing.py`, `cad.py`, `calc.py`, `mbl.py`, `technical.py`, `register.mjs` and `package2.py`. Start a fresh private directory for changes. These scripts depend on the private source caches and the prior run. Some paths overwrite outputs. Model replay alone regenerates the page records.

### Run 001 supervised package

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

**Product.** Follow the [specification](../engineering/spec.md), [proposed relationships](../engineering/domain.md) and [engine assessment](../engineering/engine.md). Build ticket 01 first in a separate implementation checkout. Join the UI session's work only after confirming its current revision. Use automode on reversible changes and tests. A specialist must own applicability and acceptance. Five scored contributions per ticket are validated against the rated difficulty.

**Spec coverage.** The local proposals cover the first register-to-review path, factory controls and expansion to other disciplines. The first integrated workflow has not been built. Ticket numbers are independent of permanent screen numbers.

**Standards check.** The feature work adds offline benchmark helpers and documentation. No change to Procedure semantics, renderers, viewer or engine parity. The design keeps the editable Procedure separate from benchmark records. The independent presentation and specialist review boundaries remain open.

**Engineering evidence.**

1. Resolve the open evidence list in the run 002 workbook. Obtain the current native geometry, engineering model, unrounded calculation tables and independent target files before scoring original work. Record a source, revision, location and independent reviewer for each resolution in a new copy. Leave absent measurements empty. Reconcile the earlier inventory, survey and transfer holds separately.
2. Work from `output/Review first.csv` and `output/Read first.md`. Resolve duplicate identities with document control. Review a complete Procedure, its native drawing, the corresponding issued PDF and the current basis. Check title blocks, attachments, units, external references and applicability independently. Keep a new snapshot separate. Do not infer a drawing revision from file dates, a page token or a register status.
3. Decide whether to expand review or add a runner first. Prefer reviewed, revision-specific evidence and a frozen human-scored benchmark before enabling worker execution. Compare against the simple classifier. A real reviewer should confirm each correction before training.

## Known gaps

Source discovery uses paths, codes, selected workbook sheets and cached cells. It can miss records and include false positives. Mixed archives and ambiguous folders need review. Empty sources and parser timeouts are recorded privately. Full geometry interpretation, OCR, calculation validation, remote checksums for every file, benchmark performance on a new project, restoration on another computer and a production-scale worker system remain unverified. The app build passes with an existing large chunk warning. No changes were made to the viewer, Rust engine or renderers.
