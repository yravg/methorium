# Methorium dashboard feasibility

## Continue prompt

> In yravg/Methorium on codex/dashboard-study read AGENTS.md and docs/handoff/dashboard.md, then src/viewer/lab/{workspace,design,studyPanel,waveView}.ts. Review docs/design/comparison/index.html in a browser and confirm the layout. If implementation is requested, first test a session baseline against the fictional jacket with only the sling limit changed. Preserve separate solver provenance and Procedure findings. Run npm test, npm run build and npm run test:lab. Check keyboard and touch at desktop, portrait and landscape sizes.

| Work | State | Evidence |
|---|---|---|
| Source and sample check | Done at 4d3a8be | Default readDesign via Vite SSR, 289/289 tests and production build passed with a chunk over 1000 kB |
| Review comparison | Open | Proposal below. No viewer implementation, phone, solver rerun or performance validation |
| Live monitoring | Open | No telemetry source established in the reviewed viewer paths |

## First decision

Which demand is closest to its input limit, and what changed since the last design? Extend Simulation in place. The existing Lift & current bars in workspace.ts already answer the first half. Add a session-only baseline to answer the second. Decide later whether to save baselines with a review.

Fictional dry jacket, rigging mass excluded. Reproduce with readDesign(new URLSearchParams()) in design.ts and the three ratios in workspace.ts. These are analytical screening values only.

| Quantity | Default demand | Reference | Ratio |
|---|---:|---:|---:|
| Most loaded sling | 219.22 t | 450 t per sling | 48.72% |
| Hook | 820.25 t | 2,500 t | 32.81% |
| Peak axial stress | 8.05 MPa | 355 MPa yield | 2.27% |

Pin the initial inputs and results. Change only the sling limit to 400 t. Expect 54.81% (+6.09 percentage points using unrounded ratios), unchanged tension and unchanged other rows. Label the denominator change. Test above 100% with a 200 t limit. Keep uncapped text and an explicit over-limit marker. Preserve selection across valid edits by stable ID, clear missing IDs with a reason. Preview on hover or focus, commit by click, tap or Enter. Clear comparison separately from resetting inputs. Never imply engineering approval.

## Other views

- Procedure already has Steps, findings and playback in main.ts. Offer next finding with a Step link where available. Keep work minutes distinct from film seconds. Do not animate static load ratios as Step history.
- Wave slam already pairs recorded traces with a field, probes and contact/peak jumps in waveView.ts. Compare compatible runs at a common event only when both have it. Show each nearest frame time, keep N separate from N/m and label missing samples. Keep this physical clock independent of the Procedure. Reuse studyPanel.ts CSV and run JSON.
- A future live view needs a feed with source, units, sequence, event time, expected interval and agreed delay thresholds. Show last receipt and window. Deduplicate and order within a bounded buffer, mark gaps, resync by snapshot after reconnect or backgrounding. Retain last good values with distinct delayed, stale, offline, partial or error labels. Prefer summaries on weak links. Use accessible in-app alerts on transitions only.

## Interaction and technical targets

Replace the analytical snapshot on validated edits. Label old values on invalid edits. Show saved runs separately and disable application on mismatch. On desktop keep the model central with three fixed rows alongside it. Phone portrait starts with source, highest ratio and delta above the model. Put controls in a bottom sheet with the summary pinned above the keyboard. Landscape gives the trace more width and step buttons. Support reduced motion, keyboard navigation, a screen reader table and comparison CSV with both inputs, units and assumptions.

Target one existing model and one HTML comparison, or one Canvas field and one Canvas trace in replay. No new chart dependency. Target under 8 ms per canvas and 33 ms total per active frame at 30 fps, measure on phone before claiming it. Redraw comparisons only on edits. For dense histories use min/max per pixel, preserve full samples for selection and export, lower field refresh first and pause hidden views. Test peak preservation, mismatched runs and interrupted imports.

## R00 interactive mockup

Done on top of 17f6075. Open docs/design/comparison/index.html directly. The two embedded screenshots show /?mode=sim in the local cad-focus workspace at 4d3a8be plus in-progress viewer edits. The captured model and original controls are static. No edits to the application. Recommend A to keep the model and metrics visible. B covers the scale, C can overlap the model and D obscures it during review.

In Chrome, switch Before and A–D at 1600 and 1024. For each layout choose 450, 200 and 400 t. Verified 48.72%, 109.61% and 54.81%, panel fit and table close/reopen with Playwright. No mobile portrait or live editing check. The HTML is self-contained. Local stills and Options.png are in ~/Documents/Methorium/Design-Comparison-R00/. Recreate them by capturing #frame for each option at native width.
