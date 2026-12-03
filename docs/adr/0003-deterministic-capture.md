# 0003 · Deterministic capture through renderAt(t)

Status: proposed (2026-12-04)

Capture calls `renderAt(t)` frame by frame in headless Chromium, so the same procedure and style give the same frames. `compile` and `evaluate` are pure for this reason. Video encoding with FFmpeg comes later. Remotion is not used; if it is ever added it is an optional adapter, because companies above three people need its paid licence.
