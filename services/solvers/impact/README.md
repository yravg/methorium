# Wet-bed bore against one horizontal jacket brace

This is an unvalidated, fictional **section experiment**, not a structural design load. `interFoam` advances transient, incompressible air and water with a resolved free surface. No prescribed force, analytical wave profile, steady equivalent flow or synthetic animation is used. The only geometry taken from the jacket is the circular outside diameter `D = recipe.braceDiameter`.

## Reproduce from the repository root

```sh
src=services/solvers/impact
docker build -t methorium-impact:physics "$src"
node --test "$src/impact.test.mjs"  # unit checks; CFD skipped without FOAM_ETC
docker run --rm --network none --memory=1g --entrypoint node \
  methorium-impact:physics --test /opt/impact/impact.test.mjs

mkdir -p renders
study=$(mktemp -d "$PWD/renders/bore.XXXXXX")
run_bore() {
  name=$1; shift
  mkdir "$study/$name" && cp samples/jacket-lift.cad.json "$study/$name/recipe.json" &&
  docker run --rm --network none --memory=1g -v "$study/$name:/work" \
    methorium-impact:physics "$@"
}
run_bore medium
run_bore coarse --level coarse
run_bore fine --level fine
run_bore half --level medium --max-co 0.1 --max-dt 0.00075
# Optional: isolate grid effects with the same small step ceiling on each mesh.
for m in coarse medium fine; do run_bore "fixed-$m" --level "$m" --max-dt 0.0001; done
```

Each input directory must contain only a regular `recipe.json`. Use the raw fictional `sample-jacket-lift` recipe, not a compiled CAD manifest. The service accepts diameters 0.3 to 1.2 m, `--level coarse|medium|fine` (default medium), `--max-co` 0.1 to 0.2 (default 0.2), `--max-dt` 0.0001 to 0.005 seconds (default 0.0015). Only the sample D = 0.6 m was studied. The JSON is published by rename after all checks. Keep the case directory: it contains dictionaries, mesh, `log.*`, `postProcessing/` and the native time directories, including `U`, `p`, `p_rgh` and `alpha.water`. Typical adaptive runs took 5 to 28 s and 12 to 37 MB each on the test host; tighter settings can cost much more.

## Physics and discretization

- Coordinates are metres from the left bed corner; +x right, +y up. The rigid tube spans 1 m along z at (4D, 1.5D), in an 8D by 4D tank. One extrusion layer, empty end patches. Four curved O-grid sectors meet eight rectangular blocks. Circumferential face counts are 64/96/128, undisturbed cell pitches 75/50/37.5 mm for the sample. No staircase wall.
- At rest before release, a reservoir of width 2 × D at depth 2.5D abuts a tailwater depth 0.5D. `setFields` sets water volume fraction to one in those aligned cells and zero elsewhere. There is no gate after release. The 0.3 m initial gap between water and tube underside means the rising bore must wet the tube. The initial velocity and reduced pressure guesses are zero. The first pressure correction starts the flow; early air loads include startup transients.
- Gravitational acceleration 9.81 m/s², seawater density 1025 kg/m³ and kinematic viscosity 1.05e-6 m²/s, air 1.2 kg/m³ and 1.5e-5 m²/s, surface tension 0.072 N/m. No slip at tube, bed and end walls; zero normal alpha gradient there. The top uses total pressure, pressure-driven inlet/outlet velocity and air on inflow. Reflections are possible; this is neither a periodic sea nor a wave-absorbing basin.
- Debian Bookworm OpenFOAM 1912, Euler time stepping, MULES with two alpha corrections, unit compression, van Leer advection, limited linear momentum, two pressure correctors and one non-orthogonal correction. Both Courant targets use `--max-co`; OpenFOAM adjusts steps to write intervals, so targets are not strict measured maxima. End time `0.72 sqrt(D/0.6)` s. Use the logged maxima rather than the requested settings. In development a 0.4 target caused alpha undershoot and solver failure on refined grids; those trials are excluded.
- The laminar closure does not resolve high-Re turbulence or boundary layers. Incompressible air cannot reproduce trapped-air cushioning dynamics or acoustic peaks. No spanwise flow, shielding, structural response, wetting-angle model or experimental calibration. Numerical checks do not validate the physical assumptions.

## `result.json` and independent checks

`recipe` is copied unchanged. `controls`, `level`, `cells`, `tube`, `maxCourant`, `maxAlphaCourant`, `minAlpha` and `maxAlpha` describe the run. `conservation` gives initial and final water m³ for the unit span, absolute relative final error and maximum absolute relative error over the run. Compare the geometric initial volume (2.88 m³) with the per-step integral of `alpha.water` in `postProcessing/volume/0/volFieldValue.dat`, not the display raster. Zero means no difference at file precision. Publication requires `Mesh OK.`, a completed solver, synchronized traces, volume drift below 0.1%, both measured Courant maxima below one and alpha within 0.0001 of [0,1].

`history` stores every recorded `{t,fx,fy,pMax}` in seconds, N/m and Pa. `postProcessing/load/0/force.dat` reports total, pressure and viscous vectors; the first vector is used once and checked against the sum of the other two. A 1 m span makes N numerically equal to N/m. `peakForce` is the maximum simultaneous `hypot(fx,fy)` at `peakTime`, **not** the sum of independently maximized components. `impulse.{x,y}` integrates those signed components by trapezoids from the first recorded solver time through the last, in N s/m. It includes air loading, hydrostatics, impact and subsequent flow. No quasi-static baseline has been subtracted, so neither peak nor impulse isolates a slam-only component.

`postProcessing/contact/0/surfaceFieldValue.dat` contains independent patch maxima of **physical p in Pa** and alpha. No multiplication by density. Since the vent sets zero total reduced pressure and gravity points down, add `rhoAir * 9.81 * tankHeight` (28.2528 Pa here) to reference the static gauge to still air at the vent. A constant datum does not alter the closed-wall resultant. `peakPressure` and `peakPressureTime` refer to the highest wall value, not a cell-centre image pixel. `firstContactTime` is the first step with any tube face at alpha >= 0.5, or null; it is a numerical wetting criterion, not an exact front arrival.

`frames` contains 24 actual CFD writes, every 0.03 s on the sample. Each `{t,nx,ny,xMin,xMax,yMin,yMax,alpha,p}` has a 128 by 64 Cartesian **display** grid with edge bounds in metres. Flat index `i+nx*j` starts bottom left. Centres sample the nearest native cell centre from `0/C`; both fields are null inside the tube. Alpha is display-clipped to [0,1] and rounded to 5 decimals, gauge pressure to 0.1 Pa. No reconstructed zero-time pressure or interpolated event frames. Use full-rate histories for timing and peaks, original fields for analysis.

## Measured sensitivity, fictional D = 0.6 m

Identical physical case, adaptive controls except where noted. Times in s; `F` in N/m, `p` in Pa, `Ix,Iy` in N s/m. `Co` and `Coα` are observed maxima.

| Run | Cells | Steps | Co / Coα | Contact | F @ t | Wall p @ t | Ix, Iy |
| --- | ---: | ---: | --- | ---: | --- | --- | --- |
| Coarse | 2176 | 904 | .2404 / .2058 | .36572 | 2452 @ .40102 | 10778 @ .39794 | 285.7, -32.1 |
| Medium | 4896 | 1351 | .2280 / .2018 | .36680 | 2403 @ .38967 | 13102 @ .38707 | 268.5, -83.0 |
| Fine | 8704 | 1852 | .2293 / .2103 | .36771 | 2592 @ .38730 | 15652 @ .38302 | 280.9, -136.4 |
| Medium, half targets | 4896 | 2724 | .1121 / .1021 | .36605 | 2397 @ .39000 | 13382 @ .38712 | 269.9, -91.5 |

Maximum relative water-volume drift over these four runs: 1.35e-8 or less. Medium to fine changed the force peak by +7.9%, the local pressure peak by +19.5%, and shifted contact by +0.91 ms. Halving both time controls at medium changed the force by -0.27% and pressure by +2.13%. The resultant is non-monotonic across grids and the signed vertical impulse is especially sensitive. **Do not infer mesh independence or use these peaks for design.**
