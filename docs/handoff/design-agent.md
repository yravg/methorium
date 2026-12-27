# Local design agent

## Continue prompt

> Continue github.com/yravg/Methorium on codex/dynamic-installation. Read AGENTS.md, this handoff, docs/handoff/design-comparison.md, services/designAgent.ts and src/viewer/lab/{agentPanel,designAgent,optimizer,installationTime,installedCost,scenarios,tradeoffs,workspace}.ts. Run the checks below. Start with Rank installed cost. Verify the dynamic example below and repeat with 1,500 t and 12 workable hours per day. If extending language support, test ambiguous instructions and mixed units against the local model and reject incomplete patches. Preserve explicit Apply and deterministic solver validation.

| Scope | Status | Evidence |
|---|---|---|
| Dynamic installation | Done for fictional screening | bb3766f on ad923e6. 307 tests, production build with chunk warning, lab and CAD Focus passed. Mock and live Qwen at 1440 and 390 verified capacity and weather edits. |
| Installed cost | Done for fictional inputs | 8c31f3a on a3b72ac. 304 tests, production build with large chunk warning, lab and CAD Focus passed. Mock and live Qwen tests at 1440 and 390 repriced and changed the winner. |
| Weight and cost | Done for fictional grid | 843adf4 on f7ae3e2. 302 tests, build with chunk warning, lab and CAD Focus passed. Mock and live Qwen browser runs at 1440 and 390 selected all three and applied and undid the second. |
| Sling optimization | Done for bounded fictional study | bdb9953 on 3e38894. 299 tests, build with chunk warning, lab and CAD Focus passed. Mock and live Qwen Chromium checks at 1440 and 390 covered unchanged, infeasible, preview, Apply and Undo. |
| Wider optimization | Open | Recommend explicit project constraints and verified structural and rigging checks before considering other objectives. |
| Local preview and comparison | Done | ba5ee2f on 80f8e8d. 295 tests and build passed with existing large chunks. Lab 1440/768/390, Focus 1600/1024/390/360. |
| Agent interaction | Done for samples | ba5ee2f. Chromium mock and live oMLX at 1440/390. Apply, discard, undo, blocked navigation and delayed reply during manual edits. Cross-origin request returned 403. |
| Model interpretation | Part open | Numeric values are checked against request, fields and unit labels against the allowlist. Semantics can still be wrong and model notes sometimes repeat or misdescribe explicit units. Review actual changes before applying. |
| Deployment | Open | Local Vite dev and preview only. No hosted service, saved conversations, fine-tuning, real phone, solver rerun or engineering verification. |

## Run and verify

Use Node 24+, npm ci if needed, and local oMLX serving /v1/chat/completions on 127.0.0.1 port 8089. Default Qwen4-35B-A3B-oQ4e-mtp, override with METHORIUM_MODEL before starting Vite. No credentials in the viewer. Only the request and fixed field instructions go to local inference. Use fictional inputs. Run npm run dev -- --host 127.0.0.1 --port 5198 and visit http://127.0.0.1:5198/?mode=sim. The file-only demo omits the agent. Local screenshots and optional Mac shortcut are under ~/Documents/Methorium/Design-Agent-R00/. The server command is the portable equivalent.

In Screening use the example and Run comparison. With the fictional opening design, a 400 t sling limit alone yields 54.81% utilization. Adding a 65 mm leg wall gives 59.80%. Also tested increasing the dynamic factor by 10% to 1.265 and setting current to 1 m/s. Each request works against applied inputs. Apply or discard before another request. Apply is one undoable change. The baseline is session-only. The model proposes linked Procedure input patches and assumptions. Methorium recomputes both manifests, checks the linked timeline and calculates the comparison.

Run npm test, npm run build, npm run test:lab, node scripts/test-cad-focus.mjs and node scripts/test-design-agent.mjs. Set CHROME_PATH to your Chrome executable if needed. Repeat the last check with LIVE_MODEL=1 and oMLX running. Screenshots land in screenshots/agent/. Browser tests use fictional data. No Rust or Blender changes or tests. The existing untracked .ignore stays local.

## Sling optimization

In Screening choose Try a goal or enter “Keep sling utilization below 50%” and Run comparison. The local model supplies a target patch. The browser verifies the percent and searches from the applied design, independently of the pinned baseline. Search tests 13 lengths from the current sling through +6 m in 0.5 m increments. Limits, environment and DAF are fixed. A blank wall minimum locks the leg wall. An explicit minimum under Optimization bounds permits up to 10 mm of thinning in 1 mm steps plus the endpoint, for one search. These are illustrative bounds only.

Every valid design runs through the analytical solver and linked Procedure checks. Reject warnings, errors, other exceeded hook or axial limits and ratios greater than or equal to the target before rounding. Prefer the thickest wall then shortest sling, keeping the applied design when eligible. Open the scenario count to inspect every outcome. The recommendation is only best in this grid under that ranking. The original single-goal path optimizes one explicit sling bound. Neither mode verifies structural capacity, inventory or crane clearance. Model interpretation may miss free-form qualifiers. Use the visible bounds and review the preview.

The opening fixture gives 48.72%. Apply a 400 t sling limit and retry. No fixed-wall scenario meets 50%. For the fictional sensitivity check only, set a 45 mm minimum. 31 of 143 qualify. The first is 30 m and 48 mm at 49.996%, less than 0.01 percentage points below target. No edits are committed until Apply. Check screenshots/agent/optimizer-{1440,390}.png after running the browser checks above.

## Weight and cost study

In Simulation → Screening select Try weight + cost. Review the visible inputs, then Run comparison. The example pre-fills a minimum wall 10 mm below the applied thickness. A manually typed request leaves wall changes locked unless a minimum is entered. The fictional opening case has a 450 t per-sling limit. Use 45 mm minimum, strict sling utilization below 50%, nominal peak axial stress at most 8.5 MPa, USD 1,500/t steel and USD 1,500/m per sling. These are demonstration values, not a code allowable or market rates. Estimated cost covers dry steel mass and four sling lengths only. All three cards preview the design against the pinned baseline. Deltas on cards refer to option one.

101 of 143 qualify. In order, wall mm / sling m are 48 / 26.5, 49 / 24.5 and 47 / 29. Rank Pareto layers, then equal-weight squared distance from each layer's ideal using min-max scaling. Break ties by cost, mass and sling utilization. Show up to three, explicitly marking dominated backups. The original linked checks and yield limit still apply. The model extracts only the percentage. Enter rates and stress cap in the form. A long model explanation initially caused rejection, now regression tested. Review near-limit stress independently. No physical tests, procurement quotes, detailed structural analysis or real project inputs. Recommended next step is to agree a cost scope and stress criteria before expanding beyond fictional screening. Browser evidence in screenshots/agent/tradeoffs-{1440,390}.png and ~/Documents/Methorium/Design-Agent-R01/.

## Installed cost before dynamic timing (historical)

In Simulation → Screening choose Rank installed cost. Review the minimum wall, cap and rates and run. Edit rates returns to those inputs and discards the preview. Run comparison again to reprice. Browser rates are session inputs, excluded from shared links and review manifests. The previous Weight + cost mode retains its supply-only Pareto comparison.

Fictional USD only. Steel 1,500/t, slings 1,500/m per line, fabrication excluding steel 1,200/t, freight 2/t·nmi × 150 nmi. Offshore mob and demob 150,000 plus 240,000/day prorated over (350 linked Procedure minutes / 60 + 12 extra hours) × 1.20 / 24. All inputs except Procedure time are editable. Offshore cost is 364,000 across this fixture. No charter rounding, engineering, tax or separate contingency. Check scope overlap and calibrated rates before relying on any estimate.

The agent extracts the target. The solver ranks all 101 qualifying scenarios by total installed USD before rounding, then mass and sling utilization. The lowest three are 47 mm / 29 m ($2,519,731), 47 / 29.5 ($2,522,731), 48 / 26.5 ($2,524,579). Expand Previous three, repriced for the old shortlist using current supply rates. Tests also switch fabrication to 1 and freight to zero and check the 49 mm design becomes cheapest. Evidence under screenshots/agent/installed-*.png and ~/Documents/Methorium/Design-Agent-R02/. Next commercial decision is whether to persist named rate sets with the estimate scope and source date. Recommend versioned snapshots before project use. No vendor, vessel, market or field validation.

## Dynamic installation and reranking

Rank installed cost uses the above rates and constraints with 2,500 t requested capacity and 20 workable hours per day. The illustrative timing model reads the linked Procedure. It preserves the original 100 minutes of holds, sailing and empty recovery, scales 105 minutes of attach and release by sling length / 24 m and scales half of 145 minutes of loaded motion by relative factored hook utilization. Reference utilization comes from the unmodified fictional jacket. Effective capacity is the minimum of requested capacity, linked crane SWL and the hook limit. Reject overloads. Add 12 extra hours and multiply all productive hours by 24 / workable hours, replacing the prior weather uplift. Zero availability blocks the estimate. The model changes installed cost estimates only. The authored Procedure, motion checks and film timing stay unchanged.

101 of 143 eligible. Ranking in wall mm / sling m / offshore hours / installed USD is 47 / 29 / 21.7304 / 2,523,035, then 48 / 26.5 / 21.5251 / 2,525,830 and 47 / 29.5 / 21.77415 / 2,526,473. Repeating at 1,500 t and 12 h/day gives 37.7094 h for the winner. Tests regenerate the screenshots. Local copies and Rankings.csv are under ~/Documents/Methorium/Design-Agent-R03/. To reconstruct the CSV use the optimizer test fixture with both rate sets, filter rows with no reason, sort by cost, mass and sling ratio ascending and flatten breakdown.time and costs.

Next decision is calibration. Use reviewed phase durations and crane performance data before relying on estimates. No observed weather, wind or wave operating envelope, uninterrupted window analysis, rigging weight, load chart verification or schedule retiming. Weather presets are hypothetical availability scenarios. No changes to Rust or Blender.
