import raw from '../data/bodies.json';
import { Vector3 } from 'three';
const bin = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const D: any = raw;
export const BONES: string[] = D.bones;
export const BI: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const vmap = new Uint16Array(bin(D.vmap));
export const uv = Float32Array.from(new Uint16Array(bin(D.uv)), x => x / 65535);
export const tri = new Uint16Array(bin(D.tri));
export const bodyTris: number = D.bodyTris;
export const skinIdx = new Uint8Array(bin(D.si));
export const skinW = new Uint8Array(bin(D.sw));
export const glove = new Uint8Array(bin(D.glove));
export const expr: Record<string, { i: Uint16Array; d: Int16Array }> = Object.fromEntries(
  Object.entries<any>(D.expr).map(([k, e]) => [k, { i: new Uint16Array(bin(e.i)), d: new Int16Array(bin(e.d)) }]));
export interface Body { pos: Float32Array; joints: Record<string, Vector3>; eyes: Vector3[]; eyeR: number }
const cache: Record<string, Body> = {};
export function body(id: string): Body {
  if (!cache[id]) {
    const v = D.variants[id];
    cache[id] = {
      pos: Float32Array.from(new Int16Array(bin(v.pos)), x => x / 1e4),
      joints: Object.fromEntries(Object.entries<any>(v.joints).map(([k, p]) => [k, new Vector3(...(p as [number, number, number]))])),
      eyes: [new Vector3(...(v.eye.L as [number, number, number])), new Vector3(...(v.eye.R as [number, number, number]))], eyeR: v.eyeR,
    };
  }
  return cache[id];
}
