# 0010 · Rust engine, Blender as the film renderer

Status: proposed, 5 Dec 2026 (Enrico asked for "all in Rust" and Blender; for Enrico to accept)

Enrico wants Methorium fast and the films to look professional. Two facts shape how:

1. The engine (schema, compiler, evaluator, pacing) already runs in milliseconds. Speed matters most in rendering, and quality comes from the renderer.
2. Blender is the best free offline renderer for this work (Cycles and EEVEE, Metal GPU on Apple silicon), but it has no Rust API. Its only scripting interface is Python (`bpy`).

## Decision

- **The engine moves to Rust** in `engine-rs/` (crate `methorium-engine`, library `methorium`, CLI `methorium`). It owns every rule: schema checks, compile, evaluate, voice-over matching, and (next) the pacing checks and gate.
- **Blender is a renderer, like three.js.** `methorium bake` writes a bundle (`methorium-bake/1`): actor params, the compiled steps, captions and narration, and the evaluated pose of every object at every frame. `blender/methorium_render.py` builds meshes from params and keys those poses. It holds no procedure logic, so the renderer boundary in AGENTS.md still holds. The Python is the thinnest adapter Blender allows.
- **The TypeScript core stays the reference until the port is complete.** `tests/golden.test.ts` writes golden cases from it into `engine-rs/tests/golden/`, and `cargo test` must reproduce them (timeline, findings and sampled scenes within 1e-9). When the pacing checks are ported too, the browser viewer will run the Rust engine compiled to WebAssembly and the TypeScript core is retired.
- **The browser viewer stays** for fast interactive review; Blender makes the film.

## Considered options

- **Rust only, no Blender** (wgpu/Bevy renderer). Rejected for now: years of renderer work to reach what Cycles/EEVEE already give.
- **Blender only, procedure logic in Python.** Rejected: rules would live in a script nobody can test without Blender, and the viewer and the film could disagree.
- **Port everything at once and delete TypeScript.** Rejected: without the golden gate a port silently drifts. The gate makes each step provable.

## Consequences

- New tools on the render machine: Rust (cargo), Blender 5.3+ (`brew install --cask blender`), ffmpeg (`brew install ffmpeg`). Tests of the engine need only cargo.
- Any change to engine behaviour is made in Rust and in TypeScript until the TypeScript core is retired, and `UPDATE_GOLDEN=1 npm test` refreshes the cases.
- The bake carries every frame, so the Blender scene is the film exactly: what the engine computed is what is rendered.
- Captions are drawn in Blender (text in front of the camera), so the film needs no font tools in ffmpeg. Narration clips are mixed by ffmpeg at their `clipStart`.
