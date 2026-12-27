import { propose } from "./designAgent";
import type { Design } from "./design";

export function mountAgent(host: HTMLElement, source: () => Design | undefined,
  preview: (candidate: Design) => void, discard: () => void) {
  host.innerHTML = `<form>
    <div class="lab-row"><label for="agent-request">Design agent</label><small>Local AI</small></div>
    <textarea id="agent-request" rows="2" maxlength="600" required placeholder="Set sling limit to 400 t and leg wall to 65 mm"></textarea>
    <div class="lab-row"><button type="button" id="agent-example">Use example</button>
    <button id="agent-run">Run comparison</button></div>
    </form><div id="agent-answer" role="status"></div>
    <button type="button" id="agent-discard" hidden>Discard preview</button>`;
  const form = host.querySelector("form")!;
  const request = host.querySelector("textarea")!;
  const example = host.querySelector<HTMLButtonElement>("#agent-example")!;
  const run = host.querySelector<HTMLButtonElement>("#agent-run")!;
  const answer = host.querySelector<HTMLElement>("#agent-answer")!;
  const cancel = host.querySelector<HTMLButtonElement>("#agent-discard")!;
  let pending: AbortController | undefined;
  function stop() {
    pending?.abort();
    pending = undefined;
    request.disabled = example.disabled = false;
    run.textContent = "Run comparison";
  }
  function reset() {
    stop();
    form.hidden = false;
    cancel.hidden = true;
    answer.textContent = "";
  }
  example.onclick = () => { request.value = request.placeholder; request.focus(); };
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
    const controller = pending = new AbortController();
    request.disabled = example.disabled = true;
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
