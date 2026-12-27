// Render a Procedure to an MP4 with Blender (ADR 0010).
//
//   node scripts/render-blender.mjs <file.seq.json> [--engine eevee|cycles|cycles-cpu] [--cad cad.json --sim sim.json] [--res 1920x1080]
//        [--samples N] [--stills 0,30,60] [--out renders/<id>]
//
// Steps, each a plain command any agent can run by hand:
//   1. cargo build --release --manifest-path engine-rs/Cargo.toml
//   2. engine-rs/target/release/methorium bake <file> [--vo public/vo/<id>/manifest.json] -o <out>/bundle.json
//   3. blender -b --factory-startup -P blender/methorium_render.py -- <out>/bundle.json <out> [options]
//   4. ffmpeg: <out>/frames/f_*.png + narration clips (placed at their clipStart) -> <out>/<id>.mp4
// Blender is found at $BLENDER, else /Applications/Blender.app/Contents/MacOS/Blender, else `blender` on PATH.
// The bake fails (exit 1) when the Procedure has error Findings; the render does not start then.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [file, ...rest] = process.argv.slice(2);
if (!file) {
  console.error("usage: node scripts/render-blender.mjs <file.seq.json> [--engine eevee|cycles|cycles-cpu] [--cad cad.json --sim sim.json] [--res WxH] [--samples N] [--stills t,t] [--out dir]");
  process.exit(2);
}
const opts = {};
for (let i = 0; i < rest.length; i += 2) opts[rest[i].replace(/^--/, "")] = rest[i + 1];

function run(cmd, args, label) {
  console.log(`$ ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"] });
  if (r.error || r.status !== 0) {
    console.error(`${label} failed${r.error ? `: ${r.error.message}` : ` (exit ${r.status})`}`);
    process.exit(r.status || 1);
  }
}

const id = JSON.parse(readFileSync(file, "utf8")).id;
const out = resolve(opts.out ?? join(root, "renders", id));
mkdirSync(out, { recursive: true });

run("cargo", ["build", "--release", "-q", "--manifest-path", join(root, "engine-rs", "Cargo.toml")], "cargo build");
const vo = join(root, "public", "vo", id, "manifest.json");
const bundle = join(out, "bundle.json");
run(join(root, "engine-rs", "target", "release", "methorium"), ["bake", file,
  ...["cad","sim"].flatMap(k => opts[k] ? ["--"+k,opts[k]] : []),
  ...(existsSync(vo) ? ["--vo", vo] : []), "-o", bundle], "bake");

const blender =
  process.env.BLENDER ?? (existsSync("/Applications/Blender.app/Contents/MacOS/Blender") ? "/Applications/Blender.app/Contents/MacOS/Blender" : "blender");
const pass = ["engine", "res", "samples", "stills"].flatMap((k) => (opts[k] ? [`--${k}`, opts[k]] : []));
if (!opts.stills) rmSync(join(out, "frames"), { recursive: true, force: true });
const t0 = Date.now();
run(blender, ["-b", "--factory-startup", "-P", join(root, "blender", "methorium_render.py"), "--", bundle, out, ...pass], "blender");
console.log(`blender: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (opts.stills) process.exit(0);

// Encode, with each narration clip placed at its clipStart on the screen clock.
const b = JSON.parse(readFileSync(bundle, "utf8"));
const clips = b.narration.filter((n) => b.clipDir && existsSync(join(b.clipDir, n.clip)));
const inputs = ["-framerate", String(b.fps), "-i", join(out, "frames", "f_%04d.png")];
for (const n of clips) inputs.push("-i", join(b.clipDir, n.clip));
const filters = clips.map((n, i) => `[${i + 1}:a]adelay=${Math.round(n.clipStart * 1000)}:all=1[a${i}]`);
const audio = clips.length
  ? [
      "-filter_complex",
      `${filters.join(";")};${clips.map((_, i) => `[a${i}]`).join("")}amix=inputs=${clips.length}:normalize=0:duration=longest,apad,atrim=0:${b.duration.toFixed(3)}[aout]`,
      "-map", "0:v", "-map", "[aout]", "-c:a", "aac", "-b:a", "128k",
    ]
  : [];
const mp4 = join(out, `${id}.mp4`);
run("ffmpeg", ["-loglevel", "error", "-y", ...inputs, ...audio, "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", b.duration.toFixed(3), mp4], "ffmpeg");
console.log(`${mp4}: ${b.frameCount} frames, ${b.duration.toFixed(2)} s, ${clips.length} narration clips`);
