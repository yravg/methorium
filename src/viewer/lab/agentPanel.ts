import type { CompileResult } from "../../core";
import { optimize, readGoal } from "./optimizer";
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
    <details id="agent-bounds"><summary>Optimization bounds</summary>
    <p>Test up to 6 m of extra sling length. Keep all ratings and operating inputs fixed.</p>
    <label>Minimum leg wall (mm) <input id="wall-min" type="number" step="any" placeholder="Fixed"></label>
    <p>Optional. Allows up to 10 mm of thinning for this search only. No buckling or joint capacity verification.</p></details>
    <button id="agent-run">Run comparison</button>
    </form><div id="agent-answer" role="status"></div>
    <div id="agent-scenarios"></div>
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
  let pending: AbortController | undefined;
  function stop() {
    pending?.abort();
    pending = undefined;
    goal.disabled = minimum.disabled = request.disabled = example.disabled = false;
    run.textContent = "Run comparison";
  }
  function reset() {
    stop();
    scenarios.replaceChildren();
    minimum.value = "";
    bounds.open = false;
    form.hidden = false;
    cancel.hidden = true;
    answer.textContent = "";
  }
  function clearResult() {
    answer.textContent = "";
    scenarios.replaceChildren();
  }
  request.oninput = minimum.oninput = clearResult;
  goal.onclick = () => {
    clearResult();
    request.value = "Keep sling utilization below 50%";
    request.focus();
  };
  example.onclick = () => { clearResult(); request.value = request.placeholder; request.focus(); };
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
    if (floor !== undefined && !bounds.open) {
      bounds.open = true;
      answer.textContent = "Check the minimum wall thickness, then run again.";
      return;
    }
    const controller = pending = new AbortController();
    goal.disabled = minimum.disabled = request.disabled = example.disabled = true;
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
        const result = await optimize(base, target, floor, check, controller.signal);
        if (controller !== pending || source() !== base) return;
        stop();
        minimum.value = "";
        bounds.open = false;
        answer.textContent = "";
        if (result.best && result.best !== result.rows[0]) {
          preview(result.best.design);
          form.hidden = true;
          cancel.hidden = false;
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
