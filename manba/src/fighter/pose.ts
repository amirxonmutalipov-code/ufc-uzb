/**
 * Poza = raqamlar massivi. Hamma animatsiya shu massivlarni aralashtirish orqali bo'ladi,
 * shuning uchun istalgan holatdan istalgan holatga sakrashsiz o'tiladi.
 * O'lchamlar 1.80 m li jangchi uchun metrda; ildiz (root) koordinatasida +Z oldinga, +X chap tomon.
 */
export const P = {
  hip: 0, hipR: 3,      // tos joyi; tos burilishi [yaw, pitch, roll]
  chest: 6, head: 9,    // nisbiy burilish [yaw, pitch, roll]
  handL: 12, handR: 15, // ko'krak suyagi koordinatasida
  elbL: 18, elbR: 21,   // tirsak yo'nalishi (ko'krak koord.)
  footL: 24, footR: 27, // to'piq (root koord.)
  kneL: 30, kneR: 33,   // tizza yo'nalishi (root koord.)
  fL: 36, fR: 38,       // [oyoq yaw, pitch]
  roll: 40,             // qo'l buralishi L,R
  N: 42,
} as const;
export type Pose = Float32Array;
export const MIRROR: [number, number, number][] = []; // [i, j, ishora]
(() => {
  const s3 = (a: number, b: number, sg: number[]) => { for (let k = 0; k < 3; k++) { MIRROR.push([a + k, b + k, sg[k]]); if (a !== b) MIRROR.push([b + k, a + k, sg[k]]); } };
  s3(P.hip, P.hip, [-1, 1, 1]); for (const r of [P.hipR, P.chest, P.head]) s3(r, r, [-1, 1, -1]);
  s3(P.handL, P.handR, [-1, 1, 1]); s3(P.elbL, P.elbR, [-1, 1, 1]); s3(P.footL, P.footR, [-1, 1, 1]); s3(P.kneL, P.kneR, [-1, 1, 1]);
  MIRROR.push([36, 38, -1], [38, 36, -1], [37, 39, 1], [39, 37, 1], [40, 41, -1], [41, 40, -1]);
})();
export function mirror(p: Pose): Pose { const o = new Float32Array(P.N); for (const [i, j, s] of MIRROR) o[i] = p[j] * s; return o; }
type V = [number, number, number];
export interface PoseDef {
  hip?: V; hipR?: V; chest?: V; head?: V; handL?: V; handR?: V; elbL?: V; elbR?: V; footL?: V; footR?: V; kneL?: V; kneR?: V; fL?: [number, number]; fR?: [number, number]; roll?: [number, number];
}
export function mk(d: PoseDef, base?: Pose): Pose {
  const o = base ? Float32Array.from(base) : new Float32Array(P.N);
  for (const k in d) { const a = (d as any)[k] as number[]; const at = (P as any)[k] as number; for (let i = 0; i < a.length; i++) o[at + i] = a[i]; }
  return o;
}
/** root yo'nalishida yozilgan nuqtani ko'krak koordinatasiga o'tkazish (ko'krak yaw burilgan) */
export function chestSpace(x: number, y: number, z: number, yaw: number): V { const c = Math.cos(-yaw), s = Math.sin(-yaw); return [x * c + z * s, y, -x * s + z * c]; }
const HY = -0.60, CY = -0.16, T = HY + CY;
export const STANCE: Pose = mk({
  hip: [-0.01, 0.865, -0.03], hipR: [HY, 0.13, 0], chest: [CY, 0.30, 0.0], head: [-T * 0.95, -0.06, 0],
  handL: chestSpace(0.115, 0.30, 0.34, T), handR: chestSpace(-0.135, 0.31, 0.17, T),
  elbL: chestSpace(0.05, -1, -0.35, T), elbR: chestSpace(-0.12, -1, -0.45, T),
  footL: [0.13, 0.085, 0.31], footR: [-0.16, 0.10, -0.31], kneL: [0.42, 0, 1], kneR: [-0.62, 0, 1],
  fL: [-0.25, 0], fR: [-0.85, 0.26], roll: [-0.35, 0.35],
});
export const BLOCK_HIGH = mk({ handL: chestSpace(0.095, 0.44, 0.20, T), handR: chestSpace(-0.095, 0.44, 0.19, T), elbL: chestSpace(0.15, -1, 0.5, T), elbR: chestSpace(-0.15, -1, 0.5, T), chest: [CY, 0.27, 0], head: [-T * 0.9, 0.12, 0] }, STANCE);
export const BLOCK_BODY = mk({ handL: chestSpace(0.10, 0.24, 0.25, T), handR: chestSpace(-0.11, 0.24, 0.22, T), elbL: chestSpace(0.1, -1, 0.1, T), elbR: chestSpace(-0.1, -1, 0.1, T), chest: [CY, 0.36, 0], hip: [-0.01, 0.84, -0.03] }, STANCE);
export const CHECK = mk({ hip: [-0.06, 0.90, -0.14], footL: [0.20, 0.42, 0.20], kneL: [0.75, 0.1, 0.8], fL: [0.1, 0.5], chest: [CY, 0.1, 0.05] }, STANCE);
export const IDLE: Pose = mk({ // tik turish (kirish, ekran)
  hip: [0.012, 0.972, 0.005], hipR: [0.03, 0.02, 0.015], chest: [-0.03, 0.0, -0.02], head: [0, 0.03, 0], handL: [0.255, -0.275, 0.075], handR: [-0.255, -0.275, 0.085], elbL: [0.35, 0, -1], elbR: [-0.35, 0, -1],
  footL: [0.115, 0.083, 0.02], footR: [-0.12, 0.083, -0.01], kneL: [0.2, 0, 1], kneR: [-0.2, 0, 1], fL: [0.2, 0], fR: [-0.2, 0], roll: [0.2, -0.2],
});
export const WIN: Pose = mk({ handL: [0.36, 0.72, 0.1], handR: [-0.36, 0.72, 0.1], elbL: [1, 0, -0.1], elbR: [-1, 0, -0.1], chest: [0, -0.12, 0], head: [0, -0.15, 0] }, IDLE);
