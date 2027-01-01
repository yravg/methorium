import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadGlb } from "./lab/exchangeFiles";
import {
  buildScriptFromParams,
  DEFAULT_STUDIO_PARAMS,
  highlightPython,
  lineNumbersFor,
  PYTHON_TEMPLATES,
  type StudioParams,
} from "./studioEditor";
import {
  formatStabilityKpi,
  parseExportResponse,
  parseMujocoResponse,
  renderExportCardHtml,
  renderStabilityPanelHtml,
  type ExportViewState,
  type StabilityViewState,
} from "./shell/studioTryBuild";
import "./studioTab.css";
import "./shell/studioTryBuild.css";

const SIDECAR_ORIGIN = `${"http"}://127.0.0.1:8010`;
type StudioStep = "design" | "try" | "build";

export interface StudioTabApi {
  readonly openCadStep: (stepFileName: string) => void;
  readonly openProcedure: () => void;
}

export function mountStudioTab(host: HTMLElement, api: StudioTabApi): () => void {
  let disposed = false;
  let activeStep: StudioStep = "design";
  let designMode: "sliders" | "code" = "code";
  let modelName = PYTHON_TEMPLATES[0]!.modelName;
  let lastStepName = `${modelName}.step`;
  let params: StudioParams = { ...DEFAULT_STUDIO_PARAMS };
  let script = PYTHON_TEMPLATES[0]!.code;
  let releaseScene: (() => void) | undefined;

  host.dataset.screen = "W-S04";
  host.innerHTML = `<div class="st-viewport">
    <div class="st-topbar">
      <div class="st-topbar-title"><strong>3D Studio</strong> <span class="st-subtitle">· Design it · Try it · Build it <span class="st-subtitle-detail">(build123d + MuJoCo sidecar)</span></span></div>
      <span id="st-health" class="st-pill">Checking sidecar :8010…</span>
    </div>
    <div id="st-stage" class="st-stage">
      <div class="st-empty"><div><strong>No GLB compiled yet</strong><p style="margin:6px 0 0;font-size:12px">Adjust sliders or edit the offline Python <code>build123d</code> script, then press <b>Compile GLB + STEP</b> (⌘↵).</p></div></div>
    </div>
    <div class="st-metrics">
      <div>Model<strong id="st-m-model">${modelName}</strong></div>
      <div>STEP Output<strong id="st-m-step">${lastStepName}</strong></div>
      <div>MuJoCo Stability<strong id="st-m-mujoco">Not tested</strong></div>
    </div>
  </div>
  <div class="st-panel">
    <div class="st-steps" role="group" aria-label="3D Studio steps">
      <button type="button" data-st-step="design" aria-pressed="true">1 · Design it</button>
      <button type="button" data-st-step="try" aria-pressed="false">2 · Try it</button>
      <button type="button" data-st-step="build" aria-pressed="false">3 · Build it</button>
    </div>
    <div class="st-scroll">
      <section class="st-card" data-st-pane="design" data-feature="FM-09">
        <div class="st-row">
          <h3>Design it · Parametric CAD &amp; Python Editor</h3>
          <div class="st-seg" role="group" aria-label="Design input mode">
            <button type="button" id="st-mode-sliders" aria-pressed="false">Sliders</button>
            <button type="button" id="st-mode-code" aria-pressed="true">Python Code</button>
          </div>
        </div>
        <div class="st-row">
          <label style="font-size:12px;display:flex;align-items:center;gap:6px">Model ID
            <input id="st-model-name" class="st-input" type="text" value="${modelName}" pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,63}" />
          </label>
          <select id="st-template" class="st-select" aria-label="build123d template">
            ${PYTHON_TEMPLATES.map((t) => `<option value="${t.id}">${t.label}</option>`).join("")}
          </select>
        </div>
        <div id="st-sliders-box" class="st-sliders" hidden>
          <label>Height (m)<input type="range" data-param="height" min="10" max="60" step="0.5" value="${params.height}" /><output>${params.height.toFixed(1)}</output></label>
          <label>Base width (m)<input type="range" data-param="baseWidth" min="8" max="32" step="0.5" value="${params.baseWidth}" /><output>${params.baseWidth.toFixed(1)}</output></label>
          <label>Leg OD (m)<input type="range" data-param="legDiameter" min="0.5" max="3.0" step="0.05" value="${params.legDiameter}" /><output>${params.legDiameter.toFixed(2)}</output></label>
          <label>Mudmat (m)<input type="range" data-param="mudmat" min="2" max="12" step="0.5" value="${params.mudmat}" /><output>${params.mudmat.toFixed(1)}</output></label>
        </div>
        <div id="st-code-box">
          <div class="st-row" style="margin-bottom:6px;font-size:11.5px;color:#536570">
            <span>Offline Python <code>build123d</code> editor (Tab = 4 spaces · ⌘/Ctrl+Enter = Compile)</span>
            <button type="button" id="st-sync-sliders" title="Regenerate Python from sliders">Sync from sliders</button>
          </div>
          <div class="st-py-wrap">
            <pre id="st-py-gutter" class="st-py-gutter" aria-hidden="true"></pre>
            <div class="st-py-stack">
              <pre id="st-py-hl" class="st-py-highlight" aria-hidden="true"></pre>
              <textarea id="st-py-in" class="st-py-input" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-label="build123d Python code editor"></textarea>
            </div>
          </div>
        </div>
        <button type="button" id="st-compile" class="st-btn-primary">Compile GLB + STEP (⌘↵)</button>
        <pre id="st-log" class="st-console">Ready. Sidecar port 8010 stays isolated (AGPL-3.0 build123d never touches Apache-2.0 core).</pre>
      </section>

      <section class="st-card" data-st-pane="try" data-feature="FM-10" hidden>
        <h3>Try it · Fast MuJoCo Stability &amp; Solver Handoff</h3>
        <p style="margin:0;font-size:12px;color:#536570">Run a fast drop + lateral push stability check in MuJoCo, or hand the generated <code>.step</code> directly to Methorium CAD/CFD/FEA with automatic geometry loading.</p>
        <label class="st-force-row"><span>Lateral push force (kN)</span><input id="st-force-kn" class="st-input" type="number" min="0" max="5000" step="5" value="50" /></label>
        <button type="button" id="st-mujoco" class="st-btn-primary">Run MuJoCo Drop + Push Test</button>
        <div id="st-mujoco-out"></div>
        <hr style="border:0;border-top:1px solid #d8e0e4;margin:4px 0" />
        <button type="button" id="st-send-step" class="st-btn-primary">Kirim .STEP ke CFD/FEA Solver</button>
        <small style="color:#536570">Exports via <code>POST /export-workflow</code> and opens <code>/?mode=cad&amp;step=&lt;nama&gt;.step</code> automatically.</small>
      </section>

      <section class="st-card" data-st-pane="build" data-feature="FM-11" hidden>
        <h3>Build it · Sequence Generator &amp; Procedure Animation</h3>
        <p style="margin:0;font-size:12px;color:#536570">Copies <code>samples/generated/&lt;model&gt;.step</code> into <code>services/solvers/input/</code> and generates <code>samples/generated/&lt;model&gt;.seq.json</code> with <code>"fictional": true</code>.</p>
        <button type="button" id="st-export-seq" class="st-btn-primary">One-Click Export Workflow (.step + .seq.json)</button>
        <div id="st-build-out"></div>
      </section>
    </div>
  </div>`;

  const q = <T extends HTMLElement>(sel: string) => host.querySelector<T>(sel)!;
  const stageEl = q<HTMLElement>("#st-stage");
  const healthEl = q<HTMLElement>("#st-health");
  const logEl = q<HTMLElement>("#st-log");
  const pyIn = q<HTMLTextAreaElement>("#st-py-in");
  const pyHl = q<HTMLElement>("#st-py-hl");
  const pyGutter = q<HTMLElement>("#st-py-gutter");
  const modelInput = q<HTMLInputElement>("#st-model-name");

  function syncEditorVisuals() {
    pyHl.innerHTML = highlightPython(pyIn.value);
    pyGutter.textContent = lineNumbersFor(pyIn.value);
  }

  function setStep(next: StudioStep) {
    activeStep = next;
    for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-st-step]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.stStep === activeStep));
    }
    for (const pane of host.querySelectorAll<HTMLElement>("[data-st-pane]")) {
      pane.hidden = pane.dataset.stPane !== activeStep;
    }
  }

  function setDesignMode(mode: "sliders" | "code") {
    designMode = mode;
    q("#st-sliders-box").hidden = mode !== "sliders";
    q("#st-code-box").hidden = mode !== "code";
    q("#st-mode-sliders").setAttribute("aria-pressed", String(mode === "sliders"));
    q("#st-mode-code").setAttribute("aria-pressed", String(mode === "code"));
  }

  function mountPreviewGlb(model: Group) {
    releaseScene?.();
    stageEl.replaceChildren();
    const bounds = new Box3().setFromObject(model);
    const size = bounds.getSize(new Vector3());
    const radius = Math.max(size.length() / 2, 0.1);
    model.position.sub(bounds.getCenter(new Vector3()));

    const scene = new Scene();
    const light = new DirectionalLight(0xfffcf4, 2.3);
    light.position.set(5, 9, 4);
    scene.add(model, light, new HemisphereLight(0xffffff, 0xcbdeeb, 2));

    const camera = new PerspectiveCamera(38, 1, radius / 1000, radius * 100);
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    const canvas = stageEl.appendChild(renderer.domElement);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";

    const controls = new OrbitControls(camera, canvas);
    let alive = true;
    const draw = () => {
      if (alive) renderer.render(scene, camera);
    };
    const fit = () => {
      camera.position.set(1, 0.6, 1.35).setLength((3.2 * radius) / Math.min(1, camera.aspect || 1));
      controls.target.set(0, 0, 0);
      controls.update();
      draw();
    };
    const obs = new ResizeObserver(() => {
      if (!alive || stageEl.clientWidth <= 0 || stageEl.clientHeight <= 0) return;
      camera.aspect = stageEl.clientWidth / stageEl.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(stageEl.clientWidth, stageEl.clientHeight, false);
      fit();
    });
    obs.observe(stageEl);
    controls.addEventListener("change", draw);
    fit();
    releaseScene = () => {
      alive = false;
      obs.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }

  async function probeHealth() {
    try {
      const res = await fetch(`${SIDECAR_ORIGIN}/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const info = (await res.json()) as { build123d?: boolean; mujoco?: boolean };
      if (disposed) return;
      healthEl.className = "st-pill ok";
      healthEl.textContent = `Sidecar :8010 Online · build123d:${info.build123d ? "yes" : "no"} · mujoco:${info.mujoco ? "yes" : "no"}`;
    } catch {
      if (disposed) return;
      healthEl.className = "st-pill warn";
      healthEl.textContent = "Sidecar :8010 Offline (editor works offline)";
    }
  }

  async function compileCurrent() {
    modelName = modelInput.value.trim() || "studio-jacket";
    script = pyIn.value;
    q("#st-m-model").textContent = modelName;
    logEl.textContent = `Compiling ${modelName} via POST :8010/compile (${designMode})…`;
    try {
      const res = await fetch(`${SIDECAR_ORIGIN}/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model_name: modelName,
          mode: designMode === "code" ? "script" : "params",
          params,
          script: designMode === "code" ? script : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        step_name?: string;
        glb_url?: string;
        error?: string;
        elapsed_ms?: number;
        detail?: string;
      };
      if (!res.ok || !data.ok) {
        logEl.textContent = `Compile failed: ${data.error ?? data.detail ?? `HTTP ${res.status}`}`;
        return;
      }
      lastStepName = data.step_name ?? `${modelName}.step`;
      q("#st-m-step").textContent = lastStepName;
      logEl.textContent = `Compiled ${lastStepName} in ${data.elapsed_ms ?? 0} ms.`;
      if (data.glb_url) {
        const glbRes = await fetch(`.${data.glb_url}?t=${Date.now()}`);
        if (glbRes.ok && !disposed) {
          mountPreviewGlb(await loadGlb(await glbRes.arrayBuffer()));
        }
      }
    } catch (err) {
      logEl.textContent = `Sidecar :8010 unreachable (${err instanceof Error ? err.message : String(err)}). Start uvicorn services/studio-engine/main.py --port 8010.`;
    }
  }

  pyIn.value = script;
  syncEditorVisuals();
  pyIn.addEventListener("input", () => {
    script = pyIn.value;
    syncEditorVisuals();
  });
  pyIn.addEventListener("scroll", () => {
    pyHl.scrollTop = pyIn.scrollTop;
    pyHl.scrollLeft = pyIn.scrollLeft;
    pyGutter.scrollTop = pyIn.scrollTop;
  });
  pyIn.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const start = pyIn.selectionStart;
      const end = pyIn.selectionEnd;
      pyIn.value = pyIn.value.slice(0, start) + "    " + pyIn.value.slice(end);
      pyIn.selectionStart = pyIn.selectionEnd = start + 4;
      script = pyIn.value;
      syncEditorVisuals();
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void compileCurrent();
    }
  });

  q<HTMLSelectElement>("#st-template").onchange = (e) => {
    const picked = PYTHON_TEMPLATES.find((t) => t.id === (e.target as HTMLSelectElement).value);
    if (!picked) return;
    modelName = picked.modelName;
    modelInput.value = modelName;
    lastStepName = `${modelName}.step`;
    q("#st-m-model").textContent = modelName;
    q("#st-m-step").textContent = lastStepName;
    pyIn.value = picked.code;
    script = picked.code;
    syncEditorVisuals();
  };

  for (const input of host.querySelectorAll<HTMLInputElement>("input[data-param]")) {
    input.oninput = () => {
      const key = input.dataset.param as keyof StudioParams;
      params[key] = Number(input.value);
      const out = input.nextElementSibling as HTMLOutputElement | null;
      if (out) out.textContent = params[key].toFixed(key === "legDiameter" ? 2 : 1);
    };
  }

  q("#st-sync-sliders").onclick = () => {
    pyIn.value = buildScriptFromParams(params);
    script = pyIn.value;
    syncEditorVisuals();
  };
  q("#st-mode-sliders").onclick = () => setDesignMode("sliders");
  q("#st-mode-code").onclick = () => setDesignMode("code");
  q("#st-compile").onclick = () => void compileCurrent();

  for (const btn of host.querySelectorAll<HTMLButtonElement>("[data-st-step]")) {
    btn.onclick = () => setStep(btn.dataset.stStep as StudioStep);
  }

  const mujocoOut = q("#st-mujoco-out");
  const buildOut = q("#st-build-out");
  const kpiMujoco = q("#st-m-mujoco");
  const forceInput = q<HTMLInputElement>("#st-force-kn");

  function renderStability(state: StabilityViewState) {
    const kpi = formatStabilityKpi(state);
    kpiMujoco.textContent = kpi.text;
    kpiMujoco.dataset.tone = kpi.tone;
    mujocoOut.innerHTML = renderStabilityPanelHtml(state);
    const rerunBtn = mujocoOut.querySelector<HTMLButtonElement>("#st-mujoco-rerun");
    if (rerunBtn) rerunBtn.onclick = () => void runMujocoTest();
  }

  function renderExport(state: ExportViewState) {
    buildOut.innerHTML = renderExportCardHtml(state);
    const openCad = buildOut.querySelector<HTMLAnchorElement>("[data-st-open-cad]");
    if (openCad) {
      openCad.onclick = (e) => {
        e.preventDefault();
        api.openCadStep(openCad.dataset.stOpenCad || lastStepName);
      };
    }
    const openProc = buildOut.querySelector<HTMLAnchorElement>("[data-st-open-proc]");
    if (openProc) {
      openProc.onclick = (e) => {
        e.preventDefault();
        api.openProcedure();
      };
    }
  }

  async function runMujocoTest() {
    const name = modelInput.value.trim() || modelName;
    const forceKn = Math.max(0, Math.min(5000, Number(forceInput.value) || 50));
    renderStability({ kind: "running", modelName: name, lateralForceKn: forceKn });
    try {
      const res = await fetch(`${SIDECAR_ORIGIN}/mujoco-test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model_name: name, lateral_force_kn: forceKn }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (disposed) return;
      renderStability(parseMujocoResponse(res.status, body, name, forceKn));
    } catch (err) {
      if (disposed) return;
      renderStability({
        kind: "offline",
        message: `Sidecar :8010 unreachable (${err instanceof Error ? err.message : String(err)}).`,
      });
    }
  }

  async function runExportWorkflow(): Promise<ExportViewState> {
    const name = modelInput.value.trim() || modelName;
    renderExport({ kind: "running", modelName: name });
    try {
      const res = await fetch(`${SIDECAR_ORIGIN}/export-workflow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model_name: name }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const parsed = parseExportResponse(res.status, body, name);
      if (!disposed) {
        if (parsed.kind === "success") {
          lastStepName = parsed.result.stepName;
          q("#st-m-step").textContent = lastStepName;
        }
        renderExport(parsed);
      }
      return parsed;
    } catch (err) {
      const offline: ExportViewState = {
        kind: "offline",
        message: `Sidecar :8010 unreachable (${err instanceof Error ? err.message : String(err)}).`,
      };
      if (!disposed) renderExport(offline);
      return offline;
    }
  }

  renderStability({ kind: "idle" });
  renderExport({ kind: "idle" });

  q("#st-mujoco").onclick = () => void runMujocoTest();
  q("#st-export-seq").onclick = () => void runExportWorkflow();
  q("#st-send-step").onclick = async () => {
    const exported = await runExportWorkflow();
    if (exported.kind === "success") {
      api.openCadStep(exported.result.stepName);
    } else {
      setStep("build");
    }
  };

  void probeHealth();

  return () => {
    disposed = true;
    releaseScene?.();
    host.replaceChildren();
  };
}
