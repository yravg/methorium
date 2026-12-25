# 0012. Review transient impact and local solid stresses as separate studies

**Status:** Accepted, 25 December 2026. Extends [0011](0011-upstream-cad-simulation.md).

## Decision

Use OpenFOAM interFoam for two air/water volume-of-fluid (VOF) experiments and CalculiX for an isolated welded Y-joint. All data are fictional. These are real numerical solutions of bounded problems, not a coupled analysis of the installation, a validation against physical tests or a design check. Keep the source geometry, solver assumptions and load cases visible. Never use a local pressure maximum as a distributed pressure or multiply an isolated force by the number of members.

In **Simulation**, open **Wave slam**, **Mudmat entry** or **Joint FEA**. The addresses are `/?mode=sim&case=impact`, `/?mode=sim&case=offshore` and `/?mode=sim&case=joint`. A clean session displays the fine mesh and all three grid summaries. Data and visualizers load on selection only. No Docker endpoint or file upload service is exposed. **Files → Open physics run** reads a local `*.physics.json` and verifies the complete recipe; a changed design cannot silently display a stale case. **Use saved run** removes the local override. A URL selects the bundled case, not a copy of someone else's imported file. Use **Run JSON** to exchange a study and the CSV button for the force history or crown paths. **Save review** covers the separate CAD / screening workflow.

### What each case means

- [Wave slam](../../services/solvers/impact/README.md): wet-bed dam-break bore on a fixed Ø0.6 m tube. This is a 2D unit-span section, not a regular wave train. The fine mesh (8,704 cells) reached 2.592 kN/m resultant at 0.387298 s. Peak local gauge pressure 15.652 kPa, horizontal impulse 0.281 kN·s/m. Wetting uses maximum wall water fraction ≥0.5. The 2.880 m³ initial water budget drifted by at most 1.35e-8 relative across the three grids.
- [Mudmat entry](../../services/solvers/offshore/README.md): 3D, isolated 6 × 6 × 0.055 m plate, 1.8 m/s prescribed descent through a released 0.58 m amplitude, 36 m wavelength standing disturbance. Upward inflow in the plate frame, four open escape edges, finite tank. Fine mesh (110,336 cells): 803.20 kN upward at 0.343467 s, 182.352 kN·s vertical impulse and 62.676 kPa maximum underside gauge pressure. Check pressure force against 36 m² × (under minus over mean pressure). Initial 965.52 m³ plus 320.76 m³ admitted by 0.55 s. The 0.005 area-mean and 0.5 local water-fraction thresholds are distinct wetting diagnostics, not geometric contact times. OpenFOAM Z is displayed as vertical y; |Fxy| is the in-plane projection. The full three-component vectors are in the JSON.
- [Joint FEA](../../services/solvers/joint/README.md): first-bay leg/brace angle 47.58°, two clamped chord ends, bonded idealized fillet, sharp toes and roots. The two independent distributed cut-face loads are 1 MN axial tension and 100 kN·m bending about local Y. The local chord axis is Z. With 19,008 C3D8I/C3D6 solids the integration-point peaks are 88.38 and 34.48 MPa; maximum motions are 0.938 and 0.319 mm. The contour legend and probes use smoothed nodal values, not those peaks. Deform exaggerates motion for display only. Both walls have three layers on fine. Across all six solves the worst resultant imbalances were below 0.080 N and 0.152 N·m; external work agreed with strain energy within 1.5e-7 relative. The field named `scf` in the raw format is a **local equivalent-stress ratio**, not a fatigue hot-spot SCF. See the +Z crown path 22/55/110 mm from the toe. No plastification, defect, residual-stress or capacity prediction.

The fluid controls step through actual nonuniform solver samples. The field is the nearest saved snapshot (24 tube, 11 plate), not a reconstruction at the cursor time. The field raster is not the computational mesh. Force includes hydrostatics, pressure and viscous contributions; impulses use signed trapezoids from the first sample through the end, including startup. No separated added mass, compressible air cushion, turbulence closure, FSI or whole-jacket transfer. No Procedure motion, permissible lowering speed or utilization is inferred from these studies.

### Sensitivity, not physical validation

Changes below are signed relative to the **medium** mesh. The panel's absolute differences instead divide by the **finer** value, explicitly labeled. Neither convention estimates discretization error.

- Medium to fine tube peak force +7.9%, pressure +19.5%. Halving both time controls on medium changed peak force by −0.27%. Holding all three grids at 0.1 ms (7,200 increments) still changed medium to fine force by +8.6% and pressure by +17.5%.
- Medium to fine plate peak +5.0%, impulse −1.8%, pressure +22%. Tighter time controls changed the medium peak by −2.3%. With all else fixed, flat water gave 1,634 kN and the 1.2/2.4 m/s runs gave 389/1,283 kN. Speeds cover different immersion ranges in the same window; do not fit a universal speed law.
- Medium to fine axial/bending peak stress +14.37/+11.90%, crown ratios +6.45/+4.82%, motions +2.02/+1.07%. The ideal sharp weld may remain singular under refinement. **Peak stresses and pressures are not mesh converged.**

### Reproduce locally

Use Node 24+ and Docker Compose v2. From the repository root after `npm ci`:

```sh
npm run sim:physics -- samples/jacket-lift.cad.json --study --level fine
npm run sim:physics -- --case impact --study --level fine --max-dt 0.0001 --no-build
npm run sim:physics -- --case impact --max-co 0.1 --max-dt 0.00075 --no-build
npm run sim:physics -- --case offshore --max-co 0.325 --max-dt 0.002 --no-build
npm run sim:physics -- --case offshore --amplitude 0 --no-build
npm run sim:physics -- --case offshore --speed 1.2 --no-build
npm run sim:physics -- --case offshore --speed 2.4 --no-build
```

A fresh study directory is printed. Keep the native mesh, logs, pressure/phase fields, CCX decks and reaction files there. Only `recipe.json` is supplied initially to each isolated job. Runs are serial, network disabled, 1 GiB container limit. Expect roughly 475 MiB for the baseline suite. `--study` computes three levels, `--level` selects the displayed level (default medium). To repack without recomputing, use `npm run sim:physics -- --study --level fine --collect renders/physics/<job>`. Use the original recipe as the positional argument for an edited study. Respect geometry bounds in each solver README. Run `npm test`, `npm run build`, then `npm run test:physics` to check the imports and interaction paths. Deterministic replay on the tested host does not imply cross-platform bitwise identity or physical accuracy.

For the silent private host, use `npm run build:private`. This keeps the same CSP, disables runtime code generation in the validator and skips the request for the absent narration manifest. The regular build still discovers optional voice-over files.
