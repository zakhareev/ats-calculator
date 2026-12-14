export type Poly = [number, number, number, number];
export type Quad = [number, number, number];

export interface FuncMeta { target: number; arg: number }

export interface Params {
  x0: number[];
  factors: Quad[];
  scale: number[];
  coef: Poly[];
  k: number[];
  years: number;
  substeps: number;
}

export interface Solution {
  rows: number[][];
  times: number[];
  factors: number[][];
}

export const MIN_VALUE = 0.05;
// X(0) strictly inside (MIN_VALUE, 1): at a bound the soft-bound factor is 0 and the variable would freeze.
export const X0_RANGE: readonly [number, number] = [0.06, 0.99];
export const clampX0 = (v: number): number => Math.min(X0_RANGE[1], Math.max(X0_RANGE[0], v));
export const N_VARS = 10;
export const N_FACTORS = 5;
export const N_FUNCS = 36;

export const FUNCS: readonly FuncMeta[] = [
  { target: 0, arg: 1 }, { target: 0, arg: 2 }, { target: 0, arg: 6 }, { target: 0, arg: 7 }, { target: 0, arg: 8 },
  { target: 1, arg: 0 }, { target: 1, arg: 5 }, { target: 1, arg: 3 }, { target: 1, arg: 6 },
  { target: 2, arg: 0 }, { target: 2, arg: 4 }, { target: 2, arg: 9 }, { target: 2, arg: 7 },
  { target: 3, arg: 0 },
  { target: 4, arg: 2 }, { target: 4, arg: 9 }, { target: 4, arg: 7 },
  { target: 5, arg: 1 }, { target: 5, arg: 9 }, { target: 5, arg: 6 }, { target: 5, arg: 8 },
  { target: 6, arg: 3 }, { target: 6, arg: 5 }, { target: 6, arg: 8 }, { target: 6, arg: 9 },
  { target: 7, arg: 0 }, { target: 7, arg: 2 }, { target: 7, arg: 4 }, { target: 7, arg: 9 },
  { target: 8, arg: 0 }, { target: 8, arg: 5 }, { target: 8, arg: 9 },
  { target: 9, arg: 4 }, { target: 9, arg: 5 }, { target: 9, arg: 7 }, { target: 9, arg: 8 }
];

export const DEFAULT_FACTORS: readonly Quad[] = [
  [0.41, 0.26, 0.33],
  [87, -4, -16],
  [29, 100, -55],
  [0.1, 0, 0.9],
  [21, 17, -3]
];

export const DEFAULT_POLY: Poly = [0.3, 0.4, 0, 0];

export const DEFAULT_X0: readonly number[] = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

export function defaults(): Params {
  return {
    x0: [...DEFAULT_X0],
    factors: DEFAULT_FACTORS.map((q) => [...q] as Quad),
    scale: [1, 1, 1, 1, 1],
    coef: Array.from({ length: N_FUNCS }, () => [...DEFAULT_POLY] as Poly),
    k: [1, 1, 1],
    years: 10,
    substeps: 10
  };
}

export function evalPoly(c: readonly number[], x: number): number {
  return c[0] + x * (c[1] + x * ((c[2] ?? 0) + x * (c[3] ?? 0)));
}

const rawFactor = (q: readonly number[], t: number): number => Math.max(0, evalPoly(q, t));

export function factorNorms(p: Params): number[] {
  const out: number[] = [];
  for (let j = 0; j < N_FACTORS; j++) {
    let m = 0;
    for (let i = 0; i <= 1000; i++) m = Math.max(m, rawFactor(p.factors[j], i / 1000));
    out.push(m > 0 ? m : 1);
  }
  return out;
}

export function factorsAt(p: Params, t: number, norms: number[] = factorNorms(p)): number[] {
  return p.factors.map((q, j) => (rawFactor(q, t) / norms[j]) * p.scale[j]);
}

export function makeRhs(p: Params): (t: number, X: number[]) => number[] {
  const norms = factorNorms(p);
  return (t, X) => {
    const f = (k: number): number => evalPoly(p.coef[k - 1], X[FUNCS[k - 1].arg]);
    const [Price, For, Dol, Covid, Law] = factorsAt(p, t, norms);
    const d = [
      (Price + For + Dol) * f(1) * f(2) - (Covid + Law) * f(3) * f(4) * f(5),
      Dol * f(6) * f(7) - f(8) * f(9),
      For * f(10) * f(11) * f(12) - Law * f(13),
      -(Price + Dol + Covid) * f(14),
      For * f(15) * f(16) - Law * f(17),
      Price * f(18) * f(19) - Law * f(20) * f(21),
      Law * f(22) * f(23) * f(24) * f(25) - p.k[0] * (Price + Dol + Covid),
      p.k[1] * Law - Covid * f(26) * f(27) * f(28) * f(29),
      p.k[2] * Law - f(30) * f(31) * f(32),
      Price * f(33) * f(34) - f(35) * f(36)
    ];
    // Soft bound: growth slows near 1, decline slows near MIN_VALUE, so no variable freezes at a bound.
    return d.map((g, i) => g * (g > 0 ? 1 - X[i] : X[i] - MIN_VALUE));
  };
}

const axpy = (a: number[], b: number[], k: number): number[] => a.map((v, i) => v + b[i] * k);

export function solve(p: Params): Solution {
  const rhs = makeRhs(p);
  const norms = factorNorms(p);
  const m = Math.max(1, Math.round(p.substeps));
  const n = p.years * m;
  const h = 1 / n;
  let x = p.x0.map(clampX0);
  let t = 0;
  const rows: number[][] = [[...x]];
  for (let s = 0; s < n; s++) {
    const k1 = rhs(t, x);
    const k2 = rhs(t + h / 2, axpy(x, k1, h / 2));
    const k3 = rhs(t + h / 2, axpy(x, k2, h / 2));
    const k4 = rhs(t + h, axpy(x, k3, h));
    x = x.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    t += h;
    x = x.map((v) => Math.min(1, Math.max(MIN_VALUE, v))); // safety net only: the soft bound keeps x inside
    if ((s + 1) % m === 0) rows.push([...x]);
  }
  const times: number[] = [];
  const factors: number[][] = [];
  for (let y = 0; y <= p.years; y++) {
    times.push(y / p.years);
    factors.push(factorsAt(p, y / p.years, norms));
  }
  return { rows, times, factors };
}

type Range = [number, number];

// Ranges for «Заполнить случайными значениями»: factor polynomials stay positive on t∈[0,1]
// (c₀ ≥ 0.2, c₁ ≥ −0.1, c₂ ≥ 0), and influence functions stay small so products of f do not explode.
export const RANDOM_RANGES = {
  x0: [0.2, 0.8] as Range,
  factor: [[0.2, 1], [-0.1, 1], [0, 0.5]] as Range[],
  scale: [0.5, 1.5] as Range,
  coef: [[0.1, 0.5], [0, 0.5], [-0.2, 0.2], [-0.1, 0.1]] as Range[],
  k: [0.5, 1.5] as Range
};

export function randomParams(rnd: () => number = Math.random): Params {
  const r = ([a, b]: Range): number => Math.round((a + (b - a) * rnd()) * 100) / 100;
  const R = RANDOM_RANGES;
  return {
    ...defaults(),
    x0: Array.from({ length: N_VARS }, () => clampX0(r(R.x0))),
    factors: Array.from({ length: N_FACTORS }, () => R.factor.map(r) as Quad),
    scale: Array.from({ length: N_FACTORS }, () => r(R.scale)),
    coef: Array.from({ length: N_FUNCS }, () => R.coef.map(r) as Poly),
    k: Array.from({ length: 3 }, () => r(R.k))
  };
}
