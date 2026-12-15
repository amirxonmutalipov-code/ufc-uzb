import { Vector3, Quaternion, Matrix4, Euler } from 'three';
export { Vector3, Quaternion, Matrix4, Euler };
export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const step = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
export const wrapPi = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
/** Takrorlanadigan tasodif (sinovlar uchun urug' beriladi) */
export class Rng {
  constructor(private s = (Math.random() * 2 ** 31) | 0) {}
  next() { this.s = (this.s + 0x6d2b79f5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
}
/** Nuqtadan kesmagacha eng yaqin nuqta parametri */
export function segT(p: Vector3, a: Vector3, b: Vector3) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz;
  return l < 1e-9 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l);
}
