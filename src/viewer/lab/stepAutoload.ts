import { Box3, DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ExchangeError, inspectStep, loadGlb } from "./exchangeFiles";

const STEP_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.step$/i;
const DEFAULT_SIDECAR_ORIGIN = `${"http"}://127.0.0.1:8010`;

export interface ValidatedStepRef {
  readonly fileName: string;
  readonly modelName: string;
  readonly stepUrls: readonly string[];
  readonly glbUrl: string;
}

export interface AutoLoadedStep {
  readonly fileName: string;
  readonly sourceUrl: string;
  readonly metadata: ReturnType<typeof inspectStep>;
  readonly glbModel?: Group;
}

/**
 * Strictly validate a `?step=` query parameter against generated-folder filenames only.
 * Rejects path separators, `..`, null bytes, and non-.step extensions.
 */
export function validateStepFileName(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").trim();
  if (
    !cleaned ||
    cleaned.includes("..") ||
    cleaned.includes("/") ||
    cleaned.includes("\\") ||
    cleaned.includes("\0") ||
    !STEP_NAME_RE.test(cleaned)
  ) {
    throw new ExchangeError(
      `Invalid STEP name "${cleaned || "(empty)"}". Only generated filenames (*.step) without path segments are allowed.`,
    );
  }
  return cleaned;
}

export function resolveGeneratedStepRef(
  rawStep: string,
  sidecarOrigin = DEFAULT_SIDECAR_ORIGIN,
): ValidatedStepRef {
  const fileName = validateStepFileName(rawStep);
  const modelName = fileName.replace(/\.step$/i, "");
  return {
    fileName,
    modelName,
    stepUrls: [
      `./generated/${encodeURIComponent(fileName)}`,
      `./samples/generated/${encodeURIComponent(fileName)}`,
      `${sidecarOrigin}/generated/step/${encodeURIComponent(fileName)}`,
    ],
    glbUrl: `./generated/${encodeURIComponent(modelName)}.glb`,
  };
}

export async function loadGeneratedStep(
  rawStep: string,
  fetcher: typeof fetch = fetch,
  sidecarOrigin = DEFAULT_SIDECAR_ORIGIN,
): Promise<AutoLoadedStep> {
  const ref = resolveGeneratedStepRef(rawStep, sidecarOrigin);
  let stepText: string | undefined;
  let sourceUrl = "";

  for (const url of ref.stepUrls) {
    try {
      const res = await fetcher(url);
      if (res.ok) {
        stepText = await res.text();
        sourceUrl = url;
        break;
      }
    } catch {
      // Try next generated-folder location.
    }
  }

  if (!stepText) {
    throw new ExchangeError(
      `Generated STEP "${ref.fileName}" was not found in generated folders. Compile it in 3D Studio first.`,
    );
  }

  const metadata = inspectStep(stepText);
  let glbModel: Group | undefined;
  try {
    const glbRes = await fetcher(ref.glbUrl);
    if (glbRes.ok) {
      glbModel = await loadGlb(await glbRes.arrayBuffer());
    }
  } catch {
    // Paired GLB preview is optional; STEP metadata still loads cleanly.
  }

  return { fileName: ref.fileName, sourceUrl, metadata, glbModel };
}

function mountGlbViewport(stage: HTMLElement, model: Group): () => void {
  const bounds = new Box3().setFromObject(model);
  const size = bounds.getSize(new Vector3());
  const radius = Math.max(size.length() / 2, 0.1);
  model.position.sub(bounds.getCenter(new Vector3()));

  const scene = new Scene();
  const dirLight = new DirectionalLight(0xfffcf4, 2.2);
  dirLight.position.set(5, 9, 4);
  scene.add(model, dirLight, new HemisphereLight(0xffffff, 0xcbdeeb, 2));

  const camera = new PerspectiveCamera(38, 1, radius / 1000, radius * 100);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const canvas = stage.appendChild(renderer.domElement);
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  canvas.setAttribute("aria-label", "Auto-loaded STEP geometry preview");

  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = radius * 0.08;
  controls.maxDistance = radius * 25;

  let active = true;
  const draw = () => {
    if (active) renderer.render(scene, camera);
  };
  const fit = () => {
    camera.position.set(1, 0.6, 1.35).setLength((3.2 * radius) / Math.min(1, camera.aspect || 1));
    controls.target.set(0, 0, 0);
    controls.update();
    draw();
  };
  const observer = new ResizeObserver(() => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!active || w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    fit();
  });
  observer.observe(stage);
  controls.addEventListener("change", draw);
  fit();

  return () => {
    active = false;
    observer.disconnect();
    controls.dispose();
    renderer.dispose();
  };
}

/**
 * Mounts an auto-loaded `.step` overlay inside the `?mode=cad` workspace stage
 * when `/?mode=cad&step=<nama>.step` is opened.
 */
export function mountStepAutoload(
  host: HTMLElement,
  rawStep: string,
  onClear: () => void,
): () => void {
  let disposed = false;
  let releaseGlb: (() => void) | undefined;

  const overlay = document.createElement("div");
  overlay.className = "step-autoload-panel";
  overlay.dataset.screen = "W-S07";
  overlay.dataset.feature = "FM-18";
  overlay.innerHTML = `<div class="step-autoload-bar">
    <div id="step-autoload-status" class="step-autoload-status" role="status"><strong>Auto-loading STEP…</strong></div>
    <button type="button" id="step-autoload-close" class="step-autoload-close">Return to CAD</button>
  </div>
  <div id="step-autoload-body" class="step-autoload-body"></div>`;
  host.append(overlay);

  const statusEl = overlay.querySelector<HTMLElement>("#step-autoload-status")!;
  const bodyEl = overlay.querySelector<HTMLElement>("#step-autoload-body")!;
  overlay.querySelector<HTMLButtonElement>("#step-autoload-close")!.onclick = () => {
    onClear();
  };

  void loadGeneratedStep(rawStep)
    .then((loaded) => {
      if (disposed) return;
      const solids = loaded.metadata.counts.MANIFOLD_SOLID_BREP ?? 0;
      const faces = loaded.metadata.counts.ADVANCED_FACE ?? 0;
      statusEl.innerHTML = `<span class="step-autoload-badge ok">AUTO-LOADED</span>
        <strong>${loaded.fileName}</strong> <span class="step-autoload-meta">· ${loaded.metadata.schema || "STEP"} · ${solids} solids · ${faces} faces</span>`;

      if (loaded.glbModel) {
        bodyEl.style.padding = "0";
        releaseGlb = mountGlbViewport(bodyEl, loaded.glbModel);
      } else {
        const labels = loaded.metadata.labels.length ? loaded.metadata.labels.join(", ") : "Unnamed part";
        bodyEl.innerHTML = `<div class="step-autoload-card">
          <h3>STEP Ready for CFD / FEA Solver</h3>
          <p>Loaded automatically from <code>${loaded.sourceUrl}</code>. Paired GLB preview not present; STEP geometry records verified.</p>
          <dl class="step-autoload-dl">
            <dt>Schema</dt><dd>${loaded.metadata.schema}</dd>
            <dt>Products</dt><dd>${labels}</dd>
            <dt>Solids / Faces</dt><dd>${solids} / ${faces}</dd>
          </dl>
        </div>`;
      }
    })
    .catch((err) => {
      if (disposed) return;
      const msg = err instanceof Error ? err.message : "Failed to auto-load STEP.";
      statusEl.innerHTML = `<span class="step-autoload-badge err">BLOCKED</span>${msg}`;
      bodyEl.innerHTML = `<div role="alert" class="step-autoload-err">${msg}</div>`;
    });

  return () => {
    disposed = true;
    releaseGlb?.();
    overlay.remove();
  };
}
