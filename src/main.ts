import './style.css';
import { defaults, randomParams, solve, FUNCS, N_FUNCS, X0_RANGE, clampX0, type Params } from './model';
import { VAR, FAC, PRESETS, EQUATIONS, eqLhs, sub, type Item } from './data';
import { $, el, esc, f2 } from './dom';
import { lineChart, fnChart, radarChart } from './chart';

let P: Params = defaults();
const START_YEAR = 2011;
let activePreset: string | null = 'base';
const shown: number[] = [0, 1, 6, 7];
const shownF: number[] = [0, 1, 2, 3, 4];
let yearIdx = 10;
let fnIdx = 0;
let pending = false;

interface Inputs {
  f: HTMLInputElement[][];
  x0: Array<[HTMLInputElement, HTMLOutputElement]>;
  coef: HTMLInputElement[][];
  k: HTMLInputElement[];
  lim: HTMLInputElement[];
}
const inputs = { f: [], x0: [], coef: [], k: [], lim: [] } as unknown as Inputs;

const col = (i: number): string => `var(--s${i + 1})`;
const num = (v: number): string => String(Math.round(v * 1e6) / 1e6);
const fmt3 = (v: number): string => (Math.round(v * 1000) / 1000).toString().replace('.', ',').replace('-', '−');

function polyText(c: readonly number[], arg: string): string {
  let out = '';
  for (let k = 3; k >= 0; k--) {
    const v = c[k];
    if (v === 0) continue;
    const a = fmt3(Math.abs(v));
    const power = k === 2 ? '²' : k === 3 ? '³' : '';
    const body = k === 0 ? a : `${a}·${arg}${power}`;
    out += out === '' ? (v < 0 ? '−' : '') + body : (v < 0 ? ' − ' : ' + ') + body;
  }
  return out === '' ? '0' : out;
}

function numInput(id: string, val: number, min: string, max: string, step: string, onchange: (v: number) => void): HTMLInputElement {
  const i = el('input', { id, type: 'number', class: 'num', step, inputmode: 'decimal' });
  if (min !== '') i.min = min;
  if (max !== '') i.max = max;
  i.value = num(val);
  i.addEventListener('input', () => {
    let v = parseFloat(i.value);
    if (isNaN(v)) return;
    if (min !== '' && v < parseFloat(min)) v = parseFloat(min);
    if (max !== '' && v > parseFloat(max)) v = parseFloat(max);
    onchange(v);
    markCustom();
    schedule();
  });
  i.addEventListener('change', syncInputs);
  return i;
}

function funcLabel(k: number): string {
  return `f${sub(k + 1)}(${VAR[FUNCS[k].arg].s})`;
}

function buildControls(): void {
  const cf = $('ctlF');
  cf.appendChild(el('p', { class: 'note' }, 'Значение фактора в момент t: F(t) = (c₂·t² + c₁·t + c₀) × множитель. Время t идёт от 0 (2011 год) до 1 (2021 год). Отрицательные значения полинома заменяются нулём, затем значение делится на максимум за период, поэтому фактор не бывает отрицательным и лежит в диапазоне от 0 до 1 (при множителе 1).'));
  cf.appendChild(el('div', { class: 'row4 head' }, '<span>c₂ (при t²)</span><span>c₁ (при t)</span><span>c₀</span><span>множитель</span>'));
  FAC.forEach((fc, j) => {
    const row = el('div', { class: 'row4' });
    row.appendChild(el('label', { title: fc.full }, `<b>${fc.s}</b> ${esc(fc.short)}`));
    const q = P.factors[j];
    const i2 = numInput(`fq${j}`, q[2], '-1000', '1000', '0.01', (v) => { P.factors[j][2] = v; });
    const i1 = numInput(`fl${j}`, q[1], '-1000', '1000', '0.01', (v) => { P.factors[j][1] = v; });
    const i0 = numInput(`fc${j}`, q[0], '-1000', '1000', '0.01', (v) => { P.factors[j][0] = v; });
    const ik = numInput(`fk${j}`, P.scale[j], '0', '3', '0.05', (v) => { P.scale[j] = v; });
    i2.setAttribute('aria-label', `Коэффициент при t² для ${fc.s}`);
    i1.setAttribute('aria-label', `Коэффициент при t для ${fc.s}`);
    i0.setAttribute('aria-label', `Свободный член для ${fc.s}`);
    ik.setAttribute('aria-label', `Множитель для ${fc.s}`);
    row.append(i2, i1, i0, ik);
    cf.appendChild(row);
    inputs.f.push([i2, i1, i0, ik]);
  });

  const cx = $('ctlX0');
  cx.appendChild(el('p', { class: 'note' }, `Значения переменных в первый год (${START_YEAR}), в нормированной шкале, строго внутри границ: от ${f2(X0_RANGE[0])} до ${f2(X0_RANGE[1])}.`));
  VAR.forEach((v, i) => {
    const wrap = el('div', { class: 'sl-wrap' });
    wrap.appendChild(el('label', { for: `x0r${i}`, title: v.full }, `<b>${v.s}</b> ${esc(v.short)}`));
    const line = el('div', { class: 'sl' });
    const r = el('input', { id: `x0r${i}`, type: 'range', min: String(X0_RANGE[0]), max: String(X0_RANGE[1]), step: '0.01' });
    const o = el('output', { for: `x0r${i}` });
    r.value = String(P.x0[i]);
    o.textContent = f2(P.x0[i]);
    r.addEventListener('input', () => {
      P.x0[i] = clampX0(parseFloat(r.value));
      o.textContent = f2(P.x0[i]);
      markCustom();
      schedule();
    });
    line.append(r, o);
    wrap.appendChild(line);
    cx.appendChild(wrap);
    inputs.x0.push([r, o]);
  });

  const cl = $('ctlLim');
  cl.appendChild(el('p', { class: 'note' }, 'Допустимое (предельное) значение каждой характеристики на лепестковой диаграмме, в нормированной шкале от 0 до 1. Если расчётное значение больше предела, точка на диаграмме отмечается красным.'));
  VAR.forEach((v, i) => {
    const row = el('div', { class: 'row4' });
    row.appendChild(el('label', { title: v.full }, `<b>X${sub(i + 1)}*</b><small>${esc(v.short)}</small>`));
    const il = numInput(`lim${i}`, P.limits[i], '0', '1', '0.05', (val) => { P.limits[i] = val; });
    il.setAttribute('aria-label', `Предельное значение ${v.s}`);
    row.appendChild(il);
    cl.appendChild(row);
    inputs.lim.push(il);
  });

  const ck = $('ctlK');
  ck.appendChild(el('p', { class: 'note' }, 'Коэффициенты при слагаемых, которые зависят только от внешних факторов: в уравнениях нет постоянных чисел.'));
  const K_TERMS = ['k₁ · (Price + Dol + Covid) в dXнов/dt', 'k₂ · Law в dXтрен/dt', 'k₃ · Law в dXконтр/dt'];
  K_TERMS.forEach((txt, j) => {
    const row = el('div', { class: 'row4' });
    row.appendChild(el('label', {}, `<b>k${sub(j + 1)}</b><small>${esc(txt)}</small>`));
    const ik = numInput(`k${j}`, P.k[j], '0', '10', '0.05', (v) => { P.k[j] = v; });
    ik.setAttribute('aria-label', `Коэффициент k${j + 1}`);
    row.appendChild(ik);
    ck.appendChild(row);
    inputs.k.push(ik);
  });

  const co = $('ctlCoef');
  co.appendChild(el('p', { class: 'note' }, 'Функция влияния fₖ(X) = c₃·X³ + c₂·X² + c₁·X + c₀. X — нормированное значение переменной-аргумента (от 0 до 1); какая именно переменная подставляется, написано в скобках: например, в f₁(Xстар) вместо X берётся Xстар.'));
  co.appendChild(el('div', { class: 'row4 head' }, '<span>c₃ (при X³)</span><span>c₂ (при X²)</span><span>c₁ (при X)</span><span>c₀</span>'));
  P.coef.forEach((c, k) => {
    const row = el('div', { class: 'row4' });
    row.appendChild(el('label', { title: `Аргумент: ${VAR[FUNCS[k].arg].short}. Входит в уравнение для: ${VAR[FUNCS[k].target].short}` },
      `<b>${funcLabel(k)}</b><small>для ${VAR[FUNCS[k].target].s}</small>`));
    const order = [3, 2, 1, 0];
    const ins = order.map((d) => {
      const inp = numInput(`c${k}_${d}`, c[d], '-1000', '1000', '0.01', (v) => { P.coef[k][d] = v; });
      inp.setAttribute('aria-label', `Коэффициент c${d} функции f${k + 1}`);
      return inp;
    });
    row.append(...ins);
    co.appendChild(row);
    inputs.coef.push([ins[3], ins[2], ins[1], ins[0]]);
  });

  const sel = $<HTMLSelectElement>('fnSel');
  for (let k = 0; k < N_FUNCS; k++) {
    sel.appendChild(el('option', { value: String(k) }, `${funcLabel(k)} — для ${VAR[FUNCS[k].target].s}`));
  }
  sel.addEventListener('change', () => { fnIdx = parseInt(sel.value, 10); schedule(); });
}

function syncInputs(): void {
  P.factors.forEach((q, j) => {
    inputs.f[j][0].value = num(q[2]);
    inputs.f[j][1].value = num(q[1]);
    inputs.f[j][2].value = num(q[0]);
    inputs.f[j][3].value = num(P.scale[j]);
  });
  P.x0.forEach((v, i) => { inputs.x0[i][0].value = String(v); inputs.x0[i][1].textContent = f2(v); });
  P.coef.forEach((c, k) => { for (let d = 0; d < 4; d++) inputs.coef[k][d].value = num(c[d]); });
  P.k.forEach((v, j) => { inputs.k[j].value = num(v); });
  P.limits.forEach((v, i) => { inputs.lim[i].value = num(v); });
}

function markPreset(): void {
  $('presets').querySelectorAll<HTMLElement>('.chip').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.id === activePreset ? 'true' : 'false');
  });
}
function markCustom(): void { if (activePreset) { activePreset = null; markPreset(); } }

function buildPresets(): void {
  const host = $('presets');
  for (const pr of PRESETS) {
    const b = el('button', { class: 'chip', type: 'button', 'data-id': pr.id, 'aria-pressed': pr.id === activePreset ? 'true' : 'false' }, esc(pr.name));
    b.addEventListener('click', () => {
      const keep = { x0: P.x0, factors: P.factors, coef: P.coef, k: P.k, limits: P.limits };
      P = Object.assign(defaults(), keep);
      pr.set(P);
      activePreset = pr.id;
      syncInputs();
      markPreset();
      schedule();
    });
    host.appendChild(b);
  }
}

function buildLegend(host: HTMLElement, items: Item[], sel: number[]): void {
  host.innerHTML = '';
  items.forEach((it, i) => {
    const b = el('button', { class: 'lg', type: 'button', 'aria-pressed': sel.includes(i) ? 'true' : 'false', title: it.full },
      `<i style="--c:${col(i)}"></i><b style="font-weight:600">${it.s}</b>`);
    b.addEventListener('click', () => {
      const k = sel.indexOf(i);
      if (k >= 0) { if (sel.length > 1) sel.splice(k, 1); } else sel.push(i);
      sel.sort((a, c) => a - c);
      render();
    });
    host.appendChild(b);
  });
}

function renderFunctions(): void {
  const c = P.coef[fnIdx];
  const meta = FUNCS[fnIdx];
  const arg = VAR[meta.arg];
  const tgt = VAR[meta.target];
  $<HTMLSelectElement>('fnSel').value = String(fnIdx);
  $('fnFormula').textContent = `${funcLabel(fnIdx)} = ${polyText(c, arg.s)}`;
  $('fnNote').textContent = `Здесь X = ${arg.s} (${arg.short}): по горизонтали откладывается его значение от 0 до 1. Результат f${sub(fnIdx + 1)} входит в уравнение для ${tgt.s} (${tgt.short}).`;
  fnChart($('chartFn'), c, funcLabel(fnIdx), `${arg.s} — значение аргумента X`, `f${sub(fnIdx + 1)}`, `График функции влияния ${funcLabel(fnIdx)}`);
  const head = '<thead><tr><th scope="col">Функция</th><th scope="col">Что подставляется вместо X</th><th scope="col">Входит в уравнение для</th><th scope="col">Формула</th></tr></thead>';
  const body = '<tbody>' + P.coef.map((cc, k) => {
    const a = VAR[FUNCS[k].arg];
    const t = VAR[FUNCS[k].target];
    return `<tr${k === fnIdx ? ' class="sel"' : ''}><td>f${sub(k + 1)}</td><td>X = ${a.s}</td><td>${t.s}</td><td>${polyText(cc, a.s)}</td></tr>`;
  }).join('') + '</tbody>';
  $('fnTbl').innerHTML = head + body;
}

function buildEquations(): void {
  $('eqList').innerHTML = EQUATIONS.map((e) =>
    `<div class="eq"><div class="lhs">${eqLhs(e.target)}</div><div class="rhs">${e.lines.map((l) => `<div>${l}</div>`).join('')}</div></div>`).join('');
  $('eqLeg').innerHTML = VAR.map((v) => `<span><i>X</i><sub>${v.s.slice(1)}</sub> — ${esc(v.short)}</span>`).join('') +
    FAC.map((f) => `<span><i>${f.s}</i> — ${esc(f.short)}</span>`).join('');
}

function renderEqDefs(): void {
  $('eqDefs').innerHTML =
    '<p><b>Функции влияния</b> — полиномы третьей степени от значения переменной-аргумента, номер k = 1…36:</p>' +
    '<p class="m"><i>f</i><sub>k</sub>(<i>X</i>) = c<sub>3</sub>·<i>X</i>³ + c<sub>2</sub>·<i>X</i>² + c<sub>1</sub>·<i>X</i> + c<sub>0</sub></p>' +
    '<p><b>Внешние факторы</b> — полиномы времени (t от 0 в 2011 году до 1 в 2021 году), <i>F</i> — одно из <i>Price</i>, <i>For</i>, <i>Dol</i>, <i>Covid</i>, <i>Law</i>:</p>' +
    '<p class="m"><i>F</i>(t) = c<sub>2</sub>·t² + c<sub>1</sub>·t + c<sub>0</sub></p>';
}

function renderRadars(rows: number[][], years: string[]): void {
  const host = $('radars');
  host.innerHTML = '';
  const last = rows.length - 1;
  for (let j = 0; j <= 5; j++) {
    const idx = Math.round((j * last) / 5);
    const card = el('div', { class: 'rcard' });
    const t = idx / last;
    card.appendChild(el('h4', {}, `t = ${f2(t)} · ${years[idx]}`));
    const cnt = el('p', {});
    const holder = el('div', {});
    card.append(cnt, holder);
    host.appendChild(card);
    const over = radarChart(holder, { values: rows[idx], limits: P.limits, aria: `Лепестковая диаграмма характеристик системы, ${years[idx]} год` });
    cnt.textContent = `Выше допустимого порога: ${over} из ${rows[idx].length}`;
  }
}

function render(): void {
  pending = false;
  const base = Object.assign(defaults(), { x0: P.x0, factors: P.factors, coef: P.coef, k: P.k, limits: P.limits });
  const cur = solve(P);
  const bas = solve(base);
  const same = JSON.stringify(cur.rows) === JSON.stringify(bas.rows);
  const years = Array.from({ length: P.years + 1 }, (_, i) => String(START_YEAR + i));
  const last = P.years;

  const x1 = cur.rows[last][0];
  const x1b = bas.rows[last][0];
  const x10 = cur.rows[0][0];
  const rel = x1b === 0 ? 0 : ((x1 - x1b) / x1b) * 100;
  let pill: string;
  if (same || Math.abs(rel) < 0.5) pill = '<span class="pill neutral">без изменений</span>';
  else if (rel < 0) pill = `<span class="pill good"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M3 8l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2"/></svg>${f2(Math.abs(rel))}% меньше</span>`;
  else pill = `<span class="pill bad"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 12V2M3 6l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>${f2(rel)}% больше</span>`;
  const dRun = x1 - x10;
  $('tiles').innerHTML =
    `<div class="tile"><div class="k">Происшествия Xпроис, ${years[last]}</div><div class="v">${f2(x1)}</div><div class="s">нормированное значение</div></div>` +
    `<div class="tile"><div class="k">К базовому сценарию</div><div class="v" style="font-family:var(--font-body);font-size:20px;padding-top:8px">${pill}</div><div class="s">без воздействий: ${f2(x1b)}</div></div>` +
    `<div class="tile"><div class="k">Изменение за период</div><div class="v">${dRun >= 0 ? '+' : '−'}${f2(Math.abs(dRun))}</div><div class="s">с ${f2(x10)} в ${years[0]}</div></div>`;

  $('keyline').innerHTML = same ? '' : '<svg viewBox="0 0 26 8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 4"/></svg> пунктир: без воздействий';

  buildLegend($('legend'), VAR, shown);
  lineChart($('chart1'), {
    x: years, showBase: !same, yTitle: 'Нормированное значение', xTitle: 'Год',
    aria: 'График нормированных значений переменных модели по годам',
    series: shown.map((i) => ({ sym: VAR[i].s, color: col(i), values: cur.rows.map((r) => r[i]), base: bas.rows.map((r) => r[i]) }))
  });

  buildLegend($('legendF'), FAC, shownF);
  lineChart($('chart2'), {
    x: years, showBase: false, minHi: 1, yTitle: 'Значение фактора', xTitle: 'Год',
    aria: 'График внешних факторов по годам',
    series: shownF.map((j) => ({ sym: FAC[j].s, color: col(j), values: cur.factors.map((r) => r[j]) }))
  });

  const ys = $<HTMLInputElement>('yearSel');
  ys.value = String(yearIdx);
  const yi = parseInt(ys.value, 10);
  $('yearOut').textContent = years[yi];
  $('slice').innerHTML = VAR.map((v, i) => {
    const val = cur.rows[yi][i];
    const bv = bas.rows[yi][i];
    const pct = Math.max(0, Math.min(1, val)) * 100;
    const bp = Math.max(0, Math.min(1, bv)) * 100;
    return `<div class="slice-row" style="--c:${col(i)}"><div class="nm" title="${esc(v.full)}"><i></i><span><b>${v.s}</b> ${esc(v.short)}</span></div>` +
      `<div class="track"><div class="fill" style="width:${pct.toFixed(1)}%"></div>${same ? '' : `<div class="bm" style="left:calc(${bp.toFixed(1)}% - 1px)"></div>`}</div>` +
      `<div class="val">${f2(val)}</div></div>`;
  }).join('');

  renderEqDefs();
  renderRadars(cur.rows, years);

  renderFunctions();

  const th = '<caption class="note" style="text-align:left;caption-side:top;padding:0 0 6px">Нормированные значения переменных по годам</caption><thead><tr><th scope="col">Год</th>' +
    VAR.map((v) => `<th scope="col" title="${esc(v.full)}">${v.s}</th>`).join('') + '</tr></thead>';
  const tb = '<tbody>' + cur.rows.map((r, k) =>
    `<tr${k === yi ? ' class="sel"' : ''}><td>${years[k]}</td>${r.map((v) => `<td>${f2(v)}</td>`).join('')}</tr>`).join('') + '</tbody>';
  $('tbl').innerHTML = th + tb;
}

function schedule(): void {
  if (!pending) { pending = true; requestAnimationFrame(render); }
}

$('resetAll').addEventListener('click', () => {
  P = defaults();
  activePreset = 'base';
  yearIdx = P.years;
  syncInputs();
  markPreset();
  schedule();
});

$('randomAll').addEventListener('click', () => {
  P = randomParams();
  activePreset = null;
  syncInputs();
  markPreset();
  schedule();
});

$('yearSel').addEventListener('input', function (this: HTMLElement) {
  yearIdx = parseInt((this as HTMLInputElement).value, 10);
  schedule();
});

buildControls();
buildEquations();
buildPresets();
syncInputs();
render();
let rt: number | undefined;
window.addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(render, 120); });
