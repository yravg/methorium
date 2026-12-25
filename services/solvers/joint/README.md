# Local tubular joint | fictional sample only

This is a stand-alone elastic sensitivity experiment, not a capacity or fatigue check.
It uses the recipe dimensions and local angle, **not** the boundary displacements or
loads of the global jacket. From the repository root, use fresh job directories:

```sh
docker build -t methorium-joint:physics services/solvers/joint
mkdir -p renders
for d in coarse medium fine; do
  mkdir "renders/$d" || exit 1
  cp samples/jacket-lift.cad.json "renders/$d/recipe.json"
  docker run --rm --network none --memory=1g --memory-swap=1g \
    -v "$PWD/renders/$d:/work" methorium-joint:physics --level "$d" || exit 1
done
python3 services/solvers/joint/test_joint.py renders/coarse renders/medium renders/fine
```

Default level: medium. The image reuses the pinned FE tools stage; the structured
mesh is generated directly, without calling Gmsh. Each job retains CalculiX 2.20
`.inp` (nodes, elements, constraints, loads), `.log` and `.dat` (U, RF, S, ELSE)
for both cases. `result.json` is published last. `surface.json` uses metre XYZ,
zero-based triangle indices, a parallel `regions` array, and vertex-aligned
`fields.{axial,bending}.{misesMPa,displacementMm}` (scalar and XYZ vector).
Interior element faces are culled; open tube bores and cut faces remain visible.

## Model and checks

* Use CAD `leg-1` and `brace-1-1-a`: the near lower corner to the adjacent
  corner one level up, including taper in both horizontal directions. Rotate to
  chord +Z, brace toward +X in XZ (47.5801° included angle). The origin is the
  intersection of the extended axes, not the weld. The chord extends two outside
  diameters each way from the contact centre. The brace cut is three brace
  diameters from the axes intersection along the brace. This idealized chord
  extension replaces the base detail. Both chord annuli fixed in XYZ; no mudmat,
  grout, adjacent members, gravity, buoyancy or global compliance.
* Steel E = 210 GPa, ν = 0.30 throughout. Hollow 1600 × 55 and 600 × 24 mm
  tubes. Each brace generator intersects the intact chord cylinder at its own
  saddle point. Shared nodes throughout; no internal cap, beam or tie constraint.
  The triangular fillet extends one brace thickness along the brace and one
  thickness in the **projected radial parameter** on the chord. The physical
  chord leg varies with angle. Sharp toe/root, perfect bonding, no fit-up gap,
  penetration profile, residual stress, material nonlinearity or crack model.
* C3D8I incompatible-mode bricks, with C3D6 wedges closing the fillet. Check
  positive signed edge triple product normalized by edge lengths at every corner
  (minimum 0.2908 across the three sample grids). This checks orientation, not
  distortion everywhere or continuum accuracy. Nodes count physical mesh points,
  not internal incompatible-mode variables. Coarse has only one brace layer.
* Separate 1 MN tension and +100 kNm in-plane bending about Y. Consistent nodal
  forces from 2×2 quadrature of constant or linearly varying axial traction on
  every annular cut quad. Normalize on the faceted section. Sum F and r×F at
  applied and restrained nodes about the origin, including separate end reactions.
  Reject residuals ≥10 N or ≥10 Nm or relative disagreement >1e-5 between
  summed internal energy and ½ F·u. No externally imposed rotations.
* Peaks are unsmoothed von Mises from six-component stresses at all integration
  points (8/brick, 2/wedge); element and point IDs are one-based in the deck.
  For display, average adjacent element Mises means, using only the nearer
  radial Gauss plane in each chord brick. This is not a free-surface extrapolation.
  Sample on the chord along +Z at the upper crown, 0.4, 1 and 2 chord thicknesses
  (22, 55, 110 mm) from the outer weld toe. `scf` is the first smoothed sample
  divided by nominal **brace** stress N/A or M/Z on the exact circular section.
  This local ratio may be below one. It is neither a maximum over the weld nor
  a design hot-spot or fatigue SCF.

## Sample run: axial / bending

| Grid | Sectors | Layers chord / brace / weld | Elements | Peak MPa | 22 mm ratio | Max U mm | Strain energy J |
|---|---:|---:|---:|---:|---:|---:|---:|
| coarse | 24 | 2 / 1 / 1 | 2712 | 58.49 / 27.60 | 1.091 / 0.692 | 0.889 / 0.308 | 338.08 / 20.03 |
| medium | 32 | 2 / 2 / 2 | 5664 | 77.28 / 30.81 | 1.129 / 0.714 | 0.919 / 0.315 | 345.47 / 20.32 |
| fine | 48 | 3 / 3 / 3 | 19008 | 88.38 / 34.48 | 1.202 / 0.749 | 0.938 / 0.319 | 349.87 / 20.46 |

All six cases: residuals below 0.080 N and 0.152 Nm, relative energy error below
1.5e-7. Medium to fine: peak stress rose 14.37% / 11.90%, local ratio 6.45% /
4.82%, displacement 2.02% / 1.07% and energy 1.27% / 0.72%. Fine crown path
MPa: 27.67, 25.44, 22.52 / 12.45, 10.37, 7.83. **Stress has not converged.**
The grids refine several dimensions together. In particular, the sampled Gauss
plane approaches the surface. Neither peak nor path isolates a notch-radius effect.
