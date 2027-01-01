import { describe, expect, it } from "vitest";
import {
  buildScriptFromParams,
  DEFAULT_STUDIO_PARAMS,
  highlightPython,
  lineNumbersFor,
  PYTHON_TEMPLATES,
} from "../src/viewer/studioEditor";

describe("studioEditor (offline Python build123d editor)", () => {
  it("provides built-in fictional offshore CAD templates", () => {
    expect(PYTHON_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    for (const tpl of PYTHON_TEMPLATES) {
      expect(tpl.code).toContain("from build123d import *");
      expect(tpl.code).toContain("export_step(");
      expect(tpl.code).toContain("export_gltf(");
    }
  });

  it("syncs slider parameters deterministically into Python code", () => {
    const script = buildScriptFromParams({ ...DEFAULT_STUDIO_PARAMS, height: 42.5, baseWidth: 20 });
    expect(script).toContain("HEIGHT = 42.5");
    expect(script).toContain("BASE_W = 20.0");
    expect(script).toContain("export_step(part.part, OUT_STEP)");
  });

  it("highlights Python keywords, build123d symbols, strings, numbers, and escapes HTML", () => {
    const html = highlightPython('from build123d import *\n# <tag>\nBox(12.5, "ok")');
    expect(html).toContain('<span class="py-kw">from</span>');
    expect(html).toContain('<span class="py-api">Box</span>');
    expect(html).toContain('<span class="py-num">12.5</span>');
    expect(html).toContain('<span class="py-str">"ok"</span>');
    expect(html).toContain("&lt;tag&gt;");
    expect(html).not.toContain("<tag>");
  });

  it("computes 1-indexed line numbers matching newline count", () => {
    expect(lineNumbersFor("a\nb\nc")).toBe("1\n2\n3");
    expect(lineNumbersFor("")).toBe("1");
  });
});
