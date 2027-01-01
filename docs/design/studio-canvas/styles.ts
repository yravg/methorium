/**
 * Methorium Wave 3G — Blueprint-CAD Studio Stylesheet Emitter
 * Deep navy blueprint grid (default) + Drafting Light toggle, technical linework,
 * dimension callouts, ISO title blocks, and zero-overflow responsive rules.
 */

import { emitCssVariables } from "./tokens.js";

export function emitCanvasStyles(): string {
  return `${emitCssVariables()}
*{box-sizing:border-box}
html,body{margin:0;padding:0;max-width:100%;overflow-x:hidden}
body{background:var(--bg-canvas);color:var(--ink-primary);font:13px/1.45 var(--font-sans);-webkit-font-smoothing:antialiased}
code,pre{font-family:var(--font-mono)}

/* Blueprint architectural coordinate grid backdrop */
.bp-grid-bg{
  background-color:var(--bg-canvas);
  background-image:
    linear-gradient(to right,var(--grid-minor) 1px,transparent 1px),
    linear-gradient(to bottom,var(--grid-minor) 1px,transparent 1px),
    linear-gradient(to right,var(--grid-major) 1px,transparent 1px),
    linear-gradient(to bottom,var(--grid-major) 1px,transparent 1px);
  background-size:var(--grid-minor-px) var(--grid-minor-px),var(--grid-minor-px) var(--grid-minor-px),var(--grid-major-px) var(--grid-major-px),var(--grid-major-px) var(--grid-major-px);
}

/* Sticky top Blueprint Studio command bar */
.topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 16px;background:var(--bg-chrome);border-bottom:1px solid var(--border-strong);backdrop-filter:blur(8px)}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14.5px;letter-spacing:-.2px;flex-wrap:wrap;min-width:0}
.brand-badge{font:700 10px var(--font-mono);letter-spacing:var(--tracking-tech);padding:2px 7px;border-radius:4px;background:var(--line-cyan-soft);color:var(--line-cyan);border:1px solid var(--border-accent)}
.controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto;min-width:0}
.controls input,.controls select,.controls button{font:12px var(--font-sans);padding:5px 9px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-surface);color:var(--ink-primary);cursor:pointer;max-width:100%}
.controls input{min-width:160px}
.controls button.active{background:var(--brand-teal);color:#04151c;border-color:var(--brand-teal);font-weight:700}
[data-theme="light"] .controls button.active{color:#fff}

/* Engineering title-strip telemetry bar */
.stats{display:flex;gap:14px;flex-wrap:wrap;align-items:center;padding:7px 16px;background:var(--blueprint-navy);color:var(--blueprint-ink);border-bottom:1px solid var(--border-strong);font:11.5px/1.3 var(--font-mono)}
.stats b{color:var(--line-cyan)}
.stats .stat-sep{opacity:.4}

.workspace{display:grid;grid-template-columns:minmax(0,1fr) 336px;min-height:calc(100vh - 86px)}
.workspace.stories-hidden{grid-template-columns:minmax(0,1fr)}
.workspace.stories-hidden .stories-rail{display:none}
.canvas-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(540px,1fr));gap:18px;padding:18px;align-content:start;min-width:0}
.canvas-grid.focus-mode{grid-template-columns:minmax(0,1040px);justify-content:center}

/* Blueprint CAD Drawing Sheet Board Card */
.board{position:relative;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:var(--radius-md);padding:14px 16px 12px;display:flex;flex-direction:column;gap:10px;min-width:0;box-shadow:0 4px 18px rgba(0,0,0,.18)}
[data-theme="light"] .board{box-shadow:0 2px 10px rgba(15,47,87,.06)}
.board::before,.board::after{content:"";position:absolute;width:10px;height:10px;pointer-events:none;border-color:var(--line-cyan);opacity:.7}
.board::before{top:4px;left:4px;border-top:1.5px solid;border-left:1.5px solid}
.board::after{bottom:4px;right:4px;border-bottom:1.5px solid;border-right:1.5px solid}

.board-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--border);padding-bottom:8px}
.board-title{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.board-title h2{margin:0;font-size:14.5px;letter-spacing:-.2px;color:var(--ink-primary)}
.sec-mark{font:700 10px var(--font-mono);letter-spacing:var(--tracking-tech);padding:2px 6px;border-radius:3px;border:1px solid var(--line-cyan);color:var(--line-cyan);background:var(--line-cyan-soft)}
.scr-id{font:700 11px var(--font-mono);padding:2px 7px;border-radius:3px;background:var(--blueprint-navy);color:var(--blueprint-ink);border:1px solid var(--border-strong)}
.wave-pill{font:700 10px var(--font-mono);padding:2px 6px;border-radius:3px;background:var(--bg-surface-alt);color:var(--ink-secondary);border:1px solid var(--border)}
.shipped-pill{font:700 10px var(--font-mono);padding:2px 6px;border-radius:3px;background:var(--status-pass-bg);color:var(--status-pass);border:1px solid var(--status-pass)}
.board-target{font:11px var(--font-mono);color:var(--ink-muted);overflow-wrap:anywhere}
.board-gap{margin:0;font-size:12px;color:var(--ink-secondary)}
.marker-row,.state-bar,.ctrl-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.newtag{font:700 10px var(--font-mono);padding:2px 7px;border-radius:3px;background:var(--status-pass-bg);color:var(--status-pass);border:1px solid rgba(110,231,183,.3)}
.parttag{font:700 10px var(--font-mono);padding:2px 7px;border-radius:3px;background:var(--status-warn-bg);color:var(--status-warn);border:1px solid rgba(252,211,77,.3)}
.latertag{font:600 10px var(--font-mono);padding:2px 7px;border-radius:3px;background:var(--bg-surface-alt);color:var(--ink-muted);border:1px dashed var(--border-strong);cursor:not-allowed}

.st-btn{font:600 11px var(--font-mono);padding:4px 9px;border:1px solid var(--border);border-radius:4px;background:var(--bg-surface-alt);color:var(--ink-secondary);cursor:pointer}
.st-btn.active{background:var(--line-cyan-soft);color:var(--line-cyan);border-color:var(--line-cyan)}
.st-panel{display:none;flex-direction:column;gap:8px;min-width:0}
.st-panel.active{display:flex}
.st-meta{display:flex;flex-wrap:wrap;gap:10px;font:11px var(--font-mono);color:var(--ink-muted)}
.st-summary{margin:0;font-size:12px;color:var(--ink-secondary)}

/* Viewport Frame inside each board */
.win{border:1px solid var(--border-accent);border-radius:var(--radius-md);background:var(--bg-chrome);padding:10px;overflow:hidden;min-width:0;display:flex;flex-direction:column;gap:8px}

/* Current Shipped Methorium Chrome inside mocks */
.bp-appbar{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:5px 8px;background:var(--bg-surface);border:1px solid var(--border);border-radius:5px;font-size:10.5px}
.bp-logo{font-weight:700;display:inline-flex;align-items:center;gap:4px;color:var(--ink-primary)}
.bp-logo b{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:3px;background:var(--brand-teal);color:#04151c;font:800 10px var(--font-mono)}
[data-theme="light"] .bp-logo b{color:#fff}
.bp-stages{display:inline-flex;gap:3px;flex-wrap:wrap}
.bp-stg{display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:4px;color:var(--ink-muted);font-size:10px}
.bp-stg i{font-style:normal;font:700 9px var(--font-mono);width:13px;height:13px;border-radius:50%;display:inline-grid;place-items:center;border:1px solid var(--border-strong)}
.bp-stg.active{background:var(--brand-teal-soft);color:var(--brand-teal);font-weight:700}
.bp-stg.active i{background:var(--brand-teal);color:#04151c;border-color:var(--brand-teal)}
[data-theme="light"] .bp-stg.active i{color:#fff}
.bp-ribbon-r{display:inline-flex;gap:4px;flex-wrap:wrap;align-items:center}
.bp-chip{font:600 9.5px var(--font-mono);padding:2px 5px;border-radius:3px;border:1px solid var(--border);background:var(--bg-surface-alt);color:var(--ink-secondary)}
.bp-chip.active{border-color:var(--brand-teal);color:var(--brand-teal);background:var(--brand-teal-soft)}
.bp-chip.prov{background:var(--status-pass-bg);color:var(--status-pass);border-color:transparent}
.bp-kbd{font:700 9.5px var(--font-mono);padding:1px 5px;border:1px solid var(--border-strong);border-radius:3px;color:var(--ink-secondary)}

.bp-subbar{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 7px;background:var(--bg-surface-alt);border:1px solid var(--border);border-radius:5px;font-size:10px}
.bp-seg{display:inline-flex;gap:2px;flex-wrap:wrap}
.bp-seg-item{padding:2px 6px;border-radius:3px;color:var(--ink-muted)}
.bp-seg-item.active{background:var(--bg-surface);color:var(--brand-teal);font-weight:700;border:1px solid var(--border-accent)}
.bp-sub-r{display:inline-flex;gap:4px;align-items:center}

.bp-search-mock{padding:3px 6px;border:1px solid var(--border);border-radius:4px;font-size:10px;color:var(--ink-muted);background:var(--bg-chrome);margin-bottom:4px}
.bp-mini-tabs{display:flex;flex-wrap:wrap;gap:2px;margin-bottom:5px;font-size:9px}
.bp-mini-tabs span{padding:2px 4px;border-radius:3px;border:1px solid var(--border);color:var(--ink-muted)}
.bp-mini-tabs span.active{background:var(--brand-teal);color:#04151c;border-color:var(--brand-teal);font-weight:700}
[data-theme="light"] .bp-mini-tabs span.active{color:#fff}
.bp-proj-card{padding:5px 6px;border:1px solid var(--border);border-radius:4px;margin-bottom:4px;background:var(--bg-surface-alt);font-size:10px;display:flex;flex-direction:column;gap:3px}
.bp-proj-card.active{border-color:var(--brand-teal);background:var(--brand-teal-soft)}
.bp-tag{font:700 9px var(--font-mono);padding:1px 4px;border-radius:3px;background:var(--bg-chrome);border:1px solid var(--border);color:var(--ink-muted)}
.bp-dim{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border:1px dashed var(--line-cyan);border-radius:3px;font:10px var(--font-mono);color:var(--line-cyan);background:var(--line-cyan-soft)}

/* ISO Title Block footer on every board */
.board-tb{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;border-top:1px solid var(--border-strong);padding-top:7px;font:10px/1.3 var(--font-mono);color:var(--ink-muted)}
.board-tb>div{border-left:1px solid var(--border);padding-left:6px;min-width:0;overflow-wrap:anywhere}
.board-tb>div:first-child{border-left:0;padding-left:0}
.board-tb b{display:block;color:var(--ink-primary);font-weight:700}

.ctrl-chip{font:11px var(--font-sans);padding:4px 8px;border:1px solid var(--border);border-radius:4px;background:var(--bg-surface-alt);color:var(--ink-primary);cursor:pointer;text-align:left}
.ctrl-chip:hover{border-color:var(--line-cyan);background:var(--line-cyan-soft)}
.tkt-drawer{border-top:1px solid var(--border);padding-top:7px;font-size:12px}
.tkt-drawer summary{cursor:pointer;font-weight:600;color:var(--ink-secondary)}
.tkt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-top:8px}
.tkt{border:1px solid var(--border);border-left:3px solid var(--line-cyan);border-radius:5px;padding:8px 9px;background:var(--bg-surface-alt);display:flex;flex-direction:column;gap:4px}
.tkt[data-status="partial"]{border-left-color:var(--callout-amber)}
.tkt-head{display:flex;align-items:center;gap:6px;font:700 10.5px var(--font-mono)}
.tkt-id{color:var(--line-cyan)}
.tkt-src{color:var(--ink-muted)}
.tkt-st{margin-left:auto;padding:1px 5px;border-radius:3px;font-size:9.5px}
.tkt-st.new{background:var(--status-pass-bg);color:var(--status-pass)}
.tkt-st.partial{background:var(--status-warn-bg);color:var(--status-warn)}
.tkt-sum{font-weight:600;font-size:11.5px;color:var(--ink-primary)}
.tkt-dl{display:grid;grid-template-columns:68px 1fr;gap:2px 6px;margin:2px 0 0;font-size:10.5px}
.tkt-dl dt{color:var(--ink-muted);font-weight:600}
.tkt-dl dd{margin:0;color:var(--ink-secondary);overflow-wrap:anywhere}

/* Stories & Vertical Ticket Rail */
.stories-rail{border-left:1px solid var(--border-strong);background:var(--bg-chrome);padding:12px;overflow-y:auto;max-height:calc(100vh - 86px);position:sticky;top:86px}
.story-group{margin-bottom:14px}
.story-gh{display:flex;gap:6px;align-items:center;font-size:11.5px;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid var(--border)}
.story-gh span{font:700 10.5px var(--font-mono);color:var(--line-cyan)}
.tkt.compact{margin-bottom:6px}
.tkt-acc{font-size:10.5px;color:var(--ink-muted)}

/* Coverage Matrix View */
.matrix-view{padding:16px;min-width:0}
.matrix-hd h2{margin:0 0 4px;font-size:16px}
.matrix-hd p{margin:0 0 12px;color:var(--ink-secondary);font-size:12.5px}
.matrix-wrap{overflow-x:auto;border:1px solid var(--border-strong);border-radius:var(--radius-md);background:var(--bg-surface)}
.matrix-tbl{width:100%;border-collapse:collapse;font-size:11.5px}
.matrix-tbl th,.matrix-tbl td{padding:7px 10px;border-bottom:1px solid var(--border);text-align:left}
.matrix-tbl th{background:var(--blueprint-navy);color:var(--blueprint-ink);font:700 10px var(--font-mono);text-transform:uppercase;letter-spacing:.05em}
.jump-link{font:700 11px var(--font-mono);color:var(--line-cyan);text-decoration:none}

/* Interior Mock Layout Primitives */
.mock-3frame{display:grid;grid-template-columns:148px minmax(0,1fr) 130px;gap:8px;font-size:10.5px;min-width:0}
.mock-split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;font-size:10.5px;min-width:0}
.mock-card{display:flex;flex-direction:column;gap:7px;font-size:11px;min-width:0}
.m-rail,.m-stage,.m-side,.m-pane{background:var(--bg-surface);border:1px solid var(--border);border-radius:5px;padding:7px;min-width:0}
.m-hd{font:700 9.5px var(--font-mono);color:var(--line-cyan);letter-spacing:var(--tracking-tech);margin-bottom:5px;text-transform:uppercase}
.m-pill{display:inline-block;font:700 9.5px var(--font-mono);padding:1px 6px;border-radius:3px}
.m-pill.pass{background:var(--status-pass-bg);color:var(--status-pass)}
.m-pill.warn{background:var(--status-warn-bg);color:var(--status-warn)}
.m-pill.fail{background:var(--status-fail-bg);color:var(--status-fail)}
.m-pill.info{background:var(--status-info-bg);color:var(--status-info)}
.m-bar{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:10.5px}
.m-svg{width:100%;height:auto;display:block;border:1px solid var(--border);border-radius:4px;margin:4px 0;background:var(--blueprint-navy)}
.m-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.m-kpis>div{background:var(--bg-surface-alt);border:1px solid var(--border);border-radius:4px;padding:5px 6px;min-width:0}
.m-kpis span{display:block;font-size:9.5px;color:var(--ink-muted)}
.m-kpis b{font:700 11px var(--font-mono);color:var(--ink-primary)}
.m-kpis b.ok,.ok{color:var(--status-pass)}
.m-kv{display:flex;justify-content:space-between;gap:6px;padding:3px 0;border-bottom:1px dashed var(--border);font-size:10.5px}
.m-kv span{color:var(--ink-muted)}
.m-tbl-wrap{width:100%;overflow-x:auto}
.m-tbl{width:100%;border-collapse:collapse;font-size:10.5px}
.m-tbl th,.m-tbl td{padding:4px 5px;border-bottom:1px solid var(--border);text-align:left;white-space:nowrap}
.m-tbl th{color:var(--ink-muted);font:700 9.5px var(--font-mono)}
.m-tbl tr.sel{background:var(--brand-teal-soft)}
.m-code{margin:0;padding:7px;background:var(--blueprint-navy);color:var(--blueprint-ink);border:1px solid var(--border);border-radius:4px;font-size:10px;overflow-x:auto;line-height:1.45}
.m-btn-row{display:flex;gap:5px;flex-wrap:wrap;margin-top:4px}
.m-btn{padding:3px 7px;border-radius:4px;border:1px solid var(--border-strong);background:var(--bg-surface-alt);font-weight:600;font-size:10.5px;color:var(--ink-primary)}
.m-btn.primary{background:var(--brand-teal);color:#04151c;border-color:var(--brand-teal)}
[data-theme="light"] .m-btn.primary{color:#fff}
.m-note{margin:0;color:var(--ink-secondary);font-size:11px}
.m-palette{width:100%;max-width:420px;margin:0 auto;background:var(--bg-surface);border:1px solid var(--border-accent);border-radius:6px;padding:8px}
.m-pal-in{padding:4px 6px;border-bottom:1px solid var(--border);font:10.5px var(--font-mono);color:var(--line-cyan);margin-bottom:4px}
.m-pal-row{display:flex;justify-content:space-between;padding:4px 6px;border-radius:4px;font-size:10.5px}
.m-pal-row.active{background:var(--brand-teal-soft);color:var(--brand-teal);font-weight:700}
.m-a3{border:1.5px solid var(--line-cyan);border-radius:4px;padding:8px;display:grid;grid-template-columns:minmax(0,1fr) 136px;gap:8px;background:var(--bg-surface)}
.m-a3-main{display:flex;flex-direction:column;justify-content:center;gap:4px;border-right:1px solid var(--border);padding-right:8px}
.m-a3-tb>div{border-bottom:1px solid var(--border);padding:3px 0;font:9.5px var(--font-mono)}
.m-a3-tb span{display:block;color:var(--ink-muted)}
.m-gantt{display:flex;flex-direction:column;gap:5px}
.m-g-row{display:grid;grid-template-columns:86px minmax(0,1fr);gap:6px;align-items:center}
.m-g-track{position:relative;height:18px;background:var(--bg-surface-alt);border:1px solid var(--border);border-radius:3px}
.m-g-track i{position:absolute;top:2px;bottom:2px;border-radius:2px;background:var(--line-cyan-soft);color:var(--line-cyan);border:1px solid var(--border-accent);font:700 9px/12px var(--font-mono);padding:0 4px;font-style:normal;white-space:nowrap}
.m-g-track i.accent{background:var(--brand-teal);color:#04151c;border-color:var(--brand-teal)}
[data-theme="light"] .m-g-track i.accent{color:#fff}
.toast{position:fixed;bottom:14px;right:14px;z-index:50;background:var(--blueprint-navy);color:var(--blueprint-ink);border:1px solid var(--line-cyan);padding:8px 12px;border-radius:6px;font:11.5px var(--font-mono);display:none}

@media (max-width:1120px){
  .workspace{grid-template-columns:minmax(0,1fr)}
  .stories-rail{display:none}
  .canvas-grid{grid-template-columns:minmax(0,1fr);padding:12px}
}
@media (max-width:680px){
  .topbar{padding:8px 10px}
  .controls{width:100%;margin-left:0}
  .controls input{flex:1 1 100%;min-width:0}
  .stats{padding:6px 10px;gap:8px;font-size:10.5px}
  .canvas-grid{padding:10px;gap:12px}
  .board{padding:11px 11px 10px}
  .mock-3frame,.mock-split,.m-a3{grid-template-columns:minmax(0,1fr)}
  .m-a3-main{border-right:0;border-bottom:1px solid var(--border);padding-right:0;padding-bottom:6px}
  .m-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .board-tb{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;
}
