// node tests/waveView.browser.mjs [path/to/result.json]
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const frame = { nx: 2, ny: 2, xMin: -1, xMax: 1, yMin: 0, yMax: 1,
  alpha: [0.8, null, 0.2, 0], p: [-1, null, 3, 0] };
const plate = {
  unit: 'N', plate: { xMin: 0, xMax: 1, yMin: 0, yMax: 0.5 },
  history: [0, 0.6, 1].map((t, i) => ({ t, fx: i, fy: i === 1 ? -4 : 0, pMax: 3 })),
  frames: [0, 1].map(t => ({ ...frame, t })), peakTime: 0.6, firstContactTime: null, impulse: { x: 0, y: 0 },
};
const data = process.argv[2] ? JSON.parse(readFileSync(process.argv[2])) : plate;
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(3000);
  await page.route('**/test-wave', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
    <div id="design-lab"><div id="host" style="position:relative;width:100vw;height:100vh"></div></div>` }));
  await page.goto(`${server.resolvedUrls.local[0]}test-wave`);
  await page.evaluate(async run => {
    await import('/src/viewer/viewer.css');
    await import('/src/viewer/lab/workspace.css');
    const { mountWave } = await import('/src/viewer/lab/waveView.ts');
    window.mount = d => mountWave(document.querySelector('#host'), d);
    window.dispose = window.mount(run);
  }, data);
  const range = page.getByRole('slider');
  await page.locator('.wv-peak').click();
  const i = data.history.findIndex(s => s.t === data.peakTime);
  assert.equal(await range.inputValue(), String(i));
  const nearest = data.frames.reduce((a, b) => Math.abs(a.t - data.peakTime) <= Math.abs(b.t - data.peakTime) ? a : b);
  assert.equal(await page.locator('.wv-stamp').textContent(), `Field ${+nearest.t.toPrecision(6)} s`);
  async function capture(name) {
    if (process.env.OUT_DIR) await page.screenshot({ path: `${process.env.OUT_DIR}/${name}.png` });
  }
  for (const [width, height] of [[300,390],[300,900],[390,460],[460,550],[779,390],[780,470],[860,520],[1000,800],[1500,390],[1500,900]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await capture(`${width}-${height}`);
    const overflow = await page.evaluate(() => [...document.querySelectorAll('.wv, .wv *')]
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.className));
    assert.deepEqual(overflow, [], `${width} × ${height}: ${overflow}`);
  }
  await page.locator('.wv-p').click();
  assert.equal(await page.locator('.wv-p').getAttribute('aria-pressed'), 'true');
  await page.locator('.wv-grid').press('ArrowRight');
  assert.match(await page.locator('.wv-probe').textContent(), /x .*y .* m/);
  await capture('probe');
  await page.locator('.wv-grid').press('Escape');
  await range.press('Home'); await range.press('ArrowRight');
  assert.equal(await range.inputValue(), '1');
  await range.press('End');
  await page.locator('.wv-play').click();
  await page.waitForFunction(() => document.querySelector('input').valueAsNumber > 0);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.locator('.wv-plot').click({ position: { x: 1, y: 55 } });
  assert.equal(await range.inputValue(), '0');
  await page.evaluate(run => { window.dispose(); window.dispose = window.mount(run); }, plate);
  assert.equal(await range.inputValue(), '1', 'Open the remounted plate at its recorded peak');
  assert.match(await page.locator('.wv-plot').getAttribute('aria-label'), /Fx\s+1 N,/);
  await range.press('Home');
  assert.match(await page.locator('.wv-plot').getAttribute('aria-label'), /Fx\s+0 N,/);
  await page.locator('.wv-play').click();
  await page.evaluate(() => window.dispose());
  assert.equal(await page.locator('.wv').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Passed 10 layouts, sampled peak, controls, plate and cleanup.');
} finally {
  await browser.close(); await server.close();
}
