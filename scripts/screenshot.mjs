// Headless capture of the built viewer at fixed times. Usage: npm run build && npm run screenshot
// Needs a local Chrome or Chromium; set CHROME_PATH if it is not at /usr/bin/google-chrome.
import { mkdirSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright-core";

const times = (process.env.TIMES ?? "4,22,34,50,59.5,73.5").split(",").map(Number);
const styles = (process.env.STYLES ?? "engineering-isometric").split(",");
const outDir = process.env.OUT_DIR ?? "screenshots";
mkdirSync(outDir, { recursive: true });

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: "error" });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--disable-gpu", "--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on("pageerror", (e) => console.error("pageerror:", e.message));
  for (const style of styles) {
    await page.goto(`http://localhost:4179/?style=${style}&t=0&play=0`);
    await page.waitForFunction(() => window.methorium?.ready === true);
    for (const t of times) {
      await page.evaluate((time) => window.methorium.renderAt(time), t);
      const file = `${outDir}/methorium-${style}-t${String(t).padStart(2, "0")}.png`;
      await page.screenshot({ path: file });
      console.log(file);
    }
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
