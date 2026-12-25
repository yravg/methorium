# Suspended jacket: axial screening only

**Fictional model, not lift approval.** This solves one static dry-gravity case with all four lift points restrained in X, Y and Z. `--daf` scales gravity, not a time history. The horizontal reactions arise from those restraints, not sling angles. This is neither the analytical sling model nor a replacement for a beam, shell or connection assessment. No bending, local stress, buckling, yielding, padeye or mudmat stiffness, contact, buoyancy, current, dynamics or design checks.

## Run

Compose service `fea`: build context `./services/solvers/fea`, bind a dedicated writable job directory to `/work`, `network_mode: none`, `mem_limit: 1g`. The image pins the Debian slim base and Gmsh/CalculiX packages; building requires Debian mirrors. No network is needed for a solve. Run from the Compose project directory:

```sh
docker compose -f docker-compose.solvers.yml build fea
docker compose -f docker-compose.solvers.yml run --rm -T --entrypoint python3 fea /app/test_fea.py -v
docker compose -f docker-compose.solvers.yml run --rm -T fea cad.json fea --daf 1.15
```

`cad.json` is a fictional lab CAD manifest in `/work`, not a recipe alone. Paths are container paths. CLI defaults: `cad.json`, `fea/`, DAF 1.0. Use a separate output directory per concurrent job. For a standalone synthetic reproduction from this folder:

```sh
docker build -t methorium-fea:lab .
job=$(mktemp -d)
run() { docker run --rm --network none --memory 1g -v "$job:/work" "$@"; }
run --entrypoint python3 methorium-fea:lab /app/test_fea.py --fixture > "$job/cad.json"
run methorium-fea:lab
run methorium-fea:lab cad.json amplified --daf 1.15
```

## Model and output

- CAD units: metres, tonnes, Y up. Checks the ordered lift points, 2–10 ring planes, legs, rings, X braces, tube sections, bounds, centre of gravity, volume and mass against the recipe and mesh. No deductions for overlaps. Area = π × wall × (diameter − wall).
- Gmsh generates an MSH 2.2 line mesh. Legs split at ring joints. Crossing braces are **not** joined at midspan. Each joint-to-joint span is one T3D2 bar with no transverse stiffness; inserting unconstrained intermediate pins would introduce mechanisms. Gmsh also lists point entities, excluded from the structural element count.
- CalculiX linear elastic steel: E = 210 GPa, ν = 0.3. Half each bar's weight at each end, plus one square mudmat at each foot, applied along −Y using 9.80665 m/s². Reactions are internal nodal forces minus applied nodal loads at the restraints.
- `result.json` is published only after successful checks. `members` keeps CAD IDs; `stressMPa` is the signed largest-magnitude axial stress (positive tension), `displacementMm` the maximum nodal translation magnitude on that member. `elements` and `nodes` expose the full field; `reactionsKN` follows CAD lift-point order. Use `model.geo`, `model.msh`, `model.inp`, `model.dat`, `gmsh.log` and `ccx.log` for audit. Do not use intermediate files from a failed job.
- Stress = mean of the eight CCX integration-point projections nᵀSn along the unit bar axis. Check against E × axial strain from nodal displacements (relative tolerance 0.0002 or 100 Pa absolute, allowing for printed precision). Reject incomplete results or either global or worst joint force imbalance ≥ 0.00001 of total applied weight.

## Recorded synthetic checks

Linux arm64, Gmsh `4.8.4+ds2-3`, CalculiX `2.20-1`. Four bars of area 0.01 m² run from (0,0,0) to (±1,1,±1) m. For a 1,000 N downward apex load, L = √3 m and vertical direction cosine c = 1/√3. By equilibrium σ = P/(4Ac); by compatibility drop = σL/(Ec). Analytical: 43,301.2702 Pa and 6.18589574 × 10⁻⁷ m. Computed: 43,301.28 Pa and 6.185896 × 10⁻⁷ m. This checks the element and postprocessor, not the physical adequacy of a jacket truss.

Default synthetic 44 m jacket: 44 members, 16 joints, 52 bars. Expected vertical reaction per corner = total weight / 4 by symmetry.

| Static factor | Applied kN | Expected / computed Y kN per corner | Peak abs. MPa | Max mm | Global relative imbalance |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.00 | 6994.69182 | 1748.67295 / 1748.67266 | 5.13332 | 0.776208 | 1.69e-7 |
| 1.15 | 8043.89559 | 2010.97390 / 2010.97386 | 5.90332 | 0.892639 | 1.97e-8 |

Two separate 1.15 runs produced identical `result.json` on this host. Tests also exercise 2-plane straight legs, a 10-plane rectangular top, invalid geometry and stale mass rejection. These are numerical checks, not mesh convergence or independent design validation.
