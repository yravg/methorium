import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: { outDir: "dist", sourcemap: true, chunkSizeWarningLimit: 1000 },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
