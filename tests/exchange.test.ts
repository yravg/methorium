import { Box3 } from "three";
import { describe, expect, it } from "vitest";
import { inspectStep, readExchange, loadGlb, maxMiB } from "../src/viewer/lab/exchangeFiles";

const step = `ISO-10303-21;
HEADER; FILE_SCHEMA (('AP242', 'TEST')); ENDSEC;
DATA;
/* #0=PRODUCT('fake','ignored',$,()); */
#1=PRODUCT('A', 'Pilot''s; #4=ADVANCED_FACE(', $, ());
#2 = product('B', '', $, ());
#3= ADVANCED_FACE ('',(),#7,.T.);
#5=cartesian_point('',(0.,0.,0.));
ENDSEC; END-ISO-10303-21;`;

describe("STEP metadata", () => {
  it("keeps quoted labels intact and ignores comments and references", () => {
    const info = inspectStep(step);
    expect(info.schema).toBe("AP242, TEST");
    expect(info.labels).toEqual(["Pilot's; #4=ADVANCED_FACE(", "B"]);
    expect(info.counts).toMatchObject({ PRODUCT: 2, ADVANCED_FACE: 1, CARTESIAN_POINT: 1 });
  });
  it("rejects missing headers and truncated exchange files", () => {
    expect(() => inspectStep("#1=PRODUCT('a','b',$,());")).toThrow(/STEP/);
    expect(() => inspectStep(step.slice(0, -20))).toThrow(/STEP/);
  });
  it("recognizes .stp without trusting MIME types", async () => {
    await expect(readExchange(new File([step], "piece.STP"))).resolves.toMatchObject({ schema: "AP242, TEST" });
  });
  it("does not read a Procedure or oversized file", async () => {
    await expect(readExchange(new File([step], "job.seq.json"))).rejects.toThrow(/Procedure/);
    await expect(readExchange({ name: "a.glb", size: maxMiB * 2 ** 20 + 1 } as File)).rejects.toThrow(/MiB/);
  });
});

// Fictional triangle with a single BIN chunk, no textures or companion files.
function glb(change = {}) {
  const text = JSON.stringify({
    asset: { version: "2.0" }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0,0,0], max: [1,1,0] }],
    bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }], ...change,
  });
  const bytes = new TextEncoder().encode(text.padEnd(Math.ceil(text.length / 4) * 4));
  const file = new ArrayBuffer(28 + bytes.length + 36);
  new Uint32Array(file, 0, 5).set([0x46546c67, 2, file.byteLength, bytes.length, 0x4e4f534a]);
  new Uint8Array(file, 20).set(bytes);
  new Uint32Array(file, 20 + bytes.length, 2).set([36, 0x004e4942]);
  new Float32Array(file, 28 + bytes.length).set([0,0,0, 1,0,0, 0,1,0]);
  return file;
}

describe("embedded GLB preview", () => {
  it("loads real geometry", async () => {
    const model = await loadGlb(glb());
    expect(new Box3().setFromObject(model).max.toArray()).toEqual([1, 1, 0]);
  });
  it.each([
    { buffers: [{ byteLength: 36, uri: "https://example.invalid/part" }] },
    { images: [{ bufferView: 0, mimeType: "image/png" }] },
    { extras: { uri: "data:text/plain,blocked" } },
    { textures: [{ source: 0 }] },
  ])("blocks URLs and images before loading: %j", async (change) => {
    await expect(loadGlb(glb(change))).rejects.toThrow(/images/);
  });
  it("rejects an invalid active scene before handing it to the viewer", async () => {
    await expect(loadGlb(glb({ scene: 6 }))).rejects.toThrow(/GLB/);
  });
  it("rejects a second JSON chunk in place of the BIN payload", async () => {
    const file = glb();
    new DataView(file).setUint32(file.byteLength - 40, 0x4e4f534a, true);
    await expect(loadGlb(file)).rejects.toThrow(/GLB/);
  });
  it("rejects corrupt headers, cyclic nodes and unbounded accessors", async () => {
    await expect(loadGlb(glb().slice(0, 24))).rejects.toThrow(/GLB/);
    await expect(loadGlb(glb({ nodes: [{ children: [0] }] }))).rejects.toThrow(/GLB/);
    await expect(loadGlb(glb({ accessors: [{ count: 1e10, type: "VEC3", componentType: 5126 }] }))).rejects.toThrow(/GLB/);
  });
});
