/**
 * Methorium Wave 3G — Deterministic Blueprint-CAD Studio Design Canvas Builder
 *
 * Compiles `tokens.ts`, `styles.ts`, `boards.ts`, and `manifest.ts` into:
 *   1. `docs/design/studio-canvas/studio-canvas.html` (self-contained offline HTML canvas)
 *   2. `docs/design/studio-canvas/canvas-states.json` (manifest with fresh SHA-256 hashes)
 *
 * Zero external runtime dependencies.
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOARDS, SAMPLE_PROJECT, type BoardSpec } from "./boards.js";
import { buildManifest, hashBoard, validateManifest } from "./manifest.js";
import { emitCanvasStyles } from "./styles.js";
import { DEFAULT_THEME } from "./tokens.js";

const here = dirname(fileURLToPath(import.meta.url));

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function sectionCode(index: number): string {
  const ch = String.fromCharCode(65 + (index % 26));
  return `SEC ${ch}-${ch}`;
}

function renderBoardCard(board: BoardSpec, index: number): string {
  const hash = hashBoard(board);
  const shippedBadge = board.shippedWave
    ? `<span class="shipped-pill">SHIPPED · ${esc(board.shippedWave)}</span>`
    : "";

  const markersHtml = board.markers
    .map(
      (m) =>
        `<span class="${m.kind === "NEW" ? "newtag" : "parttag"}" data-feature="${esc(m.feature)}" title="${esc(m.gap ?? m.badge)}">${esc(m.badge)}</span>`,
    )
    .join("");

  const stateButtons = board.states
    .map(
      (s, i) =>
        `<button type="button" class="st-btn${i === 0 ? " active" : ""}" data-state-btn="${esc(s.state)}" aria-pressed="${i === 0}">${esc(s.label)}</button>`,
    )
    .join("");

  const statePanels = board.states
    .map(
      (s, i) =>
        `<div class="st-panel${i === 0 ? " active" : ""}" data-state-panel="${esc(s.state)}">
          <div class="st-meta"><span><b>ENTRY:</b> ${esc(s.entry)}</span><span><b>DATA:</b> <code>${esc(s.data)}</code></span></div>
          <p class="st-summary">${esc(s.summary)}</p>
          <div class="win">${s.previewHtml}</div>
        </div>`,
    )
    .join("");

  const controlsHtml = board.controls
    .map(
      (c) =>
        `<button type="button" class="ctrl-chip" data-feature="${esc(c.feature)}" data-does="${esc(c.does)}"><b>${esc(c.feature)}</b> ${esc(c.does)}</button>`,
    )
    .join("");

  const laterHtml = board.later
    .map(
      (l) =>
        `<button type="button" class="latertag" data-later="true" disabled title="Later: ${esc(l)}">LATER · ${esc(l)}</button>`,
    )
    .join("");

  const ticketsHtml = board.tickets
    .map(
      (t) =>
        `<article class="tkt" data-feature="${esc(t.id)}" data-status="${esc(t.status)}">
          <div class="tkt-head"><span class="tkt-id">${esc(t.id)}</span><span class="tkt-src">${esc(t.source)}</span><span class="tkt-st ${esc(t.status)}">${esc(t.status.toUpperCase())}</span></div>
          <div class="tkt-sum">${esc(t.summary)}</div>
          <dl class="tkt-dl">
            <dt>Location</dt><dd><code>${esc(t.location)}</code></dd>
            <dt>Does</dt><dd>${esc(t.does)}</dd>
            <dt>Blocked by</dt><dd>${esc(t.blockedBy)}</dd>
            <dt>Accept</dt><dd>${esc(t.accept)}</dd>
          </dl>
        </article>`,
    )
    .join("");

  const statusText = board.shippedWave
    ? `SHIPPED (${board.shippedWave})`
    : `PLANNED (${board.wave})`;

  return `<section class="board" id="${esc(board.screen)}" data-screen="${esc(board.screen)}" data-wave="${esc(board.wave)}" data-shipped="${board.shippedWave ? "yes" : "no"}" data-kinds="${esc(board.markers.map((m) => m.kind).join(" "))}">
    <header class="board-hd">
      <div class="board-title">
        <span class="sec-mark">${sectionCode(index)}</span>
        <span class="scr-id">${esc(board.screen)}</span>
        <span class="wave-pill">${esc(board.wave)}</span>
        ${shippedBadge}
        <h2>${esc(board.title)}</h2>
      </div>
      <div class="board-target"><code>${esc(board.targetFile)}</code> · <span>&lt;${board.maxLoc} LOC</span></div>
    </header>
    <p class="board-gap"><b>Audit gap:</b> ${esc(board.auditGap)}</p>
    <div class="marker-row">${markersHtml}</div>
    <div class="state-bar" role="group" aria-label="States for ${esc(board.screen)}">${stateButtons}</div>
    ${statePanels}
    <div class="ctrl-row">${controlsHtml}${laterHtml}</div>
    <details class="tkt-drawer">
      <summary>Vertical Tickets (${board.tickets.length}) · Closest screen: <code>${esc(board.closestScreen)}</code></summary>
      <div class="tkt-grid">${ticketsHtml}</div>
    </details>
    <footer class="board-tb" aria-label="ISO Title Block for ${esc(board.screen)}">
      <div><span>DWG NO</span><b>${esc(board.screen)} · ${esc(board.wave)}</b></div>
      <div><span>MODULE</span><b>${esc(board.targetFile)}</b></div>
      <div><span>STATUS</span><b>${esc(statusText)}</b></div>
      <div><span>REV / SHA</span><b>W3G · ${esc(hash.slice(0, 8))}</b></div>
    </footer>
  </section>`;
}

function renderCoverageMatrix(boards: readonly BoardSpec[]): string {
  const rows = boards
    .flatMap((b) =>
      b.tickets.map((t) => {
        const marker = b.markers.find((m) => m.feature === t.id);
        const kind = marker?.kind ?? (t.status === "new" ? "NEW" : "PARTIAL");
        const statusCell = b.shippedWave
          ? `<span class="shipped-pill">SHIPPED ${esc(b.shippedWave)}</span>`
          : `<span class="wave-pill">PLANNED</span>`;
        return `<tr data-wave="${esc(b.wave)}" data-kind="${esc(kind)}" data-shipped="${b.shippedWave ? "yes" : "no"}">
          <td><a href="#${esc(b.screen)}" class="jump-link">${esc(b.screen)}</a></td>
          <td><b>${esc(t.id)}</b></td>
          <td><span class="${kind === "NEW" ? "newtag" : "parttag"}">${esc(kind)}</span></td>
          <td>${statusCell}</td>
          <td>${esc(b.area)}</td>
          <td>${esc(t.summary)}</td>
          <td><code>${esc(b.targetFile)}</code></td>
          <td><span class="wave-pill">${esc(b.wave)}</span></td>
        </tr>`;
      }),
    )
    .join("");

  return `<section id="coverage-matrix" class="matrix-view" hidden>
    <div class="matrix-hd"><h2>Wave 3G Blueprint-CAD Coverage Matrix · 18 Boards (W-S01..W-S18) · 50 Features (FM-01..FM-50)</h2>
      <p>Every audit gap and 3D Studio deliverable mapped to its Blueprint screen ID, shipped status (Waves 3A–3F), coded NEW/PARTIAL marker, and &lt;800 LOC target module.</p></div>
    <div class="matrix-wrap"><table class="matrix-tbl">
      <thead><tr><th>Board</th><th>Feature</th><th>Marker</th><th>Status</th><th>Audit Area</th><th>Summary</th><th>Target File</th><th>Wave</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

function renderStoriesRail(boards: readonly BoardSpec[]): string {
  return boards
    .map(
      (b) =>
        `<div class="story-group" data-screen-ref="${esc(b.screen)}">
          <div class="story-gh"><span>${esc(b.screen)}</span><b>${esc(b.title)}</b></div>
          ${b.tickets
            .map(
              (t) =>
                `<div class="tkt compact" data-feature="${esc(t.id)}"><div class="tkt-head"><span class="tkt-id">${esc(t.id)}</span><span class="tkt-st ${esc(t.status)}">${esc(t.status.toUpperCase())}</span></div><div class="tkt-sum">${esc(t.summary)}</div><div class="tkt-acc"><b>Accept:</b> ${esc(t.accept)}</div></div>`,
            )
            .join("")}
        </div>`,
    )
    .join("");
}

export function buildHtml(): string {
  const manifest = buildManifest(BOARDS);
  const errors = validateManifest(manifest);
  if (errors.length) {
    throw new Error(`Manifest validation failed:\n- ${errors.join("\n- ")}`);
  }

  const newCount = BOARDS.flatMap((b) => b.markers).filter((m) => m.kind === "NEW").length;
  const partialCount = BOARDS.flatMap((b) => b.markers).filter((m) => m.kind === "PARTIAL").length;
  const plannedBoards = manifest.totalBoards - manifest.shippedBoards;

  return `<!doctype html>
<html lang="en" data-theme="${DEFAULT_THEME}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Methorium Wave 3G — Blueprint-CAD Studio Design Canvas (W-S01..W-S18)</title>
<style>
${emitCanvasStyles()}
</style>
</head>
<body class="bp-grid-bg">
<header class="topbar">
  <div class="brand">
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M2 9L16 2l14 7v14l-14 7-14-7z" fill="#007565" stroke="#38bdf8" stroke-width="1.4"/><path d="M7 22V10l9 5 9-5v12m-9-7v11" stroke="#eaf4ff" stroke-width="2.1" stroke-linejoin="round"/></svg>
    Methorium Blueprint-CAD Canvas
    <span class="brand-badge">REV W3G · ${esc(SAMPLE_PROJECT.tag)}</span>
  </div>
  <div class="controls">
    <input id="q" type="search" placeholder="Filter W-Sxx, FM-xx, title…" aria-label="Filter boards" />
    <select id="wave-filter" aria-label="Filter by wave">
      <option value="ALL">All Waves (W3A–W3E)</option>
      <option value="W3A">W3A · Shell &amp; 3D Studio</option>
      <option value="W3B">W3B · Authoring &amp; CAD</option>
      <option value="W3C">W3C · Physics &amp; Solvers</option>
      <option value="W3D">W3D · Procedure &amp; Swarm</option>
      <option value="W3E">W3E · MEDR, Gantt &amp; 4D</option>
    </select>
    <select id="status-filter" aria-label="Filter by delivery status">
      <option value="ALL">All Status (18)</option>
      <option value="yes">Shipped (${manifest.shippedBoards})</option>
      <option value="no">Planned (${plannedBoards})</option>
    </select>
    <select id="kind-filter" aria-label="Filter by marker">
      <option value="ALL">All Markers</option>
      <option value="NEW">NEW only</option>
      <option value="PARTIAL">PARTIAL only</option>
    </select>
    <button type="button" id="view-grid" class="active">Canvas Grid</button>
    <button type="button" id="view-focus">Focus</button>
    <button type="button" id="view-matrix">Coverage Matrix</button>
    <button type="button" id="toggle-stories" class="active">Stories Panel</button>
    <button type="button" id="toggle-theme">Drafting Light</button>
  </div>
</header>
<div class="stats">
  <span>REV: <b>W3G BLUEPRINT-CAD</b></span>
  <span class="stat-sep">|</span>
  <span>BOARDS: <b>${manifest.totalBoards}</b> (${manifest.shippedBoards} SHIPPED · ${plannedBoards} PLANNED)</span>
  <span class="stat-sep">|</span>
  <span>FEATURES: <b>${manifest.totalFeatures}</b> (FM-01..FM-50)</span>
  <span class="stat-sep">|</span>
  <span>MARKERS: <b>${newCount} NEW</b> · <b>${partialCount} PARTIAL</b></span>
  <span class="stat-sep">|</span>
  <span>STATES: <b>${manifest.totalStates}</b></span>
  <span class="stat-sep">|</span>
  <span>SAMPLE: <b>${esc(SAMPLE_PROJECT.name)}</b> (${esc(SAMPLE_PROJECT.vessel)} / ${esc(SAMPLE_PROJECT.barge)})</span>
</div>
<div id="ws" class="workspace">
  <main id="grid" class="canvas-grid">
    ${BOARDS.map((b, i) => renderBoardCard(b, i)).join("\n")}
  </main>
  ${renderCoverageMatrix(BOARDS)}
  <aside class="stories-rail" aria-label="Stories and Vertical Tickets">
    <div class="m-hd">STORIES &amp; VERTICAL .TKT TICKETS (${manifest.totalFeatures})</div>
    ${renderStoriesRail(BOARDS)}
  </aside>
</div>
<div id="toast" class="toast" role="status"></div>
<script>
const grid = document.getElementById("grid");
const matrix = document.getElementById("coverage-matrix");
const ws = document.getElementById("ws");
const toast = document.getElementById("toast");
let timer = 0;
function ping(msg) {
  toast.textContent = msg;
  toast.style.display = "block";
  clearTimeout(timer);
  timer = setTimeout(() => { toast.style.display = "none"; }, 2600);
}
function applyFilters() {
  const q = document.getElementById("q").value.trim().toLowerCase();
  const wave = document.getElementById("wave-filter").value;
  const shipped = document.getElementById("status-filter").value;
  const kind = document.getElementById("kind-filter").value;
  for (const el of document.querySelectorAll(".board")) {
    const okWave = wave === "ALL" || el.dataset.wave === wave;
    const okShip = shipped === "ALL" || el.dataset.shipped === shipped;
    const okKind = kind === "ALL" || (el.dataset.kinds || "").includes(kind);
    const okText = !q || el.textContent.toLowerCase().includes(q);
    el.hidden = !(okWave && okShip && okKind && okText);
  }
  for (const row of document.querySelectorAll(".matrix-tbl tbody tr")) {
    const okWave = wave === "ALL" || row.dataset.wave === wave;
    const okShip = shipped === "ALL" || row.dataset.shipped === shipped;
    const okKind = kind === "ALL" || row.dataset.kind === kind;
    const okText = !q || row.textContent.toLowerCase().includes(q);
    row.hidden = !(okWave && okShip && okKind && okText);
  }
}
document.getElementById("q").addEventListener("input", applyFilters);
document.getElementById("wave-filter").addEventListener("change", applyFilters);
document.getElementById("status-filter").addEventListener("change", applyFilters);
document.getElementById("kind-filter").addEventListener("change", applyFilters);

function setMode(mode) {
  for (const id of ["view-grid", "view-focus", "view-matrix"]) {
    document.getElementById(id).classList.toggle("active", id === "view-" + mode);
  }
  matrix.hidden = mode !== "matrix";
  grid.hidden = mode === "matrix";
  grid.classList.toggle("focus-mode", mode === "focus");
}
document.getElementById("view-grid").onclick = () => setMode("grid");
document.getElementById("view-focus").onclick = () => setMode("focus");
document.getElementById("view-matrix").onclick = () => setMode("matrix");
document.getElementById("toggle-stories").onclick = (e) => {
  const hidden = ws.classList.toggle("stories-hidden");
  e.currentTarget.classList.toggle("active", !hidden);
};
document.getElementById("toggle-theme").onclick = (e) => {
  const dark = document.documentElement.dataset.theme === "dark";
  document.documentElement.dataset.theme = dark ? "light" : "dark";
  e.currentTarget.textContent = dark ? "Blueprint Dark" : "Drafting Light";
};
document.addEventListener("click", (e) => {
  const stBtn = e.target.closest("[data-state-btn]");
  if (stBtn) {
    const board = stBtn.closest(".board");
    const target = stBtn.dataset.stateBtn;
    board.querySelectorAll("[data-state-btn]").forEach((b) => {
      const active = b.dataset.stateBtn === target;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    board.querySelectorAll("[data-state-panel]").forEach((p) => {
      p.classList.toggle("active", p.dataset.statePanel === target);
    });
    return;
  }
  const ctrl = e.target.closest("[data-does]");
  if (ctrl) {
    ping(ctrl.dataset.feature + " → " + ctrl.dataset.does);
    return;
  }
  const jump = e.target.closest(".jump-link");
  if (jump) {
    setMode("grid");
  }
});
</script>
</body>
</html>`;
}

export function main(): void {
  const manifest = buildManifest(BOARDS);
  const errors = validateManifest(manifest);
  if (errors.length) {
    throw new Error(`Manifest validation failed:\n- ${errors.join("\n- ")}`);
  }
  const html = buildHtml();
  const htmlPath = join(here, "studio-canvas.html");
  const manifestPath = join(here, "canvas-states.json");
  writeFileSync(htmlPath, html, "utf8");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(
    `Built ${htmlPath} (${html.length} B) and ${manifestPath} (${manifest.totalBoards} boards, ${manifest.shippedBoards} shipped, ${manifest.totalFeatures} features, ${manifest.totalStates} states).`,
  );
}

main();
