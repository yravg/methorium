import { closest, type WaveData } from './waveViewMath';
import { fieldRenderer, fmt, historyRenderer, seconds } from './waveViewDraw';
import './waveView.css';

export type { WaveData } from './waveViewMath';

/** Mount one recorded run. All listeners are scoped to the removable view. */
export function mountWave(host: HTMLElement, data: WaveData): () => void {
  const root = document.createElement('div');
  root.className = 'wv';
  host.append(root);
  const { history, frames, peakTime, firstContactTime } = data;
  if (!history.length || !frames.length) {
    root.textContent = 'Field frames and load history are required to inspect this run.';
    return () => root.remove();
  }
  root.innerHTML = `
    <div class="wv-layout"><div class="wv-field">
      <div class="wv-top">
        <div role="group" aria-label="Field quantity">
          <button type="button" class="wv-alpha" aria-pressed="true">Water fraction</button>
          <button type="button" class="wv-p" aria-pressed="false" aria-label="Gauge pressure">Pressure</button>
        </div>
        <span class="wv-stamp" title="Nearest saved field frame"></span>
      </div>
      <div class="wv-meta"></div>
      <canvas class="wv-grid" tabindex="0" role="img" aria-label="Field probe. Use arrows to inspect cells, Escape to clear."></canvas>
      <div class="wv-scale" title="Same scale across all saved frames">
        <span></span><i></i><span></span><b></b>
      </div>
      <div class="wv-probe" aria-live="polite"></div>
    </div>
    <div class="wv-traces">
      <div class="wv-events">
        <span title="Selected recorded force and pressure sample"></span>
        <button type="button" class="wv-contact" title="Nearest sample to first contact"></button>
        <button type="button" class="wv-peak" aria-label="Jump to sampled resultant force peak" title="Jump to sampled resultant force peak"></button>
      </div>
      <canvas class="wv-plot" role="img" title="Drag to select a recorded sample"></canvas>
    </div>
    <div class="wv-transport">
      <button type="button" class="wv-play" aria-label="Play"></button>
      <span class="wv-time"></span>
      <input type="range" aria-label="History sample" title="Select a recorded sample · Arrow keys to step" min="0" step="1" value="0">
      <span class="wv-end"></span>
      <span class="wv-rate" title="Playback speed relative to physical time"></span>
    </div></div>`;
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const grid = get<HTMLCanvasElement>('.wv-grid'), plot = get<HTMLCanvasElement>('.wv-plot');
  const field = fieldRenderer(grid, data), traces = historyRenderer(plot, data);
  const scrub = get<HTMLInputElement>('input'), play = get<HTMLButtonElement>('.wv-play');
  const peak = get<HTMLButtonElement>('.wv-peak'), contact = get<HTMLButtonElement>('.wv-contact');
  const alpha = get('.wv-alpha'), pressure = get('.wv-p'), probeText = get('.wv-probe');
  const last = history.length - 1, start = history[0]!.t, end = history[last]!.t;
  const speed = Math.min(1, (end - start) / 8);
  let sample = closest(history, peakTime), frame = frames[closest(frames, peakTime)]!;
  let pressureMode = false, pinned = false, raf = 0;
  let probe: { x: number; y: number } | undefined;
  scrub.max = String(last);
  scrub.disabled = play.disabled = !(speed > 0);
  peak.textContent = `Peak ${data.plate ? "Fy" : "|F|"} ${seconds(peakTime)}`;
  peak.title = data.plate ? 'Peak upward load' : 'Peak resultant force';
  peak.setAttribute('aria-label', 'Jump to '+peak.title.toLowerCase());
  contact.title=data.plate?'Mean underside water fraction ≥ 0.005':'Maximum wall water fraction ≥ 0.5';
  contact.disabled = firstContactTime === null;
  contact.textContent = firstContactTime === null ? 'No contact' : `Wet ${seconds(firstContactTime)}`;
  get('.wv-end').textContent = seconds(end);
  get('.wv-rate').textContent = `${fmt(speed, 3)}×`;

  function drawField() {
    const cell = field.render(frame, pressureMode, probe);
    const readout = cell
      ? `x ${fmt(cell.x)} · y ${fmt(cell.y)} m  |  ` + (cell.p == null || cell.alpha == null
        ? 'Solid' : `α ${fmt(cell.alpha)} · ${fmt(cell.p)} Pa`)
      : 'Probe: hover or use arrows · Click to pin';
    if (probeText.textContent !== readout) probeText.textContent = readout;
    probeText.classList.toggle('wv-pinned', pinned);
    probeText.title = pinned ? 'Click again or press Escape to release' : 'Cell centre · water fraction · gauge pressure';
  }
  function draw() {
    const t = history[sample]!.t;
    const k = closest(frames, t);
    frame = frames[k]!;
    const geometry = data.plate ? 'Plate ' + fmt(data.plate.xMax-data.plate.xMin)+' m' : data.tube ? 'Tube Ø ' + fmt(data.tube.diameter) + ' m' : 'Grid';
    get('.wv-meta').textContent = geometry + '   ·   ' + frame.nx + ' × ' + frame.ny + ' raster   ·   Frame ' + (k + 1) + ' / ' + frames.length;
    get('.wv-stamp').textContent = `Field ${seconds(frame.t)}`;
    get('.wv-events span').textContent = `Sample ${seconds(t)}`;
    get('.wv-time').textContent = seconds(t);
    scrub.value = String(sample);
    scrub.setAttribute('aria-valuetext', `${seconds(t)}, field at ${seconds(frame.t)}`);
    traces.render(sample);
    drawField();
  }
  function mode(p: boolean) {
    pressureMode = p;
    pressure.setAttribute('aria-pressed', String(p)); alpha.setAttribute('aria-pressed', String(!p));
    const { labels, gradient } = field.legend(p);
    const scale = get('.wv-scale');
    scale.children[0]!.textContent = labels[0]!;
    get('.wv-scale i').style.background = gradient;
    get('.wv-scale i').textContent = labels[1]!;
    scale.children[2]!.textContent = labels[2]!;
    scale.children[3]!.textContent = p ? 'Gauge' : 'α';
    drawField();
  }
  alpha.onclick = () => mode(false);
  pressure.onclick = () => mode(true);

  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    play.setAttribute('aria-label', 'Play'); play.title = 'Play (Space)';
    probeText.setAttribute('aria-live', 'polite');
  }
  function seek(i: number) { stop(); sample = Math.min(last, Math.max(0, i)); draw(); }
  function toggle() {
    if (raf) return stop();
    if (play.disabled) return;
    if (sample === last) seek(0);
    const origin = history[sample]!.t, clock = performance.now();
    play.setAttribute('aria-label', 'Pause'); play.title = 'Pause (Space)';
    probeText.setAttribute('aria-live', 'off');
    function step(now: number) {
      const t = origin + speed * Math.max(0, now - clock) / 1000;
      const next = closest(history, t);
      if (next !== sample) { sample = next; draw(); }
      if (t >= end) stop();
      else raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
  }
  play.onclick = toggle;
  peak.onclick = () => seek(closest(history, peakTime));
  contact.onclick = () => { if (firstContactTime !== null) seek(closest(history, firstContactTime)); };
  scrub.oninput = () => seek(scrub.valueAsNumber);
  plot.onpointerdown = e => {
    plot.setPointerCapture(e.pointerId);
    seek(closest(history, traces.timeAt(e)));
  };
  plot.onpointermove = e => {
    if (plot.hasPointerCapture(e.pointerId)) seek(closest(history, traces.timeAt(e)));
  };
  grid.onpointermove = e => { if (!pinned) { probe = field.position(frame, e); drawField(); } };
  grid.onpointerleave = () => { if (!pinned) { probe = undefined; drawField(); } };
  grid.onpointerdown = e => {
    grid.focus({ preventScroll: true });
    probe = field.position(frame, e);
    pinned = !!probe && (e.pointerType === 'touch' || !pinned);
    drawField();
  };
  root.onkeydown = e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) {
      e.stopPropagation();
      return; // Preserve the browser's native button activation.
    }
    if (e.key === 'Escape') { pinned = false; probe = undefined; drawField(); }
    else if (e.target === grid && e.key.startsWith('Arrow')) {
      const { xMin, xMax, yMin, yMax, nx, ny } = frame;
      const dx = (xMax - xMin) / nx, dy = (yMax - yMin) / ny;
      const x = probe?.x ?? (xMin + xMax) / 2, y = probe?.y ?? (yMin + yMax) / 2;
      const di = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
      const dj = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown');
      probe = { x: Math.max(xMin + dx / 2, Math.min(xMax - dx / 2, x + di * dx)),
        y: Math.max(yMin + dy / 2, Math.min(yMax - dy / 2, y + dj * dy)) };
      pinned = true; drawField();
    } else if (e.key === ' ') toggle();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') seek(sample + (e.key === 'ArrowRight' ? 1 : -1));
    else if (e.key === 'Home' || e.key === 'End') seek(e.key === 'Home' ? 0 : last);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  const observer = new ResizeObserver(draw);
  observer.observe(grid); observer.observe(plot);
  mode(false); stop(); draw();
  return () => { stop(); observer.disconnect(); root.remove(); };
}
