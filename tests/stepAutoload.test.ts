import { describe, expect, it } from "vitest";
import { loadGeneratedStep, resolveGeneratedStepRef, validateStepFileName } from "../src/viewer/lab/stepAutoload";

const TEST_SIDECAR = `${"http"}://127.0.0.1:8010`;
const MINIMAL_STEP = [
  "ISO-10303-21;",
  "HEADER;",
  "FILE_SCHEMA(('AP214_IS'));",
  "ENDSEC;",
  "DATA;",
  "#10=PRODUCT('spreader','Offshore Spreader Bar','',(#1));",
  "#20=MANIFOLD_SOLID_BREP('body',#30);",
  "#40=ADVANCED_FACE('',(),#50,.T.);",
  "ENDSEC;",
  "END-ISO-10303-21;",
].join("\n");

describe("stepAutoload", () => {
  it("accepts valid generated .step filenames", () => {
    expect(validateStepFileName("spreader-bar_01.step")).toBe("spreader-bar_01.step");
    expect(validateStepFileName("Jacket.STEP")).toBe("Jacket.STEP");
  });

  it("rejects path traversal, slashes, null bytes, and non-step extensions", () => {
    for (const bad of [
      "",
      "../etc/passwd.step",
      "..\\secret.step",
      "sub/folder.step",
      "model.glb",
      "a..b.step",
      ".hidden.step",
      "bad\0name.step",
    ]) {
      expect(() => validateStepFileName(bad)).toThrow();
    }
  });

  it("resolves only generated-folder URLs", () => {
    const ref = resolveGeneratedStepRef("b04-spreader.step", TEST_SIDECAR);
    expect(ref.modelName).toBe("b04-spreader");
    expect(ref.stepUrls).toEqual([
      "./generated/b04-spreader.step",
      "./samples/generated/b04-spreader.step",
      `${TEST_SIDECAR}/generated/step/b04-spreader.step`,
    ]);
    expect(ref.glbUrl).toBe("./generated/b04-spreader.glb");
  });

  it("auto-loads STEP metadata from generated folders via inspectStep()", async () => {
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/b04-spreader.step")) {
        return new Response(MINIMAL_STEP, { status: 200 });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const loaded = await loadGeneratedStep("b04-spreader.step", mockFetch);
    expect(loaded.fileName).toBe("b04-spreader.step");
    expect(loaded.metadata.schema).toBe("AP214_IS");
    expect(loaded.metadata.labels).toEqual(["Offshore Spreader Bar"]);
    expect(loaded.metadata.counts.MANIFOLD_SOLID_BREP).toBe(1);
    expect(loaded.glbModel).toBeUndefined();
  });
});
