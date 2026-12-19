import { Vector3 } from 'three'; import { Actor, HitInfo, APOTHEM } from './actor'; import { Grapple } from './grapple'; import { PosId } from './grapdef'; import { clamp, Rng, wrapPi, smooth } from '../core/math'; import type { Fighter } from '../fighter/roster';
export type Phase = 'pre' | 'fight' | 'rest' | 'foul' | 'over';
export interface Result { winner: 0 | 1 | null; how: 'KO' | 'TKO' | 'Taslim' | 'Hakamlar qarori' | 'Shifokor' | 'Diskvalifikatsiya' | 'Texnik qaror' | 'Durang'; detail: string; round: number; time: number; cards?: [number, number][] }
export interface MatchOpts { rounds: number; roundReal: number; practice?: boolean; seed?: number }
export type Ev = { t: 'msg'; s: string; by?: Actor; big?: boolean } | { t: 'hit'; h: HitInfo } | { t: 'kd'; a: Actor; ko: boolean } | { t: 'thud'; v: number; p: Vector3 } | { t: 'horn' } | { t: 'round'; n: number } | { t: 'end'; r: Result } | { t: 'td'; a: Actor } | { t: 'foul'; a: Actor; s: string } | { t: 'step' } | { t: 'rest' } | { t: 'rock'; a: Actor } | { t: 'resume' };
const v = new Vector3(), w = new Vector3();
/** Jang qoidalari: vaqt, raundlar, hakam to'xtatishi, foullar, ballar. Grafikadan mustaqil. */
export class Match {
  A: Actor; B: Actor; rng: Rng; phase: Phase = 'pre'; round = 1; clock = 300; rate: number; g: Grapple | null = null; result: Result | null = null; cards: [number, number][][] = [[], [], []]; ev: Ev[] = []; phaseT = 0; downT = 0; shootT: { by: Actor; type: 'double' | 'single' } | null = null; slow = 1; foulBy: Actor | null = null; private stopT = 0; tapT = 0; total = 0;
  constructor(public fa: Fighter, public fb: Fighter, public o: MatchOpts) {
    this.rng = new Rng(o.seed); this.A = new Actor(fa, this.rng); this.B = new Actor(fb, this.rng); this.A.opp = this.B; this.B.opp = this.A; this.rate = 300 / o.roundReal; for (const a of [this.A, this.B]) { a.events = h => this.onHit(h); a.onFoot = () => this.ev.push({ t: 'step' }); } this.corners('idle');
  }
  corners(s: 'stand' | 'idle' | 'sit') { this.A.place(-1.5, 0, Math.PI / 2, s); this.B.place(1.5, 0, -Math.PI / 2, s); if (s === 'sit') { this.A.place(-3.6, 0.4, Math.PI / 2, s); this.B.place(3.6, -0.4, -Math.PI / 2, s); } this.g = null; this.shootT = null; }
  startRound() { this.corners('stand'); this.phase = 'fight'; this.phaseT = 0; this.clock = 300; this.ev.push({ t: 'round', n: this.round }, { t: 'horn' }); }
  msg(s: string, by?: Actor, big = false) { this.ev.push({ t: 'msg', s, by, big }); }
  // --- buyruqlar
  takedown(a: Actor, type: 'double' | 'single') { if (this.phase !== 'fight' || this.g || this.shootT || !a.canAct || a.dist() > 1.9 || a.opp.state !== 'stand') return false; a.cancel(); a.setState('shoot'); a.stats.tdA++; a.useStam(type === 'double' ? 11 : 9); this.shootT = { by: a, type }; return true; }
  clinch(a: Actor) { const o = a.opp; if (this.phase !== 'fight' || this.g || this.shootT || !a.canAct || a.dist() > 1.0 || o.state !== 'stand') return false; a.useStam(4); if (o.act && !o.act.done && this.rng.chance(0.4)) { a.stun = 0.25; return false; } const p = 0.62 + (a.stat('kurash') - o.stat('kurash')) * 0.9 + (o.rocked > 0 ? 0.3 : 0); if (!this.rng.chance(p)) { a.stun = 0.3; o.mv.addScaledVector(v.set(o.rig.root.x - a.rig.root.x, 0, o.rig.root.z - a.rig.root.z).normalize(), 2); this.msg("Itarib yubordi", o); return false; } this.enter(a, 'clinch'); this.msg('Klinch', a); return true; }
  /** sprawl: himoyachi takedownni vaqtida to'xtatadi */
  sprawl(a: Actor) { const s = this.shootT; if (s && s.by !== a && a.state === 'stand' && a.stun <= 0 && s.by.st > 0.06) { a.cancel(); a.setState('sprawl'); a.useStam(4); return true; } return false; }
  /** yiqilgan raqibning ustiga tushish */
  pounce(a: Actor) { const o = a.opp; if (this.g || o.state !== 'down' || a.state !== 'stand' || a.dist() > 1.35) return false; const y = o.rig.yaw; const p = new Vector3().copy(o.rig.root); if (o.faceUp) this.begin(new Grapple(a, o, 'guard', y, p, this.rng)); else this.begin(new Grapple(a, o, 'turtle', wrapPi(y + Math.PI), p, this.rng)); this.downT = 0; return true; }
  private begin(g: Grapple) { this.g = g; g.human = this.A.human ? this.A : null; g.wide = this.A.human; g.msg = (s, by) => this.msg(s, by); g.events = h => this.onHit(h); }
  private enter(a: Actor, pos: PosId) { const o = a.opp; const m = v.copy(a.rig.root).add(o.rig.root).multiplyScalar(0.5); const yaw = Math.atan2(a.rig.root.x - o.rig.root.x, a.rig.root.z - o.rig.root.z); this.begin(new Grapple(a, o, pos, yaw, m.clone(), this.rng)); return this.g!; }
  private onHit(h: HitInfo) {
    this.ev.push({ t: 'hit', h }); const o = h.to; if (this.o.practice && (o.head < 25 || o.body < 25 || o.legs < 25)) { o.head = Math.max(o.head, 60); o.body = Math.max(o.body, 60); o.legs = Math.max(o.legs, 60); }
    if (o.act) o.unans *= 0.75; if (this.phase !== 'fight') return;
    // foul: past tepki yoki tizza noqulay joyga tegsa
    if ((h.move === 'lowR' || h.move === 'lowL' || h.move === 'knee' || h.move === 'teep') && !h.blocked && this.rng.chance(0.006) && !this.o.practice) { this.foul(h.by, "Belbog'dan past zarba"); return; }
    const standing = o.state === 'stand' || o.state === 'shoot' || o.state === 'sprawl';
    if (h.zone === 'head' && !h.blocked) {
      const thr = thr2(o); if (o.daze > thr * 0.62 && o.rocked <= 0 && h.dmg > 3 && standing) { o.rocked = 1.35; h.by.gain(18); if (o.daze < thr) { this.msg("GANGIB QOLDI!", h.by, true); this.ev.push({ t: 'rock', a: o }); } }
      // IDEAL zarba: juda kuchli, juda tez va toza (kontr yoki jo'shqinlik zarbasi bo'lsa yana yaxshi). Nokaut faqat shundan keladi.
      const ideal = h.dmg >= 10.5 && h.speed >= 14.2 && (h.counter || h.by.fireHit || h.speed >= 16.5 || h.dmg >= 13) && this.total > 50;
      if (standing && ideal && (o.daze > thr * 0.95 || o.head < 38 || (h.counter && h.dmg >= 13 && o.head < 70))) { this.msg('IDEAL ZARBA!', h.by, true); this.knock(h, true); return; }
      if (standing && ideal && o.daze > thr * 0.5 && this.rng.chance(0.18)) { this.knock(h, false); return; } // yangi raqibni ideal zarba ham ko'pincha faqat yiqitadi
      if (standing && o.daze > thr && h.dmg > 3.5) {
        // oddiy zarba yiqitmaydi: faqat og'ir zarba nokdaun qiladi, qolgani gangitadi
        if (h.dmg >= 8.5 && this.rng.chance(0.14)) { this.knock(h, o.head <= 4 || o.knock >= 3); return; }
        o.rocked = Math.max(o.rocked, 0.9);
      }
      if (!standing && this.g && o.daze > thr * 1.25 && (o.stun = 0.5, this.rng.chance(0.18))) { this.end(h.by, 'KO', "Yerdagi zarbalar"); return; }
    } else if (h.zone === 'body' && !h.blocked && standing) { const thr = 40 + o.body * 0.18; if (o.bodyDaze > thr && h.dmg > 4.5) { o.bodyDaze = 0; this.knock(h, o.body < 12 && this.rng.chance(0.5), true); return; } }
    else if (h.zone === 'leg' && standing && o.legs < 24 && !h.blocked && this.rng.chance(0.22)) { o.legs = Math.max(0, o.legs - 4); this.knock(h, o.legs < 8 && this.rng.chance(0.5), false, true); return; }
    const lim = (o.state === 'grapple' ? 32 : 60) + 14 * o.stat('jag'); if (o.unans > lim && (o.rocked > 0 || o.daze > thr2(o) || o.state === 'grapple') && !this.o.practice) this.end(h.by, 'TKO', "Hakam to'xtatdi: javobsiz zarbalar");
  }
  private knock(h: HitInfo, ko: boolean, body = false, leg = false) {
    const o = h.to; if (this.o.practice) ko = false; o.knock++; h.by.stats.kd++; h.by.rnd.kd++; h.by.gain(30); this.shootT = null; const pw = clamp(h.dmg / 9, 0.35, 1.5); o.fall(ko, leg ? v.copy(h.dir).multiplyScalar(0.2) : h.dir.clone().multiplyScalar(body ? -0.2 : 1), body ? 0.3 : pw); this.ev.push({ t: 'kd', a: o, ko }); this.slow = ko ? 0.3 : 0.75; this.downT = 0; if (!ko) { this.msg("NOKDAUN!", h.by, true); o.daze = 10; o.rocked = 0.8; o.unans = 0; o.toughT = o.time + 16; } else this.end(h.by, leg || body ? 'TKO' : 'KO', moveName(h.move), 1.0);
  }
  foul(a: Actor, s: string) { a.fouls++; this.foulBy = a; this.phase = 'foul'; this.phaseT = 0; a.cancel(); a.opp.cancel(); this.shootT = null; if (a.fouls === 2) a.deducted++; this.ev.push({ t: 'foul', a, s: a.fouls === 1 ? s + ' — ogohlantirish' : a.fouls === 2 ? s + ' — 1 ball ayirildi' : s + ' — diskvalifikatsiya' }); }
  end(win: Actor | null, how: Result['how'], detail: string, delay = 0) { if (this.result) return; const W = win === this.A ? 0 : win === this.B ? 1 : null; this.result = { winner: W, how, detail, round: this.round, time: 300 - this.clock, cards: this.cards[0].length ? this.sum() : undefined }; this.phase = 'over'; this.phaseT = -delay; if (this.shootT) this.shootT = null; this.ev.push({ t: 'end', r: this.result }, { t: 'horn' }); }
  private sum(): [number, number][] { return this.cards.map(c => c.reduce<[number, number]>((s, r) => [s[0] + r[0], s[1] + r[1]], [0, 0]) as [number, number]).map(([a, b]) => [a - this.A.deducted, b - this.B.deducted]); }
  private judge() { const a = this.A.rnd, b = this.B.rnd; for (let j = 0; j < 3; j++) { const n = () => this.rng.range(0.93, 1.07); const sc = (x: typeof a) => (x.dmg + x.kd * 16 + x.td * 4.5 + x.sub * 4 + x.ctrl * this.rate * 0.045) * n(); const d = sc(a) - sc(b), big = Math.abs(d) > 42 || (Math.abs(d) > 26 && (d > 0 ? a.kd : b.kd) > 0); this.cards[j].push(Math.abs(d) < 0.6 ? [10, 10] : d > 0 ? [10, big ? 8 : 9] : [big ? 8 : 9, 10]); } }
  private decide(how: Result['how'] = 'Hakamlar qarori') { const s = this.sum(); let a = 0, b = 0; for (const [x, y] of s) { if (x > y) a++; else if (y > x) b++; } this.end(a > b ? this.A : b > a ? this.B : null, a === b ? 'Durang' : how, a === 3 || b === 3 ? 'Yakdil qaror' : a === b ? 'Ballar teng' : "Ko'pchilik ovoz"); }
  update(dt0: number) {
    const dt = dt0; const A = this.A, B = this.B; this.phaseT += dt; this.slow = Math.min(1, this.slow + dt * 0.9);
    if (this.phase === 'fight') {
      this.total += dt; if (!this.o.practice) this.clock -= dt * this.rate; if (this.shootT) this.runShoot(); if (this.g) this.runGrapple(dt); else this.separate(); this.downs(dt);
      if (this.clock <= 0 && this.phase === 'fight') this.endRound();
    } else if (this.phase === 'foul') { for (const a of [A, B]) { a.move.set(0, 0, 0); a.setBlock(null); } const f = this.foulBy!; if (!this.g) { v.copy(f.rig.root).sub(f.opp.rig.root).setY(0); if (v.length() < 2.6) f.move.copy(v.normalize()); } if (this.phaseT > 3.2) { if (f.fouls >= 3) this.end(f.opp, 'Diskvalifikatsiya', 'Uchinchi foul'); else { this.phase = 'fight'; this.ev.push({ t: 'resume' }); } } }
    else if (this.phase === 'over') { for (const a of [A, B]) { a.move.set(0, 0, 0); a.block = null; } if (this.g && this.phaseT > 1.1) { this.unclinch(true); } }
    if (this.g) this.g.update(this.phase === 'foul' ? 0 : dt); A.update(dt); B.update(dt);
    for (const a of [A, B]) if (a.rag && a.rag.impact > 0) this.ev.push({ t: 'thud', v: a.rag.impact, p: a.rig.j.chest.clone() });
  }
  private endRound() {
    this.clock = 0; this.ev.push({ t: 'horn' }); this.judge(); if (this.g) { this.g.sub = null; } this.shootT = null;
    const bad = [this.A, this.B].find(a => a.cut > 0.96 || (a.head < 1 && a.swell > 0.9 && this.rng.chance(0.3))); if (bad && this.rng.chance(0.35)) { this.end(bad.opp, 'Shifokor', "Shifokor davom etishga ruxsat bermadi"); return; }
    if (this.round >= this.o.rounds) { this.decide(); return; } this.phase = 'rest'; this.phaseT = 0; this.ev.push({ t: 'rest' });
  }
  nextRound() { this.round++; this.A.rest(); this.B.rest(); this.startRound(); }
  private downs(dt: number) {
    for (const a of [this.A, this.B]) if (a.state === 'down' && !this.g) { this.downT += dt; if (this.downT > 1.5 + 1.2 * (1 - a.stat('chidam')) + (a.rocked > 0 ? 0.4 : 0)) { a.rise(); a.stam = Math.max(a.stam, 18); } } else if (a.state === 'rise' && a.st > 1.05) { a.setState('stand'); this.downT = 0; a.unans = 0; }
  }
  private separate() { const A = this.A, B = this.B; if ([A, B].some(a => a.state === 'fall' || a.state === 'ko')) return; const dx = B.rig.root.x - A.rig.root.x, dz = B.rig.root.z - A.rig.root.z, d = Math.hypot(dx, dz) || 0.01, m = A.state === 'down' || B.state === 'down' ? 0.75 : this.shootT ? 0.36 : 0.56; if (d < m) { const k = Math.min(0.014, (m - d) / 2) / d; A.rig.root.x -= dx * k; A.rig.root.z -= dz * k; B.rig.root.x += dx * k; B.rig.root.z += dz * k; } }
  private runShoot() {
    const s = this.shootT!, a = s.by, o = a.opp; if (a.state !== 'shoot') { this.shootT = null; return; } const t = a.st; const fw = t < 0.42 ? 3.0 * smooth(t / 0.1) : 0; a.rig.root.x += Math.sin(a.rig.yaw) * fw / 120; a.rig.root.z += Math.cos(a.rig.yaw) * fw / 120;
    if (a.dist() < 0.62 && t > 0.12) {
      this.shootT = null; const sp = o.state === 'sprawl', timed = sp && o.st < 0.5; let p = (s.type === 'double' ? 0.54 : 0.50) + (a.stat('kurash') - o.stat('kurash')) * 1.5 + (o.act && !o.act.done ? 0.2 : 0) + (o.rocked > 0 ? 0.25 : 0) + (a.stam - o.stam) * 0.0025 - (timed ? 0.5 : sp ? 0.3 : 0); p = clamp(p, 0.04, 0.95);
      if (this.rng.chance(p)) { a.stats.td++; a.rnd.td++; a.gain(16); const g = this.enter(a, s.type === 'double' ? 'td' : 'single'); g.seq = { to: g.landing(a, o), t: s.type === 'double' ? 0.62 : 0.85 }; this.ev.push({ t: 'td', a }); this.msg("Takedown!", a, true); }
      else { this.msg(sp ? 'Sprawl!' : "To'sildi", o); if (sp && this.rng.chance(0.4)) { const g = this.enter(o, 'turtle'); void g; } else if (this.nearFence(o) && this.rng.chance(0.75)) this.cage(a); else { a.setState('stand'); o.setState('stand'); a.stun = 0.5; o.mv.copy(v.set(o.rig.root.x - a.rig.root.x, 0, o.rig.root.z - a.rig.root.z).normalize().multiplyScalar(2.4)); } }
    } else if (t > 0.62) { this.shootT = null; a.setState('stand'); a.stun = 0.35; if (o.state === 'sprawl') o.setState('stand'); this.msg('Yetmadi', o); }
  }
  nearFence(a: Actor) { let m = 9; for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4; m = Math.min(m, APOTHEM - (a.rig.root.x * Math.cos(an) + a.rig.root.z * Math.sin(an))); } return m < 0.95; }
  private cage(a: Actor) { const o = a.opp; let bi = 0, bd = -9; for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, d = o.rig.root.x * Math.cos(an) + o.rig.root.z * Math.sin(an); if (d > bd) { bd = d; bi = i; } } const an = bi * Math.PI / 4, n = w.set(Math.cos(an), 0, Math.sin(an)); const p = v.copy(o.rig.root).addScaledVector(n, APOTHEM - 0.3 - bd); this.begin(new Grapple(a, o, 'cage', Math.atan2(-n.x, -n.z), p.clone(), this.rng)); this.msg("Panjaraga bosdi", a); }
  private runGrapple(dt: number) {
    const g = this.g!; if (g.sub?.done === 'tap') { this.end(g.sub.att, 'Taslim', { rnc: "Orqadan bo'g'ish", guillotine: 'Gilyotina', armbar: 'Armbar', triangle: 'Uchburchak', kimura: 'Kimura', americana: 'Amerikana' }[g.sub.id]); return; } if (g.over) { this.unclinch(); return; }
    if (g.pos === 'clinch' && g.t > 0.5 && !g.tr && this.nearFence(g.bot)) { const t = g.top; const root = g.root; void root; for (const a of [g.top, g.bot]) { a.rig.root.copy(g.root); } const dirA = t.rig.j.hips.clone(), dirB = g.bot.rig.j.hips.clone(); t.reroot(dirA.x, dirA.z, t.rig.yaw); g.bot.reroot(dirB.x, dirB.z, g.bot.rig.yaw); this.cage(t); return; }
    if (g.idle > (g.human ? 11 : g.ground ? 7 : 6) && !g.tr && !g.sub && this.phase === 'fight' && !this.o.practice) { this.msg(g.ground ? "Hakam: tik turing!" : 'Hakam: ajraling!', undefined, true); this.unclinch(); } void dt;
  }
  unclinch(ref = false) {
    const g = this.g!; g.release(); const gr = g.ground; this.g = null; const T = g.top, B = g.bot; const hT = T.rig.j.hips.clone(), hB = B.rig.j.hips.clone(); let dir = v.copy(hT).sub(hB).setY(0); if (dir.length() < 0.15) dir.set(Math.sin(g.yaw), 0, Math.cos(g.yaw)); dir.normalize(); const dd = dir.clone(); if (gr) dd.set(Math.sin(g.yaw), 0, Math.cos(g.yaw));
    T.crossfade(gr ? 0.5 : 0.3); B.crossfade(gr ? 0.5 : 0.3); T.reroot(hT.x + dd.x * 0.2, hT.z + dd.z * 0.2, Math.atan2(-dd.x, -dd.z)); B.reroot(hB.x - dd.x * 0.1, hB.z - dd.z * 0.1, Math.atan2(dd.x, dd.z));
    const loserTap = ref && this.result?.how !== 'Hakamlar qarori' && gr; if (loserTap && this.result!.winner !== null) { const L = this.result!.winner === 0 ? this.B : this.A, W = L.opp; L.faceUp = true; L.setState('down'); W.setState('rise'); W.plant(); L.plant(); this.downT = -99; return; }
    for (const a of [T, B]) { a.setState(gr ? 'rise' : 'stand'); a.plant(); a.stun = 0.25; } T.mv.copy(dd).multiplyScalar(2.2); B.mv.copy(dd).multiplyScalar(-2.2);
  }
}
const thr2 = (o: Actor) => 24 + 32 * o.stat('jag') + o.head * 0.13;
import { MOVES } from './moves'; export const moveName = (id: string) => id === 'gnp' ? 'Yerdagi zarba' : MOVES[id]?.name ?? id;
