import { ROSTER, byId, Fighter, Stats, Style, DIVS } from '../fighter/roster'; import type { Look } from '../fighter/model'; import type { Match } from '../combat/match'; import { clamp } from '../core/math';
/** Karyera mantig'i: reyting, mashq, shartnoma shartlari, kamarlar. Grafikadan mustaqil. */
const K = 'temir-qafas-karyera-1';
export const STAT: [keyof Stats, string][] = [['kuch', 'Kuch'], ['tezlik', 'Tezlik'], ['chidam', 'Chidam'], ['boks', 'Boks'], ['kik', 'Tepki'], ['kurash', 'Kurash'], ['grappling', 'Yer'], ['himoya', 'Himoya']];
export type TrainKind = 'qop' | 'tepki' | 'himoya' | 'kurash' | 'yer';
export const TRAIN: Record<TrainKind, { n: string; d: string; sec: number; up: (keyof Stats)[]; goal: [number, number, number]; unit: string }> = {
  qop: { n: 'Musht seriyasi', d: '25 soniyada iloji boricha ko\'p musht tekkizing', sec: 25, up: ['boks', 'tezlik'], goal: [12, 22, 32], unit: 'zarba' },
  tepki: { n: 'Tepki mashqi', d: '25 soniyada tepkilarni tekkizing', sec: 25, up: ['kik', 'kuch'], goal: [6, 11, 16], unit: 'tepki' },
  himoya: { n: 'Himoya', d: "Raqib hujum qiladi: to'sing yoki egilib qoching", sec: 25, up: ['himoya', 'chidam'], goal: [4, 8, 13], unit: 'ball' },
  kurash: { n: 'Yiqitish', d: '40 soniyada raqibni yiqiting va holatni yaxshilang', sec: 40, up: ['kurash', 'kuch'], goal: [1, 3, 5], unit: 'harakat' },
  yer: { n: "Yerda bo'g'ish", d: "35 soniyada ustidan zarba bering va bo'g'ing", sec: 35, up: ['grappling', 'chidam'], goal: [5, 10, 16], unit: 'ball' },
};
export const BELTS: { at: number; n: string }[] = [{ at: 8, n: 'Shahar kamari' }, { at: 4, n: "O'zbekiston kamari" }, { at: 0, n: 'Jahon kamari' }];
export const VENUE = ['Mahalla sport zali', 'Shahar saroyi', 'Osiyo arenasi', 'Jahon finali']; export const venueOf = (r: number) => r > 9 ? 0 : r > 5 ? 1 : r > 1 ? 2 : 3;
export interface Goal { id: string; n: string; ok: (m: Match) => boolean }
const won = (m: Match) => m.result?.winner === 0;
export const GOALS: Goal[] = [
  { id: 'r1', n: '1-raundda tugating', ok: m => won(m) && m.result!.round === 1 && !/qaror/.test(m.result!.how) }, { id: 'fin', n: "Hakamlarga qoldirmang", ok: m => won(m) && !/qaror/.test(m.result!.how) }, { id: 'kd', n: 'Nokdaun qiling', ok: m => won(m) && m.A.stats.kd > 0 }, { id: 'td', n: '3 marta yiqiting', ok: m => won(m) && m.A.stats.td >= 3 }, { id: 'sub', n: 'Taslim qildiring', ok: m => won(m) && m.result!.how === 'Taslim' }, { id: 'acc', n: 'Yarmidan ko\'p zarbangiz tegsin', ok: m => won(m) && m.A.stats.landed > m.A.stats.thrown * .5 }, { id: 'hp', n: "Boshingizni asrang: sog'lik 65% dan yuqori", ok: m => won(m) && m.A.head > 65 }, { id: 'leg', n: "Oyoqqa 10 ta tepki tekkizing", ok: m => won(m) && m.A.stats.leg >= 10 },
];
export interface Offer { id: string; rank: number; goal: string; fans: number; tag: string }
export interface Career {
  name: string; body: string; look: Look; style: Style; south: boolean; s: Stats; pts: number; xp: number; lvl: number; energy: number; left: number; rank: number; order: string[]; belts: number[]; def: number; rec: { w: number; l: number; d: number; ko: number; sub: number }; fans: number; hist: string[]; offers: Offer[]; streak: number; n: number; beat: Record<string, number>; hurt: string;
  /** joriy vazn (0 yengil, 1 o'rta, 2 og'ir), boshqa vaznlardagi saqlangan holat, butun karyeradagi kamarlar, boshqa janglar yangiliklari */
  div: number; saved: Record<number, DivState>; titles: string[]; news: string[]; moves: Record<string, number>; lostTo: string;
}
export interface DivState { rank: number; order: string[]; belts: number[]; def: number }
export const load = (): Career | null => { try { return fix(JSON.parse(localStorage.getItem(K) ?? 'null')); } catch { return null; } };
/** eski saqlangan karyerani yangi tuzilishga moslash */
function fix(c: Career | null): Career | null { if (!c) return c; if (c.div === undefined) { c.div = byId(c.body).div; c.saved = {}; c.titles = c.belts.map(i => `${DIVS[c.div].n}: ${BELTS[i].n}`); c.news = []; c.moves = {}; c.lostTo = ''; } return c; }
/** har vaznning o'z reytingi: kuchga qarab, lekin har vaznda tartib boshqacha */
function orderFor(div: number): string[] { const power = (f: Fighter) => STAT.reduce((a, [k]) => a + f.s[k], 0) + (f.div === div ? 30 : 0) + ((f.id.charCodeAt(1) * 31 + div * 17) % 23); return [...ROSTER].sort((a, b) => power(b) - power(a)).map(f => f.id); }
const rnd = (n: number) => Math.random() * n | 0; let mem: Career | null = null;
export const get = () => mem ?? (mem = load()); export const store = (c: Career | null) => { mem = c; try { c ? localStorage.setItem(K, JSON.stringify(c)) : localStorage.removeItem(K); } catch { /* saqlash yo'q */ } };
export const STYLES: [Style, string, string][] = [['bokschi', 'Bokschi', "Qo'li tez va og'ir"], ['tepuvchi', 'Kikbokschi', 'Tepkilari xavfli'], ['kurashchi', 'Kurashchi', "Yiqitib, yerda ushlaydi"], ['bjj', 'Jiu-jitsu ustasi', "Yerda bo'g'adi"], ['universal', 'Universal', "Hammasidan bor"]];
const BOOST: Record<Style, Partial<Stats>> = { bokschi: { boks: 14, kuch: 5, himoya: 3 }, tepuvchi: { kik: 15, tezlik: 5 }, kurashchi: { kurash: 15, grappling: 6, kuch: 3 }, bjj: { grappling: 17, chidam: 5 }, universal: { boks: 5, kik: 5, kurash: 5, grappling: 5, chidam: 3 } };
export function create(name: string, body: string, look: Look, style: Style): Career {
  const s: Stats = { tezlik: 64, kuch: 64, chidam: 66, kurash: 60, boks: 62, kik: 60, grappling: 58, himoya: 62, jag: 78 }; for (const k in BOOST[style]) (s as any)[k] += (BOOST[style] as any)[k];
  const div = byId(body).div, order = orderFor(div); const c: Career = { name, body, look, style, south: false, s, pts: 3, xp: 0, lvl: 1, energy: 100, left: 3, rank: 12, order, belts: [], def: 0, rec: { w: 0, l: 0, d: 0, ko: 0, sub: 0 }, fans: 120, hist: [], offers: [], streak: 0, n: 0, beat: {}, hurt: '', div, saved: {}, titles: [], news: [], moves: {}, lostTo: '' }; offers(c); store(c); return c;
}
/** Reyting: 0 = chempion. O'yinchi o'rtaga suqiladi. */
export const table = (c: Career) => { const t: (string | 'me')[] = [...c.order]; t.splice(c.rank, 0, 'me'); return t; };
export function offers(c: Career) {
  const r = c.rank, N = c.order.length, pick = <T>(a: T[]) => a[rnd(a.length)]; const g = () => pick(GOALS.filter(x => (x.id !== 'sub' || c.s.grappling > 66) && (x.id !== 'td' || c.s.kurash > 63))).id;
  const used = new Set<number>(), o: Offer[] = []; const mk = (rank: number, tag: string, m: number) => { rank = clamp(rank, 0, N - 1); if (used.has(rank)) return; used.add(rank); o.push({ id: c.order[rank], rank, goal: g(), fans: Math.round((180 + (12 - Math.min(rank, 12)) * 140) * m), tag }); };
  const rev = c.lostTo ? c.order.indexOf(c.lostTo) : -1;
  if (r === 0) { // chempion: har safar boshqa da'vogarlar (reyting har hafta o'zgaradi)
    mk(0, "Majburiy da'vogar", 1.5 + c.def * .1); mk(1 + rnd(3), "Da'vogar", 1.35 + c.def * .1);
    const star = c.order.findIndex((id, i) => i >= 4 && i <= 9 && (c.moves[id] ?? 0) >= 2); mk(star >= 0 ? star : 4 + rnd(5), 'Yangi yulduz, tez ko\'tarilyapti', 1.1);
    if (rev >= 0) mk(rev, 'Revansh', 1.6);
  } else {
    if (rev >= 0 && rev < r + 2) mk(rev, 'Revansh: hisobni tenglashtiring', 1.4);
    mk(r - 1, 'Teng kuch', 1); if (r > 3) mk(r - 3, "Xavfli, lekin tez yo'l", 1.9); else if (r > 1) mk(r - 2, "Xavfli, lekin tez yo'l", 1.6);
    if (r < N) mk(r, 'Osonroq', .55); for (let t = 0; o.length < 3 && t < 8; t++) mk(r + 1 + rnd(3), 'Qulay raqib', .7); if (o.length < 4 && r > 4) mk(r - 2 - rnd(2), 'Yuqoridagi raqib', 1.3);
  }
  c.offers = o;
}
/** boshqa jangchilar ham o'zaro jang qiladi: har hafta reyting o'zgaradi */
export function worldWeek(c: Career) {
  const L = c.order, nm = (id: string) => byId(id).name, how = () => pick3(['KO', 'TKO', 'hakamlar qarori', 'hakamlar qarori', 'taslim']), lines: string[] = [];
  for (const id in c.moves) c.moves[id] = Math.round(c.moves[id] * .5);
  for (let k = 0; k < 3; k++) {
    const i = rnd(L.length - 1), a = L[i], b = L[i + 1]; if (!b) continue; const up = Math.random() < .42; // pastdagi yutsa, o'rin almashadi
    if (up) { L[i] = b; L[i + 1] = a; c.moves[b] = (c.moves[b] ?? 0) + 2; c.moves[a] = (c.moves[a] ?? 0) - 1; lines.push(`${nm(b)} ${nm(a)}ni yengdi (${how()}) va ko'tarildi`); }
    else { c.moves[a] = (c.moves[a] ?? 0) + 1; lines.push(`${nm(a)} ${nm(b)}ni yengdi (${how()})`); }
  }
  if (c.rank !== 0 && Math.random() < .3) { const [a, b] = [L[0], L[1]]; if (Math.random() < .4) { L[0] = b; L[1] = a; lines.push(`YANGI CHEMPION: ${nm(b)} ${nm(a)}dan kamarni oldi`); } else lines.push(`Chempion ${nm(a)} kamarni himoya qildi (${nm(b)}ga qarshi)`); }
  c.news = [...lines, ...c.news].slice(0, 6);
}
const pick3 = <T>(a: T[]) => a[rnd(a.length)];
/** boshqa vaznga o'tish */
export function changeDiv(c: Career, div: number, body: string): string {
  const old = c.div, lines: string[] = []; const st: DivState = { rank: c.rank, order: c.order, belts: c.belts, def: c.def };
  if (c.rank === 0) { st.rank = 1; st.def = 0; st.belts = c.belts.filter(b => b !== 2); lines.push(`${DIVS[old].n} jahon kamari bo'shatildi.`); }
  c.saved[old] = st; const sv = c.saved[div], champ = c.titles.some(t => t.endsWith(BELTS[2].n));
  const ns: DivState = sv ?? { rank: champ ? 6 : c.rec.w >= 6 ? 8 : 10, order: orderFor(div), belts: [], def: 0 };
  c.div = div; c.body = body; c.rank = ns.rank; c.order = ns.order; c.belts = ns.belts; c.def = ns.def; c.lostTo = '';
  const dir = div - old; c.s.kuch = clamp(c.s.kuch + 4 * dir, 45, 97); c.s.tezlik = clamp(c.s.tezlik - 4 * dir, 45, 97); c.s.jag = clamp(c.s.jag + 2 * dir, 60, 95);
  c.energy = clamp(c.energy - (dir < 0 ? 35 : 15), 10, 100); c.left = 3;
  lines.push(`${DIVS[div].n}ga o'tdingiz: reytingda ${c.rank}-o'rindan boshlaysiz. ${dir > 0 ? "Kuch +4, tezlik -4" : "Tezlik +4, kuch -4, vazn tushirish kuchni oldi"}.`);
  c.news = [`${c.name} ${DIVS[div].n}ga o'tdi`, ...c.news].slice(0, 6); offers(c); store(c); return lines.join(' ');
}
/** raqib kuchi karyera bosqichiga qarab o'sadi */
export function opponent(c: Career, o: Offer): { f: Fighter; level: number } {
  const f = byId(o.id), k = clamp((12 - o.rank) / 12), again = (c.beat[o.id] ?? 0) * .02 + (c.rank === 0 ? .04 + c.def * .015 : 0); const m = .76 + .22 * k + again; const s = Object.fromEntries(Object.entries(f.s).map(([n, x]) => [n, n === 'jag' ? x : clamp(x * m, 40, 99)])) as unknown as Stats; const level = c.rank === 0 ? 4 : o.rank > 9 ? 0 : o.rank > 6 ? 1 : o.rank > 3 ? 2 : o.rank > 0 ? 3 : 4; return { f: sameWeight(c, { ...f, s, cm: f.cm }), level };
}
/** karyerada hamma raqib o'yinchi bilan bir vaznda: boshqa vazndagi jangchi shu vaznga mos gavdada chiqadi */
export function sameWeight(c: Career, f: Fighter): Fighter {
  const my = byId(c.body); if (f.div === my.div) return f;
  const pool = ROSTER.filter(x => x.div === my.div && x.id !== c.body).sort((a, x) => Math.abs(a.cm - f.cm) - Math.abs(x.cm - f.cm)), h = [...f.id].reduce((a, ch) => a + ch.charCodeAt(0), 0), b = pool.length ? pool[h % Math.min(pool.length, 3)] : my; // bo'yiga yaqin gavdalardan biri, hammasi bir xil bo'lmasin
  return { ...f, body: b.id, div: my.div, kg: b.kg, cm: b.cm, reach: b.reach };
}
export function me(c: Career): Fighter { const b = byId(c.body); return { ...b, id: 'me', body: c.body, name: c.name, nick: new Set(c.titles.filter(t => t.endsWith(BELTS[2].n))).size >= 2 ? 'Ikki vazn chempioni' : c.rank === 0 && c.def >= 3 ? 'Afsona' : c.belts.includes(2) ? 'Jahon chempioni' : c.belts.includes(1) ? "O'zbekiston chempioni" : c.belts.includes(0) ? 'Shahar chempioni' : 'Yangi nom', nat: "O'ZB", south: c.south, style: c.style, rec: `${c.rec.w}-${c.rec.l}`, s: { ...c.s }, subs: ['rnc', 'armbar', 'americana', 'kimura', 'triangle', 'guillotine'], look: c.look, desc: '' }; }
export const stars = (k: TrainKind, sc: number) => TRAIN[k].goal.filter(g => sc >= g).length;
export function trained(c: Career, k: TrainKind, sc: number) { const st = stars(k, sc), g = [.6, 1.4, 2.4, 3.6][st] * (c.energy < 35 ? .5 : 1), up = TRAIN[k].up; const a = c.s[up[0]], b = c.s[up[1]]; c.s[up[0]] = Math.min(97, a + g * (a > 85 ? .5 : 1)); c.s[up[1]] = Math.min(97, b + g * .5 * (b > 85 ? .5 : 1)); c.energy = clamp(c.energy - 24, 0, 100); c.left--; c.hurt = ''; if (c.energy < 22 && Math.random() < .45) { c.hurt = "Charchoq tufayli yengil jarohat: chidam pasaydi"; c.s.chidam = Math.max(50, c.s.chidam - 1.5); } store(c); return { st, g, up }; }
export function rest(c: Career) { c.energy = clamp(c.energy + 40, 0, 100); c.left--; c.hurt = ''; store(c); }
export interface Report { win: boolean; draw: boolean; goal: boolean; xp: number; lvlUp: number; fans: number; rank: [number, number]; belt: string | null; lines: string[] }
export function finish(c: Career, o: Offer, m: Match): Report {
  const r = m.result!, win = r.winner === 0, draw = r.winner === null, goal = win && GOALS.find(g => g.id === o.goal)!.ok(m), old = c.rank; let xp = win ? 60 + (12 - o.rank) * 6 : draw ? 30 : 22, fans = 0, belt: string | null = null; const lines: string[] = []; const fin = win && !/qaror/.test(r.how); if (fin) xp += 25; if (goal) xp += 35; const f = byId(o.id); c.n++;
  if (win) { c.rec.w++; c.streak++; c.beat[o.id] = (c.beat[o.id] ?? 0) + 1; if (/KO/.test(r.how)) c.rec.ko++; if (r.how === 'Taslim') c.rec.sub++; fans = Math.round(o.fans * (goal ? 1.6 : 1) * (fin ? 1.25 : 1) * (1 + Math.min(.5, c.streak * .05))); if (c.rank === 0) { c.def++; const k = c.order.indexOf(o.id); if (k >= 0) { c.order.splice(k, 1); c.order.splice(Math.min(c.order.length, k + 2 + rnd(3)), 0, o.id); c.moves[o.id] = -2; } } else if (o.rank < c.rank) c.rank = o.rank; /* yutqazgan da'vogar reytingda tushadi */ BELTS.forEach((b, i) => { if (c.rank <= b.at && !c.belts.includes(i)) { c.belts.push(i); belt = b.n; const t = `${DIVS[c.div].n}: ${b.n}`; if (!c.titles.includes(t)) c.titles.push(t); } }); if (o.id === c.lostTo) { c.lostTo = ''; lines.push('Revansh olindi!'); } if (c.rank === 0 && c.def === 3) lines.push("3 marta himoya! Endi sizni afsona deyishadi."); if (c.streak >= 3) lines.push(`${c.streak} ta g'alaba ketma-ket! Muxlislar ko'paymoqda.`); }
  else if (draw) { c.rec.d++; fans = Math.round(o.fans * .3); } else { c.rec.l++; c.streak = 0; c.lostTo = o.id; fans = -Math.round(c.fans * .06); const i = c.belts.indexOf(2); if (c.rank === 0) { if (i >= 0) c.belts.splice(i, 1); c.rank = 1; c.def = 0; c.order.splice(c.order.indexOf(o.id), 1); c.order.unshift(o.id); lines.push(`Jahon kamari endi ${f.name}da. Qaytarib oling!`); } else if (o.rank >= c.rank) c.rank = Math.min(12, c.rank + 1); lines.push(/KO/.test(r.how) ? "Himoyani ko'proq mashq qiling." : r.how === 'Taslim' ? "Yerdagi kurashni kuchaytiring." : "Ko'proq hujum qiling, hakamlar faollikni ko'radi."); }
  c.fans = Math.max(50, c.fans + fans); c.xp += xp; let up = 0; while (c.xp >= need(c.lvl)) { c.xp -= need(c.lvl); c.lvl++; c.pts += 3; up++; } c.hist.unshift(`${win ? "G'alaba" : draw ? 'Durang' : "Mag'lubiyat"}: ${f.name}, ${r.how}, ${r.round}-raund`); c.hist.length = Math.min(8, c.hist.length); c.energy = clamp(c.energy + 45, 0, 100); c.left = 3; worldWeek(c); offers(c); store(c); return { win, draw, goal, xp, lvlUp: up, fans, rank: [old, c.rank], belt, lines };
}
export const need = (l: number) => 80 + l * 25;
/** jangdan oldingi gaplar: raqib uslubiga mos */
const TALK: Record<Style, string[]> = { kurashchi: ["Qo'limga tushsang, matdan turolmaysan.", "Oyog'ing yerda uzoq turmaydi."], bokschi: ["Bitta zarba yetadi. Qaysi qo'lim bilan, o'zing tanla.", "Jebimdan o'tolmaysan."], tepuvchi: ["Masofani men belgilayman.", "Boshingni past tut, oyog'im tez."], bjj: ["Meni yiqit, iltimos. Yerda kutaman.", "Uch marta qarsak ursang, qo'yib yuboraman."], universal: ["Hamma narsaga tayyorman. Sen-chi?", "Rejang bo'lsa, birinchi raundda unutasan."] };
export const talk = (f: Fighter, c: Career) => (c.beat[f.id] ? "O'tgan safar omading keldi. Bu safar boshqacha bo'ladi." : TALK[f.style][(c.n + f.cm) % 2]);
