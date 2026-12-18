import * as T from 'three'; import { damp, wrapPi, clamp } from '../core/math';
export type CamMode = 'tv' | 'orqa' | 'standart' | 'kino' | 'yaqin'; export const CAMS: CamMode[] = ['tv', 'orqa', 'standart', 'yaqin', 'kino']; export const CAMNAME: Record<CamMode, string> = { tv: 'Teleko\'rsatuv', orqa: 'Orqadan', standart: 'Yondan', kino: 'Kino', yaqin: 'Yaqin' };
const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
/** Kamera: jangchilarni doim ko'rib turadi, hamma o'tish silliq */
export class CameraRig {
  cam = new T.PerspectiveCamera(34, 1, .08, 80); mode: CamMode = 'tv'; ang = Math.PI / 2; private pos = new T.Vector3(0, 2, 6); private tgt = new T.Vector3(0, 1, 0); shake = 0; private t = 0; orbit = 0; shakeOn = true; far = 1; private fov = 34; private back = 0; hug = false;
  snap() { this.cam.position.copy(this.pos); }
  /** A = o'yinchi (ekranda chapda) */
  follow(dt: number, A: T.Vector3, B: T.Vector3, hA: T.Vector3, hB: T.Vector3, ground: boolean, hard = false) {
    this.t += dt; const mid = a.copy(hA).add(hB).multiplyScalar(.5), d = Math.hypot(A.x - B.x, A.z - B.z); let want = Math.atan2(B.x - A.x, B.z - A.z) - Math.PI / 2; // o'yinchi chapda
    let dA = wrapPi(want - this.ang); if (d < .75 && !hard) dA *= .25; this.ang += dA * (1 - Math.exp(-(hard ? 99 : 1.7) * dt)); const face = Math.atan2(B.x - A.x, B.z - A.z); this.back += wrapPi(face - this.back) * (1 - Math.exp(-(hard ? 99 : d < .7 ? 1.5 : 5) * dt)); if (this.mode === 'orqa' && !ground && !this.hug) { const sx = Math.sin(this.back), cz = Math.cos(this.back), m = clamp((d - 1) / 3), sd = .98 + .62 * clamp((1.35 - d) / .7); b.set(A.x - sx * (2.1 + m * .3) - cz * sd, 1.82 + Math.sin(this.t * .9) * .01, A.z - cz * (2.1 + m * .3) + sx * sd); c.set(A.x * .3 + B.x * .7, .9, A.z * .25 + B.z * .75); this.go(dt, b, c, 46, hard ? 99 : 7); return; } let dist = 0, h = 0, fov = 34, ty = 0, an = this.ang;
    if (this.mode === 'tv') { // teleko'rsatuv kamerasi: yondan, past, tor ob'ektiv, jangchilar kadrni to'ldiradi
      fov = 26; dist = 3.9 + clamp(d - 1, 0, 4) * 1.35; h = 1.24; ty = 1.0; if (ground) { dist = 2.9; h = 2.45; ty = .3; fov = 30; } // yerda: tepadan, yaqin (teleko'rsatuvdagidek)
    } else if (this.mode === 'standart' || this.mode === 'orqa') { dist = 3.75 + clamp(d - 1, 0, 4) * .85; h = 1.62; ty = 1.06; if (ground) { dist = 3.4; h = 1.75; ty = .42; } }
    else if (this.mode === 'kino') { an += Math.sin(this.t * .13) * .9; dist = 4.4 + clamp(d - 1, 0, 4) * .7; h = .75 + .5 * Math.sin(this.t * .21) + .3; ty = ground ? .4 : 1.05; fov = 32; if (ground) h = .9; }
    else { an += .62; dist = 3.0 + clamp(d - 1, 0, 4) * .7; h = 1.65; ty = 1.18; fov = 36; if (ground) { h = 1.5; ty = .4; dist = 2.8; } }
    an += Math.sin(this.t * .37) * .035; h += Math.sin(this.t * .9) * .012 + Math.sin(this.t * 1.7) * .006; // operator qo'lidagi kamera
    dist *= this.far; b.set(mid.x + Math.sin(an) * dist, h, mid.z + Math.cos(an) * dist); c.set(mid.x, ty * .65 + mid.y * .35, mid.z); this.go(dt, b, c, fov, hard ? 99 : 4.2);
  }
  go(dt: number, p: T.Vector3, t: T.Vector3, fov: number, k: number) {
    for (const x of ['x', 'y', 'z'] as const) { this.pos[x] = damp(this.pos[x], p[x], k, dt); this.tgt[x] = damp(this.tgt[x], t[x], k * 1.5, dt); } this.fov = damp(this.fov, fov * (this.cam.aspect < 1.4 ? Math.min(1.55, 1.4 / this.cam.aspect) : 1), k, dt); this.shake = Math.max(0, this.shake - dt * 3.2); const s = this.shakeOn ? this.shake * this.shake * .05 : 0; this.cam.position.copy(this.pos); this.cam.position.x += (Math.random() - .5) * s; this.cam.position.y += (Math.random() - .5) * s; this.cam.fov = this.fov; this.cam.lookAt(this.tgt); this.cam.updateProjectionMatrix();
  }
}
