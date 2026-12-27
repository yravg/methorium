# Pali Ijo on the Methorium jacket

27 December 2026 · Fictional geometry experiment · Apple silicon · No engineering sign-off

**Keep Rust for the jacket recipe and OCCT for assembly exchange.** Pali Ijo is useful today as an optional offline check on individual tubes, plates and simple bores. Its native CLI returned success when an OCCT file with 59 solids came back as one. Reject that path for assemblies. No Pali Ijo dependency or runtime change is part of CAD Focus.

## What we tested

The Rust release CLI computed the recipe manifest. The same endpoints and dimensions drove two independent solid builders, our existing OCCT adapter and Pali Ijo. We converted metres east/up/south to millimetres east/north/up. All quantities below sum 44 untrimmed hollow tubes and four plates at 7.85 t/m³. The other 11 solids are illustrative context. Neither builder independently verifies the Rust member layout.

| Leg wall | Rust m³ | OCCT m³ | Pali Ijo m³ | Derived tonnes | CoG height m |
| --- | ---: | ---: | ---: | ---: | ---: |
| 55 mm | 90.861155 | 90.861155 | 90.861155 | 713.260065 | 19.336418 |
| 65 mm | 99.149373 | 99.149373 | 99.149373 | 778.322582 | 19.559076 |

- All 96 native single-part STEP files contained the requested product name and reopened as one valid OCCT solid each. Maximum relative volume difference across measurements and reopened parts was below 3 × 10⁻¹⁴. Maximum centroid distance was below 2 × 10⁻⁹ mm. The regression thresholds are 10⁻⁸ relative volume and 0.0001 mm centroid distance. This is numerical agreement on this sample only.
- A separate 6000 × 6000 × 55 mm plate with a centred Ø1600 mm through-hole measured 1.869415939 m³ when reopened, matching the analytic subtraction. The Rust recipe rejected an 850 mm leg wall. Pali Ijo rejected equal inner and outer radii.
- The same leg returned 11.896814 m³ from the solid measurement and 11.820518 m³ from the mesh summary, about 0.64% lower. Use the solid measurement. The CLI's mesh summary can look plausible even on a solid input.
- OCCT reopened 59 valid solids in the source STEP and one in the Pali Ijo re-export. Its 11.896814 m³ matched the first leg's volume. The file contains multiple named products. We did not test arbitrary STEP assembly hierarchies. Check counts, identity and units before even displaying a proposed import.
- In two local baseline runs the Rust CLI took 5–7 ms, OCCT construction and measurement 77–90 ms, and Pali Ijo native construction 846–1092 ms. The latter launches 49 processes and writes JSON. OCCT builds the context as well. These are workflow timings with different workloads. Use an in-process benchmark before choosing a kernel on speed.

## Browser result

In Chromium 159.0.8154.6, the stock Wasm build created and measured the four plates. All 44 pipe operations and four attempted STL exports failed on native-only logging. Removing only the isolate lookup exposed a second error reading platform environment variables. In a disposable checkout we made three browser-only changes in the logger. All 48 parts then measured successfully at 90.861155 m³ combined. STEP and STL produced nonempty output for all 48. We reopened every STEP in OCCT, with maximum relative volume error below 3 × 10⁻¹⁴ and centroid distance below 2 × 10⁻⁹ mm. We did not check STL topology, other browsers, mobile devices, or the edited wall in Wasm. The patched module is an experiment, excluded from the application.

**Next experiment.** Try an isolated worker for a single selected tube and drilled plate. Compare an independent asymmetric fixture, off-axis hole and near-tangent cut. Stop on silent fallback to mesh or lost identity. Complete dependency and notice review before shipping. Keep the existing viewer independent of Dart and preserve the Procedure and linked compiler.

## Reproduce

Use the normal repo install and the Python environment from [solid.md](../../scripts/cad/solid.md). Use Dart 3.14.5 and cadquery-ocp-novtk 7.9.3.1.1. Use a fresh experiment directory outside version control. The [upstream kernel](https://github.com/braydennilsen/PaliCAD/tree/ca87788ea1f7819b4d526cfc87da515084994f5f/packages/pali_ijo) is version 0.1.3. The public checkout contained no Dart test directory. Checks here exercise the public CLI and browser wrapper.

```sh
work=$(mktemp -d)
python3.11 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install --only-binary=:all: cadquery-ocp-novtk==7.9.3.1.1
git clone https://github.com/braydennilsen/PaliCAD.git "$work/upstream"
git -C "$work/upstream" checkout --detach ca87788ea1f7819b4d526cfc87da515084994f5f
kernel="$work/upstream/packages/pali_ijo"
mkdir "$work/wasm" "$work/probe-wasm"
(cd "$kernel" && dart pub get && dart compile exe bin/pali_ijo.dart -o "$work/ijo" && dart compile wasm wasm/pali_ijo_wasm.dart -o "$work/wasm/pali_ijo.wasm")
cargo build --release --manifest-path engine-rs/Cargo.toml
"$py" tests/test_solids.py
"$py" scripts/cad/compare_ijo.py "$work/native" --ijo "$work/ijo"
model="$work/native/baseline/manifest.json"
node scripts/cad/check-ijo-wasm.mjs "$work/wasm" "$model"
```

The assembly test records a rejection in report.json. A successful script exit means the comparison ran. Read the disposition before interpreting the results. The browser probe records per-operation errors and reports only the sum of successful measurements.

To reproduce the browser experiment, copy the package to a scratch folder. In lib/src/ijo_log.dart, add an early return when `const bool.fromEnvironment('dart.library.js_interop')` is true. Return false from the enabled and verbose getters and the string web from where. Leave geometry code untouched. Then run the following.

```sh
# Copy before making the three edits above.
cp -R "$kernel" "$work/probe"
# After editing the copy
(cd "$work/probe" && dart pub get && dart compile wasm wasm/pali_ijo_wasm.dart -o "$work/probe-wasm/pali_ijo.wasm")
node scripts/cad/check-ijo-wasm.mjs "$work/probe-wasm" "$model" "$work/browser-steps"
"$py" scripts/cad/compare_ijo.py "$work/replay" --ijo "$work/ijo" --browser "$work/browser-steps"
```

## CAD Focus

Open CAD → Focus or use `/?mode=cad&focus=1`. The existing model and 2D draft stay mounted during layout changes. Pick a component from the list, open Geometry, change Leg wall and press Apply changes. Escape from the inspector closes it, keeping pending values. Undo cancels unapplied inputs or reverses the last applied revision. The URL remembers the layout and applied dimensions. Sketches remain session-local. Use Export DXF to keep a drawing.

| Layout at 1600 × 900 | Visible model area in CSS pixels | Actions to reach a field | Tradeoff |
| --- | --- | ---: | --- |
| Original | 1240 × 632 | 0 | Immediate editing with a permanent panel |
| Workspace study | 1130 × 633 | 0 | Hierarchy consumes width |
| Browser study | 1240 × 633 | 0 | Extra tabs add controls |
| Focus implementation | 1600 × 676 | 1 | More canvas, Geometry opens on demand |

Values are rounded. The three studies were layout previews. Focus was exercised in the application. At 1024 × 900 the measured drawing area grew from 729 × 644 to 1024 × 680. The narrow layout uses the inspector in place of the canvas while editing. Focus is opt-in. No separate workspace screen was added.

Capture tooling derives from Robo Capture by Jay / RoboLabs (robonuggets.com), CC BY 4.0.
