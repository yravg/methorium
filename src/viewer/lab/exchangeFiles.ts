import { LoadingManager, type Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { z } from "zod";

export const maxMiB = 24;
export class ExchangeError extends Error {}

export function inspectStep(text: string) {
  const counts: Record<string, number> = Object.create(null);
  const labels: string[] = [];
  let schema = "", record = "", section = "start";
  const malformed = new ExchangeError("Incomplete STEP file. Check the header, schema and data section.");
  // A semicolon inside a quoted label or a block comment is not a record boundary.
  const token = /'(?:[^']|'')*'|\/\*[\s\S]*?\*\/|[^'/;]+|;|\/(?!\*)/y;
  while (token.lastIndex < text.length) {
    const part = token.exec(text)?.[0];
    if (!part) throw malformed;
    if (part !== ";") {
      if (!part.startsWith("/*") && record.length < 8192) record += part.slice(0, 8192 - record.length);
      continue;
    }
    const line = record.trim();
    record = "";
    if (section === "start" && /^ISO-10303-21$/i.test(line)) section = "header";
    else if (section === "header" && /^HEADER$/i.test(line)) section = "schema";
    else if (section === "schema" && /^FILE_SCHEMA\s*\(/i.test(line)) {
      schema = Array.from(line.matchAll(/'([^']+)'/g), m => m[1]).join(", ");
    } else if (section === "schema" && schema && /^ENDSEC$/i.test(line)) section = "body";
    else if ((section === "body" || section === "end") && /^DATA\b/i.test(line)) section = "data";
    else if (section === "data" && /^ENDSEC$/i.test(line)) section = "end";
    else if (section === "end" && /^END-ISO-10303-21$/i.test(line)) return { schema, counts, labels };
    else if (section === "data") {
      const type = /^#\d+\s*=\s*(\w+)\s*\(/.exec(line)?.[1]?.toUpperCase();
      if (!type) continue;
      counts[type] = (counts[type] ?? 0) + 1;
      if (type === "PRODUCT" && labels.length < 100) {
        const fields = /\(\s*'((?:[^']|'')*)'\s*,\s*'((?:[^']|'')*)'/.exec(line);
        const label = fields?.[2]?.trim() || fields?.[1]?.trim();
        if (label) labels.push(label.replaceAll("''", "'"));
      }
    }
  }
  throw malformed;
}

// Cap allocations that can be much larger than the file itself, including repeated views.
const index = z.int().nonnegative();
const layout = z.object({
  asset: z.object({ version: z.literal("2.0") }),
  buffers: z.tuple([z.object({ byteLength: index })]),
  bufferViews: z.array(z.object({ buffer: z.literal(0), byteLength: index, byteOffset: index.optional() })),
  accessors: z.array(z.object({ bufferView: index, count: index.max(6_000_000), sparse: z.never().optional() })),
  nodes: z.array(z.object({ children: z.array(index).optional(), mesh: index.optional() })).max(10000),
  meshes: z.array(z.object({ primitives: z.array(z.unknown()).nonempty() })),
  scene: index.optional(),
  scenes: z.array(z.object({ nodes: z.array(index) })).nonempty(),
});

function checkGlb(data: ArrayBuffer) {
  const bad = new ExchangeError("Invalid or unsupported GLB. Choose a standard GLB 2.0 with embedded geometry.");
  const view = new DataView(data);
  const word = (offset: number) => view.getUint32(offset, true);
  if (data.byteLength < 32 || data.byteLength > maxMiB * 2 ** 20 ||
       word(0) !== 0x46546c67 || word(4) !== 2 || word(8) !== data.byteLength || word(16) !== 0x4e4f534a) throw bad;
  const bin = 20 + word(12);
  if (bin % 4 || bin > 4 * 2 ** 20 || bin + 8 > data.byteLength || word(bin + 4) !== 0x004e4942 ||
      word(bin) % 4 || bin + 8 + word(bin) !== data.byteLength) throw bad;
  const json = new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(data, 20, word(12)));
  const unsupported = new Set(["__proto__", "EXT_meshopt_compression", "EXT_mesh_gpu_instancing", "KHR_draco_mesh_compression"]);
  const input: unknown = JSON.parse(json, (key, value: unknown) => {
    if (key === "uri" || key === "images" || key === "textures") {
      throw new ExchangeError("Only embedded geometry is supported. Remove all URIs, textures and images.");
    }
    if (unsupported.has(key) || (key === "length" && Number(value) > 10000)) throw bad;
    return value;
  });
  const parsed = layout.safeParse(input);
  if (!parsed.success || !parsed.data.scenes[parsed.data.scene ?? 0]) throw bad;
  const { buffers, bufferViews, nodes, meshes, scenes } = parsed.data;
  const size = buffers[0].byteLength;
  if (size > word(bin) || word(bin) - size > 3 || bufferViews.some(v => (v.byteOffset ?? 0) + v.byteLength > size) ||
      bufferViews.reduce((sum, v) => sum + v.byteLength, 0) > 64 * 2 ** 20) throw bad;
  // Reject cycles, repeated parents and excessive draw calls before invoking the loader.
  const seen = new Set<number>();
  let draws = 0, visits = 0;
  function visit(i: number, depth: number) {
    const node = nodes[i];
    if (!node || seen.has(i) || depth > 128 || ++visits > 20000) throw bad;
    seen.add(i);
    if (node.mesh !== undefined) draws += meshes[node.mesh]?.primitives.length ?? Infinity;
    if (draws > 10000) throw bad;
    node.children?.forEach(child => visit(child, depth + 1));
  }
  for (const scene of scenes) {
    seen.clear();
    scene.nodes.forEach(i => visit(i, 0));
  }
  if (!draws) throw bad;
}

export async function loadGlb(data: ArrayBuffer): Promise<Group> {
  try {
    checkGlb(data);
    const manager = new LoadingManager().setURLModifier(() => { throw new ExchangeError("External resources are blocked."); });
    return (await new GLTFLoader(manager).parseAsync(data, "")).scene;
  } catch (error) {
    if (error instanceof ExchangeError) throw error;
    throw new ExchangeError("Cannot decode this GLB. Check that the file is complete and uncompressed.");
  }
}

export async function readExchange(file: File) {
  if (!file.size || file.size > maxMiB * 2 ** 20) throw new ExchangeError(`Choose a non-empty file up to ${maxMiB} MiB.`);
  if (/\.st(?:e)?p$/i.test(file.name)) return inspectStep(await file.text());
  if (/\.glb$/i.test(file.name)) return loadGlb(await file.arrayBuffer());
  throw new ExchangeError("Choose .step, .stp or .glb here. Open Procedure files in the viewer instead.");
}
