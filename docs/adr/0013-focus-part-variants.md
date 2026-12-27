# 0013. Edit one jacket part in Focus

Implemented on the Focus branch, 27 December 2026. Extends [0011](0011-upstream-cad-simulation.md).

## Decision

Use a separate CAD variant for per-ID changes to diagonal braces and square mudmats. A variant contains a fictional base recipe and explicit dimensions in metres. Brace endpoints, leg positions and the mudmat bottom plane stay fixed. Save the variant to retain changes across sessions. The 3D editor displays inputs in mm. Undo and redo operate on the variant while the panel is open.

- Rust rebuilds from the base and validates all edits. It integrates the gross volumes of the untrimmed steel parts and the first moments about all three axes. The native CLI and browser Wasm share this calculation. The bounds track the plate footprint and height, not a clash envelope.
- A local worker runs the pinned [Pali Ijo kernel](https://github.com/braydennilsen/PaliCAD/tree/ca87788ea1f7819b4d526cfc87da515084994f5f/packages/pali_ijo) for a single hollow pipe or translated box. It checks the name, solid type, exact volume within 1e-8 relative and each centroid coordinate within 0.0001 mm of Rust before enabling Apply. It supplies a rotatable tessellation and individual STEP. The jacket retains its lightweight projected view. A preview never commits by itself. The editor rejects stale results and verifies every changed ID on import.
- OCCT constructs the complete assembly from the native Rust result using the same frame as the part STEP. [The original trial](../product/ijo-results.md) lost products through multi-part Pali Ijo exchange. Keep that path disabled.

## Boundary

The centred lift assumptions in the base analysis can fail for asymmetric edits. The variant is CAD-only. Returning to base restores the original quantities and geometry. Drafting, simulation, saved reviews and the Procedure continue to use that base. Any future promotion must account for off-axis centres of gravity, invalidate previous results, and prove TypeScript and Rust agreement across linked workflows.

The optional build imports the MIT kernel only. Its logger skips native-only probes in the browser. The source checkout stays outside tracked files and the generated worker carries attribution. See [setup and evidence](../handoff/part-edit.md). Keep the worker and host built together.
