import { describe, expect, it } from "vitest";
import { command, isShape, readDxf, writeDxf, type Entry } from "../src/viewer/lab/draft-model";

const line = command("l 0,0 3,4", []);
const circle = command("CIRCLE -4 2 2", []);

describe("draft commands in X, Z metres", () => {
  it("uses the last sketch even across measurements", () => {
    const measure = command("dist 0,0 3,4", []);
    expect(measure).toMatchObject({ kind: "measure", length: 5 });
    expect(command("O 5", [line, measure])).toEqual(command("LINE -4,3 -1,7", []));
    expect(command("offset -1", [circle])).toEqual(command("c -4,2 1", []));
  });
  it("extrudes open lines into sheets and circles into cylinders", () => {
    expect(command("EXT 2", [line])).toMatchObject({ kind: "extrude", area: 10 });
    expect(command("extrude 3", [circle])).toMatchObject({ volume: Math.PI * 12 });
  });
  it.each(["", "L 1,1", "line 1 2 1 2", "C 0 0 -1", "C NaN 0 1", "L 1e20 1 2 3", "C 1,,3 2", "E 0", "O -2", "<svg>"])("rejects %s", (text) => {
    expect(() => command(text, [circle])).toThrow();
  });
  it("requires a profile for derived geometry", () => {
    expect(() => command("EXTRUDE 1", [])).toThrow(/sketch/i);
  });
});

describe("ASCII DXF underlay", () => {
  it("exports only the sketch in metres, Y north, with real thickness", () => {
    const stack: Entry[] = [line, circle, command("M 0 0 1 1", []), command("E 3", [circle]), { kind: "underlay", shapes: [line].filter(isShape) }];
    const data = writeDxf(stack);
    expect(data).toContain("\r\n21\r\n-4\r\n");
    expect(data).toContain("\r\n39\r\n3\r\n");
    expect(readDxf(data)).toEqual([line, circle]);
  });
  it("updates thickness without duplicating the sketch and restores it on undo", () => {
    const history = [line, command("E 2", [line]), command("EXTRUDE 4", [line])];
    expect(readDxf(writeDxf(history))).toEqual([line]);
    expect(writeDxf(history)).toContain("\r\n39\r\n4\r\n");
    history.pop();
    expect(writeDxf(history)).toContain("\r\n39\r\n2\r\n");
  });
  it("bounds each numeric field before parsing", () => {
    const text = writeDxf([circle]).replace("40\r\n2", "40\r\n" + "0".repeat(256) + "2");
    expect(() => readDxf(text)).toThrow();
  });
  it("does not ingest BLOCKS or unsupported records and converts millimetres", () => {
    const text = "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n0\nCIRCLE\n10\n3\n20\n2\n40\n1\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nTEXT\n1\n<svg>\n0\nCIRCLE\n10\n-4000\n20\n-2000\n40\n2000\n0\nENDSEC\n0\nEOF\n";
    expect(readDxf(text)).toEqual([circle]);
  });
  it("rejects malformed, non-ASCII, unbounded and unsupported-only files", () => {
    const good = writeDxf([circle]);
    for (const bad of ["", "\0", "é", good.replace("CIRCLE", "ARC"), good.replace("40\r\n2", "40\r\nNaN"), " ".repeat(1_100_000), writeDxf(Array(2001).fill(circle))]) {
      expect(() => readDxf(bad)).toThrow();
    }
  });
});
