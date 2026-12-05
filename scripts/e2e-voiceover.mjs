// E2E for the voice-over link (ADR 0009): viewer in real Chrome, exact click flow.
// Needs `npm run build` and clips in dist/vo/sample-jacket-lift/ (copy public/vo/ after
// `npm run voiceover -- render samples/jacket-lift.seq.json`, or any stand-in in the same
// manifest shape). Chrome: set CHROME_PATH. Prints a JSON report; see docs/handoff/voiceover.md.
import { fileURLToPath } from "node:url";
import { preview } from "vite";
import { chromium } from "playwright-core";

const W = fileURLToPath(new URL("..", import.meta.url));
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
import { mkdirSync } from "node:fs";
mkdirSync(`${W}/screenshots`, { recursive: true });
const server = await preview({ root: W, preview: { port: 4181, strictPort: true }, logLevel: "error" });
const browser = await chromium.launch({ executablePath: CHROME, args: ["--mute-audio"] });
const out = {};

async function open(withVo) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && errors.push(`http ${r.status()} ${new URL(r.url()).pathname}`));
  if (withVo) {
    // files served by vite preview from dist/vo (byte ranges supported)
  } else {
    await page.route("**/vo/**", (r) => r.fulfill({ status: 404, body: "" }));
  }
  await page.addInitScript(() => {
    const log = (window.__vo = []);
    const P = HTMLMediaElement.prototype;
    const d = Object.getOwnPropertyDescriptor(P, "currentTime");
    Object.defineProperty(P, "currentTime", {
      get() { return d.get.call(this); },
      set(v) { log.push({ ev: "seek", src: this.src.split("/").pop(), v, paused: this.paused, at: performance.now() }); d.set.call(this, v); },
    });
    const play = P.play;
    P.play = function () {
      if (!this.__hooked) {
        this.__hooked = true;
        for (const ev of ["ended", "playing", "pause"]) this.addEventListener(ev, () => log.push({ ev, src: this.src.split("/").pop(), t: this.currentTime, at: performance.now() }));
      }
      window.__el = this;
      log.push({ ev: "play", src: this.src.split("/").pop(), muted: this.muted, at: performance.now() });
      return play.call(this);
    };
  });
  await page.goto("http://localhost:4181/?play=0");
  await page.waitForFunction(() => window.methorium?.ready);
  return { ctx, page, errors };
}

// Baseline: no voice-over
{
  const { ctx, page, errors } = await open(false);
  out.baseline = {
    duration: await page.evaluate(() => window.methorium.duration),
    note: await page.textContent("#voiceover"),
    errors: errors.filter((e) => !e.includes("404")),
  };
  await ctx.close();
}

// With voice-over: play, jump to step 3, let s3 finish and s4 start
{
  const { ctx, page, errors } = await open(true);
  out.vo = {
    duration: await page.evaluate(() => window.methorium.duration),
    note: await page.textContent("#voiceover"),
    gate: await page.textContent("#pacing-gate"),
    findings: await page.$$eval("#findings li", (l) => l.map((x) => x.textContent)),
  };
  await page.click("#play");
  await page.click("#steps li:nth-child(3)");
  const t0 = await page.evaluate(() => performance.now());
  // wait for s3 to end on its own (clip length is whatever the voice rendered), then for s4 to start
  await page.waitForFunction(() => window.__vo.some((e) => e.ev === "ended" && e.src === "s3.mp3"), null, { timeout: 20000 }).catch(() => undefined);
  await page.waitForFunction(() => window.__vo.some((e) => e.ev === "playing" && e.src === "s4.mp3"), null, { timeout: 5000 }).catch(() => undefined);
  const log = await page.evaluate(() => window.__vo);
  const after = log.filter((e) => e.at >= t0 - 50).map(({ at, ...e }) => ({ ...e, ms: Math.round(at - t0) }));
  out.vo.events = after;
  out.vo.seeksWhilePlaying = after.filter((e) => e.ev === "seek" && !e.paused).length;
  out.vo.s3Ended = after.some((e) => e.ev === "ended" && e.src === "s3.mp3");
  out.vo.s4Played = after.some((e) => e.ev === "playing" && e.src === "s4.mp3");
  out.vo.geometry = await page.evaluate(() => {
    const r = document.querySelector("#voiceover").getBoundingClientRect();
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: innerWidth, voiceover: { x: r.x, y: r.y, w: r.width, h: r.height } };
  });
  // pause stops audio
  await page.click("#play");
  await page.waitForTimeout(300);
  out.vo.pausedAfterStop = await page.evaluate(() => [...document.querySelectorAll("audio")].length === 0);
  await page.screenshot({ path: `${W}/screenshots/e2e-voiceover.png` });
  out.vo.errors = errors;
  await ctx.close();
}

// First Play pressed inside a clip window: the unlock must not stop that clip
{
  const { ctx, page, errors } = await open(true);
  await page.click("#steps li:nth-child(3)");
  await page.focus("#scrub");
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
  const t0 = await page.evaluate(() => performance.now());
  await page.click("#play");
  await page.waitForTimeout(1500);
  const log = await page.evaluate(() => window.__vo);
  const ev = log.filter((e) => e.at >= t0 - 5).map(({ at, ...e }) => ({ ...e, ms: Math.round(at - t0) }));
  out.firstPlayMidClip = {
    events: ev,
    s3CurrentTimeAt1500ms: await page.evaluate(() => window.__el.currentTime),
    s3PlayingAt1500ms: await page.evaluate(() => window.__vo.filter((e) => e.src === "s3.mp3").at(-1)?.ev),
    errors,
  };
  await ctx.close();
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log(JSON.stringify(out, null, 1));
