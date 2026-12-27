import type { Design } from "./design";

function checks({ sim: s }: Design) {
  return [
    ["Hook", s.hookLoad, s.settings.hookLimit, "t"],
    ["Max sling", Math.max(...s.tensions), s.settings.slingLimit, "t"],
    ["Axial stress", Math.max(...s.stressMPa), s.settings.yieldMPa, "MPa"],
  ] as const;
}

function values({ cad: { recipe: r }, sim }: Design): Record<string, number> {
  const { topBay, baseBay, id, fictional, ...dimensions } = r;
  return { ...dimensions, topX: topBay[0], topZ: topBay[1], baseX: baseBay[0], baseZ: baseBay[1], ...sim.settings };
}

export function compareDesigns(base: Design, current: Design) {
  const before = checks(base);
  const a = values(base), b = values(current);
  const edits = Object.keys(a).filter(k => a[k] !== b[k]).map(key => ({
    key, from: a[key]!, to: b[key]!,
  }));
  const rows = checks(current).map(([name, demand, limit, unit], index) => {
    const [, oldDemand, oldLimit] = before[index]!;
    const baseline = oldDemand / oldLimit;
    const ratio = demand / limit;
    return { name, demand, limit, unit, baseline, ratio, delta: (ratio - baseline) * 100 };
  });
  return { edits, rows };
}

// Preserve the side of a threshold when ordinary rounding would hide it.
export function percentLabel(value: number, target = Math.round(value)) {
  for (const digits of [2, 3, 4]) {
    if (value === target || Number(value.toFixed(digits)) !== target)
      return value.toFixed(digits) + "%";
  }
  return (value < target ? "<" : ">") + target + "%";
}

function deltaLabel(delta: number) {
  if (!delta) return "Unchanged";
  return (delta > 0 ? "+" : "−") + (Math.abs(delta) < .005 ? "<0.01" : Math.abs(delta).toFixed(2)) + " pp";
}

export function comparisonPanel(base: Design, current: Design, preview: boolean,
  fields: readonly (readonly [string, string, string])[]) {
  const { edits, rows } = compareDesigns(base, current);
  const changes = edits.map(({key, from, to}) => {
    const [, label, unit] = fields.find(f => f[0] === key)!;
    const show = (n: number) => unit === "mm" ? +(n * 1000).toPrecision(12) : n;
    return `${label} · ${show(from)} → ${show(to)} ${unit}`;
  });
  const summary = changes.length > 1 ? `<details><summary>${changes.length} inputs changed</summary>${changes.join("<br>")}</details>`
    : changes[0] ?? "No changes from baseline";
  return `<div class="lab-kicker">Analytical only · ${preview ? "Preview" : "Applied"}</div>
    <h3>Design comparison</h3>
    <div class="comparison-key"><span>Baseline</span><span>Current</span>
    <button type="button" id="pin-design" ${preview || !edits.length ? "disabled" : ""} title="Use the applied design as baseline until reload">Set baseline</button></div>
    ${rows.map(({ name, demand, limit, unit, baseline, ratio, delta }) =>
      `<div class="lab-ratio" data-over="${ratio > 1}">
      <span>${name}</span><strong>${percentLabel(ratio * 100)}</strong>
      <i aria-hidden="true"><b style="width:${Math.min(100, ratio * 100)}%"></b><em style="left:${Math.min(100, baseline * 100)}%"></em></i>
      <span>${percentLabel(baseline * 100)} baseline</span><span class="comparison-delta" data-change="${delta !== 0}">${deltaLabel(delta)}</span>
      ${ratio > 1 ? `<strong class="comparison-over">Over limit · ${demand.toFixed(2)} / ${limit} ${unit}</strong>` : ""}
      </div>`).join("")}
    <div class="comparison-changes">${summary}</div>
    <p>Dry jacket excluding rigging · pp = percentage points<br>Baseline resets on reload.</p>`;
}
