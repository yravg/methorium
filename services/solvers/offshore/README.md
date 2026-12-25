# One lowering mudmat: three-dimensional free-surface entry

This is a **fictional numerical experiment**, not a jacket load case, allowable lowering speed, certified impact factor or physical validation. The plate is rigid and the motion prescribed. The force is an output, not feedback to the motion.

## Reproduce

From the repository root, use a new directory for every run. Debian bookworm's OpenFOAM 1912 runs serially. No network is needed after building the image.

```sh
docker build -t methorium-offshore:physics services/solvers/offshore
run() {
  dir="$PWD/renders/offshore-$1"; shift
  mkdir -p "$dir" && cp samples/jacket-lift.cad.json "$dir/recipe.json" &&
    docker run --rm --network none --memory 1g -v "$dir:/work" methorium-offshore:physics "$@"
}
run coarse --level coarse
run medium
run fine --level fine
run slow --speed 1.2
run fast --speed 2.4
run flat --amplitude 0
run dt --max-co 0.325 --max-dt 0.002
node --test services/solvers/offshore/test.mjs
node services/solvers/offshore/check.mjs renders/offshore-{coarse,medium,fine,slow,fast,flat,dt}
```

`/work` must contain only regular `recipe.json`. The service uses `mudmat` and `matThickness` in metres, retains the full recipe, generates dictionaries and logs under `case/`, and publishes `result.json` by rename after successful extraction. `case/` includes `constant/polyMesh`, actual time directories, `log.*` and `postProcessing` tables. The sample took about 4/13/49 s and 27/90/214 MiB on arm64 Docker (coarse/medium/fine). Solver timeout: 600 s per command. Controls are bounded to the scope of this experiment, not operational limits:

- `--level coarse|medium|fine` (medium default). Plate cells per edge: 8/12/16. Cells in the metre below it: 9/14/19.
- `--speed` positive descent speed 1.2–2.4 m/s (1.8); `--amplitude` standing-wave amplitude 0–0.58 m (0.58).
- `--max-dt` 0.001–0.008 s (0.008); `--max-co` 0.2–0.65 (0.65), interface target min(0.4, selected Co). Adaptive targets are not hard bounds: medium observed maximum Co 0.751, tighter control 0.331.

## Model and coordinates

The fixed body frame is inertial for constant descent. Initially both fluids move up at the descent speed V; the bottom injects water at V throughout. The four outer sides are slip symmetry boundaries at x,y = ±9 m. Bottom z = −3.5 m. The top at z = h + 2.5 m is pressure open with air on return flow. The initial standing-wave displacement at a turning point is

`eta(x) = −0.52 + A sin(2π x / 36)` in metres.

Its slope vanishes at the tank ends. This is an initial-value release, not a sustained travelling-wave generator. Orbital velocity starts at zero in the earth frame; the wave subsequently evolves in interFoam. Sixteen x strips per cell integrate the initial liquid fraction. The plate underside is z = 0. The signed undisturbed mean immersion is `V t − 0.52`, not the actual disturbed waterline. There is no pre-run to remove startup transients.

The 6 × 6 × 0.055 m sample solid is **excluded**, not replaced by an unresolved cell or an infinite strip. A 3 × 3 × 5 block layout omits its central solid block. Two exact horizontal wall planes and four vertical rim faces close the solid; one *fluid* layer spans the rim height outside it. Flow escapes around all four edges. This resolves the geometric thickness, not the viscous boundary layer or squeeze film. `checkMesh` verifies all three solution directions; sample fluid volume is 1,959.84 m³.

Transient incompressible laminar VOF uses gravity 9.81 m/s², water/air density 1025/1.225 kg/m³, kinematic viscosity 1.05e−6/1.5e−5 m²/s and surface tension 0.072 N/m. Euler time integration, upwind momentum, two alpha subcycles, two pressure correctors. No turbulence closure, gas compressibility, flexible response, attachments, jacket interference or ocean radiation boundary. Finite depth, confinement, interface smearing and trapped air can substantially affect peak magnitude and timing.

## Reading the result

- `history` samples **each solved step**. `forceN` is total global [x,y,z] force on the plate, z positive upward; `pressureForceN` and `viscousForceN` are components, not additions to the total. `fx,fy` are plot x,z aliases. `t` and `timeS` are seconds. `pMax` is maximum underside physical pressure in Pa. The top total-pressure condition sets p0 = 0 for **reduced** pressure; reported `p = p_rgh + rho gh` uses OpenFOAM's gauge datum (gh = 0 at z = 0), not absolute pressure. No density rescaling. A uniform datum shift cancels on the closed solid. Check: vertical pressure force equals plan area times the difference of underside and topside average pressures.
- `wetFraction` and `topWetFraction` are wall area means of liquid fraction, **not** thresholded wetted areas. `firstContactTime` marks the first 0.005 underside mean and `firstHalfCellTime` the first local underside alpha ≥ 0.5. They are numerically different proxies, not measured first touch. For medium they were 0.09464 and 0.26250 s.
- `impulseNs` integrates the signed total vertical force by trapezoids from the first solved sample to 0.55 s, including startup, air, viscous and buoyancy effects. `impulse.{x,y}` uses plot axes. There is no invented t=0 force. Constant prescribed speed and mixed loads do not identify a separate added mass. Peak force is the largest upward sample without filtering.
- `frames` use actual field writes every 0.05 s, not interpolated force data. A centre section averages the two cells straddling global y=0, then samples containing cells on a uniform cropped x,z raster. `alpha` and `p` are bottom-left first, index `i + nx*j`, null inside `plate`. Plot y is global z. Vertical pixel height equals thickness; repeated values do not imply extra CFD resolution. Tiny alpha overshoots are retained.
- `waterErrorM3 = integral(alpha dV) − initialWaterM3 − 324 V t`. This compares with known bottom input assuming no water leaves the open top. It includes any spray loss, not just solver error; `maxSkyAlpha` separately monitors contamination. The default admits 320.76 m³ above initial 965.52 m³. `cumulativeContinuity` is the final logged solver continuity diagnostic, not a liquid volume.

## Actual runs (Debian 1912, fictional sample)

| Case | Cells | Steps | Up peak kN | t s | Impulse kN s | Underside max kPa | Max water residual m³ |
|---|---:|---:|---:|---:|---:|---:|---:|
| coarse | 13,760 | 85 | 696.98 | 0.32500 | 194.22 | 36.54 | 1.30e−6 |
| medium | 46,512 | 106 | 764.97 | 0.34375 | 185.63 | 51.34 | 4.70e−8 |
| fine | 110,336 | 147 | 803.20 | 0.34347 | 182.35 | 62.68 | 5.32e−8 |
| slow | 46,512 | 79 | 388.93 | 0.50000 | 86.77 | 24.29 | 4.32e−8 |
| fast | 46,512 | 127 | 1282.98 | 0.26029 | 300.58 | 88.84 | 1.10e−6 |
| flat | 46,512 | 89 | 1634.08 | 0.23807 | 189.24 | 62.28 | 4.52e−8 |
| dt | 46,512 | 275 | 747.53 | 0.34200 | 186.62 | 49.73 | 3.87e−10 |

The flat control restores near symmetry (maximum absolute lateral force 3.84 N per axis). In the standing wave, medium max |Fx| was 1.42 kN while max |Fy| was 8.35 N. The faster entry produces a larger, earlier upward peak. The time horizon stays fixed, so different speeds cover different immersion ranges; do not infer a universal scaling law. Medium to fine changes peak by +5.0%, impulse by −1.8% and local maximum pressure by +22%. The tighter time control changes medium peak by −2.3%. **Not grid converged**, especially for local pressure. These are numerical consistency and sensitivity checks, not comparison with a tank test. `check.mjs` tolerances check this sample's arithmetic and numerical behaviour only.
