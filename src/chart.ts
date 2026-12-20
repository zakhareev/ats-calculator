import { el, f2 } from './dom';
import { sub } from './data';
import { evalPoly, type Poly } from './model';

const NS = 'http://www.w3.org/2000/svg';

export interface Series { sym: string; color: string; values: number[]; base?: number[] }
export interface ChartOpts {
  x: string[];
  series: Series[];
  showBase: boolean;
  yTitle: string;
  xTitle: string;
  aria: string;
  minHi?: number;
}

function niceStep(span: number): number {
  for (const c of [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10]) if (span / c <= 6) return c;
  return 10;
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  return e;
}


interface Box { x0: number; y0: number; x1: number; y1: number }
const hit = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

function placeLabels(o: ChartOpts, X: (i: number) => number, Y: (v: number) => number, area: Box): Array<{ x: number; y: number }> {
  const n = o.x.length;
  const placed: Box[] = [];
  const dots: Array<{ x: number; y: number; s: number }> = [];
  o.series.forEach((s, q) => {
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < 6; k++) {
        const u = i + k / 6;
        const a = s.values[i];
        const b = s.values[i + 1];
        dots.push({ x: X(u), y: Y(a + ((b - a) * k) / 6), s: q });
      }
    }
    dots.push({ x: X(n - 1), y: Y(s.values[n - 1]), s: q });
  });
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(a - 0.55 * (n - 1)) - Math.abs(b - 0.55 * (n - 1)));
  return o.series.map((s, q) => {
    const w = s.sym.length * 7 + 8;
    let best = { x: X(order[0]), y: Y(s.values[order[0]]) - 8, score: Infinity };
    for (const i of order) {
      for (const dy of [-8, 18]) {
        const cx = Math.min(area.x1 - w / 2, Math.max(area.x0 + w / 2, X(i)));
        const cy = Y(s.values[i]) + dy;
        const box: Box = { x0: cx - w / 2, y0: cy - 12, x1: cx + w / 2, y1: cy + 3 };
        let score = 0;
        if (box.y0 < area.y0 || box.y1 > area.y1) score += 100;
        for (const p of placed) if (hit(box, p)) score += 50;
        for (const d of dots) if (d.s !== q && d.x >= box.x0 && d.x <= box.x1 && d.y >= box.y0 && d.y <= box.y1) score += 3;
        score += Math.abs(dy) > 10 ? 1 : 0;
        if (score < best.score) best = { x: cx, y: cy, score };
        if (score === 0) break;
      }
      if (best.score === 0) break;
    }
    placed.push({ x0: best.x - w / 2, y0: best.y - 12, x1: best.x + w / 2, y1: best.y + 3 });
    return { x: best.x, y: best.y };
  });
}

export function lineChart(host: HTMLElement, o: ChartOpts): void {
  host.innerHTML = '';
  const W = Math.max(280, host.clientWidth || 600);
  const H = W < 520 ? 250 : 320;
  const m = { l: 40, r: 16, t: 26, b: 40 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const n = o.x.length;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of o.series) {
    for (const v of s.values) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (s.base) for (const v of s.base) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  lo = Math.min(0, Math.floor(lo * 10) / 10);
  hi = Math.max(o.minHi ?? 1, Math.ceil(hi * 10) / 10);
  const step = niceStep(hi - lo);
  hi = Math.ceil(hi / step - 1e-9) * step;
  lo = Math.floor(lo / step + 1e-9) * step;
  const X = (i: number): number => m.l + (n === 1 ? 0 : i / (n - 1)) * pw;
  const Y = (v: number): number => m.t + (1 - (v - lo) / (hi - lo)) * ph;

  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria, height: H });
  const g = svgEl('g', {});
  svg.appendChild(g);
  for (let v = lo; v <= hi + 1e-9; v += step) {
    const y = Y(v);
    g.appendChild(svgEl('line', { x1: m.l, x2: m.l + pw, y1: y, y2: y, stroke: 'var(--grid)', 'stroke-width': 1 }));
    const t = svgEl('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end' });
    t.textContent = (Math.round(v * 100) / 100).toString().replace('.', ',');
    g.appendChild(t);
  }
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 52))));
  for (let i = 0; i < n; i++) {
    if (i % every !== 0 && i !== n - 1) continue;
    if (i !== n - 1 && n - 1 - i < every / 2) continue;
    const tx = svgEl('text', { x: X(i), y: H - 20, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' });
    tx.textContent = o.x[i];
    g.appendChild(tx);
  }
  const path = (vals: number[]): string => vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
  for (const s of o.series) {
    if (s.base && o.showBase) {
      g.appendChild(svgEl('path', { d: path(s.base), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-dasharray': '5 4', opacity: 0.55, 'stroke-linejoin': 'round' }));
    }
  }
  for (const s of o.series) {
    g.appendChild(svgEl('path', { d: path(s.values), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    g.appendChild(svgEl('circle', { cx: X(n - 1), cy: Y(s.values[n - 1]), r: 4, fill: s.color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  }
  const spots = placeLabels(o, X, Y, { x0: m.l, y0: m.t - 4, x1: m.l + pw, y1: m.t + ph });
  o.series.forEach((s, q) => {
    const tt = svgEl('text', { x: spots[q].x, y: spots[q].y, 'text-anchor': 'middle', class: 'lab' });
    tt.style.fill = s.color;
    tt.textContent = s.sym;
    g.appendChild(tt);
  });
  const yt = svgEl('text', { x: m.l - 34, y: 12, class: 'axt' });
  yt.textContent = o.yTitle;
  g.appendChild(yt);
  const xt = svgEl('text', { x: m.l + pw / 2, y: H - 2, 'text-anchor': 'middle', class: 'axt' });
  xt.textContent = o.xTitle;
  g.appendChild(xt);
  const hv = svgEl('g', { visibility: 'hidden' });
  const vline = svgEl('line', { y1: m.t, y2: m.t + ph, stroke: 'var(--muted)', 'stroke-width': 1, 'stroke-dasharray': '3 3' });
  hv.appendChild(vline);
  const dots = o.series.map((s) => {
    const c = svgEl('circle', { r: 4.5, fill: s.color, stroke: 'var(--surface)', 'stroke-width': 2 });
    hv.appendChild(c);
    return c;
  });
  svg.appendChild(hv);
  const hit = svgEl('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' });
  svg.appendChild(hit);
  host.appendChild(svg);
  const tip = el('div', { class: 'tip' });
  tip.hidden = true;
  host.appendChild(tip);

  const move = (ev: PointerEvent): void => {
    const r = svg.getBoundingClientRect();
    const px = (ev.clientX - r.left) * (W / r.width);
    const idx = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / pw) * (n - 1))));
    const xx = X(idx);
    vline.setAttribute('x1', String(xx));
    vline.setAttribute('x2', String(xx));
    o.series.forEach((s, q) => { dots[q].setAttribute('cx', String(xx)); dots[q].setAttribute('cy', String(Y(s.values[idx]))); });
    hv.setAttribute('visibility', 'visible');
    const rows = o.series.map((s) => {
      const diff = s.base && o.showBase && Math.abs(s.base[idx] - s.values[idx]) > 0.0005;
      const extra = diff ? ` <span style="color:var(--muted)">(баз. ${f2(s.base![idx])})</span>` : '';
      return `<div><span class="n"><i style="--c:${s.color}"></i>${s.sym}</span><em>${f2(s.values[idx])}${extra}</em></div>`;
    }).join('');
    tip.innerHTML = `<b>${o.x[idx]}</b>${rows}`;
    tip.hidden = false;
    const tw = tip.offsetWidth;
    let left = xx + 14;
    if (left + tw > W - 4) left = xx - tw - 14;
    tip.style.left = `${Math.max(4, left)}px`;
  };
  const leave = (): void => { hv.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerdown', move);
  hit.addEventListener('pointerleave', leave);
}

export function fnChart(host: HTMLElement, coef: Poly, name: string, xTitle: string, yTitle: string, aria: string): void {
  host.innerHTML = '';
  const W = Math.max(280, host.clientWidth || 600);
  const H = W < 520 ? 250 : 300;
  const m = { l: 40, r: 16, t: 26, b: 40 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const curve: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 40; i++) curve.push({ x: i / 40, y: Math.max(0, evalPoly(coef, i / 40)) });
  const all = curve.map((q) => q.y);
  let lo = Math.min(0, ...all);
  let hi = Math.max(1, ...all);
  lo = Math.floor(lo * 4) / 4;
  hi = Math.ceil(hi * 4) / 4;
  const X = (v: number): number => m.l + v * pw;
  const Y = (v: number): number => m.t + (1 - (v - lo) / (hi - lo)) * ph;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': aria, height: H });
  for (let v = lo; v <= hi + 1e-9; v += 0.25) {
    svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), stroke: 'var(--grid)', 'stroke-width': 1 }));
    const t = svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end' });
    t.textContent = (Math.round(v * 100) / 100).toString().replace('.', ',');
    svg.appendChild(t);
  }
  for (let i = 0; i <= 4; i++) {
    const t = svgEl('text', { x: X(i / 4), y: H - 20, 'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle' });
    t.textContent = (i / 4).toString().replace('.', ',');
    svg.appendChild(t);
  }
  const d = curve.map((q, i) => `${i ? 'L' : 'M'}${X(q.x).toFixed(1)} ${Y(q.y).toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('path', { d, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }));
  const mid = curve[24];
  const lab = svgEl('text', { x: X(mid.x), y: Math.max(m.t + 8, Y(mid.y) - 9), 'text-anchor': 'middle', class: 'lab' });
  lab.style.fill = 'var(--accent)';
  lab.textContent = name;
  svg.appendChild(lab);
  const yt = svgEl('text', { x: m.l - 34, y: 12, class: 'axt' });
  yt.textContent = yTitle;
  svg.appendChild(yt);
  const xt = svgEl('text', { x: m.l + pw / 2, y: H - 2, 'text-anchor': 'middle', class: 'axt' });
  xt.textContent = xTitle;
  svg.appendChild(xt);
  host.appendChild(svg);
}

export interface RadarOpts { values: number[]; limits: number[]; aria: string }

export function radarChart(host: HTMLElement, o: RadarOpts): number {
  host.innerHTML = '';
  const n = o.values.length;
  const S = 300;
  const C = S / 2;
  const R = 96;
  const ang = (i: number): number => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, v: number): [number, number] => [C + R * Math.max(0, Math.min(1, v)) * Math.cos(ang(i)), C + R * Math.max(0, Math.min(1, v)) * Math.sin(ang(i))];
  const poly = (vals: number[]): string => vals.map((v, i) => pt(i, v).map((q) => q.toFixed(1)).join(',')).join(' ');
  const svg = svgEl('svg', { viewBox: `0 0 ${S} ${S}`, role: 'img', 'aria-label': o.aria, class: 'radar' });
  for (const r of [0.2, 0.4, 0.6, 0.8, 1]) {
    svg.appendChild(svgEl('polygon', { points: poly(Array.from({ length: n }, () => r)), class: 'ring' }));
    const t = svgEl('text', { x: C + 3, y: C - R * r - 2, class: 'rt' });
    t.textContent = String(r).replace('.', ',');
    svg.appendChild(t);
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, 1);
    svg.appendChild(svgEl('line', { x1: C, y1: C, x2: x.toFixed(1), y2: y.toFixed(1), class: 'spoke' }));
    const lx = C + (R + 17) * Math.cos(ang(i));
    const ly = C + (R + 17) * Math.sin(ang(i));
    const t = svgEl('text', { x: lx.toFixed(1), y: (ly + 4).toFixed(1), 'text-anchor': 'middle', class: 'rl' });
    t.textContent = `X${sub(i + 1)}`;
    svg.appendChild(t);
  }
  svg.appendChild(svgEl('polygon', { points: poly(o.limits), class: 'lim' }));
  o.limits.forEach((v, i) => {
    const [x, y] = pt(i, v);
    svg.appendChild(svgEl('rect', { x: (x - 2.5).toFixed(1), y: (y - 2.5).toFixed(1), width: 5, height: 5, class: 'limdot' }));
  });
  svg.appendChild(svgEl('polygon', { points: poly(o.values), class: 'act' }));
  let over = 0;
  o.values.forEach((v, i) => {
    const [x, y] = pt(i, v);
    const bad = v > o.limits[i];
    if (bad) over++;
    svg.appendChild(svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: bad ? 4.5 : 3, class: bad ? 'over' : 'actdot' }));
  });
  host.appendChild(svg);
  return over;
=======
export function radarChart(host: HTMLElement, labels: string[], values: number[], base?: number[]): void {
  host.innerHTML = '';
  const W = Math.max(280, host.clientWidth || 600);
  const H = W < 520 ? 340 : 390;
  const cx = W / 2;
  const cy = H / 2 + 5;
  const radius = Math.min(W * 0.34, H * 0.38);
  const n = labels.length;
  const point = (i: number, value: number): [number, number] => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const r = radius * Math.max(0, Math.min(1, value));
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Лепестковая диаграмма нормированных значений переменных системы' });
  for (const level of [0.25, 0.5, 0.75, 1]) {
    const pts = labels.map((_, i) => point(i, level).map((v) => v.toFixed(1)).join(',')).join(' ');
    svg.appendChild(svgEl('polygon', { points: pts, fill: 'none', stroke: 'var(--grid)', 'stroke-width': 1 }));
    const t = svgEl('text', { x: cx + 4, y: cy - radius * level - 3, 'text-anchor': 'start' });
    t.textContent = String(level).replace('.', ',');
    svg.appendChild(t);
  }
  labels.forEach((label, i) => {
    const [x, y] = point(i, 1);
    svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'var(--grid)', 'stroke-width': 1 }));
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const lx = cx + (radius + 22) * Math.cos(a);
    const ly = cy + (radius + 22) * Math.sin(a) + 4;
    const text = svgEl('text', { x: lx, y: ly, 'text-anchor': Math.cos(a) > 0.25 ? 'start' : Math.cos(a) < -0.25 ? 'end' : 'middle', class: 'radar-label' });
    text.textContent = label;
    svg.appendChild(text);
  });
  const polygon = (vals: number[], fill: string, stroke: string, opacity: number, dash = ''): void => {
    const pts = vals.map((v, i) => point(i, v).map((q) => q.toFixed(1)).join(',')).join(' ');
    svg.appendChild(svgEl('polygon', { points: pts, fill, 'fill-opacity': opacity, stroke, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-dasharray': dash }));
    vals.forEach((v, i) => {
      const [x, y] = point(i, v);
      svg.appendChild(svgEl('circle', { cx: x, cy: y, r: 3.5, fill: stroke, stroke: 'var(--surface)', 'stroke-width': 1.5 }));
    });
  };
  if (base) polygon(base, 'transparent', 'var(--muted)', 0, '5 4');
  polygon(values, 'var(--accent)', 'var(--accent)', 0.22);
  host.appendChild(svg);
}
