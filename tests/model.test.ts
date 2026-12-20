import { describe, expect, it } from 'vitest';
import { defaults, solve, makeRhs, evalPoly, factorNorms, factorsAt, FUNCS, N_FUNCS, N_VARS, randomParams, RANDOM_RANGES, X0_RANGE } from '../src/model';
import { EQUATIONS, VAR } from '../src/data';

describe('структура модели', () => {
  it('содержит 36 функций влияния и 10 переменных', () => {
    expect(FUNCS).toHaveLength(N_FUNCS);
    expect(N_FUNCS).toBe(36);
    expect(defaults().x0).toHaveLength(N_VARS);
    expect(defaults().coef).toHaveLength(36);
  });

  it('число функций в каждом уравнении соответствует системе (1)', () => {
    const counts = new Array(N_VARS).fill(0);
    FUNCS.forEach((f) => { counts[f.target]++; });
    expect(counts).toEqual([5, 4, 4, 1, 3, 4, 4, 4, 3, 4]);
  });

  it('аргументы функций совпадают с системой (1)', () => {
    const args = FUNCS.map((f) => f.arg);
    expect(args).toEqual([1, 2, 6, 7, 8, 0, 5, 3, 6, 0, 4, 9, 7, 0, 2, 9, 7, 1, 9, 6, 8, 3, 5, 8, 9, 0, 2, 4, 9, 0, 5, 9, 4, 5, 7, 8]);
  });
});

describe('внешние факторы', () => {
  it('никогда не отрицательны и не превышают 1 при множителе 1', () => {
    const p = defaults();
    for (let i = 0; i <= 200; i++) for (const v of factorsAt(p, i / 200)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1 + 1e-9); }
  });

  it('отрицательные значения полинома заменяются нулём', () => {
    const p = defaults();
    p.factors[3] = [-5, 6, 0];
    expect(factorsAt(p, 0)[3]).toBe(0);
    expect(factorsAt(p, 1)[3]).toBeCloseTo(1, 9);
  });

  it('нормировка делит на максимум неотрицательной части за период', () => {
    const n = factorNorms(defaults());
    expect(n[0]).toBeCloseTo(1, 3);
    expect(n[1]).toBeCloseTo(87, 3);
    expect(n[3]).toBeCloseTo(1, 3);
    expect(n[4]).toBeCloseTo(35, 3);
    expect(n[2]).toBeCloseTo(74.4545, 3);
  });

  it('множитель 0 обнуляет фактор', () => {
    const p = defaults();
    p.scale[0] = 0;
    expect(factorsAt(p, 0.5)[0]).toBe(0);
  });
});

describe('правая часть', () => {
  it('вычисляется по уравнениям системы (1)', () => {
    const p = defaults();
    p.coef.forEach((c, k) => { c[0] = 0.1 + 0.01 * k; c[1] = 0.2; c[2] = 0.05; c[3] = -0.03; });
    const X = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.1, 0.35];
    const t = 0.4;
    const d = makeRhs(p)(t, X);
    const f = (k: number): number => evalPoly(p.coef[k - 1], X[FUNCS[k - 1].arg]);
    p.k = [1.2, 0.7, 0.9];
    const d2 = makeRhs(p)(t, X);
    const [Price, For, Dol, Covid, Law] = factorsAt(p, t);
    const b = (g: number, i: number): number => g * (g > 0 ? 1 - X[i] : X[i]);
    expect(d2[6]).toBeCloseTo(b(Law * f(22) * f(23) * f(24) * f(25) - 1.2 * (Price + Dol + Covid), 6), 9);
    expect(d2[7]).toBeCloseTo(b(0.7 * Law - Covid * f(26) * f(27) * f(28) * f(29), 7), 9);
    expect(d2[8]).toBeCloseTo(b(0.9 * Law - f(30) * f(31) * f(32), 8), 9);
    expect(d[0]).toBeCloseTo(b((Price + For + Dol) * f(1) * f(2) - (Covid + Law) * f(3) * f(4) * f(5), 0), 9);
    expect(d[1]).toBeCloseTo(b(Dol * f(6) * f(7) - f(8) * f(9), 1), 9);
    expect(d[2]).toBeCloseTo(b(For * f(10) * f(11) * f(12) - Law * f(13), 2), 9);
    expect(d[3]).toBeCloseTo(b(-(Price + Dol + Covid) * f(14), 3), 9);
    expect(d[4]).toBeCloseTo(b(For * f(15) * f(16) - Law * f(17), 4), 9);
    expect(d[5]).toBeCloseTo(b(Price * f(18) * f(19) - Law * f(20) * f(21), 5), 9);
    expect(d[6]).toBeCloseTo(b(Law * f(22) * f(23) * f(24) * f(25) - (Price + Dol + Covid), 6), 9);
    expect(d[7]).toBeCloseTo(b(Law - Covid * f(26) * f(27) * f(28) * f(29), 7), 9);
    expect(d[8]).toBeCloseTo(b(Law - f(30) * f(31) * f(32), 8), 9);
    expect(d[9]).toBeCloseTo(b(Price * f(33) * f(34) - f(35) * f(36), 9), 9);
  });
});

describe('решение', () => {
  it('возвращает years + 1 строку по 10 переменных', () => {
    const s = solve(defaults());
    expect(s.rows).toHaveLength(11);
    expect(s.rows[0]).toHaveLength(10);
    expect(s.factors[10]).toHaveLength(5);
  });

  it('значения остаются строго внутри (0; 1)', () => {
    for (const r of solve(defaults()).rows) for (const v of r) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
  });

  it('множитель фактора Law меняет результат', () => {
    const a = solve(defaults()).rows[10];
    const p = defaults();
    p.scale[4] = 1.3;
    const b = solve(p).rows[10];
    expect(b.some((v, i) => Math.abs(v - a[i]) > 1e-6)).toBe(true);
  });

  it('ни одна переменная не застывает: базовые значения и 3 случайных заполнения', () => {
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const p of [defaults(), randomParams(rnd), randomParams(rnd), randomParams(rnd)]) {
      const rows = solve(p).rows;
      for (let i = 0; i < N_VARS; i++) for (let y = 1; y < rows.length; y++) expect(rows[y][i]).not.toBe(rows[y - 1][i]);
    }
  });

  it('в базовом сценарии ни одна линия не плоская и не лежит на границе', () => {
    const rows = solve(defaults()).rows;
    for (let i = 0; i < N_VARS; i++) {
      const c = rows.map((r) => r[i]);
      expect(Math.max(...c) - Math.min(...c)).toBeGreaterThan(0.08);
      for (const v of c) { expect(v).toBeGreaterThan(0.05); expect(v).toBeLessThan(0.95); }
    }
  });

  it('функции влияния по умолчанию и при случайном заполнении неотрицательны на [0; 1]', () => {
    let seed = 3;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const p of [defaults(), ...Array.from({ length: 100 }, () => randomParams(rnd))]) {
      for (const c of p.coef) for (let i = 0; i <= 100; i++) expect(evalPoly(c, i / 100)).toBeGreaterThanOrEqual(0);
    }
  });

  it('отрицательное значение функции влияния заменяется нулём в правой части', () => {
    const p = defaults();
    p.coef[0] = [-1, 0, 0, 0];
    const a = makeRhs(p)(0.3, p.x0.map(() => 0.5));
    p.coef[0] = [0, 0, 0, 0];
    const b = makeRhs(p)(0.3, p.x0.map(() => 0.5));
    expect(a).toEqual(b);
  });

  it('X(0) на границе или за ней сдвигается строго внутрь (0; 1)', () => {
    const p = defaults();
    p.x0 = [0, 0.005, 1, 2, 0.005, 1, 0.5, 0.5, 0.5, 0.5];
    const r0 = solve(p).rows[0];
    for (const v of r0) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
    expect(r0[1]).toBe(X0_RANGE[0]);
    expect(r0[2]).toBe(X0_RANGE[1]);
  });

  it('случайные значения лежат в заданных диапазонах, решение остаётся строго внутри (0; 1)', () => {
    let seed = 1;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 200; n++) {
      const p = randomParams(rnd);
      for (const v of p.x0) { expect(v).toBeGreaterThanOrEqual(RANDOM_RANGES.x0[0]); expect(v).toBeLessThanOrEqual(RANDOM_RANGES.x0[1]); }
      for (const v of p.x0) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
      p.coef.forEach((c) => c.forEach((v, d) => { expect(v).toBeGreaterThanOrEqual(RANDOM_RANGES.coef[d][0]); expect(v).toBeLessThanOrEqual(RANDOM_RANGES.coef[d][1]); }));
      for (const r of solve(p).rows) for (const v of r) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
      for (let i = 0; i <= 100; i++) for (const v of factorsAt(p, i / 100)) expect(v).toBeGreaterThanOrEqual(0.02);
    }
  });

  it('метод Рунге — Кутты сходится при уменьшении шага', () => {
    const a = defaults(); a.substeps = 10;
    const b = defaults(); b.substeps = 100;
    const ra = solve(a).rows[10];
    const rb = solve(b).rows[10];
    expect(Math.max(...ra.map((v, i) => Math.abs(v - rb[i])))).toBeLessThan(5e-3);
  });
});

describe('общая система уравнений в интерфейсе', () => {
  it('десять уравнений, функции и аргументы совпадают с FUNCS', () => {
    expect(EQUATIONS).toHaveLength(N_VARS);
    EQUATIONS.forEach((e, i) => {
      expect(e.target).toBe(i);
      const text = e.lines.join(' ');
      const found = [...text.matchAll(/<i>f<\/i><sub>(\d+)<\/sub>\(<i>X<\/i><sub>([^<]+)<\/sub>\)/g)].map((m) => [Number(m[1]), m[2]]);
      const expected = FUNCS.map((f, k) => [k + 1, VAR[f.arg].s.slice(1), f.target] as const).filter((e2) => e2[2] === i).map((e2) => [e2[0], e2[1]]);
      expect(found).toEqual(expected);
    });
  });
});

describe('лепестковые диаграммы', () => {
  it('предельные значения заданы для каждой переменной и лежат в (0; 1)', () => {
    expect(defaults().limits).toHaveLength(N_VARS);
    let seed = 11;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const p of [defaults(), ...Array.from({ length: 50 }, () => randomParams(rnd))]) {
      expect(p.limits).toHaveLength(N_VARS);
      for (const v of p.limits) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
    }
  });
});
