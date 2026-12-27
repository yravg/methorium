import { percentLabel } from "./comparison";
import type { Search } from "./optimizer";

export function showScenarios(host: HTMLElement, result: Search) {
  const { best, rows, target, passing, minimum } = result;
  const current = rows[0]!;
  const changed = best && best !== current;
  const percent = (value?: number) => value === undefined ? "—" : percentLabel(value, target);
  const gap = best?.ratio === undefined ? undefined : target - best.ratio;
  const message = !best ? "No qualifying option" : changed ? "Recommended preview" : "Keep the applied design";
  const headline = best ? percent(best.ratio) : percent(current.ratio);
  const change = best
    ? [best.length !== current.length ? `Sling length ${current.length} → ${best.length} m` : "",
       best.wall !== current.wall ? `Leg wall ${current.wall} → ${best.wall} mm` : ""].filter(Boolean).join(" · ")
    : "Review the search bounds or linked warnings. No changes made.";
  host.innerHTML = `<div class="search-summary ${best ? "" : "search-miss"}">
    <div class="lab-row"><strong>${message}</strong><b>${headline}</b></div>
    <div>Applied ${percent(current.ratio)} · Goal below ${target}%</div>
    <strong>${change}</strong>
    ${gap !== undefined && gap < .01 ? '<div class="search-close">Less than 0.01 percentage points below target.</div>' : ""}
    </div>
    <div>Ranked by thickest leg wall, then shortest sling.</div>
    <details><summary>${passing} of ${rows.length} scenarios qualify</summary>
      <p>Limits and load settings stay fixed. Linked warnings and errors exclude a scenario.</p>
      <p>Sling ${current.length}–${current.length+6} m in 0.5 m steps. ${minimum === current.wall ? "Leg wall fixed." : "Wall down to "+minimum+" mm in 1 mm steps, including the minimum."}</p>
      <div class="search-list" tabindex="0" aria-label="Tested scenarios">
      <table><thead><tr><th>Sling m</th><th>Wall mm</th><th>Use</th><th>Result</th></tr></thead>
      <tbody></tbody></table></div>
    </details><small>Fictional screening only. Check headroom and structural capacity separately.</small>`;
  host.querySelector("details")!.ontoggle = () => {
    const list = host.querySelector<HTMLElement>(".search-list")!;
    const winner = host.querySelector<HTMLElement>(".search-best");
    if (winner && list.clientHeight)
      list.scrollTop += winner.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2;
  };
  const body = host.querySelector("tbody")!;
  for (const row of rows) {
    const tr = body.insertRow();
    if (row === best) tr.className = "search-best";
    for (const value of [row.length, row.wall, percent(row.ratio), row.reason ?? (row === best ? "Best" : "Meets")])
      tr.insertCell().textContent = String(value);
  }
}
