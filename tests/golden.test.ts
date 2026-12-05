// Golden cases for the Rust engine (engine-rs, ADR 0010). The TypeScript core is the reference:
// this test writes each case's Procedure, voice-over manifest and expected output into
// engine-rs/tests/golden/, and `cargo test` in engine-rs must reproduce the output.
// Run with UPDATE_GOLDEN=1 to rewrite the files; without it the test fails if they are stale.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, evaluate, parseProcedure, parseVoiceOver, procedureMinutesAt, type VoiceOverManifest } from "../src/core";
import { rawSample } from "./helpers";

const DIR = fileURLToPath(new URL("../engine-rs/tests/golden/", import.meta.url));
const sampleVo = JSON.parse(readFileSync(`${DIR}sample.vo.json`, "utf8"));

type Raw = Record<string, any>;
interface Case {
  name: string;
  procedure: Raw;
  vo?: Raw;
}

function variant(name: string, edit: (r: Raw) => void, vo?: Raw): Case {
  const r = rawSample();
  edit(r);
  return { name, procedure: r, ...(vo ? { vo } : {}) };
}

const CASES: Case[] = [
  { name: "sample", procedure: rawSample() },
  { name: "sample-vo", procedure: rawSample(), vo: sampleVo },
  variant("two-block", (r) => (r.steps[9].by = 120)),
  variant("slings-short", (r) => (r.actors.slings.params.slingLength = 5)),
  variant("over-swl", (r) => (r.actors.jacket.params.mass = 3000)),
  variant("miss-target", (r) => (r.site.target.x = -97)),
  variant("below-seabed", (r) => (r.steps[6].toElevation = -60)),
  variant("slew-landed", (r) => r.steps.splice(2, 2)),
  variant("bad-refs", (r) => {
    r.steps[1].load = "slings";
    r.steps.push({ id: "s11", title: "Ghost", action: "slew", actor: "nobody", to: 0, duration: 5 });
    r.steps.push({ id: "s12", title: "Barge slews", action: "slew", actor: "barge", to: 0, duration: 5 });
    r.actors.barge.assumed.push("draft");
  }),
  variant("sail-rigged", (r) =>
    r.steps.splice(2, 0, { id: "s2b", title: "Barge moves", action: "sail", actor: "barge", to: { x: -60, z: -50 }, duration: 5 }),
  ),
  variant("lower-raises", (r) => (r.steps[5].toElevation = 80)),
  variant("release-early", (r) => r.steps.splice(7, 1)),
  variant("pace-and-hold", (r) => {
    r.steps[4].pace = 0.5;
    r.steps[2].hold = 40;
  }),
  variant(
    "vo-stale-missing",
    () => undefined,
    (() => {
      const m = structuredClone(sampleVo);
      m.items[2].text = "Old line";
      m.items.splice(4, 1);
      m.items.push({ id: "s99", text: "x", spoken: "x", duration: 1 });
      m.items[0].duration = 0.1;
      return m;
    })(),
  ),
];

/** Bad input: only whether it parses and the issue paths are compared. */
const INVALID: [string, (r: Raw) => void][] = [
  ["dup-step", (r) => (r.steps[1].id = "s1")],
  ["bad-id", (r) => (r.id = "Sample")],
  ["zero-duration", (r) => (r.steps[0].duration = 0)],
  ["unknown-key", (r) => (r.extra = 1)],
  ["not-fictional", (r) => (r.fictional = false)],
  ["bad-action", (r) => (r.steps[0].action = "fly")],
  ["no-steps", (r) => (r.steps = [])],
  ["levels", (r) => (r.actors.jacket.params.levels = 11)],
];

function expected(c: Case) {
  const parsedP = parseProcedure(c.procedure);
  if (!parsedP.ok) throw new Error(`${c.name}: ${JSON.stringify(parsedP.issues)}`);
  let voiceOver: VoiceOverManifest | undefined;
  if (c.vo) {
    const v = parseVoiceOver(c.vo);
    if (!v.ok) throw new Error(`${c.name}: ${JSON.stringify(v.issues)}`);
    voiceOver = v.manifest;
  }
  const { timeline, findings } = compile(parsedP.procedure, undefined, voiceOver ? { voiceOver } : {});
  const times: number[] = [];
  for (let t = -1; t <= timeline.duration + 1; t += 0.73) times.push(Math.round(t * 1000) / 1000);
  times.push(timeline.duration);
  for (const s of timeline.steps) times.push(s.start, s.motionStart, s.motionEnd, s.end);
  const samples = times.map((t) => ({ ...evaluate(timeline, t), procedureMinutes: procedureMinutesAt(timeline, t) }));
  return { timeline, findings, samples };
}

const write = process.env.UPDATE_GOLDEN === "1";

describe("golden cases for engine-rs", () => {
  for (const c of CASES) {
    it(c.name, () => {
      const out = JSON.stringify({ procedure: c.procedure, vo: c.vo ?? null, expected: expected(c) }) + "\n";
      const file = `${DIR}${c.name}.case.json`;
      if (write) writeFileSync(file, out);
      expect(existsSync(file) && readFileSync(file, "utf8") === out, `${file} is stale; run UPDATE_GOLDEN=1 npm test`).toBe(true);
    });
  }
  it("invalid inputs", () => {
    const rows = INVALID.map(([name, edit]) => {
      const r = rawSample();
      edit(r);
      const p = parseProcedure(r);
      return { name, procedure: r, ok: p.ok, paths: p.ok ? [] : [...new Set(p.issues.map((i) => i.path))].sort() };
    });
    const out = JSON.stringify(rows, null, 1) + "\n";
    const file = `${DIR}invalid.json`;
    if (write) writeFileSync(file, out);
    expect(existsSync(file) && readFileSync(file, "utf8") === out).toBe(true);
  });
});
