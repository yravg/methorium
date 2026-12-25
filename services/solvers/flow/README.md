# Member crossflow (fictional lab only)

Run from the repository root with a CAD manifest in a mounted directory:

```sh
docker build -t methorium-flow:lab services/solvers/flow
docker run --rm --network none -v "$PWD:/work" methorium-flow:lab \
  --cad /work/cad.json --out /work/flow --current 1.2
docker run --rm --network none --entrypoint node methorium-flow:lab --test /opt/flow/check.mjs
```

The service reads `fictional: true`, `id` and `members[].{id,diameter}` from the
CAD manifest. `--member ID` selects one tube; otherwise the first maximum outside
diameter wins. `--current` is the **normal** speed in m/s, default 1.2. Use a fresh
output directory per run. To generate dictionaries alone, use `--generate-only`
(also works with `node services/solvers/flow/flow.mjs` on Node 22+).

`case/` retains dictionaries, mesh, final fields, `log.*` and `postProcessing/`.
After `blockMesh`, a passing `checkMesh` and `simpleFoam` (Debian OpenFOAM 1912),
`result.json` and stdout report the last of 500 iterations. An incomplete run,
missing/inconsistent traces or generate-only mode yields no result file.

- Local x follows the current; local z spans one metre of an isolated circular
  cylinder with empty ends. Four curved blocks, 5,376 cells, outer limits ±8D,
  symmetry on lateral sides. No-slip wall, uniform inlet, zero outlet gauge p.
- Steady k-epsilon RANS, wall functions, first-order upwind, 5% turbulence intensity,
  0.07D length scale, density 1,025 kg/m³, kinematic viscosity 1.05e-6 m²/s.
- `dragNPerM` sums pressure and viscous x forces from `load/0/force.dat` over the
  one-metre span. `cd` uses ½ρU²D per metre. `wallPressureMinPa` and
  `wallPressureMaxPa` multiply extrema of wall kinematic p by density, excluding
  hydrostatic pressure. `dragDriftPct` is the last 50 iterations' peak-to-peak
  drag divided by final drag, in percent, not proof of convergence.

This coarse screening case is not validated for design. No whole-jacket load,
member interaction, inclination, finite ends, resolved vortex shedding, transition,
free surface, splash, wave loading or slamming. Review residuals, near-wall
resolution, domain sensitivity and mesh independence before interpreting loads.
