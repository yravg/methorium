import { z } from "zod";
import { nameOf, tubeId, validateDraft, type Draft } from "./buildModel";

const limit = 151; // Active snapshot plus the existing 150-step undo budget.
export const historyFormat = "methorium-build-history-1";
const archive = z.strictObject({
  format: z.literal(historyFormat),
  cursor: z.int().nonnegative(),
  states: z.array(z.unknown()).min(1).max(limit),
});

type Entry = { draft: Draft; start: boolean };

// Validated drafts are replaced on commit. Previews and calculated results never enter the log.
export class BuildHistory {
  readonly entries: Entry[];
  private position = 0;

  constructor(draft: Draft) {
    this.entries = [{ draft, start: true }];
  }
  get cursor() { return this.position; }
  get current() { return this.entries[this.position]!.draft; }

  seek(index: number) {
    if (!Number.isInteger(index) || !this.entries[index]) throw Error("Unknown build revision.");
    this.position = index;
    return this.current;
  }

  push(draft: Draft, start = false) {
    this.entries.splice(this.position + 1, Infinity, { draft, start });
    if (this.entries.length > limit) this.entries.shift();
    this.position = this.entries.length - 1;
  }

  file() {
    // New and Open remain undoable in this session, but a download contains
    // only the active draft, including any redo states within that draft.
    let first = this.position, end = first + 1;
    while (first > 0 && !this.entries[first]!.start) first--;
    while (end < this.entries.length && !this.entries[end]!.start) end++;
    const states = this.entries.slice(first, end).map(({draft}) => ({format:"methorium-build-1", ...draft}));
    return { format: historyFormat, cursor: this.position - first, states };
  }
}

export function readHistory(value: unknown, id: string) {
  const {cursor, states} = archive.parse(value);
  if (cursor >= states.length) throw Error("History position exceeds the saved revisions.");
  const drafts = states.map((state, i) => {
    try { return validateDraft(state, id); }
    catch { throw Error("Invalid jacket at revision " + (i+1) + ". History was not loaded."); }
  });
  const history = new BuildHistory(drafts[0]!);
  for (const draft of drafts.slice(1)) history.push(draft);
  history.seek(cursor);
  return history;
}

// Derive descriptions from actual geometry. No action strings from imported files.
export function stepLabel(before: Draft | undefined, after: Draft): string {
  if (!before) return after.legs ? "Starting frame" : "Empty draft";
  if (!after.legs) return "Empty draft";
  if (!before.legs) return "Create four legs · " + after.recipe.height + " m";
  if (JSON.stringify(before.recipe) !== JSON.stringify(after.recipe)) return "Update frame";
  const delta = after.tubes.length - before.tubes.length;
  if (Math.abs(delta) === 1) {
    const [larger, smaller] = delta > 0 ? [after,before] : [before,after];
    const ids = new Set(smaller.tubes.map(tubeId));
    const edge = larger.tubes.find(t => !ids.has(tubeId(t)));
    if (edge) return (delta > 0 ? "Add " : "Remove ") + nameOf(edge.a) + " → " + nameOf(edge.b);
  }
  if (delta > 1) {
    const ids = new Set(before.tubes.map(tubeId));
    const added = after.tubes.filter(t => !ids.has(tubeId(t)));
    const level = (n:number) => Math.floor((n-1)/4);
    if (added.every(t => level(t.a) === level(t.b))) return "Add level rings";
    if (added.every(t => level(t.a) !== level(t.b))) return "Add diagonal braces";
    return "Add " + delta + " tubes";
  }
  const changed = [1,2,3,4].filter(leg => {
    const mat = (d:Draft) => d.mats.find(m => m.leg === leg);
    return JSON.stringify(mat(before)) !== JSON.stringify(mat(after));
  });
  if (changed.length === 1) {
    const leg = changed[0]!;
    const plate = after.mats.find(m => m.leg === leg);
    if (!plate) return "Remove mat " + nameOf(leg);
    const mm = (v:number) => +(v*1000).toFixed(3);
    return "Mat " + nameOf(leg) + " · " + mm(plate.side) + " × " + mm(plate.thickness) + " mm";
  }
  return changed.length ? "Update " + changed.length + " mats" : "Update draft";
}
