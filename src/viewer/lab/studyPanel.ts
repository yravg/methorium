/// <reference types="vite/client" />
import { checkSeries, compare, matchesRecipe, type PhysicsCase } from "../../../services/solvers/study";
import type { Recipe } from "./design";
import { parsePhysics, type FluidReport, type Report, type SolidCase, type SolidReport } from "./physicsData";
import "./studyPanel.css";

// Vite fingerprints each dataset as a separate same-origin asset, outside initial playback.
const saved = import.meta.glob<string>("../../../samples/physics/*.physics.json", {
  query: "?raw",
  import: "default",
});
const title = { impact: "Tube wave slam", offshore: "Mudmat entry", joint: "Welded Y-joint" };
const nf = (v: number, d = 2) =>
  v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const sig = (v: number) => (Math.abs(v) < 0.001 && v !== 0 ? v.toExponential(2) : nf(v, 3));
type Rows = [string, string][];
const props = (items: Rows) => `<dl>${items.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
function footer(host: HTMLElement, data: Rows) {
  host.innerHTML = data.map(([k, v]) => `<div>${k}<strong>${v}</strong></div>`).join("");
}
function sensitivity(headers: string[], rows: [string, number, number][]) {
  const line = (values: string[]) => `<tr>${values.map((v) => `<td>${v}</td>`).join("")}</tr>`;
  const fine = rows.at(-1)!,
    previous = rows.at(-2);
  const delta = (n: 1 | 2) => {
    const value = previous ? compare(previous[n], fine[n]) : null;
    return value === null ? "n/a" : nf(value, 1) + "%";
  };
  return `<section class="study-mesh"><h4>Mesh sensitivity</h4><table><thead><tr>${headers.map((t) => `<th>${t}</th>`).join("")}</tr></thead><tbody>${rows.map(([level, a, b]) => line([level, sig(a), sig(b)])).join("")}${previous ? line(["Change", delta(1), delta(2)]) : ""}</tbody></table><p>${previous ? "Absolute change between the last two meshes, relative to the finer value." : "Only one grid available."} Mesh sensitivity remains. Not a design value.</p></section>`;
}
function fluid(job: FluidReport, metrics: HTMLElement) {
  const r = job.result,
    tube = job.kind === "impact",
    peak = checkSeries(r.history);
  const unit = tube ? "kN/m" : "kN",
    heading = tube ? "Resultant" : "Upward load";
  const force = tube ? peak.peak : r.peakForceN!;
  const impulse = tube ? r.impulse.x : r.impulse.y;
  footer(metrics, [
    [heading, nf(force / 1000, 2) + " " + unit],
    ["At peak", nf(r.peakTime, 4) + " s"],
    ["Max wall p", nf(peak.pressure / 1000, 2) + " kPa"],
    [tube ? "Impulse · X" : "Impulse · up", nf(impulse / 1000, 3) + (tube ? " kN·s/m" : " kN·s")],
  ]);
  const cfg = tube
    ? `2D wet-bed dam break against a fixed Ø${nf(r.tube!.diameter)} m horizontal tube. Forces are per metre of span.`
    : `${nf(r.plate!.xMax - r.plate!.xMin, 1)} m square plate in 3D, ${nf((job.result.recipe.matThickness as number) * 1000, 0)} mm thick. Air and water flow around all four edges. The field shows a vertical slice ${r.wave!.amplitudeM === 0 ? "in initially flat water" : "through a released standing wave"}.`;
  const basis: Rows = tube
    ? [
        ["Initial water", nf(r.conservation.initial!, 3) + " m³"],
        ["Max water drift", sig(r.conservation.maxRelativeError! * 100) + "%"],
      ]
    : [
        ["Entry speed", nf(r.speedMps!) + " m/s"],
        ["Wave amplitude", nf(r.wave!.amplitudeM) + " m"],
        ["Wavelength", nf(r.wave!.wavelengthM, 1) + " m"],
        ["Water residual", sig(r.conservation.maxWaterErrorM3!) + " m³"],
      ];
  const items: Rows = [
    ...basis,
    ["Cells", nf(r.cells, 0)],
    ["Saved fields", String(r.frames.length)],
    [tube ? "Wall α ≥ 0.5" : "Mean α ≥ 0.005", nf(r.firstContactTime!, 4) + " s"],
    ["Max pressure at", nf(peak.pressureTime, 4) + " s"],
  ];
  if (!tube)
    items.push([
      "Any cell α ≥ 0.5",
      r.firstHalfCellTime == null ? "Not reached" : nf(r.firstHalfCellTime, 4) + " s",
    ]);
  items.push(
    ["Max Courant", sig(r.maxCourant ?? r.diagnostics!.observedMaxCo)],
    ["Δt limit", nf((r.controls?.dt ?? r.maxDeltaT!) * 1000, 2) + " ms"],
  );
  return `<h3>${title[job.kind]}</h3><p>${cfg}</p>${props(items)}<p>Force includes pressure and viscous traction. The maximum wall pressure is local, not an average load. Wetting is a water-fraction threshold, not exact contact.</p>${sensitivity(
    ["Grid", unit, "kPa"],
    job.convergence.map((v) => [
      v.level,
      (tube ? v.observed!.peak : v.peakForceN!) / 1000,
      v.observed!.pressure / 1000,
    ]),
  )}`;
}
function solid(job: SolidReport, metrics: HTMLElement, c: SolidCase) {
  const r = job.result;
  footer(metrics, [
    ["Peak von Mises", nf(c.maxMisesMPa) + " MPa"],
    ["Max motion", nf(c.maxDisplacementMm, 3) + " mm"],
    ["Brace nominal", nf(c.nominalMPa) + " MPa"],
    ["Crown / nominal", nf(c.scf, 3) + "×"],
  ]);
  const path = c.path
    .map(
      (p) =>
        `<div class="study-sample"><span>${nf(p.distanceMm, 0)} mm</span><i><b style="width:${(100 * p.misesMPa) / Math.max(...c.path.map((q) => q.misesMPa), 0.00001)}%"></b></i><strong>${nf(p.misesMPa)}</strong></div>`,
    )
    .join("");
  return `<h3>${title.joint}</h3><p>${nf(r.geometry.angleDeg)}° brace, ${nf(1000 * r.geometry.weldLegM, 0)} mm idealized fillet. Both ends of the chord are fixed. Select a separate load case.</p>
    <div class="study-loads"><button data-load="axial" aria-pressed="${c.id === "axial"}">1 MN axial</button><button data-load="bending" aria-pressed="${c.id === "bending"}">100 kN·m bend</button></div>
    ${props([
      ["Solid elements", nf(r.mesh.elements, 0)],
      ["Mesh nodes", nf(r.mesh.nodes, 0)],
      ["Wall layers · leg / brace", r.mesh.chordLayers + " / " + r.mesh.braceLayers],
      ["Min scaled Jacobian", sig(r.mesh.minScaledCornerJacobian)],
      ["Strain energy", sig(c.strainEnergyJ) + " J"],
      ["Force residual", sig(c.forceResidualN) + " N"],
      ["Moment residual", sig(c.momentResidualNm) + " N·m"],
    ])}
    <h4>From weld toe · MPa</h4>${path}<p>Smoothed chord stress at the +Z crown. Crown / nominal is a local equivalent-stress ratio, not a fatigue or weld hot-spot factor.</p>
    ${sensitivity(
      ["Mesh", "Peak MPa", "Crown MPa"],
      job.convergence.map((v) => {
        const q = v.cases.find((x) => x.id === c.id)!;
        return [v.level, q.maxMisesMPa, q.path[0]!.misesMPa];
      }),
    )}
    <p>Peak von Mises is taken at an integration point. The surface shows averaged stress and can have a different maximum. Sharp toes and roots are mesh sensitive.</p>`;
}
function csv(job: Report) {
  if (job.kind === "joint")
    return [
      "load,distance_from_toe_mm,crown_mises_MPa,nominal_MPa,ratio",
      ...job.result.cases.flatMap((c) =>
        c.path.map((p) => [c.id, p.distanceMm, p.misesMPa, c.nominalMPa, p.scf].join(",")),
      ),
    ].join("\r\n");
  const unit = job.kind === "impact" ? "N_per_m" : "N";
  return [
    `time_s,force_x_${unit},force_up_${unit},wall_max_Pa`,
    ...job.result.history.map((v) => [v.t, v.fx, v.fy, v.pMax].join(",")),
  ].join("\r\n");
}
interface Options {
  host: HTMLElement;
  panel: HTMLElement;
  metrics: HTMLElement;
  kind: PhysicsCase;
  recipe: Recipe;
  local?: { job: Report; file: unknown };
  save: (name: string, content: unknown) => void;
  open: () => void;
  restore: () => void;
}
export function mountStudy({ host, panel, metrics, kind, recipe, local, save, open, restore }: Options) {
  let disposed = false;
  let release: (() => void) | undefined;
  host.replaceChildren();
  metrics.replaceChildren();
  panel.replaceChildren();
  host.dataset.state = "loading";
  host.textContent = "Loading solver records…";
  const alive = () => !disposed;
  async function start() {
    let raw: unknown, job: Report;
    if (local && matchesRecipe(recipe, local.job.result.recipe)) {
      raw = local.file;
      job = local.job;
    } else {
      const load = saved[`../../../samples/physics/${kind}.physics.json`];
      if (!load) throw Error("No bundled run available.");
      const text = await load();
      if (!alive()) return;
      raw = JSON.parse(text);
      job = parsePhysics(raw, recipe, kind);
    }
    if (!alive()) return;
    const source = local?.job === job ? "Imported" : "Saved";
    const [mount, method] = await (job.kind === "joint"
      ? import("./jointView").then((m) => [m.mountJoint, "CalculiX"] as const)
      : import("./waveView").then((m) => [m.mountWave, "interFoam"] as const));
    if (!alive()) return;
    function show(cidx = 0) {
      release?.();
      host.replaceChildren();
      const body = job.kind === "joint" ? solid(job, metrics, job.result.cases[cidx]!) : fluid(job, metrics);
      panel.innerHTML = `<div class="lab-kicker">${method} · ${source} / ${job.result.level} · Fictional</div>${body}<details class="study-notes"><summary>Assumptions & limitations</summary></details><div class="study-actions"><button id="study-csv">${job.kind === "joint" ? "Path" : "History"} CSV</button><button id="study-json">Run JSON</button><button id="study-reload">Open run</button>${source === "Imported" ? '<button id="study-restore">Use saved run</button>' : ""}</div><p>Fictional case. Separate from screening inputs and Procedure limits.</p>`;
      for (const note of job.result.limitations) {
        const p = document.createElement("p");
        p.textContent = note;
        panel.querySelector("details")!.append(p);
      }
      panel.querySelector<HTMLButtonElement>("#study-csv")!.onclick = () => save(kind + ".csv", csv(job));
      panel.querySelector<HTMLButtonElement>("#study-json")!.onclick = () =>
        save(kind + ".physics.json", raw);
      panel.querySelector<HTMLButtonElement>("#study-reload")!.onclick = open;
      const reset = panel.querySelector<HTMLButtonElement>("#study-restore");
      if (reset) reset.onclick = restore;
      for (const b of panel.querySelectorAll<HTMLButtonElement>("button[data-load]"))
        b.onclick = () => {
          show(b.dataset.load === "axial" ? 0 : 1);
          panel
            .querySelector<HTMLButtonElement>(`[data-load=${b.dataset.load}]`)
            ?.focus({ preventScroll: true });
        };
      host.dataset.state = "ready";
      if (job.kind === "joint")
        release = (mount as typeof import("./jointView").mountJoint)(
          host,
          job.surface,
          job.result.cases[cidx]!.id,
        );
      else
        release = (mount as typeof import("./waveView").mountWave)(host, {
          ...job.result,
          unit: job.kind === "impact" ? "N/m" : "N",
        });
    }
    show();
  }
  start().catch((e) => {
    if (!alive()) return;
    release?.();
    metrics.replaceChildren();
    host.dataset.state = "blocked";
    host.innerHTML =
      '<div class="study-block"><h3>Matching run required</h3><p role="alert"></p><button>Open physics run</button></div>';
    host.querySelector("p")!.textContent = e instanceof Error ? e.message : "This run cannot be displayed.";
    host.querySelector("button")!.onclick = open;
    panel.innerHTML = `<div class="lab-kicker">NO RESULTS APPLIED</div><h3>${title[kind]}</h3><p>Use the matching CAD recipe or save your design and run the solver locally. Import the resulting physics JSON here.</p><code>npm run sim:physics -- jacket-lift.cad.json --case ${kind} --study</code>`;
  });
  return () => {
    disposed = true;
    release?.();
    host.replaceChildren();
    delete host.dataset.state;
  };
}
