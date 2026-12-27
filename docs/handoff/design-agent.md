# Local design agent

## Continue prompt

> Continue github.com/yravg/Methorium on codex/design-agent. Read AGENTS.md, this handoff, docs/handoff/design-comparison.md, services/designAgent.ts and src/viewer/lab/{agentPanel,designAgent,workspace}.ts. Run the checks below. Next, if extending language support, test ambiguous instructions and mixed units against the local model and reject incomplete patches. Preserve explicit Apply and deterministic solver validation.

| Scope | Status | Evidence |
|---|---|---|
| Local preview and comparison | Done | ba5ee2f on 80f8e8d. 295 tests and build passed with existing large chunks. Lab 1440/768/390, Focus 1600/1024/390/360. |
| Agent interaction | Done for samples | ba5ee2f. Chromium mock and live oMLX at 1440/390. Apply, discard, undo, blocked navigation and delayed reply during manual edits. Cross-origin request returned 403. |
| Model interpretation | Part open | Numeric values are checked against request, fields and unit labels against the allowlist. Semantics can still be wrong and model notes sometimes repeat or misdescribe explicit units. Review actual changes before applying. |
| Deployment | Open | Local Vite dev and preview only. No hosted service, saved conversations, fine-tuning, real phone, solver rerun or engineering verification. |

## Run and verify

Use Node 24+, npm ci if needed, and local oMLX serving /v1/chat/completions on 127.0.0.1 port 8089. Default Qwen4-35B-A3B-oQ4e-mtp, override with METHORIUM_MODEL before starting Vite. No credentials in the viewer. Only the request and fixed field instructions go to local inference. Use fictional inputs. Run npm run dev -- --host 127.0.0.1 --port 5198 and visit http://127.0.0.1:5198/?mode=sim. The file-only demo omits the agent. Local screenshots and optional Mac shortcut are under ~/Documents/Methorium/Design-Agent-R00/. The server command is the portable equivalent.

In Screening use the example and Run comparison. With the fictional opening design, a 400 t sling limit alone yields 54.81% utilization. Adding a 65 mm leg wall gives 59.80%. Also tested increasing the dynamic factor by 10% to 1.265 and setting current to 1 m/s. Each request works against applied inputs. Apply or discard before another request. Apply is one undoable change. The baseline is session-only. The model proposes linked Procedure input patches and assumptions. Methorium recomputes both manifests, checks the linked timeline and calculates the comparison.

Run npm test, npm run build, npm run test:lab, node scripts/test-cad-focus.mjs and node scripts/test-design-agent.mjs. Set CHROME_PATH to your Chrome executable if needed. Repeat the last check with LIVE_MODEL=1 and oMLX running. Screenshots land in screenshots/agent/. Browser tests use fictional data. No Rust or Blender changes or tests. The existing untracked .ignore stays local.
