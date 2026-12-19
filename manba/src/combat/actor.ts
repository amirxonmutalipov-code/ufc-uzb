import { Vector3, Quaternion } from 'three';
import { P, Pose, PoseDef, STANCE, BLOCK_HIGH, BLOCK_BODY, CHECK, IDLE, WIN, mirror, mk } from '../fighter/pose';
import { Rig } from '../fighter/rig'; import { BI } from '../fighter/bodydata'; import { Ragdoll } from '../fighter/ragdoll'; import type { Fighter } from '../fighter/roster'; import { MOVES, Move, Zone, Limb } from './moves';
import { clamp, damp, lerp, smooth, step, wrapPi, segT, Rng } from '../core/math'; import { SIT, DOWN_BACK, DOWN_FRONT, KNEEL, SHOT, SPRAWL } from './grapdef';
import { clipOf, sample, PRE, POST, STRIDE } from '../fighter/motion';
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
    this.lx = (f.id.charCodeAt(0) * 7 + f.id.length * 13) % 60; this.pose = Float32Array.from(this.stance.st); this.goal = this.stance.st; const mkf = () => ({ p: new Vector3(), a: new Vector3(), b: new Vector3(), t: 1, d: 0.2, yaw: 0 }); this.foot = { L: mkf(), R: mkf() };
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
    const k = 1 / this.speedK() * (isCombo ? m.kind === 'musht' ? 0.86 : 0.93 : 1), q = (m.kind === 'tepki' || m.kind === 'tizza' ? this.stat('kik') : this.stat('boks'));
    const a: Act = { m, t: 0, tw: m.t[0] * k, th: (m.t[0] + m.t[1]) * k, tr: m.t[2] * k, hitT: -1, done: false, target: new Vector3(), p0: new Vector3(), c1: new Vector3(), last: new Vector3(), mir, limb, zone: m.zone, prevC: [], q, yaw0: this.rig.yaw, buffered: null, spin: 0 };
    if (m.clip) { a.tw *= 1.2; a.th = a.tw + m.t[1] * k * 1.06; a.tr *= m.kind === 'tepki' ? 1.25 : 1.4; } a.p0.copy(this.rig.j[limb]); if (this.act) { if (this.act.limb.startsWith('foot')) this.landFoot(this.act.limb[4] as 'L' | 'R'); this.keep(); } this.act = a; this.aim(a, 1); this.block = null; this.slipT = Math.min(this.slipT, 0.08); this.lastStrike = this.time + a.th; this.stats.thrown++; this.useStam(m.stam * (this.stamMax < 60 ? 1.1 : 1)); return true;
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
    const bl = o.block !== null && o.state === 'stand' && !o.act, armR = bl ? 0.075 : -0.012;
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
    const clip = m.clip ? clipOf(m.clip, a.mir) : null, kick = !!clip && a.limb.startsWith('foot');
    if (clip) this.real(a, p, clip, t, end, rt, kick, dt); else { this.add(p, m.wind, wW, a.mir); this.add(p, m.hit, hW, a.mir); }
    if (m.roll) p[P.roll + (a.limb[4] === 'L' ? 0 : 1)] += m.roll * hW * sg;
    if (m.spin && !clip) { a.spin = smooth(clamp(t / (a.th * 0.92))) * Math.PI * 2; if (t < end) { const y = -a.spin * sg, c = Math.cos(y), n = Math.sin(y); p[P.hipR] += y; for (const i of [P.kneL, P.kneR]) { const X = p[i], Z = p[i + 2]; p[i] = X * c + Z * n; p[i + 2] = -X * n + Z * c; } p[P.fL] += y; p[P.fR] += y; } }
    // tana bilan oldinga yurish
    if (t < a.th && this.dist() > 0.52) { const sp = m.lunge / a.th * (1 + 0.5 * clamp((this.dist() - 1.1) / 0.4)); this.rig.root.x += Math.sin(this.rig.yaw) * sp * dt; this.rig.root.z += Math.cos(this.rig.yaw) * sp * dt; }
    if (t < a.tw + (a.th - a.tw) * 0.35) this.aim(a, 1 - Math.exp(-(10 + 24 * a.q) * dt));
    const ov = this.rig.ov[a.limb], isLeg = a.limb.startsWith('foot');
    const ch = this.rig.toWorld(m.chamber[0] * sg * S, 0, m.chamber[2] * S, v); // tayyorgarlik nuqtasi
    if (isLeg) ch.y = m.chamber[1] * S; else { ch.sub(this.rig.root).add(a.p0); ch.y = a.p0.y + m.chamber[1] * S; }
    if (m.contact === 'elbow') { // tirsak: qo'l bukilgan, tirsak nishonga
      const up = smooth(clamp(t / a.th)) * (1 - smooth(rt)); const H = a.limb === 'handL' ? P.handL : P.handR, E = a.limb === 'handL' ? P.elbL : P.elbR; const sd = a.limb[4], sgE = sd === 'L' ? 1 : -1; u.copy(a.target).sub(this.rig.j['uarmA' + sd]); u.y += 0.05; u.normalize().applyQuaternion(Q0.copy(this.rig.quat[BI.chest]).invert()); // tirsak uchi nishonga qarab chiqadi
      p[H] = lerp(p[H], -0.02 * sgE, up); p[H + 1] = lerp(p[H + 1], 0.36, up); p[H + 2] = lerp(p[H + 2], 0.17, up); p[E] = lerp(p[E], u.x + 0.25 * sgE * (1 - up), up); p[E + 1] = lerp(p[E + 1], u.y, up); p[E + 2] = lerp(p[E + 2], u.z, up); ov.w = 0;
    } else if (m.contact === 'knee') {
      const up = hW; const hj = this.rig.j['thighA' + a.limb[4]], base = w.copy(hj); base.x += Math.sin(this.rig.yaw) * lerp(-0.12, 0.26, up) * S; base.z += Math.cos(this.rig.yaw) * lerp(-0.12, 0.26, up) * S; base.y = Math.max(0.1, hj.y - lerp(0.7, 0.26, up) * S); ov.p.copy(base); ov.w = t < end ? smooth(t / (a.tw * 0.7)) : 1 - smooth(rt); const K2 = a.limb === 'footL' ? P.kneL : P.kneR; p[K2 + 1] = lerp(p[K2 + 1], 0.9, up);
    } else {
      // nishon: bo'g'im kontakt nuqtasidan orqada turadi
      const T = w.copy(a.target); const from = this.rig.j[isLeg ? (a.limb === 'footL' ? 'thighAL' : 'thighAR') : (a.limb === 'handL' ? 'uarmAL' : 'uarmAR')]; u.copy(T).sub(from).normalize();
      if (m.contact === 'knuckle') T.addScaledVector(u, -0.085 * S + 0.05); else if (m.contact === 'heel') T.addScaledVector(u, 0.04); else { // boldir bilan tepki: nishondan o'tib ketadi
        u.y = 0; T.addScaledVector(u, 0.10); T.x += Math.cos(this.rig.yaw) * -sg * (a.limb === (a.mir ? 'footL' : 'footR') ? -0.12 : 0.12) * 1; T.z += -Math.sin(this.rig.yaw) * -sg * (a.limb === (a.mir ? 'footL' : 'footR') ? -0.12 : 0.12); }
      if (clip) { // qo'l/oyoq haqiqiy yo'l bo'ylab boradi, faqat oxirida nishonga moslanadi
        if (t <= end) { ov.w = smooth(clamp((t / a.th - 0.42) / 0.56)); ov.p.copy(T); a.last.copy(T); } else { ov.w = (1 - smooth(rt * (kick ? 1.7 : 1.9))) * smooth(clamp((end / a.th - 0.42) / 0.56)); ov.p.copy(a.last); }
      } else if (t < a.tw) { const k = smooth(t / a.tw); ov.p.copy(a.p0).lerp(ch, k); ov.w = Math.max(ov.w, smooth(t / (a.tw * 0.6))); if (isLeg && k < 1) ov.p.y = lerp(a.p0.y, ch.y, Math.pow(k, 0.8)); a.c1.copy(ov.p); }
      else if (t <= end) { const k = Math.pow(clamp((t - a.tw) / (a.th - a.tw)), 1.35), q = 1 - k; const mid = z0.copy(a.c1).lerp(T, 0.55); mid.x += Math.cos(this.rig.yaw) * m.arc[0] * sg + Math.sin(this.rig.yaw) * m.arc[2]; mid.y += m.arc[1]; mid.z += -Math.sin(this.rig.yaw) * m.arc[0] * sg + Math.cos(this.rig.yaw) * m.arc[2]; ov.p.set(q * q * a.c1.x + 2 * q * k * mid.x + k * k * T.x, q * q * a.c1.y + 2 * q * k * mid.y + k * k * T.y, q * q * a.c1.z + 2 * q * k * mid.z + k * k * T.z); ov.w = 1; a.last.copy(ov.p); }
      else { ov.w = 1 - smooth(rt); ov.p.copy(a.last); if (isLeg) ov.p.y = Math.max(ov.p.y - rt * 0.2, 0.1); }
    }
    if (isLeg && rt >= 1) { const F = this.foot[a.limb[4] as 'L' | 'R']; void F; }
    if (rt >= 1) { ov.w = 0; const b = a.buffered; if (isLeg) this.landFoot(a.limb[4] as 'L' | 'R'); this.act = null; if (b) this.strike(b); }
    else if (a.done || t > a.th) { if (a.buffered && m.kind === 'musht' && rt > 0.12 && MOVES[a.buffered].limb !== m.limb) { const b = a.buffered; ov.w *= 0.5; this.keep(); this.act = null; this.strike(b); } }
  }
  /** yozib olingan haqiqiy zarba harakatini pozaga qo'shish */
  private real(a: Act, p: Pose, clip: NonNullable<ReturnType<typeof clipOf>>, t: number, end: number, rt: number, kick: boolean, dt: number) {
    const x0 = kick ? 0.36 : 0.2, rev = a.m.id === 'knee', hitX = (x0 + (1 - x0) * clamp(end / a.th)) * PRE, c = rl; let x = t <= end ? (x0 + (1 - x0) * clamp(t / a.th)) * PRE : rev ? lerp(hitX, 3, rt) : lerp(hitX, PRE + POST * (kick ? 0.72 : 0.9), rt); sample(clip, x, false, c);
    const K = smooth(clamp(t / (a.th * (kick ? 0.42 : 0.36)))) * (1 - smooth(clamp((rt - (kick ? 0.12 : 0.22)) / (kick ? 0.86 : 0.78)))); const L = a.limb[4] === 'L', H = L ? P.handL : P.handR;
    const ang = (i: number, k: number) => { p[i] += wrapPi(c[i] - p[i]) * k; };
    let lean = 1;
    if (kick) {
      const si = L ? P.footR : P.footL, ki = L ? P.footL : P.footR, kn = L ? P.kneL : P.kneR, r = this.rig, F = this.foot[L ? 'R' : 'L'], S = r.s, cy = Math.cos(r.yaw), sy = Math.sin(r.yaw);
      let dx = F.p.x - r.root.x, dz = F.p.z - r.root.z;
      // kaltaroq bo'lsa tayanch oyoq oldinga siljiydi (tepish oldidagi qadam)
      if (t < a.th * 0.8 && !rev) { const h = clip.f[PRE], tz = ((a.target.x - r.root.x) * sy + (a.target.z - r.root.z) * cy) / S, need = tz + (a.m.contact === 'shin' ? 0.08 : 0.02) - (h[ki + 2] - h[si + 2]), gap = clamp(need - (dx * sy + dz * cy) / S, 0, 0.75); const st = Math.min(gap * S, 4.2 * dt, Math.max(0, 0.42 * S - (dx * sy + dz * cy))); F.p.x += sy * st; F.p.z += cy * st; F.t = 1; dx = F.p.x - r.root.x; dz = F.p.z - r.root.z; }
      const fx = (dx * cy - dz * sy) / S, fz = (dx * sy + dz * cy) / S;
      const hy = clip.f[PRE][ki + 1] - 0.085, ty = (a.m.contact === 'knee' ? 0.6 : a.target.y / S) - 0.085; lean = clamp(ty / hy, 0.3, 1.25);
      const low = 1 - clamp((lean - 0.4) / 0.4); p[0] = lerp(p[0], fx + (c[0] - c[si]), K); p[2] = lerp(p[2], fz + (c[2] - c[si + 2]), K); p[1] = lerp(p[1], Math.min(c[1], 0.955) - low * 0.05, K);
      p[ki] = lerp(p[ki], fx + (c[ki] - c[si]), K); p[ki + 2] = lerp(p[ki + 2], fz + (c[ki + 2] - c[si + 2]), K); p[ki + 1] = lerp(p[ki + 1], 0.085 + Math.max(0, c[ki + 1] - 0.085) * lean, K); for (let i = 0; i < 3; i++) p[kn + i] = lerp(p[kn + i], c[kn + i], K); const fa = L ? P.fL : P.fR; ang(fa, K); ang(fa + 1, K);
    } else { p[0] += clamp(c[0], -0.12, 0.12) * K; p[1] = lerp(p[1], clamp(c[1], a.zone === 'body' ? 0.7 : 0.8, 0.93), K * 0.85); p[2] += clamp(c[2], -0.06, 0.16) * K; }
    if (a.m.spin && t <= end) { const sg = a.mir ? -1 : 1, z = c[P.hipR] - Math.PI * 2 * sg; p[P.hipR] = lerp(p[P.hipR], z, smooth(clamp(t / (a.th * 0.8)))); } else ang(P.hipR, K);
    ang(P.hipR + 1, K); ang(P.hipR + 2, K * lean); for (let i = 0; i < 3; i++) { ang(P.chest + i, K * (i === 2 ? lean : 1)); }
    // bosh nishonga qaraydi: bo'yin haqiqiydek, lekin ko'z raqibda
    ang(P.head, K); p[P.head + 1] = lerp(p[P.head + 1], clamp(c[P.head + 1], -0.35, 0.3), K); p[P.head + 2] = lerp(p[P.head + 2], c[P.head + 2] * 0.8, K);
    for (const h of [P.handL, P.handR]) { const st = !kick && h === H, k = K * (st ? 1 : kick ? 0.75 : 0.5), e = h + (P.elbL - P.handL); for (let i = 0; i < 3; i++) { p[h + i] = lerp(p[h + i], c[h + i], k); p[e + i] = lerp(p[e + i], c[e + i], k); } }
  }
  private walkW = 0; private walkX = 0; private lx: number;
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
    let d = m.dmg * 1.1 * spd * (0.55 + 0.55 * ext) * (0.22 + 0.92 * this.stat('kuch')) * (0.8 + 0.25 * a.q) * (0.62 + 0.38 * smooth(this.stam / 50)) * this.rng.range(0.85, 1.15); if (counter) d *= 1.35; if (this.combo >= 3) d *= 1 + Math.min(0.18, (this.combo - 2) * 0.06); // kombo davomidagi zarba kuchliroq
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
    if (h.zone === 'head') { this.head = Math.max(0, this.head - d * 0.52 * def); this.daze += (by.fireHit ? 1.2 : 1) * (this.time < this.toughT ? 0.55 : 0.84) * d * (1.75 - 0.85 * this.stat('jag')) * (1 + (100 - this.head) / 130) * (this.stam < 20 ? 1.25 : 1) * (g ? 0.7 : 1); if (!h.blocked && d > 4) { this.swell = Math.min(1, this.swell + d * 0.010); if (this.rng.chance(h.kind === 'tirsak' ? 0.15 : d * 0.0045)) { this.cut = Math.min(1, this.cut + 0.12 + d * 0.012); h.crit = true; } } }
    else if (h.zone === 'body') { this.body = Math.max(0, this.body - d * 0.85 * def); this.stam = Math.max(0, this.stam - d * 0.9); this.stamMax = Math.max(30, this.stamMax - d * 0.26); this.bodyDaze += 0.7 * d * (1 + (100 - this.body) / 75) * (this.stam < 25 ? 1.3 : 1); }
    else { this.legs = Math.max(0, this.legs - d * 0.95 * 0.6); this.balance = Math.max(0.2, this.balance - d * 0.05); }
    if (!h.blocked) this.unans += d * 0.62;
    const s = Math.sin(this.rig.yaw), c = Math.cos(this.rig.yaw), lx = h.dir.x * c - h.dir.z * s, lz = h.dir.x * s + h.dir.z * c, I = clamp(0.16 + d / 7.5, 0.1, 2.4) * (h.blocked ? 0.7 : 1.35) * (80 / this.f.kg) ** 0.5;
    const R = this.rv; if (h.zone === 'head') { R[P.head] += (lx * 9 + (h.pos.x - this.rig.j.headC.x) * 0) * I; R[P.head + 1] -= (-lz * 8.5 - h.dir.y * -9) * -I * -1; R[P.head + 1] += lz * 2 * I; R[P.head + 2] -= lx * 7 * I; R[P.chest + 1] += lz * 2.6 * I; R[P.chest] += lx * 2.6 * I; R[P.hip + 2] += lz * 0.7 * I; R[P.hip] += lx * 0.6 * I; }
    else if (h.zone === 'body') { R[P.chest + 1] += 6.0 * I; R[P.chest + 2] -= lx * 5 * I; R[P.hip + 2] += lz * 1.5 * I; R[P.hip] += lx * 1.2 * I; R[P.head + 1] += 2.5 * I; R[P.hip + 1] -= 0.8 * I; }
    else { R[P.hip + 1] -= 1.5 * I; R[P.hip] += lx * 1.6 * I; R[P.chest + 2] += lx * 2.5 * I; R[P.hipR] += lx * 1.5 * I; }
    if (g) return; this.mv.addScaledVector(v.set(h.dir.x, 0, h.dir.z), I * (h.blocked ? 1.0 : 0.58)); if (!h.blocked) { const st = clamp(0.06 + d * 0.018, 0, 0.34); this.stun = Math.max(this.stun, st); if (this.act && !this.act.done && d > 2.6) this.cancel(); }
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
      case 'idle': g.set(st.idle); sample(clipOf('idle', this.south), this.time * 11 + this.lx, true, rl); for (let i = 0; i < P.footL; i++) g[i] += rl[i] * (i < 3 ? 0.9 : 0.8); k = 90; break; case 'win': { g.set(st.win); const b = Math.sin(this.time * 5); g[P.handL + 1] += b * 0.06; g[P.handR + 1] += b * 0.06; k = 50; break; } case 'sit': g.set(st.sit); k = 50; break;
      case 'shoot': g.set(st.shot); k = 260; break; case 'sprawl': g.set(st.spr); k = 240; break; case 'down': g.set(this.faceUp ? st.db : st.df); k = 60; break;
      case 'rise': g.set(this.st < 0.55 ? st.kn : st.st); k = 70; break; case 'grapple': g.set(this.goal); k = 70; break;
      default: {
        const b = this.block; g.set(b === 'head' ? st.hi : b === 'body' ? st.lo : b === 'leg' ? st.ck : st.st); k = b ? 420 : 190;
        // masofa va charchoq: qo'llar tushadi, nafas
        const tr = this.tired; if (!b) { g[P.handL + 1] -= tr * 0.09; g[P.handR + 1] -= tr * 0.07; } g[P.chest + 1] += tr * 0.10;
        // jangchining tirik turishi: haqiqiy bokschining harakatidan olingan to'lqin
        const act = 1 - tr * 0.45; sample(clipOf('stance', this.south), this.lx + this.time * 14.6 * (0.8 + 0.35 * this.stat('tezlik')), true, rl); const lq = act * (b ? 0.45 : 0.85); for (let i = 0; i < P.footL; i++) g[i] += rl[i] * (i < 3 ? 0.8 : i < P.handL ? 0.7 : i < P.elbL ? 0.38 : 0.2) * lq; g[1] -= 0.01 * clamp(this.mv.length());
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
    // yurish: qadam fazasi bosib o'tilgan yo'ldan, oyoq sirpanmaydi
    const spd = this.state === 'idle' ? this.mv.length() : 0; this.walkW = damp(this.walkW, spd > 0.25 ? 1 : 0, 7, dt); const walking = this.walkW > 0.02 && this.state === 'idle';
    if (walking) { const sc = clamp(spd / 1.3, 0.45, 1.2), W = clipOf('walk', false); this.walkX += spd * dt / (STRIDE * sc * S) * W.n; sample(W, this.walkX, true, rl); rl[P.footL + 2] *= sc; rl[P.footR + 2] *= sc; for (let i = 0; i < P.N; i++) p[i] = i === P.hipR || i === P.fL || i === P.fR ? p[i] + wrapPi(rl[i] - p[i]) * this.walkW : lerp(p[i], rl[i], this.walkW); if (this.walkW > 0.5) this.setFeet(p); }
    if (this.act) { const was = this.act; pre.set(p); this.runAct(dt, p); if (this.act === was) { for (let i = 0; i < P.N; i++) this.delta[i] = p[i] - pre[i]; if (was.m.spin) this.delta[P.hipR] = wrapPi(this.delta[P.hipR]); } } else this.delta.fill(0);
    for (const l of ['handL', 'handR', 'footL', 'footR'] as const) if ((!this.act || this.act.limb !== l) && this.state !== 'grapple') { const O = this.rig.ov[l]; if (O.w > 0) O.w = Math.max(0, O.w - dt * 7); }
    if (this.state !== 'grapple' && this.state !== 'down' && !(walking && this.walkW > 0.5)) this.feet(dt, p);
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
  private setFeet(p: Pose) { for (const s of ['L', 'R'] as const) { const F = this.foot[s], i = s === 'L' ? P.footL : P.footR; this.rig.toWorld(p[i] * this.rig.s, 0, p[i + 2] * this.rig.s, F.p); F.t = 1; F.yaw = this.rig.yaw + p[s === 'L' ? P.fL : P.fR]; } }
  /** oyoqlar yerda sirpanmaydi: har biri navbat bilan qadam tashlaydi */
  private feet(dt: number, p: Pose) {
    const r = this.rig, S = r.s, sp = this.mv.length(); for (const s of ['L', 'R'] as const) {
      const F = this.foot[s], i = s === 'L' ? P.footL : P.footR, y = s === 'L' ? P.fL : P.fR, oth = this.foot[s === 'L' ? 'R' : 'L']; r.toWorld(p[i] * S, 0, p[i + 2] * S, v); const kicking = this.act?.limb === 'foot' + s; const lift = p[i + 1] > 0.2;
      if (kicking || lift) { F.t = 1; F.p.copy(v); continue; }
      const dx = v.x - F.p.x, dz = v.z - F.p.z, d = Math.hypot(dx, dz), dy = Math.abs(wrapPi(r.yaw + p[y] - F.yaw));
      if (F.t >= 1 && oth.t > 0.55 && !(this.act && this.act.limb.startsWith('foot')) && (d > 0.10 + 0.02 * sp || dy > 0.6)) { F.t = 0; F.a.copy(F.p); F.d = clamp(0.24 - 0.035 * sp, 0.12, 0.24) / (this.rocked > 0 ? 0.8 : 1); this.onFoot?.(); }
      let h = 0; if (F.t < 1) { F.t = Math.min(1, F.t + dt / F.d); F.b.copy(v).addScaledVector(this.mv, F.d * 0.75 * (1 - F.t) + 0.05); const k = smooth(F.t); F.p.lerpVectors(F.a, F.b, k); F.yaw += wrapPi(r.yaw + p[y] - F.yaw) * k; h = Math.sin(F.t * Math.PI) * (0.035 + 0.012 * sp); }
      if (d > 0.75 && !this.act?.limb.startsWith('foot')) { F.p.copy(v); } const dxr = F.p.x - r.root.x, dzr = F.p.z - r.root.z, c = Math.cos(r.yaw), sn = Math.sin(r.yaw); p[i] = (dxr * c - dzr * sn) / S; p[i + 2] = (dxr * sn + dzr * c) / S; p[i + 1] += h; p[y] = wrapPi(F.yaw - r.yaw); if (h > 0) p[y + 1] += h * 3; const A = this.act; if (A && !A.m.spin && F.t >= 1) { const tw = clamp(this.delta[P.hipR], -1.5, 1.5), rear = (s === 'R') !== this.south; if (A.limb.startsWith('foot')) p[y] += tw * 0.8; else if (rear) { p[y] += tw * 0.75; p[y + 1] += Math.abs(tw) * 0.5; p[i + 1] += Math.abs(tw) * 0.05; } else p[y] += tw * 0.35; }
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
const rl = new Float32Array(P.N), pre = new Float32Array(P.N), out = new Float32Array(P.N), Q0 = new Quaternion();
