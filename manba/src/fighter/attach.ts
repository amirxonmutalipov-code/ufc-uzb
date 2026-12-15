import { Vector3 } from 'three'; import { Rig } from './rig'; import type { Att } from '../combat/grapdef';
const t = new Vector3();
/** Qo'llarni raqib tanasidagi nuqtaga bog'laydi (klinch, nazorat, bo'g'ish) */
export function attach(self: Rig, opp: Rig, a: Att, G: { toWorld(x: number, y: number, z: number, o: Vector3): Vector3; s: number }, w: number) {
  for (const h of ['handL', 'handR'] as const) {
    const d = a[h], o = self.ov[h]; if (!d) { o.w = 0; continue; }
    if (d[0] === 'G') G.toWorld(d[1] * G.s, d[2] * G.s, d[3] * G.s, t); else { t.copy(opp.body.joints[d[0]]); t.x += d[1] * opp.s; t.y += d[2] * opp.s; t.z += d[3] * opp.s; opp.point(d[0], t.clone(), t); }
    o.p.copy(t); o.w = w;
  }
}
