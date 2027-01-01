# Methorium 3D Studio Sidecar (`services/studio-engine`)

Isolated local Python FastAPI service on port `8010` running `build123d` (AGPL-3.0) and `MuJoCo` natively on Apple Silicon. Keeping this engine in a separate local process ensures AGPL-3.0 never contaminates the Apache-2.0 Methorium core.

## Local run

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install fastapi uvicorn build123d mujoco
uvicorn main:app --app-dir services/studio-engine --host 127.0.0.1 --port 8010
```

## Endpoints
- `GET /health` — sidecar status + available `build123d` / `mujoco` modules
- `POST /compile` — compiles parametric sliders or custom Python `build123d` scripts to `public/generated/<model>.glb` and `samples/generated/<model>.step`
- `POST /mujoco-test` — fast drop + lateral push stability check
- `POST /export-workflow` — copies `.step` to `services/solvers/input/<model>.step` and generates `samples/generated/<model>.seq.json` with `"fictional": true`
- `GET /generated/step/{step_name}` — serves validated `.step` files strictly from generated folders (zero path traversal)

## Tests

```bash
python3 -m unittest discover -s services/studio-engine -p 'test_*.py'
```
