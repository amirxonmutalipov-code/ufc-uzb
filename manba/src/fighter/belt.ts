import * as T from 'three';
/** Chempionlik kamari: qora charm tasma, o'rtada katta metall plastinka (o'zimizning "Temir Qafas" gerbi), yonlarida kichik plastinkalar.
 *  Shakli jangchining bel kesimidan olinadi, shuning uchun har gavdaga aniq o'tiradi. */
export const BELT_TIERS = [
  { t: 'SHAHAR', s: 'CHEMPIONI', a: '#eef1f4', b: '#7d848c', gem: '#2a8f5a' },
  { t: "O'ZBEKISTON", s: 'CHEMPIONI', a: '#f7e7a8', b: '#9c7b2c', gem: '#1f6fd0' },
  { t: 'JAHON', s: 'CHEMPIONI', a: '#ffe58a', b: '#a06d10', gem: '#c8142a' },
  { t: 'TURNIR', s: "G'OLIBI", a: '#ffe9a0', b: '#9a6a14', gem: '#6a2ad0' },
];
function plateTex(tier: number, big: boolean): T.CanvasTexture {
  const W = big ? 512 : 192, H = big ? 384 : 160, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, P = BELT_TIERS[tier];
  const gr = g.createRadialGradient(W * .45, H * .35, 10, W / 2, H / 2, W * .7); gr.addColorStop(0, P.a); gr.addColorStop(1, P.b); g.fillStyle = gr;
  const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  rr(4, 4, W - 8, H - 8, big ? 60 : 26); g.fill(); g.lineWidth = big ? 10 : 6; g.strokeStyle = P.b; g.stroke(); rr(big ? 22 : 12, big ? 22 : 12, W - (big ? 44 : 24), H - (big ? 44 : 24), big ? 44 : 18); g.lineWidth = big ? 4 : 3; g.strokeStyle = '#fff8'; g.stroke();
  const cx = W / 2, cy = H / 2; const star = (r: number, n = 8) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * .45 : r; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); };
  if (big) {
    g.fillStyle = P.b; g.beginPath(); g.arc(cx, cy, 118, 0, 7); g.fill(); g.fillStyle = P.a; g.beginPath(); g.arc(cx, cy, 104, 0, 7); g.fill(); star(96, 12); g.fillStyle = P.b; g.fill();
    g.fillStyle = '#1a1a1d'; g.beginPath(); g.arc(cx, cy, 58, 0, 7); g.fill(); g.fillStyle = P.gem; g.beginPath(); g.arc(cx, cy, 50, 0, 7); g.fill(); g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(cx - 16, cy - 18, 16, 0, 7); g.fill();
    g.fillStyle = P.a; g.font = '900 40px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TQ', cx, cy + 2);
    g.fillStyle = '#2b2116'; g.font = '900 34px Arial Black, Arial, sans-serif'; g.fillText('TEMIR QAFAS', cx, 52); g.font = '900 30px Arial Black, Arial, sans-serif'; g.fillText(`${P.t} ${P.s}`, cx, H - 50);
  } else { g.fillStyle = P.b; star(52, 8); g.fill(); g.fillStyle = P.gem; g.beginPath(); g.arc(cx, cy, 18, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const TEX: Record<string, T.CanvasTexture> = {}; const tex = (tier: number, big: boolean) => TEX[tier + '' + big] ??= plateTex(tier, big);
export interface Belt { g: T.Group; c: T.Vector3; r: number }
/** pos: tananing tinch holatdagi uchlari, hipsY: tos balandligi */
export function makeBelt(pos: Float32Array, hipsX: number, hipsY: number, tier: number): Belt {
  const y0 = hipsY + 0.072, N = 72, R = new Float32Array(N); let cx = 0, cz = 0, n = 0;
  for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - y0) < 0.03) { cx += pos[i]; cz += pos[i + 2]; n++; } cx = n ? cx / n : hipsX; cz = n ? cz / n : 0;
  for (let i = 0; i < pos.length; i += 3) { if (Math.abs(pos[i + 1] - y0) > 0.03) continue; const dx = pos[i] - cx, dz = pos[i + 2] - cz, a = Math.atan2(dx, dz), k = ((Math.round(a / (Math.PI * 2) * N) % N) + N) % N, d = Math.hypot(dx, dz); if (d < 0.3) R[k] = Math.max(R[k], d); }
  const avg = R.reduce((a, b) => a + b, 0) / Math.max(1, R.filter(x => x > 0).length); for (let k = 0; k < N; k++) if (!R[k]) R[k] = avg;
  for (let p = 0; p < 4; p++) { const c = R.slice(); for (let k = 0; k < N; k++) R[k] = Math.max(c[k], (c[(k + N - 1) % N] + c[k] * 2 + c[(k + 1) % N]) / 4); }
  const rad = (a: number) => { const x = ((a / (Math.PI * 2)) * N % N + N) % N, i = Math.floor(x), f = x - i; return R[i] * (1 - f) + R[(i + 1) % N] * f; };
  const surf = (a0: number, a1: number, h: number, off: (a: number, v: number) => number, cols: number, rows = 6) => { const P: number[] = [], U: number[] = [], I: number[] = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = i / cols, v = j / rows, a = a0 + (a1 - a0) * u, r = rad(a) + off(a, v); P.push(cx + Math.sin(a) * r, y0 + (v - .5) * h, cz + Math.cos(a) * r); U.push(u, v); } for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = j * (cols + 1) + i; I.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const G = new T.Group(); G.matrixAutoUpdate = false; const H = 0.07;
  const leather = new T.MeshStandardMaterial({ color: '#131214', roughness: 0.42, metalness: 0.05 }), gold = new T.MeshStandardMaterial({ color: BELT_TIERS[tier].a, emissive: BELT_TIERS[tier].b, emissiveIntensity: 0.25, roughness: 0.28, metalness: 0.8, envMapIntensity: 1.4 });
  const strap = (o: number, side: T.Side) => { const m = new T.Mesh(surf(-Math.PI, Math.PI, H, () => o, 96, 2), leather); m.material.side = side; return m; };
  G.add(strap(0.014, T.FrontSide), strap(0.007, T.BackSide));
  for (const s of [-1, 1]) { const pts: T.Vector3[] = []; for (let k = 0; k < 96; k++) { const a = k / 96 * Math.PI * 2, r = rad(a) + 0.016; pts.push(new T.Vector3(cx + Math.sin(a) * r, y0 + s * H * .46, cz + Math.cos(a) * r)); } G.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 120, 0.0035, 5, true), gold)); }
  const pm = (big: boolean) => new T.MeshStandardMaterial({ map: tex(tier, big), bumpMap: tex(tier, big), bumpScale: big ? 2.5 : 2, emissiveMap: tex(tier, big), emissive: '#ffffff', emissiveIntensity: 0.16, roughness: 0.3, metalness: 0.72, envMapIntensity: 1.5 }), front = pm(true), side = pm(false);
  const plate = (a: number, w: number, h: number, m: T.Material, bulge: number) => G.add(new T.Mesh(surf(a - w / 2, a + w / 2, h, (q, v) => 0.024 + bulge * Math.cos((q - a) / w * Math.PI) * Math.sin(v * Math.PI), 24, 10), m));
  const w0 = 0.21 / rad(0); plate(0, w0, 0.16, front, 0.012); for (const s of [-1, 1]) { plate(s * (w0 / 2 + 0.24), 0.075 / rad(s), 0.1, side, 0.005); plate(s * (w0 / 2 + 0.62), 0.075 / rad(s * 2), 0.095, side, 0.005); }
  G.traverse(o => { if ((o as T.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { g: G, c: new T.Vector3(cx, y0, cz), r: rad(0) };
}
