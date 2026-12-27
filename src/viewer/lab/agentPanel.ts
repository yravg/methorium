import { exampleRates, rateFields, validateRates } from "./installedCost";
import type { CompileResult } from "../../core";
import { optimize, readGoal, wantsInstalled, wantsTradeoffs, type Option } from "./optimizer";
import { showScenarios } from "./scenarios";
import { propose } from "./designAgent";
import type { Design } from "./design";

export function mountAgent(host: HTMLElement, source: () => Design | undefined,
  preview: (candidate: Design) => void, discard: () => void, check: (d: Design) => CompileResult) {
  host.innerHTML = `<form>
    <div class="lab-row"><label for="agent-request">Design agent</label><small>Local AI</small></div>
    <textarea id="agent-request" rows="2" maxlength="600" required placeholder="Set sling limit to 400 t and leg wall to 65 mm"></textarea>
    <div class="lab-row"><button type="button" id="agent-example">Edit example</button>
    <button type="button" id="agent-goal">Try a goal</button></div>
    <button type="button" id="agent-multi">Try weight + cost</button>
    <button type="button" id="agent-installed">Rank installed cost</button>
    <details id="agent-bounds"><summary>Optimization bounds</summary>
    <p>Test up to 6 m of extra sling length. Keep all ratings and operating inputs fixed.</p>
    <label>Minimum leg wall (mm) <input id="wall-min" type="number" step="any" placeholder="Fixed"></label>
    <p>Optional. Allows up to 10 mm of thinning for this search only. No buckling or joint capacity verification.</p>
    <fieldset id="agent-cost" hidden><legend>Fictional screening inputs</legend>
    <label>Axial cap (MPa) <input type="number" step="any" id="axial-cap" value="8.5"></label>
    <label>Steel (USD/t) <input type="number" step="any" id="steel-rate" value="1500"></label>
    <label>Each sling (USD/m) <input type="number" step="any" id="sling-rate" value="1500"></label>
    <fieldset id="installed-inputs" hidden><legend>Installed cost · USD</legend>
    ${rateFields.map(([key,label]) => `<label>${label}<input id="rate-${key}" type="number" min="0" step="any" value="${exampleRates[key]}"></label>`).join("")}
    <div class="weather-picks" role="group" aria-label="Weather availability examples">
      <button type="button" data-hours="24">Clear · 24 h</button>
      <button type="button" data-hours="20">Mixed · 20 h</button>
      <button type="button" data-hours="12">Limited · 12 h</button>
    </div>
    <p>Use forecast workable hours per day for this estimate. Presets are examples. Effective crane capacity cannot exceed the linked crane or hook limits. Fabrication excludes steel.</p></fieldset>
    <p>Illustrative inputs only. Confirm before running.</p></fieldset></details>
    <button id="agent-run">Run comparison</button>
    </form><div id="agent-answer" role="status"></div>
    <div id="agent-scenarios"></div>
    <button type="button" id="agent-reprice" hidden>Edit rates &amp; conditions</button>
    <button type="button" id="agent-discard" hidden>Discard preview</button>`;
  const form = host.querySelector("form")!;
  const request = host.querySelector("textarea")!;
  const example = host.querySelector<HTMLButtonElement>("#agent-example")!;
  const run = host.querySelector<HTMLButtonElement>("#agent-run")!;
  const answer = host.querySelector<HTMLElement>("#agent-answer")!;
  const cancel = host.querySelector<HTMLButtonElement>("#agent-discard")!;
  const goal = host.querySelector<HTMLButtonElement>("#agent-goal")!;
  const minimum = host.querySelector<HTMLInputElement>("#wall-min")!;
  const bounds = host.querySelector<HTMLDetailsElement>("#agent-bounds")!;
  const scenarios = host.querySelector<HTMLElement>("#agent-scenarios")!;
  const multi = host.querySelector<HTMLButtonElement>("#agent-multi")!;
  const cost = host.querySelector<HTMLFieldSetElement>("#agent-cost")!;
  const installed = host.querySelector<HTMLButtonElement>("#agent-installed")!;
  const reprice = host.querySelector<HTMLButtonElement>("#agent-reprice")!;
  const extras = host.querySelector<HTMLFieldSetElement>("#installed-inputs")!;
  const rate = (id: string) => host.querySelector<HTMLInputElement>("#"+id)!.valueAsNumber;
  let pending: AbortController | undefined;
  function stop() {
    pending?.abort();
    pending = undefined;
    installed.disabled = multi.disabled = cost.disabled = goal.disabled = minimum.disabled = request.disabled = example.disabled = false;
    run.textContent = "Run comparison";
  }
  function reset() {
    stop();
    scenarios.replaceChildren();
    minimum.value = "";
    bounds.open = false;
    form.hidden = false;
    reprice.hidden = cancel.hidden = true;
    answer.textContent = "";
  }
  function clearResult() {
    answer.textContent = "";
    scenarios.replaceChildren();
  }
  cost.oninput = minimum.oninput = clearResult;
  const workable = host.querySelector<HTMLInputElement>("#rate-workable")!;
  workable.max = "24";
  for (const button of extras.querySelectorAll<HTMLButtonElement>("[data-hours]")) {
    button.onclick = () => {
      workable.value = button.dataset.hours!;
      workable.dispatchEvent(new Event("input", {bubbles:true}));
    };
  }
  request.oninput = () => {
    clearResult();
    extras.hidden = extras.disabled = !wantsInstalled(request.value);
    cost.hidden = !wantsTradeoffs(request.value);
    if (!cost.hidden) bounds.open = true;
  };
  function preset(total: boolean) {
    clearResult();
    extras.hidden = extras.disabled = !total;
    request.value = total ? "Rank the top 3 by total installed cost with sling utilization below 50% and stress within allowable limits." : "Minimize jacket weight and cost while keeping sling utilization below 50% and stress within allowable limits. Show me the top 3 options and their trade-offs.";
    bounds.open = true;
    cost.hidden = false;
    const base = source();
    if (base && !minimum.value) minimum.value = String(Math.max(0, +(base.cad.recipe.legWall * 1000 - 10).toFixed(6)) || "");
    minimum.focus();
  };
  multi.onclick = () => preset(false);
  installed.onclick = () => preset(true);
  goal.onclick = () => {
    clearResult();
    cost.hidden = true;
    request.value = "Keep sling utilization below 50%";
    request.focus();
  };
  example.onclick = () => { clearResult(); cost.hidden = true; request.value = request.placeholder; request.focus(); };
  cancel.onclick = discard;
  request.onkeydown = e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (pending) return reset();
    const base = source();
    if (!base) {
      answer.textContent = "Apply or undo your manual edits first.";
      return;
    }
    const prompt = request.value.trim();
    if (!prompt) return;
    clearResult();
    const floor = minimum.value === "" ? undefined : minimum.valueAsNumber;
    const prices = { steel: rate("steel-rate"), sling: rate("sling-rate"), allowable: rate("axial-cap") };
    const study = wantsTradeoffs(prompt) ? prices : undefined;
    if (study && (!bounds.open || !Object.values(study).every(n => Number.isFinite(n) && n > 0))) {
      bounds.open = true;
      cost.hidden = false;
      answer.textContent = "Review the positive stress cap and rates, then run again.";
      return;
    }
    const rates = wantsInstalled(prompt) ? {...exampleRates} : undefined;
    if (rates) {
      for (const [key] of rateFields) rates[key] = rate("rate-"+key);
      try { validateRates(rates); } catch (e) {
        answer.textContent = e instanceof Error ? e.message : "Check installed rates and quantities.";
        return;
      }
    }
    if (floor !== undefined && !bounds.open) {
      bounds.open = true;
      answer.textContent = "Check the minimum wall thickness, then run again.";
      return;
    }
    const controller = pending = new AbortController();
    installed.disabled = multi.disabled = cost.disabled = goal.disabled = minimum.disabled = request.disabled = example.disabled = true;
    run.textContent = "Cancel";
    answer.textContent = "Interpreting changes locally…";
    try {
      const response = await fetch("/api/design-agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({request: prompt}), signal: controller.signal,
      });
      if (!response.headers.get("content-type")?.includes("application/json"))
        throw new Error("Open the local Methorium server to use the agent.");
      const raw = await response.json();
      if (controller !== pending || source() !== base) return;
      if (!response.ok) throw new Error(raw.error || "Local model unavailable.");
      const target = readGoal(prompt, raw);
      if (target !== undefined) {
        answer.textContent = "Checking scenarios against the linked Procedure…";
        const result = await optimize(base, target, floor, check, controller.signal, study && {...study, rates});
        if (controller !== pending || source() !== base) return;
        stop();
        minimum.value = "";
        bounds.open = false;
        answer.textContent = "";
        function choose(option: Option) {
          preview(option.design);
          form.hidden = true;
          cancel.hidden = false;
          showScenarios(scenarios, result, choose, option);
          reprice.hidden = !rates;
          reprice.onclick = () => {
            discard();
            minimum.value = floor === undefined ? "" : String(floor);
            bounds.open = true;
            host.querySelector<HTMLInputElement>("#rate-fabrication")!.focus();
          };
        }
        if (result.options?.length) {
          choose(result.options[0]!);
          return;
        }
        if (result.best && result.best !== result.rows[0]) {
          preview(result.best.design);
          form.hidden = true;
          cancel.hidden = false;
        }
        if (rates && !result.best) {
          bounds.open = true;
          minimum.value = floor === undefined ? "" : String(floor);
        }
        showScenarios(scenarios, result);
        return;
      }
      const proposal = propose(base, prompt, raw);
      stop();
      preview(proposal.design);
      form.hidden = true;
      cancel.hidden = false;
      answer.textContent = ["AI preview · Review before applying", ...proposal.changes,
        ...proposal.assumptions.map(s => "Model note · " + s)].join("\n");
      cancel.focus({preventScroll:true});
    } catch (e) {
      if (!controller.signal.aborted) answer.textContent = e instanceof Error ?
        e.message.slice(0, 260) : "Unable to preview that change.";
    } finally {
      if (pending === controller) stop();
    }
  };
  return reset;
}
