// Prepare-parts embeds both kernels. Each request rebuilds from the immutable base recipe.
import init, { calculate } from "./methorium.js";
import { compile } from "./ijo.mjs";
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ready = Promise.all([
  init({ module_or_path: bytes("RUST_BYTES") }),
  compile(bytes("IJO_BYTES")).then(c => c.instantiate({})).then(i => i.invokeMain()),
]);

async function run(args, input = null) {
  const answer = await globalThis.paliIjo.run(args, input);
  if (answer.code !== 0) throw Error(answer.stderr || "Solid operation failed");
  return answer;
}

function mm(p) {
  return [p.x, -p.z, p.y].map(n => 1000 * n);
}

async function build(cad, id) {
  const plate = cad.plates.find(p => p.id === id);
  const tube = cad.members.find(p => p.id === id);
  let body, center;
  if (plate) {
    const side = plate.side * 1000;
    const blank = await run(["box", "--size", [side,side,plate.thickness * 1000].join(",")]);
    center = mm(plate.center);
    const by = [center[0] - side / 2, center[1] - side / 2, 0];
    body = await run(["translate", "--by=" + by.join(","), "--name", id], blank.stdout);
  } else if (tube) {
    const r = tube.diameter * 500;
    const a = mm(tube.a), b = mm(tube.b);
    center = a.map((v,i) => (v + b[i]) / 2);
    body = await run(["pipe", "--path=" + a.join(",") + ";" + b.join(","),
      "--radius", String(r), "--inner", String(r - tube.wall * 1000), "--name", id]);
  } else throw Error("Select a diagonal brace or mudmat.");
  const model = JSON.parse(body.stdout);
  const measured = JSON.parse((await run(["measure","--json"], body.stdout)).stdout);
  const ratio = measured.volume / 1e9 / cad.volumes[id];
  if (model.kind !== "solid" || model.name !== id || !measured.exact ||
      !(Math.abs(ratio - 1) <= 1e-8) ||
      !center.every((n,i) => Math.abs(measured.centroid[i] - n) <= 1e-4))
    throw Error("Pali Ijo and Rust disagree on the solid. No edit applied.");
  return body.stdout;
}

self.onmessage = async ({ data: { revision, variant, id, verify } }) => {
  try {
    await ready;
    const cad = JSON.parse(calculate(JSON.stringify(variant)));
    if (verify && variant.edits.frame) {
      for (const part of [...cad.members,...cad.plates]) if (part.id !== id) await build(cad,part.id);
      if (!id) {
        self.postMessage({ revision, count:cad.members.length + cad.plates.length });
        return;
      }
    } else if (verify) {
      for (const key of Object.keys(variant.edits)) if (key !== id) await build(cad,key);
    }
    const solid = await build(cad,id);
    const mesh = JSON.parse((await run(["tessellate"], solid)).stdout).mesh;
    const step = (await run(["export","--out","part.step"], solid)).files["part.step"];
    if (!step?.length || !mesh?.faces?.length) throw Error("Part generation incomplete");
    self.postMessage({ revision, cad, mesh, step }, [step.buffer]);
  } catch (e) {
    self.postMessage({ revision, error: String(e).slice(0,240) });
  }
};
