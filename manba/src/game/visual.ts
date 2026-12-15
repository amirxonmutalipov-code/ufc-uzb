import * as T from 'three'; import { Actor, HitInfo } from '../combat/actor'; import { FighterModel } from '../fighter/model'; import { clamp, damp } from '../core/math'; import { BI } from '../fighter/bodydata';
const v = new T.Vector3();
/** Jangchining ko'rinadigan holati: mimika, ter, ko'karish, shish, kesik */
export class Visual {
  m: FighterModel; private blink = 2; private bv = 0; private pain = 0; private open = 0; private sw = 0; nose = 0;
  constructor(public a: Actor, scene: T.Scene, q: number, outfit: 'fighter' | 'referee' = 'fighter') { this.m = new FighterModel(a.rig, a.f.look, outfit, q); scene.add(this.m.group); }
  hit(h: HitInfo) {
    if (h.blocked && h.power < 1) return; const bone = h.part === 'headC' ? 'head' : h.part; if (!(bone in BI)) return; this.pain = clamp(this.pain + h.dmg * .12); if (h.dmg < 1.4) return; const W = this.m.wounds; const n = this.m.nearest(bone, h.pos), k = clamp(h.dmg / 9, .1, 1.4);
    if (h.zone === 'head') { W.dab(n.u, n.v, .018 + .016 * k, 1, .10 + .20 * k); if (n.rest.z > this.a.rig.body.eyes[0].z - .05 && h.dmg > 3) { const u = this.m.U.uSwell.value as T.Vector4[]; let s = u.find(s => s.w > 0 && Math.hypot(s.x - n.rest.x, s.y - n.rest.y, s.z - n.rest.z) < .03); if (!s) { s = u[this.sw = (this.sw + 1) % 4]; s.set(n.rest.x, n.rest.y, n.rest.z, 0); } s.w = Math.min(.0085, s.w + .0016 * k); } if (h.crit) { W.dab(n.u, n.v, .0045, 2, 1, 3, Math.random() * 3); W.dab(n.u, n.v, .010, 0, .9); W.splat(n.u, n.v - .015, .03, 8, .7, Math.random); } if (this.a.head < 62 && h.dmg > 4 && Math.random() < .35) { this.nose = 1; } if (this.nose && h.dmg > 3) { const e = this.a.rig.body.eyes[0]; this.m.rig.point('head', v.set(0, e.y - .055, e.z + .02), v); const q = this.m.nearest('head', v); W.dab(q.u, q.v, .008, 0, .8); W.dab(q.u, q.v - .008, .007, 0, .6); } }
    else if (h.zone === 'body') W.dab(n.u, n.v, .03 + .02 * k, 1, .10 + .12 * k); else W.dab(n.u, n.v, .03 + .02 * k, 1, .16 + .16 * k);
  }
  clean() { this.m.wounds.wipe(.28); }
  update(dt: number, look: T.Vector3) {
    const a = this.a, ko = a.state === 'ko' || a.state === 'fall' && a.koPending; this.blink -= dt; if (this.blink < 0) this.blink = 1.5 + Math.random() * 3.5; const bl = this.blink < .12 ? 1 : 0; this.bv = damp(this.bv, ko ? .95 : Math.max(bl, a.rocked > 0 ? .35 : 0), ko ? 8 : 40, dt); this.pain = damp(this.pain, a.act && !a.act.done ? .35 : 0, 2.4, dt); this.open = damp(this.open, ko ? .5 : clamp((a.tired - .35) * .7) * (.6 + .4 * Math.sin(a.breath * 2)), 6, dt); this.m.setFace(this.bv, this.open, clamp(this.pain)); this.m.U.uSweat.value = clamp(a.heat * 1.6 + .08); this.m.U.uFlush.value = clamp(a.heat * 1.1); this.m.lookAt(v.copy(look).sub(a.rig.j.headC).normalize()); this.m.sync();
  }
  dispose() { this.m.dispose(); }
}
