/**
 * Methorium Wave 3 — Deterministic Studio Design Canvas Builder
 *
 * Compiles `tokens.ts`, `boards.ts`, and `manifest.ts` into:
 *   1. `docs/design/studio-canvas/studio-canvas.html` (self-contained interactive HTML canvas)
 *   2. `docs/design/studio-canvas/canvas-states.json` (manifest for `/canvas-to-app`)
 *
 * Run: `node --experimental-strip-types docs/design/studio-canvas/build.ts`
 *   or via `tsx` / compiled JS. Zero external runtime dependencies.
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOARDS, SAMPLE_PROJECT, type BoardSpec } from "./boards.js";
import { buildManifest, validateManifest } from "./manifest.js";
import { emitCssVariables } from "./tokens.js";

const here = dirname(fileURLToPath(import.meta.url));

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderBoardCard(board: BoardSpec): string {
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
          <div class="st-meta"><span><b>Entry:</b> ${esc(s.entry)}</span><span><b>Data:</b> <code>${esc(s.data)}</code></span></div>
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

  return `<section class="board" id="${esc(board.screen)}" data-screen="${esc(board.screen)}" data-wave="${esc(board.wave)}" data-kinds="${esc(board.markers.map((m) => m.kind).join(" "))}">
    <header class="board-hd">
      <div class="board-title">
        <span class="scr-id">${esc(board.screen)}</span>
        <span class="wave-pill">${esc(board.wave)}</span>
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
  </section>`;
}

function renderCoverageMatrix(boards: readonly BoardSpec[]): string {
  const rows = boards
    .flatMap((b) =>
      b.tickets.map((t) => {
        const marker = b.markers.find((m) => m.feature === t.id);
        const kind = marker?.kind ?? (t.status === "new" ? "NEW" : "PARTIAL");
        return `<tr data-wave="${esc(b.wave)}" data-kind="${esc(kind)}">
          <td><a href="#${esc(b.screen)}" class="jump-link">${esc(b.screen)}</a></td>
          <td><b>${esc(t.id)}</b></td>
          <td><span class="${kind === "NEW" ? "newtag" : "parttag"}">${esc(kind)}</span></td>
          <td>${esc(b.area)}</td>
          <td>${esc(t.summary)}</td>
          <td><code>${esc(b.targetFile)}</code></td>
          <td><span class="wave-pill">${esc(b.wave)}</span></td>
        </tr>`;
      }),
    )
    .join("");

  return `<section id="coverage-matrix" class="matrix-view" hidden>
    <div class="matrix-hd"><h2>Wave 3 Coverage Matrix · 18 Boards (W-S01..W-S18) · 50 Features (FM-01..FM-50)</h2>
      <p>Every audit gap and decided 3D Studio deliverable mapped to a screen ID, coded NEW/PARTIAL marker, target module (&lt;800 LOC), and implementation wave.</p></div>
    <div class="matrix-wrap"><table class="matrix-tbl">
      <thead><tr><th>Board</th><th>Feature</th><th>Marker</th><th>Audit Area</th><th>Summary</th><th>Target File</th><th>Wave</th></tr></thead>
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

  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Methorium Wave 3 — Studio UI Design Canvas (W-S01..W-S18)</title>
<style>
${emitCssVariables()}
*{box-sizing:border-box}
body{margin:0;background:var(--bg-canvas);color:var(--ink-primary);font:13px/1.45 var(--font-sans)}
code,pre{font-family:var(--font-mono)}
.topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 16px;background:var(--bg-surface);border-bottom:1px solid var(--border)}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;letter-spacing:-.3px}
.brand-badge{font:600 10.5px var(--font-mono);padding:2px 7px;border-radius:99px;background:var(--brand-teal-soft);color:var(--brand-teal)}
.controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto}
.controls input,.controls select,.controls button{font:12px var(--font-sans);padding:5px 9px;border:1px solid var(--border);border-radius:6px;background:var(--bg-surface);color:var(--ink-primary);cursor:pointer}
.controls button.active{background:var(--brand-teal);color:#fff;border-color:var(--brand-teal)}
.stats{display:flex;gap:12px;flex-wrap:wrap;padding:8px 16px;background:var(--bg-chrome);border-bottom:1px solid var(--border);font-size:12px;color:var(--ink-secondary)}
.stats b{color:var(--ink-primary);font-family:var(--font-mono)}
.workspace{display:grid;grid-template-columns:minmax(0,1fr) 340px;min-height:calc(100vh - 88px)}
.workspace.stories-hidden{grid-template-columns:minmax(0,1fr)}
.workspace.stories-hidden .stories-rail{display:none}
.canvas-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(560px,1fr));gap:16px;padding:16px;align-content:start}
.canvas-grid.focus-mode{grid-template-columns:minmax(0,1040px);justify-content:center}
.board{background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:14px 16px;display:flex;flex-direction:column;gap:10px;box-shadow:0 1px 3px rgba(15,23,42,.04)}
.board-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--border);padding-bottom:8px}
.board-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.board-title h2{margin:0;font-size:15px;letter-spacing:-.2px}
.scr-id{font:700 11px var(--font-mono);padding:2px 7px;border-radius:5px;background:var(--blueprint-navy);color:var(--blueprint-ink)}
.wave-pill{font:600 10.5px var(--font-mono);padding:2px 6px;border-radius:4px;background:var(--bg-hover);color:var(--ink-secondary)}
.board-target{font-size:11.5px;color:var(--ink-muted)}
.board-gap{margin:0;font-size:12px;color:var(--ink-secondary)}
.marker-row,.state-bar,.ctrl-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.newtag{font:600 10.5px var(--font-mono);padding:2px 7px;border-radius:4px;background:var(--status-pass-bg);color:var(--status-pass)}
.parttag{font:600 10.5px var(--font-mono);padding:2px 7px;border-radius:4px;background:var(--status-warn-bg);color:var(--status-warn)}
.latertag{font:600 10.5px var(--font-mono);padding:2px 7px;border-radius:4px;background:var(--bg-hover);color:var(--ink-muted);border:1px dashed var(--border-strong);cursor:not-allowed}
.st-btn{font:600 11.5px var(--font-sans);padding:4px 9px;border:1px solid var(--border);border-radius:6px;background:var(--bg-surface-alt);color:var(--ink-secondary);cursor:pointer}
.st-btn.active{background:var(--brand-teal-soft);color:var(--brand-teal);border-color:var(--brand-teal)}
.st-panel{display:none;flex-direction:column;gap:8px}
.st-panel.active{display:flex}
.st-meta{display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;color:var(--ink-muted)}
.st-summary{margin:0;font-size:12px;color:var(--ink-secondary)}
.win{border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--bg-chrome);padding:10px;overflow:hidden}
.ctrl-chip{font:11.5px var(--font-sans);padding:4px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-surface-alt);color:var(--ink-primary);cursor:pointer;text-align:left}
.ctrl-chip:hover{border-color:var(--brand-teal);background:var(--brand-teal-soft)}
.tkt-drawer{border-top:1px solid var(--border);padding-top:8px;font-size:12px}
.tkt-drawer summary{cursor:pointer;font-weight:600;color:var(--ink-secondary)}
.tkt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px}
.tkt{border:1px solid var(--border);border-left:3px solid var(--brand-teal);border-radius:6px;padding:8px 10px;background:var(--bg-surface-alt);display:flex;flex-direction:column;gap:4px}
.tkt[data-status="partial"]{border-left-color:var(--status-warn)}
.tkt-head{display:flex;align-items:center;gap:6px;font:600 11px var(--font-mono)}
.tkt-id{color:var(--brand-teal)}
.tkt-src{color:var(--ink-muted)}
.tkt-st{margin-left:auto;padding:1px 5px;border-radius:4px;font-size:10px}
.tkt-st.new{background:var(--status-pass-bg);color:var(--status-pass)}
.tkt-st.partial{background:var(--status-warn-bg);color:var(--status-warn)}
.tkt-sum{font-weight:600;font-size:12px}
.tkt-dl{display:grid;grid-template-columns:72px 1fr;gap:2px 6px;margin:2px 0 0;font-size:11px}
.tkt-dl dt{color:var(--ink-muted);font-weight:600}
.tkt-dl dd{margin:0;color:var(--ink-secondary);overflow-wrap:anywhere}
.stories-rail{border-left:1px solid var(--border);background:var(--bg-surface);padding:12px;overflow:auto;max-height:calc(100vh - 88px);position:sticky;top:88px}
.story-group{margin-bottom:14px}
.story-gh{display:flex;gap:6px;align-items:center;font-size:12px;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid var(--border)}
.story-gh span{font:700 10.5px var(--font-mono);color:var(--brand-teal)}
.tkt.compact{margin-bottom:6px}
.tkt-acc{font-size:11px;color:var(--ink-muted)}
.matrix-view{padding:16px}
.matrix-wrap{overflow:auto;border:1px solid var(--border);border-radius:var(--radius-md);background:var(--bg-surface)}
.matrix-tbl{width:100%;border-collapse:collapse;font-size:12px}
.matrix-tbl th,.matrix-tbl td{padding:8px 10px;border-bottom:1px solid var(--border);text-align:left}
.matrix-tbl th{background:var(--bg-chrome);font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-muted)}
.jump-link{font:700 11.5px var(--font-mono);color:var(--brand-teal);text-decoration:none}
/* Mock board interior components */
.mock-3frame{display:grid;grid-template-columns:138px minmax(0,1fr) 128px;gap:8px;font-size:11px}
.mock-split{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:11px}
.mock-card{display:flex;flex-direction:column;gap:8px;font-size:11.5px}
.m-rail,.m-stage,.m-side,.m-pane{background:var(--bg-surface);border:1px solid var(--border);border-radius:6px;padding:7px;min-width:0}
.m-hd{font:700 10px var(--font-mono);color:var(--ink-muted);letter-spacing:.05em;margin-bottom:5px}
.m-pill{display:inline-block;font:600 10px var(--font-mono);padding:1px 6px;border-radius:4px}
.m-pill.pass{background:var(--status-pass-bg);color:var(--status-pass)}
.m-pill.warn{background:var(--status-warn-bg);color:var(--status-warn)}
.m-pill.fail{background:var(--status-fail-bg);color:var(--status-fail)}
.m-pill.info{background:var(--status-info-bg);color:var(--status-info)}
.m-tree{display:flex;flex-direction:column;gap:2px;margin-top:5px}
.m-node{font-weight:600;padding:2px 4px;border-radius:4px}
.m-node.active{background:var(--brand-teal-soft);color:var(--brand-teal)}
.m-leaf{padding-left:12px;color:var(--ink-muted);font-family:var(--font-mono);font-size:10px}
.m-bar,.m-subbar{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px}
.m-kbd{font:600 10px var(--font-mono);padding:1px 5px;border:1px solid var(--border);border-radius:4px}
.m-svg{width:100%;height:auto;display:block;border:1px solid var(--border);border-radius:4px;margin:5px 0}
.m-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.m-kpis>div{background:var(--bg-surface-alt);border:1px solid var(--border);border-radius:5px;padding:5px 6px}
.m-kpis span{display:block;font-size:10px;color:var(--ink-muted)}
.m-kpis b{font:600 11.5px var(--font-mono)}
.m-kpis b.ok,.ok{color:var(--status-pass)}
.m-kv{display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px dashed var(--border);font-size:11px}
.m-kv span{color:var(--ink-muted)}
.m-ribbon{display:flex;gap:4px;flex-wrap:wrap}
.m-tab{padding:4px 8px;border-radius:5px;border:1px solid var(--border);background:var(--bg-surface-alt);font-size:11px}
.m-tab.active{background:var(--brand-teal-soft);color:var(--brand-teal);border-color:var(--brand-teal);font-weight:600}
.m-tbl{width:100%;border-collapse:collapse;font-size:11px}
.m-tbl th,.m-tbl td{padding:4px 5px;border-bottom:1px solid var(--border);text-align:left}
.m-tbl tr.sel{background:var(--brand-teal-soft)}
.m-code{margin:0;padding:7px;background:var(--blueprint-navy);color:var(--blueprint-ink);border-radius:5px;font-size:10.5px;overflow:auto;line-height:1.45}
.m-btn-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.m-btn{padding:4px 8px;border-radius:5px;border:1px solid var(--border);background:var(--bg-surface-alt);font-weight:600;font-size:11px}
.m-btn.primary{background:var(--brand-teal);color:#fff;border-color:var(--brand-teal)}
.m-note{margin:0;color:var(--ink-secondary);font-size:11.5px}
.m-modal-wrap{display:flex;justify-content:center;padding:6px}
.m-palette{width:100%;max-width:400px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:8px;padding:8px}
.m-pal-in{padding:5px 7px;border-bottom:1px solid var(--border);font-family:var(--font-mono);font-size:11px;color:var(--ink-muted);margin-bottom:4px}
.m-pal-row{display:flex;justify-content:space-between;padding:4px 6px;border-radius:4px;font-size:11px}
.m-pal-row.active{background:var(--brand-teal-soft);color:var(--brand-teal);font-weight:600}
.m-a3{border:2px solid var(--ink-primary);border-radius:4px;padding:8px;display:grid;grid-template-columns:1fr 140px;gap:8px;background:var(--bg-surface)}
.m-a3-main{display:flex;flex-direction:column;justify-content:center;gap:4px;border-right:1px solid var(--border);padding-right:8px}
.m-a3-tb>div{border-bottom:1px solid var(--border);padding:3px 0;font-size:10px}
.m-a3-tb span{display:block;color:var(--ink-muted)}
.m-gantt{display:flex;flex-direction:column;gap:5px}
.m-g-row{display:grid;grid-template-columns:92px 1fr;gap:8px;align-items:center}
.m-g-track{position:relative;height:18px;background:var(--bg-surface-alt);border:1px solid var(--border);border-radius:4px}
.m-g-track i{position:absolute;top:2px;bottom:2px;border-radius:3px;background:var(--brand-teal-soft);color:var(--brand-teal);font:600 9.5px/14px var(--font-mono);padding:0 4px;font-style:normal;white-space:nowrap}
.m-g-track i.accent{background:var(--brand-teal);color:#fff}
.toast{position:fixed;bottom:14px;right:14px;z-index:50;background:var(--blueprint-navy);color:var(--blueprint-ink);padding:8px 12px;border-radius:7px;font-size:12px;display:none}
@media (max-width:1050px){.workspace{grid-template-columns:1fr}.stories-rail{display:none}.canvas-grid{grid-template-columns:1fr}.mock-3frame,.mock-split{grid-template-columns:1fr}}
</style>
</head>
<body>
<header class="topbar">
  <div class="brand">
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M2 9L16 2l14 7v14l-14 7-14-7z" fill="#007565"/><path d="M7 22V10l9 5 9-5v12m-9-7v11" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>
    Methorium Wave 3 Studio Canvas
    <span class="brand-badge">${esc(SAMPLE_PROJECT.tag)}</span>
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
    <select id="kind-filter" aria-label="Filter by marker">
      <option value="ALL">All Markers</option>
      <option value="NEW">NEW only</option>
      <option value="PARTIAL">PARTIAL only</option>
    </select>
    <button type="button" id="view-grid" class="active">Canvas Grid</button>
    <button type="button" id="view-focus">Focus</button>
    <button type="button" id="view-matrix">Coverage Matrix</button>
    <button type="button" id="toggle-stories" class="active">Stories Panel</button>
    <button type="button" id="toggle-theme">Blueprint Dark</button>
  </div>
</header>
<div class="stats">
  <span>Boards: <b>${manifest.totalBoards}</b> (W-S01..W-S18)</span>
  <span>Features: <b>${manifest.totalFeatures}</b> (FM-01..FM-50)</span>
  <span>Markers: <b>${newCount} NEW</b> · <b>${partialCount} PARTIAL</b></span>
  <span>States: <b>${manifest.totalStates}</b></span>
  <span>Sample: <b>${esc(SAMPLE_PROJECT.name)}</b> (${esc(SAMPLE_PROJECT.vessel)} / ${esc(SAMPLE_PROJECT.barge)})</span>
</div>
<div id="ws" class="workspace">
  <main id="grid" class="canvas-grid">
    ${BOARDS.map(renderBoardCard).join("\n")}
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
  const kind = document.getElementById("kind-filter").value;
  for (const el of document.querySelectorAll(".board")) {
    const okWave = wave === "ALL" || el.dataset.wave === wave;
    const okKind = kind === "ALL" || (el.dataset.kinds || "").includes(kind);
    const okText = !q || el.textContent.toLowerCase().includes(q);
    el.hidden = !(okWave && okKind && okText);
  }
  for (const row of document.querySelectorAll(".matrix-tbl tbody tr")) {
    const okWave = wave === "ALL" || row.dataset.wave === wave;
    const okKind = kind === "ALL" || row.dataset.kind === kind;
    const okText = !q || row.textContent.toLowerCase().includes(q);
    row.hidden = !(okWave && okKind && okText);
  }
}
document.getElementById("q").addEventListener("input", applyFilters);
document.getElementById("wave-filter").addEventListener("change", applyFilters);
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
    `Built ${htmlPath} (${html.length} B) and ${manifestPath} (${manifest.totalBoards} boards, ${manifest.totalFeatures} features, ${manifest.totalStates} states).`,
  );
}

main();
