import { designAgent } from "./services/designAgent.ts";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  plugins: [{
    name: "local-design-agent",
    configureServer(server) { server.middlewares.use("/api/design-agent", designAgent); },
    configurePreviewServer(server) { server.middlewares.use("/api/design-agent", designAgent); },
  }],
  build: { outDir: "dist", sourcemap: true, chunkSizeWarningLimit: 1000 },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
