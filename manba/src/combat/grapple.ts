import { Vector3 } from 'three'; import { Actor, HitInfo } from './actor'; import { POS, PosId, SUBNAME } from './grapdef'; import { attach } from '../fighter/attach'; import { clamp, smooth, Rng, wrapPi } from '../core/math'; import type { SubId } from '../fighter/roster'; import type { Zone } from './moves';
export type GKey = 'adv' | 'esc' | 'sub' | 'up';
interface Tr { who: 'top' | 'bot'; key: GKey; to: PosId | 'stand'; swap?: boolean; name: string; p: number; t: number; st: number }
/** Holatlar grafi: kim, qaysi tugma bilan, qayerga o'ta oladi */
export const TRANS: Partial<Record<PosId, Tr[]>> = {
  clinch: [{ who: 'top', key: 'adv', to: 'body', name: 'Bel quchoqlab yiqitish', p: 0.42, t: 0.8, st: 9 }, { who: 'bot', key: 'adv', to: 'body', swap: true, name: 'Bel quchoqlab yiqitish', p: 0.42, t: 0.8, st: 9 }, { who: 'top', key: 'esc', to: 'stand', name: 'Klinchdan chiqish', p: 0.72, t: 0.5, st: 3 }, { who: 'bot', key: 'esc', to: 'stand', name: 'Klinchdan chiqish', p: 0.72, t: 0.5, st: 3 }],
  cage: [{ who: 'top', key: 'adv', to: 'td', name: "Panjarada ikki oyoqqa o'tish", p: 0.48, t: 0.9, st: 9 }, { who: 'top', key: 'esc', to: 'stand', name: "Qo'yib yuborish", p: 1, t: 0.4, st: 2 }, { who: 'bot', key: 'adv', to: 'cage', swap: true, name: 'Panjarada almashish', p: 0.40, t: 0.9, st: 7 }, { who: 'bot', key: 'esc', to: 'stand', name: 'Panjaradan chiqish', p: 0.45, t: 0.7, st: 5 }],
  guard: [{ who: 'top', key: 'adv', to: 'half', name: "Gardni o'tish", p: 0.50, t: 1.1, st: 6 }, { who: 'top', key: 'up', to: 'stand', name: 'Turib ketish', p: 1, t: 0.6, st: 3 }, { who: 'bot', key: 'adv', to: 'mount', swap: true, name: "Ag'darish (sweep)", p: 0.24, t: 1.2, st: 8 }, { who: 'bot', key: 'up', to: 'stand', name: "O'rnidan turish", p: 0.36, t: 1.1, st: 7 }],
  half: [{ who: 'top', key: 'adv', to: 'side', name: "Yon nazoratga o'tish", p: 0.46, t: 1.1, st: 6 }, { who: 'top', key: 'up', to: 'stand', name: 'Turib ketish', p: 1, t: 0.6, st: 3 }, { who: 'bot', key: 'adv', to: 'guard', swap: true, name: "Ag'darish (sweep)", p: 0.26, t: 1.2, st: 8 }, { who: 'bot', key: 'esc', to: 'guard', name: 'Gardni tiklash', p: 0.46, t: 1.0, st: 5 }, { who: 'bot', key: 'up', to: 'turtle', name: "Turtle orqali turish", p: 0.45, t: 1.0, st: 6 }],
  side: [{ who: 'top', key: 'adv', to: 'mount', name: "Mauntga o'tish", p: 0.45, t: 1.1, st: 6 }, { who: 'top', key: 'up', to: 'stand', name: 'Turib ketish', p: 1, t: 0.6, st: 3 }, { who: 'bot', key: 'esc', to: 'guard', name: 'Gardni tiklash', p: 0.36, t: 1.1, st: 6 }, { who: 'bot', key: 'up', to: 'turtle', name: 'Toshbaqaga burilish', p: 0.42, t: 1.0, st: 6 }, { who: 'bot', key: 'adv', to: 'half', name: 'Yarim gardga qaytish', p: 0.46, t: 1.0, st: 5 }],
  mount: [{ who: 'top', key: 'adv', to: 'back', name: "Orqaga o'tish", p: 0.40, t: 1.1, st: 6 }, { who: 'top', key: 'up', to: 'stand', name: 'Turib ketish', p: 1, t: 0.6, st: 3 }, { who: 'bot', key: 'adv', to: 'guard', swap: true, name: "Ko'prik va ag'darish", p: 0.22, t: 1.2, st: 9 }, { who: 'bot', key: 'esc', to: 'half', name: 'Tizza-tirsak chiqishi', p: 0.38, t: 1.1, st: 6 }, { who: 'bot', key: 'up', to: 'back', name: 'Orqa berib burilish', p: 0.7, t: 0.9, st: 4 }],
  back: [{ who: 'top', key: 'adv', to: 'mount', name: "Mauntga qaytish", p: 0.6, t: 1.0, st: 5 }, { who: 'top', key: 'up', to: 'stand', name: 'Turib ketish', p: 1, t: 0.6, st: 3 }, { who: 'bot', key: 'esc', to: 'guard', name: "Burilib gardga o'tish", p: 0.36, t: 1.1, st: 7 }, { who: 'bot', key: 'up', to: 'turtle', name: "Tizzaga ko'tarilish", p: 0.42, t: 1.0, st: 6 }, { who: 'bot', key: 'adv', to: 'guard', swap: true, name: 'Reversal', p: 0.18, t: 1.2, st: 8 }],
  turtle: [{ who: 'top', key: 'adv', to: 'back', name: 'Orqani olish', p: 0.50, t: 1.0, st: 6 }, { who: 'top', key: 'up', to: 'stand', name: 'Turib ketish', p: 1, t: 0.5, st: 3 }, { who: 'bot', key: 'up', to: 'stand', name: "O'rnidan turish", p: 0.52, t: 1.0, st: 6 }, { who: 'bot', key: 'esc', to: 'guard', name: 'Gardga burilish', p: 0.6, t: 0.9, st: 4 }, { who: 'bot', key: 'adv', to: 'guard', swap: true, name: 'Reversal', p: 0.20, t: 1.1, st: 8 }],
};
export const SUBS: Partial<Record<PosId, { top: SubId[]; bot: SubId[] }>> = {
  back: { top: ['rnc'], bot: [] }, turtle: { top: ['rnc'], bot: [] }, mount: { top: ['armbar', 'americana'], bot: [] }, side: { top: ['americana', 'kimura'], bot: [] }, half: { top: ['kimura'], bot: ['kimura', 'guillotine'] }, guard: { top: [], bot: ['triangle', 'armbar', 'guillotine', 'kimura'] }, clinch: { top: ['guillotine'], bot: ['guillotine'] }, cage: { top: [], bot: ['guillotine'] },
};
export interface SubState { id: SubId; att: Actor; def: Actor; lock: number; esc: number; t: number; mark: number; dir: number; zone: number; zw: number; from: PosId; last: string; lastT: number; done: 'tap' | 'esc' | null }
interface GStrike { by: Actor; hand: 'handL' | 'handR'; t: number; dur: number; kind: 'musht' | 'tirsak' | 'tizza'; zone: Zone; done: boolean; p0: Vector3; tgt: Vector3 }
const v = new Vector3(), w = new Vector3();
export class Grapple {
  root = new Vector3(); yaw = 0; s = 1; pos: PosId; t = 0; tr: { d: Tr; by: Actor; t: number; ok: boolean; counter: boolean; decided: boolean } | null = null; sub: SubState | null = null; strikes: GStrike[] = []; cd = new Map<Actor, number>(); scd = new Map<Actor, number>(); guardOf = new Map<Actor, Zone | null>(); idle = 0; over = false; wide = false; seq: { to: PosId; t: number } | null = null; msg: (s: string, by: Actor) => void = () => {}; events: (h: HitInfo) => void = () => {}; blend = 0; control = 0.5; private posture = new Map<Actor, number>();
  constructor(public top: Actor, public bot: Actor, pos: PosId, yaw: number, at: Vector3, private rng: Rng) {
    this.pos = pos; this.yaw = yaw; this.root.copy(at); for (const a of [top, bot]) { a.cancel(); a.crossfade(0.28); a.reroot(at.x, at.z, yaw); a.setState('grapple'); a.block = null; a.rag = null; this.cd.set(a, 0.5); this.scd.set(a, 0.4); this.guardOf.set(a, null); this.posture.set(a, 0); } this.s = (top.rig.s + bot.rig.s) / 2; this.goals();
  }
  toWorld(x: number, y: number, z: number, o: Vector3) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(this.root.x + x * c + z * s, y, this.root.z - x * s + z * c); }
  role(a: Actor) { return a === this.top ? 'top' : 'bot'; } other(a: Actor) { return a === this.top ? this.bot : this.top; }
  get def() { return POS[this.pos]; } get ground() { return this.def.ground; }
  private goals() { const d = this.def; this.top.goal = d.top; this.bot.goal = d.bot; this.blend = 0; }
  set(p: PosId, swap = false) { if (swap) { const t = this.top; this.top = this.bot; this.bot = t; const d = this.yaw + Math.PI; // rollar almashganda ramka buriladi
      this.yaw = wrapPi(d); for (const a of [this.top, this.bot]) a.reroot(this.root.x, this.root.z, this.yaw); }
    this.pos = p; this.t = 0; this.strikes = []; this.goals(); this.idle = 0; for (const a of [this.top, this.bot]) { this.scd.set(a, Math.max(0.35, this.scd.get(a)!)); } }
  /** mavjud harakatlar (interfeys va AI uchun) */
  options(a: Actor) { return (TRANS[this.pos] ?? []).filter(x => x.who === this.role(a)); }
  subOptions(a: Actor): SubId[] { const s = SUBS[this.pos]; if (!s) return []; return s[this.role(a)].filter(x => a.f.subs.includes(x)); }
  busy(a: Actor) { return !!this.tr || !!this.sub || !!this.seq || (this.cd.get(a) ?? 0) > 0; }
  attempt(a: Actor, key: GKey): boolean {
    if (this.busy(a)) return false; if (key === 'sub') return this.startSub(a); const d = this.options(a).find(x => x.key === key); if (!d) return false; const o = this.other(a);
    const skill = (a.stat('grappling') * 0.5 + a.stat('kurash') * 0.5) - (o.stat('grappling') * 0.5 + o.stat('kurash') * 0.5); let p = d.p; if (p < 1) p = clamp(p + skill * 1.1 + (a.stam - o.stam) * 0.0035 + (o.daze + (o.rocked > 0 ? 25 : 0)) * 0.005 - (a.rocked > 0 ? 0.15 : 0) + (d.who === 'bot' ? 0.15 + (this.other(a).stam < 30 ? 0.08 : 0) : 0), 0.05, 0.92);
    this.tr = { d, by: a, t: 0, ok: this.rng.chance(p), counter: false, decided: false }; a.useStam(d.st); this.idle = 0; a.unans *= 0.5; this.msg(d.name, a); return true;
  }
  /** himoyachi to'g'ri paytda bossa o'tishni to'xtatadi */
  defend(a: Actor): boolean { const t = this.tr; if (t && t.by !== a && !t.decided && t.d.p < 1) { const k = t.t / t.d.t; if (k > 0.15 && k < 0.6 && !t.counter) { t.counter = true; if (this.rng.chance(0.62 + (a.stat('grappling') - t.by.stat('grappling')) * 0.8)) t.ok = false; a.useStam(2); return true; } } return false; }
  strike(a: Actor, kind: 'musht' | 'tirsak' | 'tizza', side: 'L' | 'R', zone: Zone): boolean {
    if (this.sub || this.seq || (this.scd.get(a) ?? 0) > 0) return false; if (this.tr && this.tr.by === a) return false; const r = this.role(a); if (this.ground && r === 'bot' && (this.pos === 'back' || this.pos === 'turtle')) return false; if (kind === 'tizza' && (this.ground && !(r === 'top' && (this.pos === 'side' || this.pos === 'turtle')))) return false; if (kind === 'tizza' && this.ground) zone = 'body';
    const sp = a.speedK(); const dur = (kind === 'musht' ? 0.34 : 0.40) / sp; a.useStam(kind === 'musht' ? 2.6 : 3.6); a.stats.thrown++; this.scd.set(a, dur * 1.25); this.strikes.push({ by: a, hand: side === 'L' ? 'handL' : 'handR', t: 0, dur, kind, zone, done: false, p0: a.rig.j['hand' + side].clone(), tgt: new Vector3() }); this.guardOf.set(a, null); this.idle = Math.max(0, this.idle - 2); return true;
  }
  block(a: Actor, z: Zone | null) { this.guardOf.set(a, z); }
  private startSub(a: Actor) {
    const o = this.subOptions(a); if (!o.length) return false; const id = this.rng.pick(o), d = this.other(a); this.sub = { id, att: a, def: d, lock: 14 + 14 * a.stat('grappling') + d.daze * 0.12, esc: 8, t: 0, mark: 0, dir: 1, zone: 0.5, zw: 0.2, from: this.pos, last: '', lastT: -9, done: null }; a.useStam(7); a.stats.sub++; a.rnd.sub++; this.strikes = []; this.msg(SUBNAME[id], a); this.idle = 0;
    if (id === 'armbar') { if (this.role(a) === 'bot') this.set('armbar', true); else this.set('armbar'); } else if (id === 'triangle') this.set('triangle'); else if (id === 'guillotine' && !this.ground) { if (this.role(a) === 'top') this.set('guilS', true); else this.set('guilS'); } else if (id === 'rnc' && this.pos === 'turtle') this.set('back'); this.newZone(); return true;
  }
  private newZone() { const s = this.sub!; s.zone = this.rng.range(0.2, 0.8); }
  /** submission mini-o'yini: belgi zonada bo'lganda bosish */
  press(a: Actor, quality?: number) {
    const s = this.sub; if (!s || s.done) return; const q = quality ?? (Math.abs(s.mark - s.zone) < s.zw / 2 ? 1 : -0.5); const att = a === s.att, me = a.stat('grappling'), op = this.other(a).stat('grappling'); const k = (11 + 9 * me - 5 * op) * (0.55 + 0.45 * a.stam / 100); if (q > 0) { if (att) { s.lock += k * 0.74 * q * (1.05 - 0.38 * s.def.stam / 100); s.esc = Math.max(0, s.esc - 3); } else { s.esc += k * 1.12 * q; s.lock = Math.max(5, s.lock - 3); } a.useStam(1.6); if (quality === undefined) this.newZone(); } else { if (att) s.lock = Math.max(4, s.lock - 4); else s.esc = Math.max(0, s.esc - 4); a.useStam(1); }
    s.last = q > 0 ? 'ok' : 'miss'; s.lastT = s.t;
  }
  update(dt: number) {
    this.t += dt; this.blend = Math.min(1, this.blend + dt * 2.4); this.idle += dt; for (const m of [this.cd, this.scd]) for (const [k, x] of m) m.set(k, x - dt); const T = this.top, B = this.bot; T.rnd.ctrl += this.ground || this.pos === 'cage' ? dt : 0; if (this.ground || this.pos === 'cage') T.stats.ctrl += dt;
    if (this.seq) { this.seq.t -= dt; if (this.seq.t <= 0) { const n = this.seq.to; this.seq = null; this.set(n); this.cd.set(T, 0.7); this.cd.set(B, 0.8); } }
    if (this.tr) this.runTr(dt); if (this.sub) this.runSub(dt);
    // markaz mat ichida qolsin; panjara holatida panjaraga surish
    const lim = this.pos === 'cage' ? 4.35 - 0.30 : this.ground ? 3.55 : 3.7; for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, nx = Math.cos(an), nz = Math.sin(an), d = this.root.x * nx + this.root.z * nz - lim; if (d > 0) { this.root.x -= nx * d * Math.min(1, dt * 6); this.root.z -= nz * d * Math.min(1, dt * 6); } }
    const d = this.def; for (const a of [T, B]) { a.rig.root.set(this.root.x, 0, this.root.z); a.rig.yaw = this.yaw; } 
    const post = (a: Actor, x: number) => { const p = this.posture.get(a)!; this.posture.set(a, p + (x - p) * Math.min(1, dt * 12)); };
    post(T, this.strikes.some(s => s.by === T) && this.ground && this.pos !== 'side' ? 1 : 0); post(B, 0);
    // qo'llar: nazorat nuqtalari, blok, zarba
    for (const [a, o, at] of [[T, B, d.aTop], [B, T, d.aBot]] as const) { const bl = this.guardOf.get(a); const blockPose = bl && a === B && this.pos !== 'back' && this.pos !== 'turtle'; attach(a.rig, o.rig, blockPose || (a === B && this.pos === 'mount') ? {} : this.subAtt(a) ?? at, this, smooth(this.blend) * 0.95); }
    this.runStrikes(dt);
    const wob = Math.sin(this.t * 2.1) * 0.012, p = this.posture.get(T)!; for (const a of [T, B]) { const g = a === T ? d.top : d.bot; const c = gp[a === T ? 0 : 1]; c.set(g); c[4] += wob * (a === T ? 1 : -0.6); c[0] += Math.sin(this.t * 1.3 + (a === T ? 0 : 1)) * 0.008; if (a === T && p > 0.01) { c[4] -= 0.42 * p * (c[4] > 0.5 ? 1 : 0.3); c[7] += 0.1 * p; c[1] += 0.05 * p; c[10] += 0.35 * p; }
      const t = this.tr; if (t && t.d.to !== 'stand') { const k = Math.sin(clamp(t.t / t.d.t) * Math.PI) * 0.38; const to = POS[t.d.to as PosId], tg = t.d.swap ? g : a === T ? to.top : to.bot; if (!t.d.swap) for (let i = 0; i < c.length; i++) { let dv = tg[i] - c[i]; if (i === 3 || i === 36 || i === 38) dv = wrapPi(dv); c[i] += dv * k; } else { c[5] += (a === T ? 1 : -1) * k * 0.7; c[1] += k * 0.12; } } else if (t) { c[1] += 0.08 * Math.sin(clamp(t.t / t.d.t) * Math.PI); }
      const gl = this.guardOf.get(a); if (gl && a === B) { const hi = gl === 'head'; c[12] = 0.085; c[13] = hi ? 0.42 : 0.20; c[14] = 0.20; c[15] = -0.085; c[16] = hi ? 0.42 : 0.20; c[17] = 0.20; }
      if (this.sub) { const q = this.sub.lock / 100, j = Math.sin(this.t * 17) * 0.02 * q; c[7] += j; c[10] += j * 2 + (a === this.sub.def ? 0.2 * q : 0); c[4] += j; } a.goal = c; }
  }
  private subAtt(a: Actor) { const s = this.sub; if (!s) return null; const att = a === s.att; if (s.id === 'rnc') return att ? { handL: ['neck', -0.02, 0.02, 0.095] as [string, number, number, number], handR: ['head', 0.02, 0.12, -0.10] as [string, number, number, number] } : { handL: ['G', -0.05, 0.30, -0.62] as [string, number, number, number], handR: ['G', 0.05, 0.30, -0.62] as [string, number, number, number] };
    if (s.id === 'kimura' || s.id === 'americana') { const up = s.id === 'americana'; const g: [string, number, number, number] = up ? ['G', 0.42, 0.10, -0.66] : ['G', 0.40, 0.10, -0.12]; const top = att === (a === this.top); void top; const vs: [string, number, number, number] = att ? ['handL', 0.02, 0.03, 0.03] : g; return att ? { handL: ['handL', 0.02, 0.03, 0.03] as [string, number, number, number], handR: ['farmAL', 0.0, 0.04, 0.02] as [string, number, number, number] } : { handL: vs }; }
    if (s.id === 'guillotine' && this.ground) return att ? { handL: ['neck', 0.01, 0.02, 0.10] as [string, number, number, number], handR: ['neck', -0.03, 0, 0.10] as [string, number, number, number] } : null; return null; }
  private runTr(dt: number) {
    const t = this.tr!; t.t += dt; const k = t.t / t.d.t; if (!t.decided && k > 0.62) { t.decided = true; if (!t.ok) this.msg(t.counter ? "To'sildi!" : 'Muvaffaqiyatsiz', this.other(t.by)); } if (k < 1) return; const by = t.by, op = this.other(by); this.tr = null; this.cd.set(by, t.ok ? 0.8 : 1.5); this.cd.set(op, t.ok ? 0.9 : 0.35); if (!t.ok) return;
    if (t.d.to === 'stand') { this.over = true; return; } if (t.d.to === 'body' || t.d.to === 'td') { this.set(t.d.to, t.d.swap); by.stats.tdA++; by.stats.td++; by.rnd.td++; this.seq = { to: this.landing(by, op), t: 0.62 }; return; } this.set(t.d.to, t.d.swap);
  }
  landing(a: Actor, d: Actor): PosId { const k = a.stat('kurash') - d.stat('grappling') * 0.8 + this.rng.range(-0.15, 0.25); return k > 0.28 ? 'side' : k > 0.16 ? 'half' : 'guard'; }
  private runSub(dt: number) {
    const s = this.sub!; if (s.done) return; s.t += dt; s.mark += s.dir * dt * (0.85 + s.t * 0.03); if (s.mark > 1) { s.mark = 1; s.dir = -1; } if (s.mark < 0) { s.mark = 0; s.dir = 1; } s.zw = this.wide ? 0.32 : 0.2; s.lock -= dt * 1.0; s.esc += dt * (1.2 + s.def.stat('grappling')); s.att.stam = Math.max(0, s.att.stam - dt * 2.2); s.def.stam = Math.max(0, s.def.stam - dt * 1.6);
    if (s.lock >= 100) { s.done = 'tap'; this.msg("Taslim!", s.att); } else if (s.esc >= 100 || s.lock <= 0) { s.done = 'esc'; const at = s.att, df = s.def; this.msg("Qutuldi!", df); this.sub = null; if (this.pos === 'guilS') { this.over = true; } else if (this.pos === 'armbar') this.set('guard', false); else if (this.pos === 'triangle') this.set('guard'); else if (s.id === 'rnc') this.set('turtle'); this.cd.set(at, 1.8); this.cd.set(df, 0.5); }
  }
  private runStrikes(dt: number) {
    for (const s of this.strikes) { s.t += dt; const a = s.by, o = this.other(a), R = a.rig, k = s.t / s.dur; const S = s.hand[4]; if (s.kind === 'tizza') { const foot = s.hand === 'handL' ? 'footL' : 'footR'; const ov = R.ov[foot]; const up = Math.sin(clamp(k) * Math.PI); const tgt = v.copy(o.rig.j.hips).lerp(o.rig.j.chest, s.zone === 'head' ? 1 : 0.4); const hip = w.copy(R.j['thighA' + S]); ov.p.copy(R.j['foot' + S]); const dir = tgt.clone().sub(hip).setY(0).normalize(); const base = hip.clone().addScaledVector(dir, this.ground ? 0.1 : -0.02); base.y = Math.max(0.12, hip.y - 0.34); ov.p.copy(base); ov.w = up * 0.95; if (!s.done && k > 0.5) this.impact(s); if (k >= 1) ov.w = 0; continue; }
      const ov = R.ov[s.hand], tp = s.zone === 'head' ? o.rig.j.headC : v.copy(o.rig.j.chest).lerp(o.rig.j.hips, 0.3); const up = new Vector3().copy(R.j['uarmA' + S]).addScaledVector(new Vector3(0, 1, 0), this.ground && a === this.top ? 0.22 : 0.02); const back = new Vector3().copy(R.j.chest).sub(tp).setY(0).normalize().multiplyScalar(0.12); up.add(back); const d = new Vector3().copy(tp).sub(R.j['uarmA' + S]).normalize(); s.tgt.copy(tp).addScaledVector(d, -0.17);
      if (k < 0.45) { ov.p.copy(s.p0).lerp(up, smooth(k / 0.45)); ov.w = 1; } else if (k < 0.68) { const q = (k - 0.45) / 0.23; ov.p.copy(up).lerp(s.tgt, q * q); ov.w = 1; } else { const q = smooth((k - 0.68) / 0.32); ov.p.copy(s.tgt).lerp(s.p0, q); ov.w = 1 - q * 0.3; } if (!s.done && k >= 0.66) this.impact(s); }
    this.strikes = this.strikes.filter(s => s.t < s.dur);
  }
  private impact(s: GStrike) {
    s.done = true; const a = s.by, o = this.other(a), top = a === this.top; const base = s.kind === 'musht' ? 5.2 : s.kind === 'tirsak' ? 6.6 : 6.8; const posK = !this.ground ? 0.72 : top ? ({ guard: 0.72, half: 0.85, side: 0.82, mount: 1.2, back: 0.85, turtle: 0.8 } as any)[this.pos] ?? 0.6 : 0.34; let d = base * posK * (0.45 + 0.65 * a.stat('kuch')) * (0.6 + 0.4 * smooth(a.stam / 50)) * this.rng.range(0.8, 1.2); const g = this.guardOf.get(o); const bl = g === s.zone || (!g && this.rng.chance(0.18 + 0.15 * o.stat('himoya'))) || this.rng.chance(0.08); if (bl) d *= 0.22;
    const dir = new Vector3().copy(s.tgt).sub(a.rig.j['uarmA' + s.hand[4]]).normalize(); const part = s.zone === 'head' ? 'headC' : 'chest'; const pos = s.zone === 'head' ? o.rig.j.headC.clone().addScaledVector(dir, -0.11) : s.tgt.clone().addScaledVector(dir, 0.08);
    const h: HitInfo = { by: a, to: o, move: 'gnp', kind: s.kind, zone: s.zone, part, pos, dir, dmg: d, power: d * 0.8, blocked: bl, counter: false, speed: 7, crit: false }; o.take(h); if (!bl) { a.stats.landed++; a.stats[s.zone]++; if (d > 3) a.stats.sig++; } this.events(h);
  }
  release(): void { for (const a of [this.top, this.bot]) for (const k in a.rig.ov) a.rig.ov[k].w *= 0.6; }
}
const gp = [new Float32Array(42), new Float32Array(42)];
