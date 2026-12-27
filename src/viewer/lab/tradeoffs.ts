import { percentLabel } from "./comparison";
import type { Option, Search } from "./optimizer";

export function tradeoffs(result: Search, selected?: Option) {
  if (!result.study) return "";
  const { allowable, steel, sling } = result.study;
  const options = result.options ?? [];
  const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
  const reference = options[0];
  const light = result.minima?.mass;
  const cheap = result.minima?.cost;
  const cards = options.map((r, i) => {
    const label = r.layer > 1 ? "Dominated backup" :
      r.mass === light && r.cost === cheap ? "Lightest & lowest cost" :
      r.mass === light ? "Lightest" : r.cost === cheap ? "Lowest cost" : "Balanced";
    const delta = reference && i ? `<span class="option-delta">vs #1 · ${r.mass >= reference.mass ? "+" : "−"}${Math.abs(r.mass-reference.mass).toFixed(2)} t · ${r.cost >= reference.cost ? "+" : "−"}${money(Math.abs(r.cost-reference.cost))}</span>` : "";
    return `<button type="button" data-option="${i}" aria-pressed="${selected === r}">
      <span class="lab-row"><b>${i+1} · ${label}</b><b>${money(r.cost)}</b></span>
      <span>${r.mass.toFixed(2)} t · ${r.wall} mm wall · ${r.length} m slings</span>
      <span>Sling ${percentLabel(r.ratio)} · Axial ${r.stress.toFixed(3)} MPa</span>${delta}
    </button>`;
  });
  return `<div class="tradeoffs">
    <strong>Weight + cost · Fictional USD</strong>
    <div>Sling &lt; ${result.target}% · Axial ≤ ${allowable} MPa</div>
    ${cards.join("")}
    ${options.length ? '<div>Choose an option to preview it on the model.</div>' : ""}
    <details><summary>Cost assumptions and ranking</summary>
      <p>Illustrative USD only. Dry jacket tonnes × USD ${steel} per tonne + 4 × sling length × USD ${sling} per metre. Excludes fabrication, installation and other costs.</p>
      <p>First compare options where neither objective improves without worsening the other. Rank each group by distance to minimum mass and cost, scaled to each range with equal weight. Lower cost breaks ties. Backups are dominated by an earlier option.</p>
    </details></div>`;
}
