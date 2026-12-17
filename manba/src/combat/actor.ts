import { Vector3, Quaternion } from 'three';
import { P, Pose, PoseDef, STANCE, BLOCK_HIGH, BLOCK_BODY, CHECK, IDLE, WIN, mirror, mk } from '../fighter/pose';
import { Rig } from '../fighter/rig'; import { Ragdoll } from '../fighter/ragdoll'; import type { Fighter } from '../fighter/roster'; import { MOVES, Move, Zone, Limb } from './moves';
import { clamp, damp, lerp, smooth, step, wrapPi, segT, Rng } from '../core/math'; import { SIT, DOWN_BACK, DOWN_FRONT, KNEEL, SHOT, SPRAWL } from './grapdef';
export const APOTHEM = 4.35; // qafas markazidan panjaragacha (m)
export type State = 'stand' | 'shoot' | 'sprawl' | 'grapple' | 'fall' | 'down' | 'rise' | 'ko' | 'idle' | 'win' | 'sit';
export interface HitInfo { by: Actor; to: Actor; move: string; kind: string; zone: Zone; part: string; pos: Vector3; dir: Vector3; dmg: number; power: number; blocked: boolean; counter: boolean; speed: number; crit: boolean }
interface Act { m: Move; t: number; tw: number; th: number; tr: number; hitT: number; done: boolean; target: Vector3; p0: Vector3; c1: Vector3; last: Vector3; mir: boolean; limb: Limb; zone: Zone; prevC: Vector3[]; q: number; yaw0: number; buffered: string | null; spin: number }
const v = new Vector3(), w = new Vector3(), u = new Vector3(), z0 = new Vector3(), tmp = new Float32Array(P.N);
const CH_REACT = [P.hip, P.hip + 1, P.hip + 2, P.hipR, P.hipR + 1, P.hipR + 2, P.chest, P.chest + 1, P.chest + 2, P.head, P.head + 1, P.head + 2];
export class Actor {
  rig: Rig; pose: Pose; vel = new Float32Array(P.N); goal: Pose; stance: Record<string, Pose>; react = new Float32Array(P.N); rv = new Float32Array(P.N);
  state: State = 'stand'; st = 0; // holatda o'tgan vaqt
  mv = new Vector3(); move = new Vector3(); // tezlik, buyruq (dunyo, -1..1)
  opp!: Actor; act: Act | null = null; block: Zone | null = null; blockT = 0; parryT = -9; slip = 0; slipT = 0; duck = 0; dash = 0; dashCd = 0; counterT = -9; stun = 0; time = 0;
  stam = 100; stamMax = 100; head = 100; body = 100; legs = 100; daze = 0; bodyDaze = 0; rocked = 0; balance = 1; unans = 0; knock = 0; toughT = -9; fire = 0; hot = false; hotT = 0; fireHit = false; cut = 0; swell = 0; heat = 0; breath = 0;
  foot: Record<'L' | 'R', { p: Vector3; a: Vector3; b: Vector3; t: number; d: number; yaw: number }>; rag: Ragdoll | null = null; private snap: { p: Vector3[]; q: Quaternion[] } | null = null; private snapT = 0; private snapD = 0.3; private hist: Vector3[] = []; faceUp = true; koPending = false; riseFrom: Pose = KNEEL; readonly south: boolean; human = false; combo = 0; lastStrike = -9;
  stats = { thrown: 0, landed: 0, sig: 0, head: 0, body: 0, leg: 0, td: 0, tdA: 0, kd: 0, ctrl: 0, sub: 0, dmg: 0 }; rnd = { dmg: 0, ctrl: 0, kd: 0, td: 0, sub: 0 }; fouls = 0; deducted = 0; events: ((h: HitInfo) => void) | null = null; onFoot: (() => void) | null = null;
  constructor(public f: Fighter, public rng: Rng, bodyId = f.body ?? f.id) {
    this.rig = new Rig(bodyId); this.south = f.south; const M = (p: Pose) => f.south ? mirror(p) : Float32Array.from(p);
    this.stance = { st: M(STANCE), hi: M(BLOCK_HIGH), lo: M(BLOCK_BODY), ck: M(CHECK), idle: Float32Array.from(IDLE), win: Float32Array.from(WIN), shot: M(SHOT), spr: M(SPRAWL), db: Float32Array.from(DOWN_BACK), df: Float32Array.from(DOWN_FRONT), kn: M(KNEEL), sit: Float32Array.from(SIT) };
    // har kimning o'z turishi: bosimchi pastroq, tepuvchi tikroq
    const low = f.style === 'kurashchi' ? -0.045 : f.style === 'tepuvchi' ? 0.03 : 0; for (const k of ['st', 'hi', 'lo']) { this.stance[k][1] += low; if (f.style === 'tepuvchi') { this.stance[k][P.hipR] *= 0.8; } } if (f.style === 'bokschi' || f.id === 'rourke') { this.stance.st[P.handL + 1] -= f.south ? 0 : 0.05; this.stance.st[(f.south ? P.handR : P.handL) + 1] -= 0.07; }
    this.pose = Float32Array.from(this.stance.st); this.goal = this.stance.st; const mkf = () => ({ p: new Vector3(), a: new Vector3(), b: new Vector3(), t: 1, d: 0.2, yaw: 0 }); this.foot = { L: mkf(), R: mkf() };
  }
  // --- joylashtirish
  place(x: number, z: number, yaw: number, s: State = 'stand') { this.rig.root.set(x, 0, z); this.rig.yaw = yaw; this.state = s; this.st = 0; this.act = null; this.rag = null; this.snap = null; this.mv.set(0, 0, 0); this.pose.set(s === 'idle' ? this.stance.idle : s === 'sit' ? this.stance.sit : this.stance.st); this.vel.fill(0); this.react.fill(0); this.rv.fill(0); this.plant(); this.rig.solve(this.pose); }
  plant() { for (const s of ['L', 'R'] as const) { const F = this.foot[s], i = s === 'L' ? P.footL : P.footR; this.rig.toWorld(this.pose[i] * this.rig.s, 0, this.pose[i + 2] * this.rig.s, F.p); F.t = 1; F.yaw = this.rig.yaw + this.pose[s === 'L' ? P.fL : P.fR]; } }
  setState(s: State) { this.state = s; this.st = 0; }
  get free() { return this.state === 'stand' && this.stun <= 0; }
  get canAct() { return this.free && (!this.act || this.act.done && this.act.t > this.act.th + this.act.tr * 0.2); }
  get tired() { return 1 - this.stam / 100; }
  stat(k: keyof Fighter['s']) { return this.f.s[k] / 100; }
  speedK() { return (0.62 + 0.45 * this.stat('tezlik')) * (0.70 + 0.30 * smooth(this.stam / 45)) * (this.rocked > 0 ? 0.7 : 1); }
  dist() { return Math.hypot(this.opp.rig.root.x - this.rig.root.x, this.opp.rig.root.z - this.rig.root.z); }
  useStam(x: number) { const c = x * (1.55 - 0.75 * this.stat('chidam')) * (1 + (100 - this.body) / 130); this.stam = Math.max(0, this.stam - c); this.stamMax = Math.max(32, this.stamMax - c * 0.085); this.heat = clamp(this.heat + x * 0.0022); }
  // --- zarba
  strike(id: string): boolean {
    const m = MOVES[id]; if (!m) return false;
    if (!this.canAct) { if (this.act && this.free) { this.act.buffered = id; } return false; }
    const mir = this.south, limb = mir ? (m.limb.slice(0, 4) + (m.limb[4] === 'L' ? 'R' : 'L')) as Limb : m.limb; const isCombo = this.time - this.lastStrike < 0.55; this.combo = isCombo ? this.combo + 1 : 1;
    const k = 1 / this.speedK() * (isCombo && m.kind === 'musht' ? 0.86 : 1), q = (m.kind === 'tepki' || m.kind === 'tizza' ? this.stat('kik') : this.stat('boks'));
    const a: Act = { m, t: 0, tw: m.t[0] * k, th: (m.t[0] + m.t[1]) * k, tr: m.t[2] * k, hitT: -1, done: false, target: new Vector3(), p0: new Vector3(), c1: new Vector3(), last: new Vector3(), mir, limb, zone: m.zone, prevC: [], q, yaw0: this.rig.yaw, buffered: null, spin: 0 };
    a.p0.copy(this.rig.j[limb]); if (this.act) { if (this.act.limb.startsWith('foot')) this.landFoot(this.act.limb[4] as 'L' | 'R'); this.keep(); } this.act = a; this.aim(a, 1); this.block = null; this.slipT = Math.min(this.slipT, 0.08); this.lastStrike = this.time + a.th; this.stats.thrown++; this.useStam(m.stam * (this.stamMax < 60 ? 1.1 : 1)); return true;
  }
  private aim(a: Act, w0: number) {
    const O = this.opp.rig; if (a.zone === 'head') v.copy(O.j.headC); else if (a.zone === 'body') { v.copy(O.pos[2]).lerp(O.j.hips, 0.35); v.y += 0.04; if (a.m.kind === 'tepki' && a.m.contact === 'shin') v.y += 0.04; } else { const near = O.j.shinL.distanceToSquared(this.rig.root) < O.j.shinR.distanceToSquared(this.rig.root) ? 'L' : 'R'; v.copy(O.j['shin' + near]).lerp(O.j['thighA' + near], a.m.id === 'lowL' ? -0.25 : 0.35); if (a.m.id === 'lowL') v.copy(O.j['shin' + near]).lerp(O.j['foot' + near], 0.3); }
    a.target.lerp(v, w0);
  }
  private add(p: Pose, d: PoseDef, k: number, mir: boolean) {
    if (k === 0) return; const s = mir ? -1 : 1;
    const A = (i: number, x: number) => { p[i] += x * k; };
    if (d.hip) { A(0, d.hip[0] * s); A(1, d.hip[1]); A(2, d.hip[2]); }
    for (const [n, i] of [['hipR', 3], ['chest', 6], ['head', 9]] as const) { const e = d[n]; if (e) { A(i, e[0] * s); A(i + 1, e[1]); A(i + 2, e[2] * s); } }
    for (const [n, l, r] of [['handL', P.handL, P.handR], ['handR', P.handR, P.handL], ['elbL', P.elbL, P.elbR], ['elbR', P.elbR, P.elbL]] as const) { const e = d[n]; if (e) { const i = mir ? r : l; A(i, e[0] * s); A(i + 1, e[1]); A(i + 2, e[2]); } }
  }
  /** nuqta zarba yetadigan joymi: raqib tana kapsulalari bilan haqiqiy to'qnashuv */
  private collide(a: Act, pts: Vector3[], r: number): { part: string; zone: Zone; pos: Vector3; blocked: boolean } | null {
    const O = this.opp.rig, o = this.opp, s = O.s; const N = 4; let best: any = null;
    const bl = o.block !== null && o.state === 'stand' && !o.act, armR = bl ? 0.075 : 0.02;
    for (let k = 1; k <= N; k++) for (let i = 0; i < pts.length; i++) {
      const p = w.copy(a.prevC[i]).lerp(pts[i], k / N); const test = (A: Vector3, B: Vector3, R: number, part: string, zone: Zone, blocked = false) => { const t = segT(p, A, B); u.copy(A).lerp(B, t); const d = u.distanceTo(p); if (d < R * s + r && (!best || best.pri < (blocked ? 3 : part === 'headC' ? 2 : 1))) best = { part, zone, pos: p.clone(), blocked, pri: blocked ? 3 : part === 'headC' ? 2 : 1 }; };
      if (a.zone !== 'leg' && (bl || !a.m.id.startsWith('upper'))) for (const S of ['L', 'R']) test(O.j['farmA' + S], O.j['knuckle' + S], armR, 'farmA' + S, a.zone, true);
      if (a.zone === 'head' && (o.state === 'stand' || o.state === 'shoot')) test(O.j.headC, O.j.headC, 0.118, 'headC', 'head');
      if (a.zone === 'body' || a.zone === 'head' && a.t > a.tw + (a.th - a.tw) * 0.97 && a.m.contact !== 'elbow') { test(O.j.chest, O.j.neck, 0.15, 'chest', 'body'); test(O.j.hips, O.j.chest, 0.145, 'spine', 'body'); }
      if (a.zone === 'leg') for (const S of ['L', 'R']) { test(O.j['thighA' + S], O.j['shin' + S], 0.085, 'thighB' + S, 'leg'); test(O.j['shin' + S], O.j['foot' + S], 0.06, 'shin' + S, 'leg', o.block === 'leg'); }
      if (best) return best;
    }
    return best;
  }
  private contactPts(a: Act): Vector3[] {
    const S = a.limb[4], j = this.rig.j; switch (a.m.contact) { case 'knuckle': return [j['knuckle' + S].clone()]; case 'elbow': return [j['farmA' + S].clone()]; case 'knee': return [j['shin' + S].clone()]; case 'heel': return [j['foot' + S].clone(), j['toe' + S].clone()]; default: return [j['foot' + S].clone(), j['shin' + S].clone().lerp(j['foot' + S], 0.62), j['toe' + S].clone()]; }
  }
  private runAct(dt: number, p: Pose) {
    const a = this.act!; const S = this.rig.s; a.t += dt; const m = a.m, sg = a.mir ? -1 : 1, t = a.t;
    const end = a.done ? a.hitT : a.th, rt = clamp((t - end) / a.tr);
    const wW = t < a.tw ? smooth(t / a.tw) : Math.max(0, 1 - (t - a.tw) / Math.max(0.05, (a.th - a.tw) * 0.6)); const hitProg = clamp((t - a.tw * 0.55) / (a.th - a.tw * 0.55)); const hW = t <= end ? Math.pow(hitProg, 1.7) : (1 - smooth(rt)) * Math.pow(clamp((end - a.tw * 0.55) / (a.th - a.tw * 0.55)), 1.7);
    this.add(p, m.wind, wW, a.mir); this.add(p, m.hit, hW, a.mir); if (m.roll) p[P.roll + (a.limb[4] === 'L' ? 0 : 1)] += m.roll * hW * sg;
    if (m.spin) { a.spin = smooth(clamp(t / (a.th * 0.92))) * Math.PI * 2; if (t < end) { const y = -a.spin * sg, c = Math.cos(y), n = Math.sin(y); p[P.hipR] += y; for (const i of [P.kneL, P.kneR]) { const X = p[i], Z = p[i + 2]; p[i] = X * c + Z * n; p[i + 2] = -X * n + Z * c; } p[P.fL] += y; p[P.fR] += y; } }
    // tana bilan oldinga yurish
    if (t < a.th && this.dist() > 0.52) { const sp = m.lunge / a.th * (1 + 0.5 * clamp((this.dist() - 1.1) / 0.4)); this.rig.root.x += Math.sin(this.rig.yaw) * sp * dt; this.rig.root.z += Math.cos(this.rig.yaw) * sp * dt; }
    if (t < a.tw + (a.th - a.tw) * 0.35) this.aim(a, 1 - Math.exp(-(10 + 24 * a.q) * dt));
    const ov = this.rig.ov[a.limb], isLeg = a.limb.startsWith('foot');
    const ch = this.rig.toWorld(m.chamber[0] * sg * S, 0, m.chamber[2] * S, v); // tayyorgarlik nuqtasi
    if (isLeg) ch.y = m.chamber[1] * S; else { ch.sub(this.rig.root).add(a.p0); ch.y = a.p0.y + m.chamber[1] * S; }
    if (m.contact === 'elbow') { // tirsak: qo'l bukilgan, tirsak nishonga
      const up = smooth(clamp(t / a.th)) * (1 - smooth(rt)); const H = a.limb === 'handL' ? P.handL : P.handR, E = a.limb === 'handL' ? P.elbL : P.elbR; p[H] = lerp(p[H], 0.10 * sg, up); p[H + 1] = lerp(p[H + 1], 0.40, up); p[H + 2] = lerp(p[H + 2], 0.20, up); p[E] = lerp(p[E], -0.7 * sg, up); p[E + 1] = lerp(p[E + 1], 0.75, up); p[E + 2] = lerp(p[E + 2], 0.9, up); ov.w = 0;
    } else if (m.contact === 'knee') {
      const up = hW; const hj = this.rig.j['thighA' + a.limb[4]], base = w.copy(hj); base.x += Math.sin(this.rig.yaw) * lerp(-0.12, 0.26, up) * S; base.z += Math.cos(this.rig.yaw) * lerp(-0.12, 0.26, up) * S; base.y = Math.max(0.1, hj.y - lerp(0.7, 0.26, up) * S); ov.p.copy(base); ov.w = t < end ? smooth(t / (a.tw * 0.7)) : 1 - smooth(rt); const K2 = a.limb === 'footL' ? P.kneL : P.kneR; p[K2 + 1] = lerp(p[K2 + 1], 0.9, up);
    } else {
      // nishon: bo'g'im kontakt nuqtasidan orqada turadi
      const T = w.copy(a.target); const from = this.rig.j[isLeg ? (a.limb === 'footL' ? 'thighAL' : 'thighAR') : (a.limb === 'handL' ? 'uarmAL' : 'uarmAR')]; u.copy(T).sub(from).normalize();
      if (m.contact === 'knuckle') T.addScaledVector(u, -0.085 * S + 0.05); else if (m.contact === 'heel') T.addScaledVector(u, 0.04); else { // boldir bilan tepki: nishondan o'tib ketadi
        u.y = 0; T.addScaledVector(u, 0.10); T.x += Math.cos(this.rig.yaw) * -sg * (a.limb === (a.mir ? 'footL' : 'footR') ? -0.12 : 0.12) * 1; T.z += -Math.sin(this.rig.yaw) * -sg * (a.limb === (a.mir ? 'footL' : 'footR') ? -0.12 : 0.12); }
      if (t < a.tw) { const k = smooth(t / a.tw); ov.p.copy(a.p0).lerp(ch, k); ov.w = Math.max(ov.w, smooth(t / (a.tw * 0.6))); if (isLeg && k < 1) ov.p.y = lerp(a.p0.y, ch.y, Math.pow(k, 0.8)); a.c1.copy(ov.p); }
      else if (t <= end) { const k = Math.pow(clamp((t - a.tw) / (a.th - a.tw)), 1.35), q = 1 - k; const mid = z0.copy(a.c1).lerp(T, 0.55); mid.x += Math.cos(this.rig.yaw) * m.arc[0] * sg + Math.sin(this.rig.yaw) * m.arc[2]; mid.y += m.arc[1]; mid.z += -Math.sin(this.rig.yaw) * m.arc[0] * sg + Math.cos(this.rig.yaw) * m.arc[2]; ov.p.set(q * q * a.c1.x + 2 * q * k * mid.x + k * k * T.x, q * q * a.c1.y + 2 * q * k * mid.y + k * k * T.y, q * q * a.c1.z + 2 * q * k * mid.z + k * k * T.z); ov.w = 1; a.last.copy(ov.p); }
      else { ov.w = 1 - smooth(rt); ov.p.copy(a.last); if (isLeg) ov.p.y = Math.max(ov.p.y - rt * 0.2, 0.1); }
    }
    if (isLeg && rt >= 1) { const F = this.foot[a.limb[4] as 'L' | 'R']; void F; }
    if (rt >= 1) { ov.w = 0; const b = a.buffered; if (isLeg) this.landFoot(a.limb[4] as 'L' | 'R'); this.act = null; if (b) this.strike(b); }
    else if (a.done || t > a.th) { if (a.buffered && m.kind === 'musht' && rt > 0.12 && MOVES[a.buffered].limb !== m.limb) { const b = a.buffered; ov.w *= 0.5; this.keep(); this.act = null; this.strike(b); } }
  }
  private delta = new Float32Array(P.N); private resid = new Float32Array(P.N);
  /** zarba to'xtasa yoki kombo davom etsa, tana siljishi birdan yo'qolmaydi, so'nib boradi */
  private keep() { for (let i = 0; i < P.N; i++) if (i < P.footL || i >= P.roll) this.resid[i] += this.delta[i]; this.delta.fill(0); }
  private prevLimb: Limb | null = null;
  private landFoot(s: 'L' | 'R') { const F = this.foot[s]; const j = this.rig.j['foot' + s]; F.p.set(j.x, 0, j.z); F.t = 1; }
  /** solve dan keyin: kontakt tekshiruvi */
  private checkHit(dt: number) {
    const a = this.act; if (!a || a.done) return; const pts = this.contactPts(a); if (!a.prevC.length) { a.prevC = pts; return; }
    if (a.t > a.tw + (a.th - a.tw) * 0.28 && a.t < a.th + 0.05 && this.opp.state !== 'ko' && this.opp.state !== 'fall' && this.opp.state !== 'down') {
      const r = a.m.contact === 'knuckle' ? 0.05 : a.m.contact === 'shin' ? 0.06 : a.m.contact === 'elbow' ? 0.12 : 0.06; const c = this.collide(a, pts, r);
      if (c) { const sp = pts[0].distanceTo(a.prevC[0]) / dt; a.done = true; a.hitT = a.t; a.last.copy(this.rig.ov[a.limb].p); const dir = new Vector3().copy(pts[0]).sub(a.prevC[0]); if (dir.lengthSq() < 1e-8) dir.set(Math.sin(this.rig.yaw), 0, Math.cos(this.rig.yaw)); dir.normalize(); this.land(a, c, sp, dir, clamp((a.t - a.tw) / (a.th - a.tw))); }
    }
    if (!a.done && a.t > a.th + 0.05) { a.done = true; a.hitT = a.t; if (a.m.kind === 'tepki' || a.m.id === 'overhand') { this.balance = Math.max(0.35, this.balance - 0.25); } this.opp.missed(); }
    a.prevC = pts;
  }
  dodged = 0;
  missed() { if (this.slipT > 0 || this.duck > 0.3) { this.counterT = this.time; this.dodged++; this.gain(10); } }
  private land(a: Act, c: { part: string; zone: Zone; pos: Vector3; blocked: boolean }, sp: number, dir: Vector3, ext: number) {
    const o = this.opp, m = a.m; const ref = m.kind === 'tepki' ? 13 : m.kind === 'musht' ? 11 : 8; const spd = clamp(sp / ref, 0.45, 1.25), counter = this.time - this.counterT < 0.75 || (o.act !== null && !o.act.done && o.act.t > 0.05);
    let d = m.dmg * spd * (0.55 + 0.55 * ext) * (0.22 + 0.92 * this.stat('kuch')) * (0.8 + 0.25 * a.q) * (0.62 + 0.38 * smooth(this.stam / 50)) * this.rng.range(0.85, 1.15); if (counter) d *= 1.35;
    if (o.mv.dot(v.set(Math.sin(this.rig.yaw), 0, Math.cos(this.rig.yaw))) < -0.4) d *= 1.15; // raqib oldinga kelayotgan edi
    let bl = c.blocked || (o.block === c.zone && o.state === 'stand' && !o.act); const parry = bl && o.time - o.parryT < 0.2 && m.kind === 'musht';
    if (c.blocked && o.block === null) d *= 0.35; else if (bl) d *= parry ? 0 : 0.22; if (o.block === 'head' && c.zone === 'body') d *= 1.1;
    if (parry) { o.counterT = o.time; this.stun = 0.16; }
    this.fireHit = false; if (this.hot && m.power && !bl) { d *= 1.5; this.fireHit = true; this.hot = false; this.fire = 0; } else if (!bl) this.gain(d * 1.5 + (counter ? 9 : 0)); else o.gain(parry ? 14 : 2.5);
    const zone = c.zone, dmg = d; const info: HitInfo = { by: this, to: o, move: m.id, kind: m.kind, zone, part: c.part, pos: c.pos, dir, dmg, power: d, blocked: bl, counter, speed: sp, crit: false };
    o.take(info); if (!bl) { this.stats.landed++; this.stats[zone]++; if (d > 3) this.stats.sig++; } this.events?.(info);
  }
  /** jo'shqinlik: yaxshi harakatlar to'playdi, to'lganda keyingi kuchli zarba ikki barobar */
  gain(x: number) { if (this.hot) return; this.fire = clamp(this.fire + x, 0, 100); if (this.fire >= 100) { this.hot = true; this.hotT = 12; this.stam = Math.min(this.stamMax, this.stam + 22); } }
  /** zarar va javob harakati */
  take(h: HitInfo) {
    const d = h.dmg * (this.rocked > 0 ? 1.12 : 1), by = h.by; if (!this.hot) this.fire = Math.max(0, this.fire - d * 0.5); const g = this.state === 'grapple'; by.stats.dmg += d; by.rnd.dmg += d; const def = (1.16 - 0.3 * this.stat('himoya')) * 0.6 * (this.time < this.toughT ? 0.55 : 1);
    if (h.zone === 'head') { this.head = Math.max(0, this.head - d * 0.52 * def); this.daze += (by.fireHit ? 1.2 : 1) * (this.time < this.toughT ? 0.5 : 0.72) * d * (1.75 - 0.85 * this.stat('jag')) * (1 + (100 - this.head) / 130) * (this.stam < 20 ? 1.25 : 1) * (g ? 0.7 : 1); if (!h.blocked && d > 4) { this.swell = Math.min(1, this.swell + d * 0.010); if (this.rng.chance(h.kind === 'tirsak' ? 0.15 : d * 0.0045)) { this.cut = Math.min(1, this.cut + 0.12 + d * 0.012); h.crit = true; } } }
    else if (h.zone === 'body') { this.body = Math.max(0, this.body - d * 0.85 * def); this.stam = Math.max(0, this.stam - d * 0.9); this.stamMax = Math.max(30, this.stamMax - d * 0.26); this.bodyDaze += 0.7 * d * (1 + (100 - this.body) / 75) * (this.stam < 25 ? 1.3 : 1); }
    else { this.legs = Math.max(0, this.legs - d * 0.95 * 0.6); this.balance = Math.max(0.2, this.balance - d * 0.05); }
    if (!h.blocked) this.unans += d * 0.62;
    const s = Math.sin(this.rig.yaw), c = Math.cos(this.rig.yaw), lx = h.dir.x * c - h.dir.z * s, lz = h.dir.x * s + h.dir.z * c, I = clamp(0.16 + d / 7.5, 0.1, 2.4) * (h.blocked ? 0.7 : 1) * (80 / this.f.kg) ** 0.5;
    const R = this.rv; if (h.zone === 'head') { R[P.head] += (lx * 9 + (h.pos.x - this.rig.j.headC.x) * 0) * I; R[P.head + 1] -= (-lz * 8.5 - h.dir.y * -9) * -I * -1; R[P.head + 1] += lz * 2 * I; R[P.head + 2] -= lx * 7 * I; R[P.chest + 1] += lz * 2.6 * I; R[P.chest] += lx * 2.6 * I; R[P.hip + 2] += lz * 0.7 * I; R[P.hip] += lx * 0.6 * I; }
    else if (h.zone === 'body') { R[P.chest + 1] += 6.0 * I; R[P.chest + 2] -= lx * 5 * I; R[P.hip + 2] += lz * 1.5 * I; R[P.hip] += lx * 1.2 * I; R[P.head + 1] += 2.5 * I; R[P.hip + 1] -= 0.8 * I; }
    else { R[P.hip + 1] -= 1.5 * I; R[P.hip] += lx * 1.6 * I; R[P.chest + 2] += lx * 2.5 * I; R[P.hipR] += lx * 1.5 * I; }
    if (g) return; this.mv.addScaledVector(v.set(h.dir.x, 0, h.dir.z), I * (h.blocked ? 1.0 : 0.75)); if (!h.blocked) { const st = clamp(0.06 + d * 0.018, 0, 0.34); this.stun = Math.max(this.stun, st); if (this.act && !this.act.done && d > 2.6) this.cancel(); }
    if (this.state === 'shoot' && d > 5) this.daze += 8;
  }
  cancel() { const a = this.act; if (a) { if (a.limb.startsWith('foot')) this.landFoot(a.limb[4] as 'L' | 'R'); this.prevLimb = a.limb; this.keep(); this.act = null; } }
  dodge(dir: 'L' | 'R' | 'D') { if (!this.free || this.act && !this.act.done) return; this.slip = dir === 'L' ? 1 : dir === 'R' ? -1 : 0; this.duck = dir === 'D' ? 1 : 0; this.slipT = 0.42; this.block = null; this.useStam(1.2); }
  dashTo(x: number, z: number) { if (!this.canAct || this.dashCd > 0) return; const l = Math.hypot(x, z) || 1; this.mv.set(x / l * 4.2, 0, z / l * 4.2); this.dashCd = 0.7; this.useStam(2.2); }
  setBlock(zn: Zone | null) { if (zn && (this.act && !this.act.done || this.stun > 0.15)) return; if (zn && !this.block) { this.blockT = this.time; this.parryT = this.time; } this.block = zn; }
  crossfade(d: number) { this.snap = { p: this.rig.pos.map(x => x.clone()), q: this.rig.quat.map(x => x.clone()) }; this.snapT = 0; this.snapD = d; }
  // --- yiqilish
  fall(ko: boolean, dir: Vector3 | null, power: number) {
    if (this.state === 'fall' || this.state === 'ko') return; this.cancel(); this.prevLimb = null; for (const k in this.rig.ov) this.rig.ov[k].w = 0; this.rag = new Ragdoll(this.rig, this.hist, 1 / 120, v.copy(this.mv).multiplyScalar(0.5)); if (dir) { const D = new Vector3(dir.x, 0.1, dir.z).normalize(); this.rag.push('headC', D.clone().multiplyScalar(power * 3.2), 1 / 120); this.rag.push('neck', D.clone().multiplyScalar(power * 1.6), 1 / 120); this.rag.push('uarmAL', D.clone().multiplyScalar(power), 1 / 120); this.rag.push('uarmAR', D.clone().multiplyScalar(power), 1 / 120); }
    this.koPending = ko; this.setState('fall'); this.block = null; this.mv.set(0, 0, 0);
  }
  /** ragdolldan yotgan holatga o'tish */
  settle() {
    const r = this.rag!; r.hip(v); r.headDir(w); this.faceUp = r.faceUp(); this.crossfade(0.55); this.rag = null; this.rig.root.set(v.x, 0, v.z); this.rig.yaw = Math.atan2(w.x, w.z) + (this.faceUp ? Math.PI : 0); this.pose.set(this.faceUp ? this.stance.db : this.stance.df); this.vel.fill(0); this.react.fill(0); this.rv.fill(0); this.setState('down'); this.plant();
  }
  rise() { if (this.state === 'down') { if (this.faceUp) { /* orqadan: oldinga o'tirib turadi */ } this.setState('rise'); this.plant(); } }
  // --- asosiy qadam
  update(dt: number) {
    this.time += dt; this.st += dt; const S = this.rig.s; this.hist = Ragdoll.snapshot(this.rig);
    this.recover(dt);
    if (this.state === 'fall' || this.state === 'ko') { const r = this.rag!; r.step(dt, APOTHEM); r.apply(); if (this.state === 'fall' && this.st > (this.koPending ? 0.9 : 0.75) && (r.energy < 6 || this.st > 1.5)) { if (this.koPending) this.setState('ko'); else this.settle(); } return; }
    if (this.state !== 'grapple') this.locomote(dt);
    // maqsad poza
    const g = tmp; let k = 120; const st = this.stance;
    switch (this.state) {
      case 'idle': g.set(st.idle); k = 40; break; case 'win': { g.set(st.win); const b = Math.sin(this.time * 5); g[P.handL + 1] += b * 0.06; g[P.handR + 1] += b * 0.06; k = 50; break; } case 'sit': g.set(st.sit); k = 50; break;
      case 'shoot': g.set(st.shot); k = 260; break; case 'sprawl': g.set(st.spr); k = 240; break; case 'down': g.set(this.faceUp ? st.db : st.df); k = 60; break;
      case 'rise': g.set(this.st < 0.55 ? st.kn : st.st); k = 70; break; case 'grapple': g.set(this.goal); k = 70; break;
      default: {
        const b = this.block; g.set(b === 'head' ? st.hi : b === 'body' ? st.lo : b === 'leg' ? st.ck : st.st); k = b ? 420 : 190;
        // masofa va charchoq: qo'llar tushadi, nafas
        const tr = this.tired; if (!b) { g[P.handL + 1] -= tr * 0.09; g[P.handR + 1] -= tr * 0.07; } g[P.chest + 1] += tr * 0.10;
        const bob = this.time * (5.2 + 1.2 * this.stat('tezlik')), act = 1 - tr * 0.6; g[1] += Math.sin(bob * 2) * 0.008 * act - 0.01 * clamp(this.mv.length()); g[0] += Math.sin(bob) * 0.016 * act; g[P.handL + 2] += Math.sin(bob + 1) * 0.02 * act; g[P.handR + 1] += Math.sin(bob * 1.3) * 0.012 * act; g[P.head + 2] += Math.sin(bob * 0.7) * 0.03; g[P.chest] += Math.sin(bob) * 0.03 * act;
        if (this.slipT > 0) { const q = smooth(clamp(this.slipT / 0.18)) * smooth(clamp((0.42 - this.slipT) / 0.07 + 0.2)); k = 520; g[0] += this.slip * 0.17 * q; g[P.chest + 2] -= this.slip * 0.42 * q; g[1] -= (0.07 + this.duck * 0.24) * q; g[P.chest + 1] += (0.10 + this.duck * 0.30) * q; g[P.head + 1] -= this.duck * 0.25 * q; g[2] -= this.duck * 0.03; }
        if (this.rocked > 0) { const q = clamp(this.rocked); g[1] -= 0.09 * q; g[0] += Math.sin(this.time * 7) * 0.07 * q; g[P.chest + 2] += Math.sin(this.time * 5.3) * 0.15 * q; g[P.head + 1] += 0.15 * q; g[P.handL + 1] -= 0.1 * q; g[P.kneL] -= 0.3 * q * Math.sin(this.time * 9); }
        if (this.legs < 55) g[P.hipR + 2] += (this.south ? -1 : 1) * 0.07 * (1 - this.legs / 55);
      }
    }
    this.breath += dt * (1.6 + 3.4 * this.tired); if (this.state !== 'idle' || true) { const br = Math.sin(this.breath * 2) * (0.006 + 0.028 * this.tired); g[P.chest + 1] -= br; g[P.handL + 1] += br * 0.3; g[P.handR + 1] += br * 0.3; }
    for (const i of [P.hipR, P.fL, P.fR]) g[i] = this.pose[i] + wrapPi(g[i] - this.pose[i]);
    const c = 2 * Math.sqrt(k) * 0.82, o = this.pose, V = this.vel; for (let i = 0; i < P.N; i++) { if (i < 6 || i >= P.footL || true) { V[i] += ((g[i] - o[i]) * k - V[i] * c) * dt; o[i] += V[i] * dt; } }
    // tana reaksiyasi (zarba impulsi): prujina-dempfer
    const kr = 95, cr = 13; for (const i of CH_REACT) { this.rv[i] += (-this.react[i] * kr - this.rv[i] * cr) * dt; this.react[i] = clamp(this.react[i] + this.rv[i] * dt, -0.75, 0.75); }
    const p = out; p.set(o); for (const i of CH_REACT) p[i] += this.react[i];
    const rs = this.resid, ak = Math.exp(-13 * dt); for (let i = 0; i < P.N; i++) { rs[i] *= ak; p[i] += rs[i]; }
    if (this.act) { const was = this.act; pre.set(p); this.runAct(dt, p); if (this.act === was) { for (let i = 0; i < P.N; i++) this.delta[i] = p[i] - pre[i]; if (was.m.spin) this.delta[P.hipR] = wrapPi(this.delta[P.hipR]); } } else this.delta.fill(0);
    for (const l of ['handL', 'handR', 'footL', 'footR'] as const) if ((!this.act || this.act.limb !== l) && this.state !== 'grapple') { const O = this.rig.ov[l]; if (O.w > 0) O.w = Math.max(0, O.w - dt * 7); }
    if (this.state !== 'grapple' && this.state !== 'down') this.feet(dt, p);
    this.rig.solve(p); if (this.snap) this.blendSnap(dt); this.checkHit(dt); void S; void mk; void damp;
  }
  private blendSnap(dt: number) { const s = this.snap!; this.snapT += dt; const k = smooth(this.snapT / this.snapD); if (k >= 1) { this.snap = null; return; } for (let i = 0; i < s.p.length; i++) { this.rig.pos[i].lerpVectors(s.p[i], v.copy(this.rig.pos[i]), k); this.rig.quat[i].slerpQuaternions(s.q[i], Q0.copy(this.rig.quat[i]), k); } const J = this.rig.body.joints; for (const S of 'LR') this.rig.point('hand' + S, J['knuckle' + S], this.rig.j['knuckle' + S]); const e = this.rig.body.eyes[0]; this.rig.point('head', v.set(0, e.y + 0.02, e.z - 0.085), this.rig.j.headC); }
  private recover(dt: number) {
    if (this.hot) { this.hotT -= dt; if (this.hotT <= 0) { this.hot = false; this.fire = 45; } } else this.fire = Math.max(0, this.fire - dt * 0.9);
    const resting = this.state === 'stand' && !this.act, g = this.state === 'grapple'; const reg = (g ? 2.6 : resting ? (this.block ? 4.5 : this.mv.length() > 1 ? 5.0 : 7.5) : 1.6) * (0.55 + 0.7 * this.stat('chidam')) * (0.55 + 0.45 * this.body / 100);
    this.stam = Math.min(this.stamMax, this.stam + reg * dt); this.daze = Math.max(0, this.daze - dt * (6 + 5 * this.stat('chidam'))); this.bodyDaze = Math.max(0, this.bodyDaze - dt * 7); this.rocked = Math.max(0, this.rocked - dt * 0.42); this.stun = Math.max(0, this.stun - dt); this.slipT = Math.max(0, this.slipT - dt); if (this.slipT <= 0) { this.slip = 0; this.duck = 0; } this.dashCd -= dt; this.balance = Math.min(1, this.balance + dt * 0.7); this.unans = Math.max(0, this.unans - dt * 2.6); this.heat = Math.max(0, this.heat - dt * 0.0008); if (this.cut > 0) this.cut += dt * 0.0004;
  }
  private locomote(dt: number) {
    const r = this.rig; const ctrl = this.state === 'stand' && this.stun <= 0 ? (this.act && !this.act.done ? 0.25 : 1) : 0; const leg = 0.55 + 0.45 * smooth(this.legs / 60);
    const sp = (1.15 + 0.85 * this.stat('tezlik')) * leg * (0.72 + 0.28 * this.stam / 100) * (this.block ? 0.5 : 1) * (this.rocked > 0 ? 0.55 : 1); const k = this.mv.length() > 2.4 ? 7 : 11; const tx = this.move.x * sp * ctrl, tz = this.move.z * sp * ctrl; this.mv.x = damp(this.mv.x, tx, k, dt); this.mv.z = damp(this.mv.z, tz, k, dt);
    if (this.state === 'down' || this.state === 'sit' || this.state === 'idle' || this.state === 'win') { if (this.state !== 'idle' && this.state !== 'win') this.mv.set(0, 0, 0); if (this.state !== 'idle' && this.state !== 'win') return; this.mv.x = this.move.x; this.mv.z = this.move.z; if (this.state === 'idle' && this.move.lengthSq() > 0.01) r.yaw += wrapPi(Math.atan2(this.move.x, this.move.z) - r.yaw) * (1 - Math.exp(-6 * dt)); }
    r.root.x += this.mv.x * dt; r.root.z += this.mv.z * dt;
    const fights = this.state === 'stand' || this.state === 'rise' || this.state === 'sprawl' || this.state === 'shoot'; if (fights && this.opp) { const dx = this.opp.rig.root.x - r.root.x, dz = this.opp.rig.root.z - r.root.z; const turn = this.act && !this.act.done ? 4 : this.state === 'rise' ? 3 : this.rocked > 0 ? 4 : 9; r.yaw += wrapPi(Math.atan2(dx, dz) - r.yaw) * (1 - Math.exp(-turn * dt)); }
    for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, nx = Math.cos(an), nz = Math.sin(an), d = r.root.x * nx + r.root.z * nz - (APOTHEM - 0.34); if (d > 0) { r.root.x -= nx * d; r.root.z -= nz * d; } }
  }
  /** oyoqlar yerda sirpanmaydi: har biri navbat bilan qadam tashlaydi */
  private feet(dt: number, p: Pose) {
    const r = this.rig, S = r.s, sp = this.mv.length(); for (const s of ['L', 'R'] as const) {
      const F = this.foot[s], i = s === 'L' ? P.footL : P.footR, y = s === 'L' ? P.fL : P.fR, oth = this.foot[s === 'L' ? 'R' : 'L']; r.toWorld(p[i] * S, 0, p[i + 2] * S, v); const kicking = this.act?.limb === 'foot' + s; const lift = p[i + 1] > 0.2;
      if (kicking || lift) { F.t = 1; F.p.copy(v); continue; }
      const dx = v.x - F.p.x, dz = v.z - F.p.z, d = Math.hypot(dx, dz), dy = Math.abs(wrapPi(r.yaw + p[y] - F.yaw));
      if (F.t >= 1 && oth.t > 0.55 && (d > 0.10 + 0.02 * sp || dy > 0.6)) { F.t = 0; F.a.copy(F.p); F.d = clamp(0.24 - 0.035 * sp, 0.12, 0.24) / (this.rocked > 0 ? 0.8 : 1); this.onFoot?.(); }
      let h = 0; if (F.t < 1) { F.t = Math.min(1, F.t + dt / F.d); F.b.copy(v).addScaledVector(this.mv, F.d * 0.75 * (1 - F.t) + 0.05); const k = smooth(F.t); F.p.lerpVectors(F.a, F.b, k); F.yaw += wrapPi(r.yaw + p[y] - F.yaw) * k; h = Math.sin(F.t * Math.PI) * (0.035 + 0.012 * sp); }
      if (d > 0.75) F.p.copy(v); const dxr = F.p.x - r.root.x, dzr = F.p.z - r.root.z, c = Math.cos(r.yaw), sn = Math.sin(r.yaw); p[i] = (dxr * c - dzr * sn) / S; p[i + 2] = (dxr * sn + dzr * c) / S; p[i + 1] += h; p[y] = wrapPi(F.yaw - r.yaw); if (h > 0) p[y + 1] += h * 3; const A = this.act; if (A && !A.m.spin && F.t >= 1) { const tw = clamp(this.delta[P.hipR], -1.5, 1.5), rear = (s === 'R') !== this.south; if (A.limb.startsWith('foot')) p[y] += tw * 0.8; else if (rear) { p[y] += tw * 0.75; p[y + 1] += Math.abs(tw) * 0.5; p[i + 1] += Math.abs(tw) * 0.05; } else p[y] += tw * 0.35; }
    }
  }
  /** ildizni almashtirish (kurash holatiga kirish/chiqish) — ko'rinishda sakrash bo'lmaydi */
  reroot(x: number, z: number, yaw: number) {
    const r = this.rig, S = r.s, o = this.pose, dy = wrapPi(r.yaw - yaw); const cv = (i: number) => { r.toWorld(o[i] * S, 0, o[i + 2] * S, v); const dx = v.x - x, dz = v.z - z, c = Math.cos(yaw), s = Math.sin(yaw); o[i] = (dx * c - dz * s) / S; o[i + 2] = (dx * s + dz * c) / S; }; cv(P.hip); cv(P.footL); cv(P.footR);
    const rt = (i: number) => { const a = o[i], b = o[i + 2], c = Math.cos(dy), s = Math.sin(dy); o[i] = a * c + b * s; o[i + 2] = -a * s + b * c; }; rt(P.kneL); rt(P.kneR); o[P.hipR] = wrapPi(o[P.hipR] + dy); o[P.fL] = wrapPi(o[P.fL] + dy); o[P.fR] = wrapPi(o[P.fR] + dy); r.root.set(x, 0, z); r.yaw = yaw; this.vel.fill(0);
  }
  /** raund oralig'i tiklanishi */
  rest() { this.stamMax = Math.min(100, this.stamMax + 12 + 14 * this.stat('chidam')); this.stam = this.stamMax; this.head = Math.min(100, this.head + 5); this.body = Math.min(100, this.body + 6); this.legs = Math.min(100, this.legs + 4); this.daze = 0; this.bodyDaze = 0; this.rocked = 0; this.unans = 0; this.cut *= 0.6; this.rnd = { dmg: 0, ctrl: 0, kd: 0, td: 0, sub: 0 }; }
}
const pre = new Float32Array(P.N), out = new Float32Array(P.N), Q0 = new Quaternion();
