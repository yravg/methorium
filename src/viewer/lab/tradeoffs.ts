import { referenceLength, referenceUse } from "./installationTime";
import { percentLabel } from "./comparison";
import type { Option, Search } from "./optimizer";

export function tradeoffs(result: Search, selected?: Option) {
  if (!result.study) return "";
  const { allowable, steel, sling, rates } = result.study;
  const options = result.options ?? [];
  const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
  const reference = options[0];
  const light = result.minima?.mass;
  const cheap = result.minima?.cost;
  const cards = options.map((r, i) => {
    const label = rates ? (i === 0 ? "Lowest installed" : "Alternative") : r.layer > 1 ? "Dominated backup" :
      r.mass === light && r.cost === cheap ? "Lightest & lowest cost" :
      r.mass === light ? "Lightest" : r.cost === cheap ? "Lowest cost" : "Balanced";
    const delta = reference && i ? `<span class="option-delta">vs #1 · ${r.mass >= reference.mass ? "+" : "−"}${Math.abs(r.mass-reference.mass).toFixed(2)} t · ${r.cost >= reference.cost ? "+" : "−"}${money(Math.abs(r.cost-reference.cost))}</span>` : "";
    return `<button type="button" data-option="${i}" aria-pressed="${selected === r}">
      <span class="lab-row"><b>${i+1} · ${label}</b><b>${money(r.cost)}</b></span>
      <span>${r.mass.toFixed(2)} t · ${r.wall} mm wall · ${r.length} m slings</span>
      <span>Sling ${percentLabel(r.ratio)} · Axial ${r.stress.toFixed(3)} MPa</span>
      ${r.breakdown ? `<strong>${r.breakdown.time.hours.toFixed(2)} h offshore · ${money(r.breakdown.offshore)}</strong>` : ""}${delta}
    </button>`;
  });
  return `<div class="tradeoffs">
    <strong>${rates ? "Total installed cost" : "Weight + cost"} · Fictional USD</strong>
    <div>Sling &lt; ${result.target}% · Axial ≤ ${allowable} MPa</div>
    ${cards.join("")}
    ${options.length ? '<div>Choose an option to preview it on the model.</div>' : ""}
    ${rates ? installedDetails(result, selected, money) : `<details><summary>Cost assumptions and ranking</summary>
      <p>Illustrative USD only. Dry jacket tonnes × USD ${steel} per tonne + 4 × sling length × USD ${sling} per metre. Excludes fabrication, installation and other costs.</p>
      <p>First compare options where neither objective improves without worsening the other. Rank each group by distance to minimum mass and cost, scaled to each range with equal weight. Lower cost breaks ties. Backups are dominated by an earlier option.</p>
    </details>`}</div>`;
}

function installedDetails(result: Search, selected: Option | undefined, money: (n: number) => string) {
  const b = selected?.breakdown;
  const study = result.study!;
  const rates = study.rates!;
  if (!b) return "";
  const t = b.time;
  const lines = [["Steel", b.steel], ["Four slings", b.rigging], ["Fabrication", b.fabrication],
    ["Transportation", b.transport], ["Offshore installation", b.offshore], ["Total installed", b.total]] as const;
  const prior = (result.previous ?? []).map((row, i) => ({row, prior:i+1}))
    .sort((a,b) => a.row.breakdown!.total-b.row.breakdown!.total);
  return `<details open><summary>Selected cost breakdown</summary>
    <table class="cost-lines"><tbody>${lines.map(([label,v]) => `<tr><td>${label}</td><td>${money(v)}</td></tr>`).join("")}</tbody></table>
    </details>
    <details class="duration-detail"><summary>Installation time · ${t.hours.toFixed(2)} h</summary>
    <p>Linked Procedure ${t.procedureMinutes} min. Planning estimate only. Playback stays unchanged.</p>
    <p>Fixed work and holds ${t.fixedMinutes.toFixed(1)} min<br>
      Connect and release ${t.riggingMinutes.toFixed(1)} min<br>
      Loaded crane motion ${t.loadedMinutes.toFixed(1)} min<br>
      Adjusted sequence ${t.minutes.toFixed(1)} min</p>
    <p>Extra work ${rates.extraHours} h · Productive ${t.productiveHours.toFixed(2)} h<br>
      Weather delay ${t.weatherHours.toFixed(2)} h at ${rates.workable} workable h/day<br>
      Total ${t.hours.toFixed(2)} h · ${b.days.toFixed(4)} spread days</p>
    <p>Factored hook load ${selected!.design.sim.hookLoad.toFixed(1)} t / ${t.capacity} t effective capacity = ${(t.use*100).toFixed(2)}%. Requested capacity ${rates.crane} t.</p>
    <p>Illustrative model. Rigging minutes scale with sling length relative to ${referenceLength} m. Half the loaded motion time scales with hook utilization relative to ${(referenceUse*100).toFixed(2)}%. Weather prorates all productive hours by 24 / ${rates.workable}. No forecast feed or continuous weather window check.</p>
    </details>
    <details><summary>Previous three, repriced</summary>
    <p>Weight and supply ranking on this grid, reordered by installed cost.</p>
    <table class="cost-lines"><thead><tr><th>Prior</th><th>Wall mm</th><th>Sling m</th><th>USD</th></tr></thead>
    <tbody>${prior.map(({row,prior})=>`<tr><td>#${prior}</td><td>${row.wall}</td><td>${row.length}</td><td>${money(row.breakdown!.total)}</td></tr>`).join("")}</tbody></table></details>
    <details><summary>Rates and ranking</summary>
    <p>All qualifying options sorted by installed USD, then lighter mass and lower sling utilization. Display rounds each line independently.</p>
    <p>Steel $${study.steel}/t plus fabrication $${rates.fabrication}/t. Four slings at $${study.sling}/m. Freight at $${rates.freight}/t·nmi over ${rates.distance} nmi.</p>
    <p>Dynamic installation estimate of ${b.days.toFixed(4)} spread days at $${rates.spread}/day, plus $${rates.mobilization} mobilization and demobilization.</p>
    <p>Fictional screening estimate. No separate allowance for engineering, taxes, contingency or charter minimums.</p></details>`;
}
