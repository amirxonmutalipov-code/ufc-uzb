import { ROSTER, byId, Fighter } from '../fighter/roster';
/** Turnir: 8 jangchi, chorak final, yarim final, final. O'yinchidan boshqa janglar kuchga qarab hisoblanadi. */
export interface Tour { div: number; me: string; R: string[][]; how: string[][]; out: boolean }
const power = (f: Fighter) => Object.entries(f.s).reduce((a, [k, v]) => a + (k === 'jag' ? 0 : v), 0);
/** boshqa vazndagi jangchi turnir vazniga mos gavdada chiqadi */
export function weightTo(f: Fighter, div: number): Fighter {
  if (f.div === div) return f; const pool = ROSTER.filter(x => x.div === div).sort((a, x) => Math.abs(a.cm - f.cm) - Math.abs(x.cm - f.cm)), h = [...f.id].reduce((a, c) => a + c.charCodeAt(0), 0), b = pool[h % Math.min(pool.length, 3)];
  return { ...f, body: b.id, div: b.div, kg: b.kg, cm: b.cm, reach: b.reach };
}
export function newTour(div: number, me: string): Tour {
  const rest = ROSTER.filter(f => f.id !== me).sort((a, b) => (b.div === div ? 1 : 0) - (a.div === div ? 1 : 0) || Math.random() - .5).slice(0, 7).map(f => f.id);
  const R0 = [me, ...rest].sort(() => Math.random() - .5); return { div, me, R: [R0], how: [], out: false };
}
export const stage = (t: Tour) => t.R.length - 1; export const STAGE = ['Chorak final', 'Yarim final', 'Final'];
export function foe(t: Tour): string | null { const r = t.R[stage(t)], i = r.indexOf(t.me); return t.out || i < 0 || r.length < 2 ? null : r[i ^ 1]; }
const HOW = ['KO', 'TKO', 'Hakamlar qarori', 'Hakamlar qarori', 'Taslim'];
/** o'yinchi jangi natijasi bilan bosqichni yopish */
export function advance(t: Tour, meWon: boolean, myHow: string) {
  const r = t.R[stage(t)], nx: string[] = [], hw: string[] = [];
  for (let i = 0; i < r.length; i += 2) { const a = r[i], b = r[i + 1]; let w: string, h: string; if (a === t.me || b === t.me) { w = meWon ? t.me : a === t.me ? b : a; h = myHow; } else { const p = 1 / (1 + Math.exp(-(power(byId(a)) - power(byId(b))) / 30)); w = Math.random() < p ? a : b; h = HOW[Math.random() * HOW.length | 0]; } nx.push(w); hw.push(h); }
  t.how.push(hw); t.R.push(nx); if (!meWon) { t.out = true; while (t.R[t.R.length - 1].length > 1) advance(t, false, ''); }
}
export const champ = (t: Tour) => { const l = t.R[t.R.length - 1]; return l.length === 1 ? l[0] : null; };
