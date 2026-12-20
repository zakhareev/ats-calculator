import { FUNCS, type Params } from './model';

export interface Item { s: string; short: string; full: string }

export const VAR: Item[] = [
  { s: 'Xпроис', short: 'Происшествия', full: 'Число авиационных происшествий в год' },
  { s: 'Xстар', short: 'Старые ВС', full: 'Доля воздушных судов старше 15 лет' },
  { s: 'Xнаруш', short: 'Нарушения и ошибки', full: 'Количество нарушений и ошибок пилотов в год' },
  { s: 'Xбил', short: 'Проданные билеты', full: 'Количество проданных авиабилетов в год' },
  { s: 'Xчел', short: 'Человеческий фактор', full: 'Влияние человеческого фактора в происшествиях' },
  { s: 'Xтех', short: 'Технический фактор', full: 'Влияние технического фактора в происшествиях' },
  { s: 'Xнов', short: 'Новые ВС', full: 'Доля новых воздушных судов' },
  { s: 'Xтрен', short: 'Тренажёры', full: 'Среднее время тренировок на сертифицированных тренажёрах, дней в год' },
  { s: 'Xконтр', short: 'Контроль контрафакта', full: 'Показатель активности органов контроля за оборотом контрафакта' },
  { s: 'Xповт', short: 'Повторяемость причин', full: 'Повторяемость причин происшествий' }
];

export const FAC: Item[] = [
  { s: 'Price', short: 'Цена топлива', full: 'Стоимость авиатоплива' },
  { s: 'For', short: 'Иностранные ВС', full: 'Доля иностранных самолётов' },
  { s: 'Dol', short: 'Курс доллара', full: 'Валютный курс доллара' },
  { s: 'Covid', short: 'Covid', full: 'Влияние пандемии' },
  { s: 'Law', short: 'Нормативные акты', full: 'Количество нормативно-правовых актов, относящихся к авиации' }
];

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
export const sub = (n: number): string => String(n).split('').map((d) => SUBS[Number(d)]).join('');

export interface Preset { id: string; name: string; set: (p: Params) => void }

export const PRESETS: Preset[] = [
  { id: 'base', name: 'Базовый', set: () => {} },
  { id: 'law', name: 'Больше нормативных актов (Law ×1,3)', set: (p) => { p.scale[4] = 1.3; } },
  { id: 'price', name: 'Дорогое топливо (Price ×1,3)', set: (p) => { p.scale[0] = 1.3; } },
  { id: 'for', name: 'Больше иностранных ВС (For ×1,3)', set: (p) => { p.scale[1] = 1.3; } },
  { id: 'dol', name: 'Дорогой доллар (Dol ×1,3)', set: (p) => { p.scale[2] = 1.3; } },
  { id: 'nocovid', name: 'Без влияния Covid (Covid ×0)', set: (p) => { p.scale[3] = 0; } }
];

const xs = (i: number): string => `<i>X</i><sub>${VAR[i].s.slice(1)}</sub>`;
const fx = (k: number): string => `<i>f</i><sub>${k}</sub>(${xs(FUNCS[k - 1].arg)})`;
const prod = (...ks: number[]): string => ks.map(fx).join(' ');
const fa = (j: number): string => `<i>${FAC[j].s}</i>`;
const sum = (...js: number[]): string => '(' + js.map(fa).join(' + ') + ')';

export interface EqRow { target: number; lines: string[] }

export const EQUATIONS: EqRow[] = [
  { target: 0, lines: [`${sum(0, 1, 2)} ${prod(1, 2)}`, `− ${sum(3, 4)} ${prod(3, 4, 5)}`] },
  { target: 1, lines: [`${fa(2)} ${prod(6, 7)} − ${prod(8, 9)}`] },
  { target: 2, lines: [`${fa(1)} ${prod(10, 11, 12)} − ${fa(4)} ${prod(13)}`] },
  { target: 3, lines: [`−${sum(0, 2, 3)} ${prod(14)}`] },
  { target: 4, lines: [`${fa(1)} ${prod(15, 16)} − ${fa(4)} ${prod(17)}`] },
  { target: 5, lines: [`${fa(0)} ${prod(18, 19)} − ${fa(4)} ${prod(20, 21)}`] },
  { target: 6, lines: [`${fa(4)} ${prod(22, 23, 24, 25)}`, `− ${sum(0, 2, 3)}`] },
  { target: 7, lines: [`${fa(4)} − ${fa(3)} ${prod(26, 27, 28, 29)}`] },
  { target: 8, lines: [`${fa(4)} − ${prod(30, 31, 32)}`] },
  { target: 9, lines: [`${fa(0)} ${prod(33, 34)} − ${prod(35, 36)}`] }
];

export const eqLhs = (i: number): string => `<span class="fr"><span>d${xs(i)}</span><span>dt</span></span> =`;
