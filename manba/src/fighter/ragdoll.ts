import { Vector3, Quaternion, Matrix4 } from 'three'; import { Rig, basis } from './rig'; import { BI } from './bodydata'; import { clamp } from '../core/math';
/** Verlet usulidagi jismoniy yiqilish: bo'g'imlar — massali nuqtalar, suyaklar — masofa cheklovlari. */
const NAMES = ['thighAL', 'thighAR', 'uarmAL', 'uarmAR', 'neck', 'headC', 'farmAL', 'handL', 'farmAR', 'handR', 'shinL', 'footL', 'shinR', 'footR'];
const RAD = [0.11, 0.11, 0.09, 0.09, 0.07, 0.115, 0.05, 0.05, 0.05, 0.05, 0.07, 0.055, 0.07, 0.055], IM = [0.5, 0.5, 0.6, 0.6, 0.7, 1.1, 2, 3, 2, 3, 1.2, 1.8, 1.2, 1.8];
const K: Record<string, number> = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const a = new Vector3(), b = new Vector3(), c = new Vector3(), q = new Quaternion(), m = new Matrix4();
export class Ragdoll {
  p = NAMES.map(() => new Vector3()); o = NAMES.map(() => new Vector3()); link: [number, number, number, number][] = []; t = 0; impact = 0; private hit = false; energy = 1;
  constructor(public rig: Rig, prev: Vector3[], dt: number, vel: Vector3) {
    NAMES.forEach((n, i) => { this.p[i].copy(rig.j[n]); this.o[i].copy(prev.length ? prev[i] : rig.j[n]); a.copy(this.p[i]).sub(this.o[i]); if (a.length() > 5 * dt) a.setLength(5 * dt); this.o[i].copy(this.p[i]).sub(a).addScaledVector(vel, -dt); });
    const J = rig.body.joints, d = (x: string, y: string) => (x === 'headC' ? this.hc() : J[x]).distanceTo(y === 'headC' ? this.hc() : J[y]);
    const L = (x: string, y: string, s = 1) => this.link.push([K[x], K[y], d(x, y), s]);
    for (const [x, y] of [['thighAL', 'thighAR'], ['uarmAL', 'uarmAR'], ['thighAL', 'uarmAL'], ['thighAR', 'uarmAR'], ['thighAL', 'uarmAR'], ['thighAR', 'uarmAL'], ['neck', 'uarmAL'], ['neck', 'uarmAR'], ['neck', 'thighAL'], ['neck', 'thighAR'], ['headC', 'neck'], ['uarmAL', 'farmAL'], ['farmAL', 'handL'], ['uarmAR', 'farmAR'], ['farmAR', 'handR'], ['thighAL', 'shinL'], ['shinL', 'footL'], ['thighAR', 'shinR'], ['shinR', 'footR']]) L(x, y);
  }
  private hc() { const e = this.rig.body.eyes; return new Vector3(0, e[0].y + 0.02, e[0].z - 0.085); }
  static snapshot(r: Rig) { return NAMES.map(n => r.j[n].clone()); }
  push(i: string, v: Vector3, dt: number) { this.o[K[i]].addScaledVector(v, -dt); }
  step(dt: number, apothem: number) {
    this.t += dt; this.impact = 0; let e = 0; const s = this.rig.s;
    // oyoqlar dastlab qisqa vaqt "ushlab" turadi — odam taxta kabi emas, bukilib yiqiladi
    for (let i = 0; i < this.p.length; i++) { const p = this.p[i], o = this.o[i]; a.copy(p).sub(o).multiplyScalar(0.9985); e += a.lengthSq(); o.copy(p); p.add(a); p.y -= 9.81 * dt * dt; }
    const min = (x: string, y: string, l: number) => { const A = this.p[K[x]], B = this.p[K[y]]; b.copy(B).sub(A); const L = b.length(); if (L < l && L > 1e-5) { b.multiplyScalar((l - L) / L * 0.5); A.sub(b); B.add(b); } };
    for (let it = 0; it < 10; it++) {
      for (const [x, y, l, st] of this.link) { const A = this.p[x], B = this.p[y]; b.copy(B).sub(A); const L = b.length() || 1e-5, w = IM[x] + IM[y]; b.multiplyScalar((L - l) / L * st / w); A.addScaledVector(b, IM[x]); B.addScaledVector(b, -IM[y]); }
      for (const S of ['L', 'R']) { min('uarmA' + S, 'hand' + S, 0.26 * s); min('thighA' + S, 'foot' + S, 0.42 * s); min('headC', 'uarmA' + S, 0.21 * s); min('shin' + S, 'uarmA' + S, 0.34 * s); min('hand' + S, 'thighA' + (S === 'L' ? 'R' : 'L'), 0.2 * s); }
      min('headC', 'thighAL', 0.62 * s); min('headC', 'thighAR', 0.62 * s); min('shinL', 'shinR', 0.15); min('footL', 'footR', 0.14);
      // tizza orqaga bukilmasin
      a.copy(this.p[0]).sub(this.p[1]).normalize(); b.copy(this.p[4]).sub(c.copy(this.p[0]).add(this.p[1]).multiplyScalar(0.5)).normalize(); c.crossVectors(a, b); // oldinga
      for (const S of ['L', 'R']) { const H = this.p[K['thighA' + S]], N = this.p[K['shin' + S]], F = this.p[K['foot' + S]]; const mx = (N.x - (H.x + F.x) / 2) * c.x + (N.y - (H.y + F.y) / 2) * c.y + (N.z - (H.z + F.z) / 2) * c.z; if (mx < 0.015) { N.addScaledVector(c, (0.015 - mx) * 0.6); F.addScaledVector(c, -(0.015 - mx) * 0.3); } }
      for (let i = 0; i < this.p.length; i++) { const p = this.p[i], r = RAD[i] * s; if (p.y < r) { const v = this.o[i].y - p.y; if (it === 0 && i < 6 && v / dt > this.impact) this.impact = v / dt; p.y = r; const f = 0.22; this.o[i].x += (p.x - this.o[i].x) * f; this.o[i].z += (p.z - this.o[i].z) * f; this.o[i].y = p.y; }
        for (let k = 0; k < 8; k++) { const an = k * Math.PI / 4, nx = Math.cos(an), nz = Math.sin(an), dd = p.x * nx + p.z * nz - (apothem - r); if (dd > 0) { p.x -= nx * dd; p.z -= nz * dd; } } }
    }
    this.energy = e / (dt * dt);
    if (this.impact > 1.2 && !this.hit) this.hit = true; else if (this.hit) this.impact = 0;
  }
  apply() {
    const r = this.rig, P = this.p, J = r.body.joints; const hip = a.copy(P[0]).add(P[1]).multiplyScalar(0.5);
    const up = b.copy(P[4]).sub(hip).normalize(), xh = new Vector3().copy(P[0]).sub(P[1]), xs = new Vector3().copy(P[2]).sub(P[3]);
    const restUp = J.neck.clone().sub(J.hips), q0 = basis(new Quaternion(), restUp, new Vector3(1, 0, 0)).invert();
    const qh = basis(new Quaternion(), up, xh).multiply(q0), qc = basis(new Quaternion(), up, xs).multiply(q0); const set = (n: string, p: Vector3, Q: Quaternion) => { r.pos[BI[n]].copy(p); r.quat[BI[n]].copy(Q); };
    set('hips', hip, qh); const at = (n: string, f: number) => new Vector3().copy(J[n]).sub(J.hips).applyQuaternion(q.copy(qh).slerp(qc, f)).add(hip);
    set('spine', at('spine', 0.4), q.copy(qh).slerp(qc, 0.5)); set('chest', at('chest', 0.6), qc.clone()); set('neck', P[4].clone(), qc.clone());
    const hc = this.hc(); const qhd = new Quaternion().setFromUnitVectors(hc.clone().sub(J.neck).applyQuaternion(qc).normalize(), c.copy(P[5]).sub(P[4]).normalize()).multiply(qc);
    set('head', new Vector3().copy(J.head).sub(J.neck).applyQuaternion(qhd).add(P[4]), qhd); r.quat[BI.neck].slerp(qhd, 0.5); r.j.headC.copy(P[5]);
    const fwd = new Vector3(0, 0, 1).applyQuaternion(qh), bk = new Vector3(0, -0.2, -1).applyQuaternion(qc);
    for (const S of ['L', 'R'] as const) {
      const s0 = P[K['uarmA' + S]]; const cl = new Vector3().copy(J['clav' + S]).sub(J.chest).applyQuaternion(qc).add(r.pos[BI.chest]); set('clav' + S, cl, qc.clone());
      const pole = (x: Vector3, y: Vector3, z: Vector3, df: Vector3) => { const d = new Vector3().copy(z).sub(x); const o = new Vector3().copy(y).sub(x); const l = d.lengthSq() || 1; o.addScaledVector(d, -o.dot(d) / l); if (o.length() < 0.03) o.addScaledVector(df, 0.05).addScaledVector(d, -o.dot(d) / l); return o.normalize(); };
      r.chain('uarmA' + S, 'uarmB' + S, 'farmA' + S, 'farmB' + S, s0, P[K['farmA' + S]], P[K['hand' + S]], pole(s0, P[K['farmA' + S]], P[K['hand' + S]], bk), qc, true, 0, 'hand' + S);
      const h = P[K['thighA' + S]]; r.chain('thighA' + S, 'thighB' + S, 'shin' + S, '', h, P[K['shin' + S]], P[K['foot' + S]], pole(h, P[K['shin' + S]], P[K['foot' + S]], fwd), qh, false, 0, '');
      const qf = r.quat[BI['shin' + S]].clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.45)); set('foot' + S, P[K['foot' + S]].clone(), qf); r.point('foot' + S, J['toe' + S], c); set('toe' + S, c.clone(), qf.clone());
      r.point('hand' + S, J['knuckle' + S], r.j['knuckle' + S]);
    }
    void m; void clamp;
  }
  /** yuzi tepaga qaraganmi */
  faceUp() { const x = a.copy(this.p[2]).sub(this.p[3]), u = b.copy(this.p[4]).sub(this.p[0]); return c.crossVectors(x, u).y > 0; }
  headDir(o: Vector3) { return o.copy(this.p[4]).sub(a.copy(this.p[0]).add(this.p[1]).multiplyScalar(0.5)); }
  hip(o: Vector3) { return o.copy(this.p[0]).add(this.p[1]).multiplyScalar(0.5); }
}
