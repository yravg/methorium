#!/usr/bin/env node
// Voice-over link to yravgVoiceOver (ADR 0009).
//
//   node scripts/voiceover.mjs segments <file.seq.json> [out.json]
//       Writes the {id, text} list that `yravg-vo render` reads. Clip id = Step id.
//   node scripts/voiceover.mjs render <file.seq.json> [-p profile] [-l lexicon ...] [-m models-dir]
//       Writes the segments, then runs `yravg-vo render` into public/vo/<procedure id>/,
//       where the viewer looks for manifest.json and the MP3 clips.
//
// yravg-vo is found on PATH, or set YRAVG_VO to its full path. Its Kokoro model folder is
// -m, else YRAVG_VO_MODELS, else ../yravgVoiceOver/models (the sibling checkout).
// Defaults follow ADR 0009: profile `training`, lexicons engineering + offshore-installation.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_PROFILE = "training";
export const DEFAULT_LEXICONS = ["engineering", "offshore-installation"];

/** Same rule as voiceOverSegments in src/core/voiceover.ts; tests/voiceover.test.ts keeps them equal. */
export function segmentsFromJson(raw) {
  if (!raw || !Array.isArray(raw.steps)) throw new Error("not a procedure: no steps array");
  return raw.steps.map((s) => ({ id: String(s.id), text: s.narration ?? s.title }));
}

function main(argv) {
  const [cmd, file, ...rest] = argv;
  if (!["segments", "render"].includes(cmd) || !file) {
    console.error("usage: voiceover.mjs segments <file.seq.json> [out.json] | render <file.seq.json> [-p profile] [-l lexicon ...]");
    return 2;
  }
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const segments = segmentsFromJson(raw);
  if (cmd === "segments") {
    const text = JSON.stringify(segments, null, 1) + "\n";
    if (rest[0]) writeFileSync(rest[0], text);
    else process.stdout.write(text);
    return 0;
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  let profile = DEFAULT_PROFILE;
  let models = process.env.YRAVG_VO_MODELS || resolve(root, "..", "yravgVoiceOver", "models");
  const lexicons = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "-p") profile = rest[++i];
    else if (rest[i] === "-l") lexicons.push(rest[++i]);
    else if (rest[i] === "-m") models = resolve(rest[++i]);
  }
  const out = join(root, "public", "vo", raw.id);
  mkdirSync(out, { recursive: true });
  const segFile = join(out, "segments.json");
  writeFileSync(segFile, JSON.stringify(segments, null, 1) + "\n");
  const bin = process.env.YRAVG_VO || "yravg-vo";
  const args = ["render", segFile, "-p", profile, ...(lexicons.length ? lexicons : DEFAULT_LEXICONS).flatMap((l) => ["-l", l]), "-m", models, "-o", out];
  console.log(`${bin} ${args.join(" ")}`);
  const r = spawnSync(bin, args, { stdio: "inherit" });
  if (r.error) {
    console.error(`could not run ${bin}: ${r.error.message}. Install github.com/yravg/yravgVoiceOver (pip install -e .) or set YRAVG_VO.`);
    return 1;
  }
  return r.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
