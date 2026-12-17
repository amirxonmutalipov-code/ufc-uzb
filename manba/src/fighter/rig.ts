import { Vector3, Quaternion, Matrix4, Euler } from 'three';
import { BONES, BI, body, Body } from './bodydata';
import { P, Pose } from './pose';
import { clamp } from '../core/math';
/** Pozadan suyaklarning dunyo holatini hisoblaydi (IK). Grafikaga bog'liq emas, sinovda ham ishlaydi. */
const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), e = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), eu = new Euler(0, 0, 0, 'YXZ'), m1 = new Matrix4(), m2 = new Matrix4();
const X = new Vector3(), Y = new Vector3(), Z = new Vector3();
export function basis(out: Quaternion, dir: Vector3, nrm: Vector3) { // y = dir, x = nrm (ortogonallashtiriladi)
  Y.copy(dir).normalize(); Z.crossVectors(nrm, Y); if (Z.lengthSq() < 1e-8) Z.set(0.3, 0.2, 0.9).cross(Y); Z.normalize(); X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(m1.makeBasis(X, Y, Z));
}
export interface Override { w: number; p: Vector3 }
export type Joint = string;
export class Rig {
  body: Body; s: number;
  root = new Vector3(); yaw = 0;
  pos: Vector3[] = BONES.map(() => new Vector3()); quat: Quaternion[] = BONES.map(() => new Quaternion()); rest: Vector3[];
  j: Record<string, Vector3> = {};       // qulay nomlar: kaft bo'g'imi, oyoq uchi, bosh markazi
  ov = { handL: { w: 0, p: new Vector3() }, handR: { w: 0, p: new Vector3() }, footL: { w: 0, p: new Vector3() }, footR: { w: 0, p: new Vector3() } } as Record<string, Override>;
  len: Record<string, number> = {};
  private r0: Record<string, Quaternion> = {}; private headC: Vector3;
  constructor(public id: string) {
    this.body = body(id); const J = this.body.joints; this.s = J.hips.y / 0.975;
    this.rest = BONES.map(n => J[n].clone());
    for (const n of ['knuckleL', 'knuckleR', 'headC', 'toeTipL', 'toeTipR', 'crown']) this.j[n] = new Vector3();
    for (const n of BONES) this.j[n] = this.pos[BI[n]];
    for (const s of ['L', 'R']) {
      for (const [A, B, C] of [['uarmA', 'farmA', 'hand'], ['thighA', 'shin', 'foot']]) {
        const u = J[B + s].clone().sub(J[A + s]), f = J[C + s].clone().sub(J[B + s]); this.len[A + s] = u.length(); this.len[B + s] = f.length();
        const n = u.clone().cross(f); if (A === 'thighA') n.set(1, 0, 0);
        this.r0[A + s] = basis(new Quaternion(), u, n).invert(); this.r0[B + s] = basis(new Quaternion(), f, n).invert();
      }
    }
    this.headC = this.body.eyes[0].clone().add(this.body.eyes[1]).multiplyScalar(0.5); this.headC.z -= 0.085; this.headC.y += 0.02;
  }
  private bone(n: string, p: Vector3, q: Quaternion) { const i = BI[n]; this.pos[i].copy(p); this.quat[i].copy(q); }
  /** bolaning joyi: ota suyak burilishi bilan */
  private child(out: Vector3, parent: string, n: string) { const i = BI[parent]; return out.copy(this.body.joints[n]).sub(this.rest[i]).applyQuaternion(this.quat[i]).add(this.pos[i]); }
  point(bone: string, restP: Vector3, out: Vector3) { const i = BI[bone]; return out.copy(restP).sub(this.rest[i]).applyQuaternion(this.quat[i]).add(this.pos[i]); }
  toWorld(x: number, y: number, z: number, out: Vector3) { const s = Math.sin(this.yaw), co = Math.cos(this.yaw); return out.set(this.root.x + x * co + z * s, this.root.y + y, this.root.z - x * s + z * co); }
  dirWorld(x: number, y: number, z: number, out: Vector3) { const s = Math.sin(this.yaw), co = Math.cos(this.yaw); return out.set(x * co + z * s, y, -x * s + z * co); }
  solve(p: Pose) {
    const S = this.s;
    this.toWorld(p[0] * S, p[1] * S, p[2] * S, a);
    eu.set(p[4], this.yaw + p[3], p[5]); q1.setFromEuler(eu); this.bone('hips', a, q1);
    const ch = P.chest; eu.set(p[ch + 1] * 0.45, p[ch] * 0.4, p[ch + 2] * 0.45); q2.setFromEuler(eu).premultiply(q1); this.child(a, 'hips', 'spine'); this.bone('spine', a, q2);
    eu.set(p[ch + 1], p[ch], p[ch + 2]); q2.setFromEuler(eu).premultiply(q1); this.child(a, 'spine', 'chest'); this.bone('chest', a, q2);
    const h = P.head; eu.set(p[h + 1] * 0.4, p[h] * 0.45, p[h + 2] * 0.4); q1.setFromEuler(eu).premultiply(q2); this.child(a, 'chest', 'neck'); this.bone('neck', a, q1);
    eu.set(p[h + 1], p[h], p[h + 2]); q1.setFromEuler(eu).premultiply(q2); this.child(a, 'neck', 'head'); this.bone('head', a, q1);
    this.point('head', this.headC, this.j.headC); this.arm('L', p, S); this.arm('R', p, S); this.leg('L', p, S); this.leg('R', p, S);
  }
  private arm(s: 'L' | 'R', p: Pose, S: number) {
    const J = this.body.joints, cq = this.quat[BI.chest], sg = s === 'L' ? 1 : -1, H = s === 'L' ? P.handL : P.handR, E = s === 'L' ? P.elbL : P.elbR;
    const tgt = d.set(p[H] * S, p[H + 1] * S, p[H + 2] * S).applyQuaternion(cq).add(this.pos[BI.chest]);
    const o = this.ov['hand' + s]; if (o.w > 0) tgt.lerp(o.p, o.w);
    // o'mrov suyagi: qo'l ko'tarilganda yoki uzatilganda yelka ergashadi
    b.copy(tgt).sub(this.pos[BI.chest]).applyQuaternion(q1.copy(cq).invert());
    const sh = J['uarmA' + s]; const dx = b.x * sg - sh.x * sg, dy = b.y - (sh.y - J.chest.y), dz = b.z;
    const L = this.len['uarmA' + s] + this.len['farmA' + s], dist = Math.hypot(dx, dy, dz), far = clamp((dist / L - 0.72) / 0.4);
    const up = dy > 0 ? clamp(dy / L, 0, 0.9) * 0.45 : clamp(dy / L, -1, 0) * 0.2, fw = clamp(dz / L, -0.5, 1) * (0.16 + 0.34 * far);
    eu.set(0, -sg * fw, sg * up); q1.setFromEuler(eu).premultiply(cq); this.child(a, 'chest', 'clav' + s); this.bone('clav' + s, a, q1);
    this.child(a, 'clav' + s, 'uarmA' + s);
    const pole = e.set(p[E], p[E + 1], p[E + 2]).applyQuaternion(cq);
    this.limb('uarmA' + s, 'uarmB' + s, 'farmA' + s, 'farmB' + s, a, tgt, pole, cq, true, p[P.roll + (s === 'L' ? 0 : 1)], 'hand' + s);
    this.point('hand' + s, J['knuckle' + s], this.j['knuckle' + s]);
  }
  private leg(s: 'L' | 'R', p: Pose, S: number) {
    const F = s === 'L' ? P.footL : P.footR, K = s === 'L' ? P.kneL : P.kneR, R = s === 'L' ? P.fL : P.fR;
    this.child(a, 'hips', 'thighA' + s); const tgt = this.toWorld(p[F] * S, p[F + 1] * S, p[F + 2] * S, d);
    const o = this.ov['foot' + s]; if (o.w > 0) tgt.lerp(o.p, o.w);
    const pole = this.dirWorld(p[K], p[K + 1], p[K + 2], e);
    this.limb('thighA' + s, 'thighB' + s, 'shin' + s, '', a, tgt, pole, this.quat[BI.hips], false, 0, '');
    // tovon
    eu.set(p[R + 1], this.yaw + p[R], 0); q1.setFromEuler(eu);
    // oyoq yerda bo'lmaganda boldir yo'nalishiga yaqinroq
    const air = clamp((this.j['shin' + s].y * 0 + tgt.y - 0.16 * S) / 0.2); if (air > 0) { q2.copy(this.quat[BI['shin' + s]]); eu.set(clamp(p[R + 1], -0.6, 0.9), 0, 0); q2.multiply(q3.setFromEuler(eu)); q1.slerp(q2, air); }
    this.child(a, 'shin' + s, 'foot' + s); this.bone('foot' + s, a, q1);
    this.child(a, 'foot' + s, 'toe' + s); const heel = (1 - air) * clamp(p[R + 1], 0, 0.8); eu.set(-heel * 0.9, 0, 0); q2.copy(q1).multiply(q3.setFromEuler(eu)); this.bone('toe' + s, a, q2);
    this.point('toe' + s, this.body.joints['toeTip' + s], this.j['toeTip' + s]);
  }
  private limb(A: string, A2: string, B: string, B2: string, at: Vector3, tgt: Vector3, pole: Vector3, pq: Quaternion, arm: boolean, roll: number, end: string) {
    const l1 = this.len[A], l2 = this.len[B]; const dir = c.copy(tgt).sub(at); let D = dir.length(); const mx = (l1 + l2) * 0.998, mn = Math.abs(l1 - l2) + 0.06;
    dir.multiplyScalar(1 / Math.max(D, 1e-5)); D = clamp(D, mn, mx);
    const x = (D * D + l1 * l1 - l2 * l2) / (2 * D), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    V1.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (V1.lengthSq() < 1e-6) V1.set(0, 1, 0.3).addScaledVector(dir, -dir.y); V1.normalize();
    const mid = V2.copy(at).addScaledVector(dir, x).addScaledVector(V1, y); const endP = V3.copy(at).addScaledVector(dir, D);
    this.chain(A, A2, B, B2, at, mid, endP, V1, pq, arm, roll, end);
  }
  /** Bo'g'im nuqtalari ma'lum bo'lganda suyak burilishlari (ragdoll ham shundan foydalanadi) */
  chain(A: string, A2: string, B: string, B2: string, p0: Vector3, p1: Vector3, p2: Vector3, pole: Vector3, pq: Quaternion, arm: boolean, roll: number, end: string) {
    const u = N1.copy(p1).sub(p0), f = N2.copy(p2).sub(p1); const n = N3.crossVectors(pole, N4.copy(p2).sub(p0)); // egilish o'qi
    basis(Q1, u, n).multiply(this.r0[A]);
    // elkaning yuqori qismi burilishni yarmiga oladi (teri buralib ketmasligi uchun)
    N4.copy(this.rest[BI[B]]).sub(this.rest[BI[A]]).applyQuaternion(pq).normalize(); Q2.setFromUnitVectors(N4, N5.copy(u).normalize()).multiply(pq);
    Q2.slerp(Q1, 0.45); this.bone(A, p0, Q2); N4.copy(p0).addScaledVector(u, 0.5); this.bone(A2, N4, Q1);
    basis(Q2, f, n).multiply(this.r0[B]); this.bone(B, p1, Q2);
    if (B2) { N5.copy(f).normalize(); Q3.setFromAxisAngle(N5, roll * 0.55); Q3.multiply(Q2); N4.copy(p1).addScaledVector(f, 0.5); this.bone(B2, N4, Q3); Q3.setFromAxisAngle(N5, roll).multiply(Q2); this.bone(end, p2, Q3); }
  }
  /** skelet matritsalari */
  matrix(i: number, out: Matrix4) { m2.makeRotationFromQuaternion(this.quat[i]); const r = this.rest[i]; N1.copy(r).applyQuaternion(this.quat[i]); const p = this.pos[i]; return out.copy(m2).setPosition(p.x - N1.x, p.y - N1.y, p.z - N1.z); }
}
const q3 = new Quaternion(), Q1 = new Quaternion(), Q2 = new Quaternion(), Q3 = new Quaternion();
const V1 = new Vector3(), V2 = new Vector3(), V3 = new Vector3(), N1 = new Vector3(), N2 = new Vector3(), N3 = new Vector3(), N4 = new Vector3(), N5 = new Vector3();
