import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const coreDir = join(import.meta.dirname, "..", "src", "core");
const files = readdirSync(coreDir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));

describe("core boundaries", () => {
  it.each(files)("%s imports neither three.js nor DOM code", (f) => {
    const src = readFileSync(join(coreDir, f), "utf8");
    expect(src).not.toMatch(/from\s+["']three/);
    expect(src).not.toMatch(/\b(document|window)\./);
  });

  it.each(files)("%s has no clock or randomness", (f) => {
    const src = readFileSync(join(coreDir, f), "utf8");
    expect(src).not.toMatch(/Date\.now|new Date|Math\.random|performance\.now/);
  });
});
