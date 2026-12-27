# Live design comparison

## Continue prompt

> Resume yravg/Methorium on codex/live-design-comparison. Read AGENTS.md, this file and src/viewer/lab/{comparison,workspace,model}.ts. Option A is implemented. Start with npm run dev and /?mode=sim. Verify the 400 t preview, Apply, Set baseline and Undo before changes. Require npm test, npm run build, npm run test:lab and node scripts/test-cad-focus.mjs. Keep CAD Focus explicit and external solver results separate. If persistence is requested, first decide how to identify and validate both input sets.

| Scope | State | Evidence |
|---|---|---|
| Inspector and live preview | Done | 16e52d3 on 1e5ee2f. 292 tests, production build with existing large chunk warning. Browser lab 1440, 768 and 390. CAD Focus 1600, 1024, 390 and 360. |
| Offline example | Done | 16e52d3. Offline Chrome verified 450 to 400 t, Apply and Set baseline. |
| Saved comparisons or trained model | Open | Neither implemented. Recommend session baselines until review provenance is specified. |

The opening design is the baseline. Editing Simulation inputs previews the analytical model, metrics, findings and ratios. Invalid input shows applied values. Apply commits through the existing history. Navigation and export retain existing commit rules. Set baseline uses the applied design without changing undo history. Reload starts a new baseline. CAD geometry is compared after application. Imported designs use the same comparison when returning to Screening. The model view preserves the camera during typing.

Run the commands above with CHROME_PATH set to the Chrome executable if needed. Automated edits use the labelled fields in scripts/test-lab.mjs. In the fictional example, changing Limit per sling to 400 t keeps demand at 219.22 t and increases utilization from 48.72% to 54.81%. At 200 t expect an over-limit flag. These examples are screening inputs only.

Build a new standalone viewer with `node scripts/cad/focus-demo.mjs /tmp/Methorium-comparison.html --comparison`. Open the file without a hash for an automatic 400 t preview. The normal app starts unchanged. Local outputs are ~/Documents/Methorium/Design-Comparison-R01/Live.html and Live.png. No physical phone, other browsers, fresh external solver jobs, Rust, Blender, deployment or engineering approval checked. Pre-existing untracked .ignore excluded.
