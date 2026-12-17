import { P, Pose, mirror } from './pose'; import D from '../data/motion.json'; import { wrapPi } from '../core/math';
/** Haqiqiy odamlardan yozib olingan harakatlar (CMU Graphics Lab Motion Capture Database, erkin foydalanish). tools/bake_motion.py tayyorlaydi */
export interface Clip { n: number; f: Pose[] }
export const PRE = 14, POST = 12; export const STRIDE = (D as any).stride as number;
function dec(b: string): Clip { const s = atob(b), n = s.length / 2 / P.N, f: Pose[] = []; for (let k = 0; k < n; k++) { const p = new Float32Array(P.N); for (let i = 0; i < P.N; i++) { const o = (k * P.N + i) * 2, x = s.charCodeAt(o) | s.charCodeAt(o + 1) << 8; p[i] = (x > 32767 ? x - 65536 : x) / 5000; } f.push(p); } return { n, f }; }
const R: Record<string, Clip> = {}; for (const k in D.clips) R[k] = dec((D.clips as any)[k]); for (const k of ['stance', 'idle', 'walk']) R[k] = dec((D as any)[k]);
const L: Record<string, Clip> = {}; for (const k in R) L[k] = { n: R[k].n, f: R[k].f.map(mirror) };
export const clipOf = (k: string, mir: boolean) => (mir ? L : R)[k];
const ANG = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 36, 37, 38, 39]);
export function sample(c: Clip, x: number, loop: boolean, out: Pose): Pose { if (loop) x = ((x % c.n) + c.n) % c.n; else x = Math.min(Math.max(x, 0), c.n - 1.001); const i = Math.floor(x), k = x - i, a = c.f[i], b = c.f[(i + 1) % c.n]; for (let q = 0; q < P.N; q++) out[q] = a[q] + (ANG.has(q) ? wrapPi(b[q] - a[q]) : b[q] - a[q]) * k; return out; }
