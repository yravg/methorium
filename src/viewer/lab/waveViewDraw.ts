import { cellAt, closest, pressureScale, type WaveData, type WaveFrame } from './waveViewMath';

export const fmt = (n: number, digits = 4) => Number(n.toPrecision(digits)).toString();
export const seconds = (t: number) => `${fmt(t, 6)} s`;
const muted = '#536570', grid = '#d6e2e7', ink = '#162730';
const water = ['#edf7fc', '#a1e9e8', '#22c2bd', '#007fba', '#133f87'];
const negative = ['#28397e', '#2985c7', '#a0ddeb', '#fff9e9'];
const positive = ['#fff9e9', '#ffcb63', '#f06439', '#a11041'];
const solid = '#354a59';

function surface(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = Math.min(3, window.devicePixelRatio);
  const ctx = canvas.getContext('2d')!;
  if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
  if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `${w < 440 || h < 160 ? 10 : 11}px system-ui`;
  ctx.textBaseline = 'middle';
  return { ctx, w, h };
}

function line(c: CanvasRenderingContext2D, x: number, y: number, u: number, v: number, color: string) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.strokeStyle = color; c.stroke();
}

// A two-sided pressure scale maps zero to neutral, with one ramp per sign.
function ramp(colors: string[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 1;
  const c = canvas.getContext('2d')!;
  const gradient = c.createLinearGradient(0, 0, 256, 0);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  c.fillStyle = gradient; c.fillRect(0, 0, 256, 1);
  return new Uint32Array(c.getImageData(0, 0, 256, 1).data.buffer);
}

export function fieldRenderer(canvas: HTMLCanvasElement, data: WaveData) {
  const image = document.createElement('canvas');
  const [lo, hi] = pressureScale(data.frames);
  const cool = ramp(negative), warm = ramp(positive), blue = ramp(water), mask = ramp([solid, solid])[0]!;
  let last: WaveFrame | undefined, lastMode = false;
  let left = 0, bottom = 0, scale = 1;
  function legend(pressure: boolean) {
    const colors = !pressure ? water : lo < 0 && hi > 0 ? negative.concat(positive.slice(1))
      : lo < 0 ? negative : hi > 0 ? positive : [positive[0], positive[0]];
    return {
      gradient: `linear-gradient(to right, ${colors.join(',')})`,
      labels: pressure ? [fmt(lo), lo < 0 && hi > 0 ? '0' : '', `${fmt(hi)} Pa`] : ['0 air', '0.5', '1 water'],
    };
  }
  function render(f: WaveFrame, pressure: boolean, probe?: { x: number; y: number }) {
    const { ctx: c, w, h } = surface(canvas);
    if (w < 80 || h < 42) return;
    if (f !== last || pressure !== lastMode) {
      last = f; lastMode = pressure;
      image.width = f.nx; image.height = f.ny;
      const g = image.getContext('2d')!, pixels = g.createImageData(f.nx, f.ny);
      const values = pressure ? f.p : f.alpha;
      const rgba = new Uint32Array(pixels.data.buffer);
      for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
        const v = values[i + j * f.nx];
        const idx = i + (f.ny - 1 - j) * f.nx;
        rgba[idx] = v == null ? mask : !pressure ? blue[Math.round(255 * Math.max(0, Math.min(1, v)))]!
          : v < 0 ? cool[Math.round(255 * (1 - v / lo))]! : warm[hi ? Math.round(255 * v / hi) : 0]!;
      }
      g.putImageData(pixels, 0, 0);
    }
    const dx = f.xMax - f.xMin, dy = f.yMax - f.yMin;
    scale = Math.min((w - 64) / dx, (h - 29) / dy);
    const width = dx * scale, height = dy * scale;
    left = 42 + (w - 64 - width) / 2; bottom = (h + height - 13) / 2;
    const top = bottom - height;
    const x = (u: number) => left + (u - f.xMin) * scale;
    const y = (v: number) => bottom - (v - f.yMin) * scale;
    c.imageSmoothingEnabled = false;
    c.drawImage(image, left, top, width, height);
    c.strokeStyle = '#9db8c7'; c.strokeRect(left, top, width, height);
    c.save(); c.beginPath(); c.rect(left, top, width, height); c.clip();
    const { tube, plate } = data;
    if (tube || plate) {
      c.beginPath();
      if (plate) c.rect(x(plate.xMin), y(plate.yMax), (plate.xMax - plate.xMin) * scale, (plate.yMax - plate.yMin) * scale);
      else if (tube) c.arc(x(tube.x), y(tube.y), tube.diameter / 2 * scale, 0, Math.PI * 2);
      c.fillStyle = solid; c.fill(); c.strokeStyle = solid;
      // Keep the nominal outline exact and bound the seam over the stair-stepped cell mask.
      c.lineWidth = plate ? 1 : Math.min(5, Math.max(1, Math.hypot(dx / f.nx, dy / f.ny) * scale));
      c.stroke();
      if (plate) {
        // The true thickness is about one pixel on a phone. Mark the two edges outside the metal.
        const py=y(plate.yMax);
        c.lineWidth=1.25;
        for(const edge of [x(plate.xMin),x(plate.xMax)]){
          line(c,edge,py-9,edge,py-2,ink);
          line(c,edge-2.5,py-9,edge+2.5,py-9,ink);
        }
      } else { c.strokeStyle = '#ebf6fa'; c.lineWidth = 1.25; c.stroke(); }
    }
    const cell = probe && cellAt(f, probe.x, probe.y);
    if (cell) {
      const cx = x(cell.x), cy = y(cell.y);
      for (const color of [ink, '#fff']) {
        c.lineWidth = color === ink ? 3 : 1;
        line(c, cx - 10, cy, cx + 10, cy, color); line(c, cx, cy - 10, cx, cy + 10, color);
        c.beginPath(); c.arc(cx, cy, 5, 0, Math.PI * 2); c.stroke();
      }
    }
    c.restore(); c.fillStyle = muted;
    const nx = width >= 485 ? 8 : width >= 248 ? 4 : 2;
    const ny = height >= 210 ? 6 : height >= 135 ? 4 : height >= 65 ? 2 : 1;
    c.textAlign = 'center';
    for (let i = 0; i <= nx; i++) {
      const tx = left + i * width / nx;
      line(c, tx, bottom, tx, bottom + 4, muted);
      c.fillText(fmt(f.xMin + i * dx / nx), tx, bottom + 12, 42);
    }
    c.textAlign = 'right';
    for (let j = 0; j <= ny; j++) {
      const ty = bottom - j * height / ny;
      line(c, left - 4, ty, left, ty, muted);
      c.fillText(fmt(f.yMin + j * dy / ny), left - 7, ty, 33);
    }
    c.fillText('y (m)', left - 7, bottom - height / (2 * ny), 33);
    c.fillText('x (m)', left - 7, bottom + 12, 33);
    return cell;
  }
  function position(f: WaveFrame, e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return cellAt(f, f.xMin + (e.clientX - rect.left - left) / scale, f.yMin + (bottom - e.clientY + rect.top) / scale);
  }
  return { render, position, legend };
}

export function historyRenderer(canvas: HTMLCanvasElement, data: WaveData) {
  const { history: samples, firstContactTime, peakTime, unit = 'N/m' } = data;
  const first = samples[0]!.t, duration = samples.at(-1)!.t - first;
  const fx = samples.map(s => s.fx), fy = samples.map(s => s.fy);
  const force = samples.map(s => Math.hypot(s.fx, s.fy)), pressure = samples.map(s => s.pMax);
  const charts = [
    { unit, lines: [
      { label: 'Fx', values: fx, color: '#275abe' },
      { label: 'Fy', values: fy, color: '#007b6b' },
      { label: data.plate?'|Fxy|':'|F|', values: force, color: '#1d3043' },
    ] },
    { unit: 'Pa', lines: [{ label: 'Max gauge pressure', values: pressure, color: '#a03670' }] },
  ].map(chart => {
    let min = 0, max = 0;
    for (const series of chart.lines) for (const value of series.values) {
      min = Math.min(value, min); max = Math.max(value, max);
    }
    return { ...chart, min, max };
  });
  const left = 49, right = 27;
  function timeAt(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return first + duration * (e.clientX - rect.left - left) / (rect.width - left - right);
  }
  function render(index: number) {
    const { ctx: c, w, h } = surface(canvas);
    if (w < 180 || h < 90) return;
    const width = w - left - right, panel = (h - 15) / 2;
    const x = (t: number) => left + width * (duration ? (t - first) / duration : 0.5);
    const tickCount = Math.max(1, Math.min(10, Math.floor(width / 65)));
    const step = (duration || 1) / tickCount;
    const magnitude = 10 ** Math.floor(Math.log10(step));
    const interval = [1, 2, 2.5, 5, 10].find(n => n * magnitude >= step)! * magnitude;
    const times = [first];
    if (duration) {
      for (let i = 0; i <= tickCount; i++) {
        const t = (Math.ceil(first / interval) + i) * interval;
        if (x(t) - left >= 53 && w - right - x(t) >= 53) times.push(t);
      }
      times.push(first + duration);
    }
    const cursor = x(samples[index]!.t);
    const descriptions: string[] = [seconds(samples[index]!.t)];
    charts.forEach(({ lines, unit, min, max }, row) => {
      const top = panel * row + (h > 210 ? 30 : 21), bottom = panel * (row + 1) - 6;
      const y = (v: number) => bottom - (bottom - top) * (max !== min ? (v - min) / (max - min) : 0.5);
      c.save();
      c.font = `600 ${w < 440 || h < 160 ? 11 : 12}px system-ui`;
      c.textAlign = 'left';
      const space = (w - 51) / lines.length;
      lines.forEach(({ label, values, color }, i) => {
        const px = 8 + i * space, py = panel * row + (top - panel * row) * 0.42;
        c.fillStyle = color; c.fillRect(px, py - 1, w < 420 ? 7 : 14, 2.5);
        const name = `${label}  ${fmt(values[index]!)}`;
        c.fillText(name, px + (w < 420 ? 11 : 19), py, space - (w < 420 ? 13 : 22));
        descriptions.push(`${name} ${unit}`);
      });
      c.fillStyle = muted; c.textAlign = 'right';
      c.fillText(unit, w - 8, panel * row + (top - panel * row) * 0.42);
      c.restore();
      c.fillStyle = muted; c.lineWidth = 1; c.textAlign = 'center';
      for (const t of times) {
        const u = x(t);
        line(c, u, top, u, bottom, '#e3ebef');
        if (row) c.fillText(seconds(t), u, h - 9, 51);
      }
      c.textAlign = 'right';
      const ticks = max === min ? [0] : [min, max];
      if (min < 0 && max > 0 && Math.min(bottom - y(0), y(0) - top) > 14) ticks.push(0);
      for (const v of ticks) {
        line(c, left, y(v), w - right, y(v), grid);
        c.fillText(fmt(v), left - 6, y(v), 42);
      }
      if (min < 0 && max > 0) line(c, left, y(0), w - right, y(0), '#a6b6be');
      if (firstContactTime != null && firstContactTime >= first && firstContactTime <= first + duration) {
        c.setLineDash([3, 3]); line(c, x(firstContactTime), top, x(firstContactTime), bottom, '#007565');
        c.setLineDash([]);
      }
      lines.forEach(({ color, values }, i) => {
        c.beginPath(); c.lineJoin = 'round'; c.strokeStyle = color;
        c.lineWidth = i === 2 || row ? 2 : 1.5;
        if (i === 2) c.setLineDash([5, 3]);
        samples.forEach(({ t }, j) => c.lineTo(x(t), y(values[j]!)));
        c.stroke(); c.setLineDash([]);
      });
      c.lineWidth = 1.25; line(c, cursor, top, cursor, bottom, ink);
      for (const { values, color } of lines) {
        c.beginPath(); c.arc(cursor, y(values[index]!), 3.5, 0, Math.PI * 2);
        c.fillStyle = color; c.fill(); c.strokeStyle = 'white'; c.stroke();
      }
      if (!row) {
        const k = closest(samples, peakTime);
        c.save(); c.translate(x(samples[k]!.t), y(data.plate?fy[k]!:force[k]!)); c.rotate(Math.PI / 4);
        c.fillStyle = '#bd5808'; c.fillRect(-4, -4, 8, 8); c.strokeStyle = '#fff'; c.strokeRect(-4, -4, 8, 8); c.restore();
      }
    });
    canvas.setAttribute('aria-label', descriptions.join(', '));
  }
  return { timeAt, render };
}
