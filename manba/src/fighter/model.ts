import { makeBelt, Belt } from './belt';
import * as T from 'three';
const bp = new T.Vector3(), bp2 = new T.Vector3(), bq = new T.Quaternion(), bq2 = new T.Quaternion(), bs = new T.Vector3();
import { BONES, BI, vmap, uv, tri, bodyTris, skinIdx, skinW, glove, expr, Body } from './bodydata';
import { Rig } from './rig';
import skinUrl from '../data/skin.jpg'; import surfUrl from '../data/surf.jpg'; import hairUrl from '../data/hair.jpg';
import tA from '../data/tat_a.jpg'; import tB from '../data/tat_b.jpg'; import tC from '../data/tat_c.jpg'; import tD from '../data/tat_d.jpg'; import tE from '../data/tat_e.jpg';
import { clamp, smooth } from '../core/math';

/**
 * Terini "dual quaternion" usulida bukamiz: oddiy usulda yelka, tirsak va son bukilganda hajmini yo'qotib,
 * konfet qog'ozidek buralib qoladi. Har suyak uchun matritsa o'rniga burilish + siljish kvaternionlari yuboriladi.
 */
T.ShaderChunk.skinning_pars_vertex = `#ifdef USE_SKINNING
 uniform mat4 bindMatrix; uniform mat4 bindMatrixInverse; uniform highp sampler2D boneTexture; vec4 dqR, dqD;
 void boneDQ(const in float i, out vec4 r, out vec4 d){ int s=textureSize(boneTexture,0).x; int j=int(i)*4; r=texelFetch(boneTexture,ivec2(j%s,j/s),0); d=texelFetch(boneTexture,ivec2(j%s+1,j/s),0); }
 vec3 qrot(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
#endif`;
T.ShaderChunk.skinbase_vertex = `#ifdef USE_SKINNING
 { vec4 r0,d0,r1,d1; boneDQ(skinIndex.x,r0,d0); dqR=r0*skinWeight.x; dqD=d0*skinWeight.x;
 boneDQ(skinIndex.y,r1,d1); float w=dot(r0,r1)<0.?-skinWeight.y:skinWeight.y; dqR+=r1*w; dqD+=d1*w;
 boneDQ(skinIndex.z,r1,d1); w=dot(r0,r1)<0.?-skinWeight.z:skinWeight.z; dqR+=r1*w; dqD+=d1*w;
 boneDQ(skinIndex.w,r1,d1); w=dot(r0,r1)<0.?-skinWeight.w:skinWeight.w; dqR+=r1*w; dqD+=d1*w; float l=1./length(dqR); dqR*=l; dqD*=l; }
#endif`;
T.ShaderChunk.skinnormal_vertex = `#ifdef USE_SKINNING
 objectNormal = qrot(dqR, objectNormal);
#endif`;
T.ShaderChunk.skinning_vertex = `#ifdef USE_SKINNING
 transformed = qrot(dqR, transformed) + 2.*(dqR.w*dqD.xyz - dqD.w*dqR.xyz + cross(dqR.xyz,dqD.xyz));
#endif`;
export interface Look {
  /** chempionlik kamari (faqat menyu va marosimda) */ belt?: number;
  skin: string; hair: string; hairLen: number; hairDens: number; beard: number; beardLen: number; eye: string;
  shorts: string; trim: string; glove: string; tattoo?: 'a' | 'b' | 'c' | 'd' | 'e'; fade?: number; cutH?: 'oddiy' | 'mohok' | 'qator' | 'jingalak' | 'tugun'; len?: 0 | 1 | 2; pat?: 0 | 1 | 2 | 3; sleeve?: 0 | 1 | 2;
}
const loader = new T.TextureLoader();
const N = vmap.length;
let TX: { skin: T.Texture; surf: T.Texture; hair: T.Texture } | null = null;
export async function loadTextures(aniso: number) {
  const [skin, surf, hair] = await Promise.all([skinUrl, surfUrl, hairUrl].map(u => loader.loadAsync(u)));
  for (const t of [skin, surf, hair]) { t.anisotropy = aniso; t.wrapS = t.wrapT = T.RepeatWrapping; }
  TX = { skin, surf, hair }; await Promise.all(Object.entries({ a: tA, b: tB, c: tC, d: tD, e: tE }).map(async ([k, u]) => { const t = TAT[k] = await loader.loadAsync(u); t.anisotropy = aniso; }));
}
const col = (h: string) => new T.Color(h);

/** Har bir jangchining jarohat qatlami: R qon, G ko'karish, B kesik/shilinish, (UV fazosida) */
export class WoundMap {
  cv = document.createElement('canvas'); g: CanvasRenderingContext2D; tex: T.CanvasTexture; private soft: HTMLCanvasElement;
  constructor(size: number) {
    this.cv.width = this.cv.height = size; this.g = this.cv.getContext('2d')!; this.soft = document.createElement('canvas'); this.soft.width = this.soft.height = 64;
    this.tex = new T.CanvasTexture(this.cv); this.tex.generateMipmaps = true; this.clear();
  }
  clear() { this.g.globalCompositeOperation = 'source-over'; this.g.fillStyle = '#000'; this.g.fillRect(0, 0, this.cv.width, this.cv.height); this.tex.needsUpdate = true; }
  /** kanal: 0 qon, 1 ko'karish, 2 kesik */
  dab(u: number, v: number, r: number, ch: 0 | 1 | 2, a: number, sx = 1, rot = 0) {
    const s = this.cv.width, g = this.g; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(u * s, (1 - v) * s); g.rotate(rot); g.scale(sx, 1);
    const c = Math.round(clamp(a) * 255), R = r * s, gr = g.createRadialGradient(0, 0, 0, 0, 0, R), k = (m: number) => `rgb(${ch === 0 ? c * m | 0 : 0},${ch === 1 ? c * m | 0 : 0},${ch === 2 ? c * m | 0 : 0})`;
    gr.addColorStop(0, k(1)); gr.addColorStop(0.45, k(0.6)); gr.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.restore(); this.tex.needsUpdate = true;
  }
  splat(u: number, v: number, r: number, n: number, a: number, rnd: () => number) { for (let i = 0; i < n; i++) { const an = rnd() * 6.28, d = r * Math.sqrt(rnd()); this.dab(u + Math.cos(an) * d, v + Math.sin(an) * d, r * (0.06 + rnd() * 0.16), 0, a * (0.5 + rnd() * 0.5)); } }
  /** raund orasida burchak murabbiyi artadi */
  wipe(k: number) { const g = this.g; g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(0,0,0,${k})`; g.fillRect(0, 0, this.cv.width, this.cv.height); this.tex.needsUpdate = true; }
}

const PARS_V = `
attribute float aGlove; attribute vec3 aBlink; attribute vec3 aOpen; attribute vec3 aPain;
uniform vec3 uFace; uniform vec4 uSwell[4]; varying vec3 vRest; varying float vGlove; varying vec2 vU;
vec3 faceOff(vec3 p, vec3 n){ vec3 o = aBlink*uFace.x + aOpen*uFace.y + aPain*uFace.z;
 for(int i=0;i<4;i++){ float d = distance(p,uSwell[i].xyz); o += n * uSwell[i].w * exp(-d*d/(0.019*0.019)); } return o; }
`;
/** Terida yorug'lik yumshoq tarqalishi uchun diffuz qismini o'zgartiramiz */
const WRAP = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',
  `float rawNL = dot( geometryNormal, directLight.direction ); vec3 w3 = vec3(.30,.10,.05)*uSss;
   vec3 irradiance = dotNL * directLight.color; vec3 irrSkin = clamp((rawNL + w3)/(1.+w3), 0., 1.) * directLight.color;`)
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += irrSkin * BRDF_Lambert( material.diffuseColor );');
export const sharedU = { uTime: { value: 0 } };

function unpack(n: 'blink' | 'open' | 'pain') { const e = expr[n], full = new Float32Array(13448 * 3 + 9); for (let i = 0; i < e.i.length; i++) for (let k = 0; k < 3; k++) full[e.i[i] * 3 + k] = e.d[i * 3 + k] / 20000; const o = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = full[vmap[i] * 3 + k]; return o; }
let EX: Record<string, Float32Array> | null = null;
let hairMask: { hair: Float32Array; beard: Float32Array } | null = null;
function masks() {
  if (hairMask) return hairMask; const im = TX!.hair.image as HTMLImageElement, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; const h = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = Math.min(c.width - 1, uv[i * 2] * c.width | 0), y = Math.min(c.height - 1, (1 - uv[i * 2 + 1]) * c.height | 0), k = (y * c.width + x) * 4; h[i] = d[k] / 255; b[i] = d[k + 1] / 255; }
  return hairMask = { hair: h, beard: b };
}
interface Geo { pos: Float32Array; nor: Float32Array; upos: Float32Array; unor: Float32Array }
const gcache: Record<string, Geo> = {};
function geo(id: string, b: Body): Geo {
  if (gcache[id]) return gcache[id]; const up = b.pos, un = new Float32Array(up.length);
  for (let i = 0; i < bodyTris; i += 3) {
    const A = vmap[tri[i]] * 3, B = vmap[tri[i + 1]] * 3, C = vmap[tri[i + 2]] * 3, x1 = up[B] - up[A], y1 = up[B + 1] - up[A + 1], z1 = up[B + 2] - up[A + 2], x2 = up[C] - up[A], y2 = up[C + 1] - up[A + 1], z2 = up[C + 2] - up[A + 2];
    const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; for (const k of [A, B, C]) { un[k] += nx; un[k + 1] += ny; un[k + 2] += nz; }
  }
  for (let i = 0; i < un.length; i += 3) { const l = Math.hypot(un[i], un[i + 1], un[i + 2]) || 1; un[i] /= l; un[i + 1] /= l; un[i + 2] /= l; if (l === 1 && !un[i]) un[i + 2] = 1; }
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = up[vmap[i] * 3 + k]; nor[i * 3 + k] = un[vmap[i] * 3 + k]; }
  return gcache[id] = { pos, nor, upos: up, unor: un };
}
const SI = new Uint8Array(N * 4), SW = new Uint8Array(N * 4), GL = new Uint8Array(N), DOM = new Uint8Array(N);
for (let i = 0; i < N; i++) { for (let k = 0; k < 4; k++) { SI[i * 4 + k] = skinIdx[vmap[i] * 4 + k]; SW[i * 4 + k] = skinW[vmap[i] * 4 + k]; } GL[i] = glove[vmap[i]]; DOM[i] = SI[i * 4]; }
const armBones = new Set(BONES.map((b, i) => /arm|hand|clav/.test(b) ? i : -1));

export type Outfit = 'fighter' | 'referee' | 'crowd';
export class FighterModel {
  group = new T.Group(); skeleton: T.Skeleton; bones: T.Bone[]; wounds: WoundMap; U: Record<string, T.IUniform>;
  private eyes: T.Mesh[] = []; private eyeU: { uLook: { value: T.Vector3 } }; mats: T.Material[] = [];
  meshes: T.SkinnedMesh[] = []; private rest!: Float32Array; belt: Belt | null = null; beltHold: T.Matrix4 | null = null;
  /** kamar taqish (tier: 0 shahar, 1 O'zbekiston, 2 jahon, 3 turnir), null: yechish */
  setBelt(tier: number | null) { if (this.belt) { this.group.remove(this.belt.g); this.belt.g.traverse(o => (o as T.Mesh).geometry?.dispose()); this.belt = null; } if (tier === null) return; const J = this.rig.body.joints; this.belt = makeBelt(this.rest, J.hips.x, J.hips.y, tier); this.group.add(this.belt.g); this.sync(); }
  constructor(public rig: Rig, public look: Look, public outfit: Outfit = 'fighter', quality = 1) {
    const g = geo(rig.id, rig.body), J = rig.body.joints; this.rest = g.pos;
    this.bones = BONES.map((_, i) => { const b = new T.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    this.skeleton = new T.Skeleton(this.bones, BONES.map(() => new T.Matrix4()));
    const rg = rig; this.skeleton.update = function (this: T.Skeleton) { const M = this.boneMatrices!; for (let i = 0; i < BONES.length; i++) { const q = rg.quat[i], p = rg.pos[i], r = rg.rest[i]; dt.copy(r).applyQuaternion(q).negate().add(p); const o = i * 16; M[o] = q.x; M[o + 1] = q.y; M[o + 2] = q.z; M[o + 3] = q.w; M[o + 4] = .5 * (dt.x * q.w + dt.y * q.z - dt.z * q.y); M[o + 5] = .5 * (-dt.x * q.z + dt.y * q.w + dt.z * q.x); M[o + 6] = .5 * (dt.x * q.y - dt.y * q.x + dt.z * q.w); M[o + 7] = -.5 * (dt.x * q.x + dt.y * q.y + dt.z * q.z); } if (this.boneTexture) this.boneTexture.needsUpdate = true; };
    this.wounds = new WoundMap(outfit === 'fighter' ? (quality > 1 ? 1024 : 512) : 4);
    if (!EX) EX = { blink: unpack('blink'), open: unpack('open'), pain: unpack('pain') };
    this.U = {
      tSkin: { value: TX!.skin }, tHair: { value: TX!.hair }, tWound: { value: this.wounds.tex }, tSurf: { value: TX!.surf }, uTone: { value: col(look.skin) }, uHair: { value: col(look.hair) }, uGlove: { value: col(look.glove) }, uTrim: { value: col(look.trim) },
      uFace: { value: new T.Vector3() }, uSwell: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 0)) }, uSweat: { value: 0 }, uBeard: { value: look.beard }, uHairD: { value: look.hairDens }, uSss: { value: 1 }, uFlush: { value: 0 }, uTime: sharedU.uTime, uWrist: { value: 1 }, uSlv: { value: new T.Vector4(J.shinL.y, J.footL.y, look.sleeve ?? 0, 0) }, uBare: { value: outfit === 'fighter' ? 1 : 0 },
      tTat: { value: tattoo(look.tattoo) },
    };
    // --- tana
    const pos = Float32Array.from(g.pos);
    if (outfit === 'fighter') for (let i = 0; i < N; i++) { // MMA qo'lqopi: bo'g'imlar ustida qalin yostiqcha
      const w = smooth((GL[i] / 255 - 0.35) / 0.4); if (w <= 0) continue; const s = pos[i * 3] > 0 ? 'L' : 'R', K = J['knuckle' + s], H = J['hand' + s];
      const fx = K.x - H.x, fy = K.y - H.y, fz = K.z - H.z, l = Math.hypot(fx, fy, fz), t = ((pos[i * 3] - H.x) * fx + (pos[i * 3 + 1] - H.y) * fy + (pos[i * 3 + 2] - H.z) * fz) / (l * l);
      const th = 0.004 + 0.009 * smooth((t - 0.35) / 0.4); for (let k = 0; k < 3; k++) pos[i * 3 + k] += g.nor[i * 3 + k] * w * th;
    }
    const keepTri: number[] = [], yW = J.hips.y, cut = (i: number) => { const y = g.pos[i * 3 + 1]; return !armBones.has(DOM[i]) && y < yW + (look.len === 0 ? 0.01 : 0.055) && y > yW - (look.len === 0 ? 0.06 : 0.2); };
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i], b = tri[i + 1], c = tri[i + 2]; if (i < bodyTris) { if (outfit === 'fighter' && cut(a) && cut(b) && cut(c)) continue; if (outfit !== 'fighter' && ![a, b, c].some(k => /head|neck|hand|farm|chest|clav/.test(BONES[DOM[k]]))) continue; }
      keepTri.push(a, b, c);
    }
    const geom = this.geom(pos, g.nor, keepTri); this.add(geom, this.skinMat());
    if (outfit === 'fighter') this.shorts(g, J); else this.clothes(g, J);
    if (look.hairLen > 0.001) this.hair(g, 'hair', look.hairLen, [5, 8, 12][quality]);
    if (look.beardLen > 0.001) this.hair(g, 'beard', look.beardLen, [3, 5, 7][quality]);
    if (look.cutH === 'tugun') { const b = new T.Mesh(new T.IcosahedronGeometry(0.034, 3), new T.MeshStandardMaterial({ color: look.hair, roughness: 0.7 })); const pa = b.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const k = 1 + 0.06 * Math.sin(pa.getX(i) * 260 + pa.getY(i) * 190); pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k * 0.85, pa.getZ(i) * k); } b.geometry.computeVertexNormals(); const e = rig.body.eyes[0]; b.userData.e = new T.Vector3(0, e.y + 0.105, e.z - 0.165); b.matrixAutoUpdate = false; b.castShadow = true; this.eyes.push(b); this.group.add(b); }
    // --- ko'zlar
    this.eyeU = { uLook: { value: new T.Vector3(0, 0, 1) } };
    const em = new T.MeshStandardMaterial({ roughness: 0.12, color: '#fff' }); const iris = col(look.eye);
    em.onBeforeCompile = s => { s.uniforms.uIris = { value: iris }; s.uniforms.uLook = this.eyeU.uLook; s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=normalize(position);');
      s.fragmentShader = 'varying vec3 vP; uniform vec3 uIris,uLook;\n' + s.fragmentShader.replace('#include <color_fragment>', `float d=acos(clamp(dot(normalize(vP),normalize(uLook)),-1.,1.)); vec3 w=vec3(.50,.46,.43); w=mix(w,vec3(.45,.2,.17),smoothstep(.7,1.5,d)*.6);
        vec3 ir=uIris*(.55+.9*smoothstep(.2,.45,d)); ir*=1.-.75*smoothstep(.42,.50,d); vec3 c=mix(ir,w,smoothstep(.47,.53,d)); c*=smoothstep(.17,.215,d)*.97+.03; diffuseColor.rgb=c*.8;`); };
    for (const e of rig.body.eyes) { const m = new T.Mesh(new T.SphereGeometry(rig.body.eyeR * 0.985, 20, 14), em); m.matrixAutoUpdate = false; m.userData.e = e; this.eyes.push(m); this.group.add(m); }
    if (look.belt !== undefined) this.setBelt(look.belt);
    this.sync();
  }
  private geom(pos: Float32Array, nor: Float32Array, idx: number[]) {
    const g = new T.BufferGeometry(); const A = (n: string, a: any, s: number, norm = false) => g.setAttribute(n, new T.BufferAttribute(a, s, norm));
    A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); A('skinIndex', SI, 4); A('skinWeight', SW, 4, true); A('aGlove', GL, 1, true); A('aBlink', EX!.blink, 3); A('aOpen', EX!.open, 3); A('aPain', EX!.pain, 3); g.setIndex(idx); return g;
  }
  private add(g: T.BufferGeometry, m: T.Material, shadow = true) {
    const s = new T.SkinnedMesh(g, m); s.frustumCulled = false; s.castShadow = shadow; s.receiveShadow = true; s.bindMode = 'detached'; s.bind(this.skeleton, new T.Matrix4()); this.meshes.push(s); this.group.add(s); this.mats.push(m); return s;
  }
  private patch(m: T.MeshStandardMaterial, key: string, v: string, f: (s: string) => string, sss: boolean) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.U);
      s.vertexShader = PARS_V + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest=position; vGlove=aGlove; vU=uv; transformed += faceOff(position,normal);\n' + v);
      if (sss) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', 'uniform float uSss;\n' + WRAP);
      s.fragmentShader = f('varying vec3 vRest; varying float vGlove; varying vec2 vU; uniform vec3 uTone,uHair,uGlove,uTrim; uniform sampler2D tSkin,tHair,tWound,tSurf,tTat; uniform vec4 uSlv; uniform float uSweat,uBeard,uHairD,uFlush,uTime,uBare;\n float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' + s.fragmentShader);
    }; m.customProgramCacheKey = () => key; return m;
  }
  private skinMat() {
    const m = new T.MeshStandardMaterial({ roughness: 0.5, bumpMap: TX!.surf, bumpScale: 1.55, envMapIntensity: 1.05 });
    return this.patch(m, 'skin', '', f => f.replace('#include <color_fragment>', `
      vec4 sk=texture2D(tSkin,vU); vec4 hr=texture2D(tHair,vU); vec4 wd=texture2D(tWound,vU); vec4 sf=texture2D(tSurf,vU);
      float gl=smoothstep(.40,.46,vGlove)*uBare; float ao=sk.b; float red=(sk.g-.5)*2.;
      float tl=dot(uTone,vec3(.3,.6,.1)); vec3 c=uTone*(.60+.80*sk.r);
      c=mix(c,c*vec3(1.12,.66,.60),clamp(red*(.45+tl*1.1)+uFlush*(.25+.5*sk.r)*smoothstep(1.0,1.5,vRest.y)*.5,0.,1.));
      c=mix(c,mix(uTone,vec3(.50,.16,.14),.42)*(.55+.5*sk.r),hr.b*.8);
      vec4 tt=texture2D(tTat,vU); c=mix(c,c*vec3(.16,.19,.22),tt.r*.85*uBare);
      float st=h21(floor(vU*1500.)); float hairA=hr.r*uHairD; float brd=hr.g*uBeard;
      float hs0=h21(floor(vU*vec2(1900.,700.))+3.); hairA=smoothstep(.04,.95,hairA); hairA*=mix(.35+.9*hs0,1.,hairA); c=mix(c,uHair*.7+c*.05,clamp(hairA*(uHairD>.9?.97:.55+.45*st),0.,.97)); c=mix(c,uHair*.7+c*.15,clamp(smoothstep(.05,.95,brd)*(.40+.45*st)*min(1.,uBeard*1.2),0.,.92));
      c=mix(c,uHair*.42+vec3(.012,.008,.006),clamp(sf.b*1.15,0.,.93));
      c*=mix(vec3(1.),vec3(ao)*vec3(1.,.95,.92)+vec3(.10,.03,.02)*(1.-ao),.7);
      float br=clamp(wd.g,0.,1.); c=mix(c,c*vec3(1.05,.50,.50),smoothstep(0.,.35,br)*.75); c=mix(c,c*vec3(.50,.28,.46),smoothstep(.35,1.,br)*.8);
      float cutA=smoothstep(.25,.7,wd.b); c=mix(c,vec3(.20,.012,.01),cutA);
      float bl=smoothstep(.10,.45,wd.r+ (st-.5)*.06); c=mix(c,vec3(.26,.010,.008),bl*.92);
      vec3 gc=uGlove*(.8+.4*sf.r); float band=smoothstep(.50,.52,vGlove)*(1.-smoothstep(.60,.62,vGlove)); gc=mix(gc,uTrim,band*.0);
      c=mix(c,gc,gl); float slv=uSlv.z>.5&&uSlv.z<1.5?step(abs(vRest.y-uSlv.x),.068):uSlv.z>1.5?step(abs(vRest.y-uSlv.y-.035),.045):0.; c=mix(c,vec3(.022,.022,.026)*(1.+.5*sin(vRest.y*900.)),slv*step(abs(vRest.x),.42)*uBare); diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; { float bead=smoothstep(.62,.95,h21(floor(vU*900.)))*uSweat; roughnessFactor=mix(.47+(sf.g-.5)*.5-uSweat*.20-bead*.16,.42,gl); roughnessFactor=mix(roughnessFactor,.22,bl*.8); roughnessFactor=mix(roughnessFactor,.85,clamp(hairA,0.,1.)); roughnessFactor=clamp(roughnessFactor,.16,1.);} `)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=mix(1.,ao,.8); reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directSpecular*=mix(.55,1.,ao);`), true);
  }
  private shorts(g: Geo, J: Body['joints']) {
    const ln = this.look.len ?? 1, pt = this.look.pat ?? 0, yW = J.hips.y + (ln === 0 ? 0.055 : 0.10), yB = J.hips.y - [0.125, 0.25, 0.36][ln], pos = Float32Array.from(g.pos), idx: number[] = [];
    const inC = (i: number) => { const y = g.pos[i * 3 + 1]; return !armBones.has(DOM[i]) && y < yW + 0.07 && y > yB - 0.07; };
    for (let i = 0; i < bodyTris; i += 3) if (inC(tri[i]) && inC(tri[i + 1]) && inC(tri[i + 2])) idx.push(tri[i], tri[i + 1], tri[i + 2]);
    for (let i = 0; i < N; i++) { if (!inC(i)) continue; const y = g.pos[i * 3 + 1], x = g.pos[i * 3], z = g.pos[i * 3 + 2], k = Math.min(1.15, (yW - 0.06 - y) / 0.28) < 0 ? 0 : smooth((yW - 0.06 - y) / 0.28);
      const legx = Math.sign(x) * J.thighAL.x * 1.12, a = Math.atan2(z, x - legx), f = 1 + 0.35 * Math.sin(a * 6 + y * 31) * k; let o = ln === 0 ? 0.005 : 0.007 + (ln === 2 ? 0.027 : 0.019) * k * f; if (Math.abs(x) < 0.03) o *= 0.5;
      pos[i * 3] += g.nor[i * 3] * o; pos[i * 3 + 1] += g.nor[i * 3 + 1] * o * 0.3; pos[i * 3 + 2] += g.nor[i * 3 + 2] * o; }
    const m = new T.MeshStandardMaterial({ color: this.look.shorts, roughness: 0.62, side: T.DoubleSide, bumpMap: cloth(), bumpScale: 1.5 });
    this.add(this.geom(pos, g.nor, idx), this.patch(m, 'shorts' + yW.toFixed(3) + ln + pt, '', f => f.replace('#include <color_fragment>', `
      float y=vRest.y; float slit=abs(vRest.x)-.135; if(y>${yW.toFixed(4)}||y<${yB.toFixed(4)}+abs(vRest.z)*.05) discard;
      float wb=step(${(yW - 0.045).toFixed(4)},y); float side=smoothstep(.032,.028,abs(vRest.z-.0+.006)) * step(.10,abs(vRest.x)); float hem=step(y,${(yB + 0.014).toFixed(4)}+abs(vRest.z)*.05);
      float pk=${['side', 'step(0.,vRest.x)', 'step(.5,fract((y*9.+abs(vRest.x)*5.)))*step(.07,abs(vRest.x))', `step(y,${yB.toFixed(4)}+.075+.028*abs(fract(atan(vRest.z,abs(vRest.x)-.11)*2.2)*2.-1.))`][pt]}; diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,clamp(max(max(wb,pk),hem),0.,1.)); diffuseColor.rgb*=.72+.28*smoothstep(0.,.09,abs(vRest.x));
      if(wb>.5) diffuseColor.rgb*=.9+.1*step(.5,fract(y*120.));`), false));
  }
  private clothes(g: Geo, J: Body['joints']) {
    const nm = (i: number) => BONES[DOM[i]], yH = J.hips.y, f4 = (x: number) => x.toFixed(4); const mkc = (color: string, inC: (i: number) => boolean, off: (i: number) => number, key: string, cut: string) => { const pos = Float32Array.from(g.pos), idx: number[] = []; for (let i = 0; i < bodyTris; i += 3) if (inC(tri[i]) && inC(tri[i + 1]) && inC(tri[i + 2])) idx.push(tri[i], tri[i + 1], tri[i + 2]);
      for (let i = 0; i < N; i++) { const o = off(i) * (0.8 + 0.35 * Math.sin(g.pos[i * 3 + 1] * 34 + g.pos[i * 3] * 21)); for (let k = 0; k < 3; k++) pos[i * 3 + k] += g.nor[i * 3 + k] * o * (k === 1 ? .4 : 1); }
      this.add(this.geom(pos, g.nor, idx), this.patch(new T.MeshStandardMaterial({ color, roughness: 0.85, side: T.DoubleSide, bumpMap: cloth(), bumpScale: 1.2, envMapIntensity: .4 }), key + this.rig.id, '', f => f.replace('#include <color_fragment>', `if(${cut}) discard;`), false)); };
    const slv = J.uarmAL.clone().lerp(J.farmAL, 0.72), ad = J.farmAL.clone().sub(J.uarmAL).normalize();
    mkc(this.look.shorts, i => /chest|spine|hips|clav|uarm|neck|farmA/.test(nm(i)) && g.pos[i * 3 + 1] > yH - 0.10 && g.pos[i * 3 + 1] < J.neck.y + 0.06, i => /uarm|farm/.test(nm(i)) ? 0.015 : 0.016 + 0.012 * smooth((J.chest.y - g.pos[i * 3 + 1]) / 0.2), 'c1', `vRest.y<${f4(yH - 0.06)} || vRest.y-abs(vRest.z-${f4(J.neck.z)})*.25>${f4(J.neck.y + 0.022)} || dot(vec3(abs(vRest.x),vRest.yz)-vec3(${f4(slv.x)},${f4(slv.y)},${f4(slv.z)}),vec3(${f4(ad.x)},${f4(ad.y)},${f4(ad.z)}))>0. && abs(vRest.x)>.2`);
    mkc(this.look.trim, i => /hips|thigh|shin|spine|foot/.test(nm(i)) && g.pos[i * 3 + 1] < yH + 0.07, i => 0.012 + 0.024 * smooth((yH - 0.05 - g.pos[i * 3 + 1]) / 0.25), 'c2', `vRest.y>${f4(yH + 0.05)}||vRest.y<.075`);
    mkc('#0b0b0d', i => /foot|toe|shin/.test(nm(i)) && g.pos[i * 3 + 1] < 0.16, () => 0.011, 'c3', `vRest.y>.13`);
  }
  private hair(g: Geo, kind: 'hair' | 'beard', len: number, L: number) {
    const mk = masks()[kind], T0: number[] = []; for (let i = 0; i < bodyTris; i += 3) if (mk[tri[i]] + mk[tri[i + 1]] + mk[tri[i + 2]] > 0.12) T0.push(tri[i], tri[i + 1], tri[i + 2]);
    const used = [...new Set(T0)], rem = new Map(used.map((v, i) => [v, i])), n = used.length, pos = new Float32Array(n * L * 3), nor = new Float32Array(n * L * 3), u2 = new Float32Array(n * L * 2), si = new Uint8Array(n * L * 4), sw = new Uint8Array(n * L * 4), lay = new Float32Array(n * L), idx: number[] = [], ey = this.rig.body.eyes[0].y;
    const O = new Float32Array(n * L * 3);
    for (let l = 0; l < L; l++) { const t = (l + 1) / L; used.forEach((v, i) => { const k = l * n + i, ny = g.nor[v * 3 + 1], nz = g.nor[v * 3 + 2];
      const top = kind === 'hair' ? clamp((g.pos[v * 3 + 1] - ey - 0.02) / 0.07, this.look.fade ?? 0.25, 1) : 1, hs = kind === 'hair' ? this.look.cutH : undefined, hx = Math.abs(g.pos[v * 3]), st = hs === 'mohok' ? 0.08 + 0.92 * smooth((0.034 - hx) / 0.012) : hs === 'jingalak' ? 0.75 + 0.5 * Math.abs(Math.sin(v * 12.9898) * 43758.5 % 1) : 1, d = len * t * top * st; lay[k] = t;
      const comb = hs === 'jingalak' ? [0, 0, 0] : hs === 'mohok' ? [0, 0.3 * t, -0.5 * t] : kind === 'hair' ? [0, -0.25 * t * (1 - ny), -0.75 * t * Math.max(0, ny) - 0.2 * t] : [0, -0.6 * t, 0.1 * t];
      for (let c = 0; c < 3; c++) { pos[k * 3 + c] = g.pos[v * 3 + c] + (g.nor[v * 3 + c] + comb[c]) * d * (kind === 'beard' ? Math.min(1, mk[v] * 1.1) : 0.35 + 0.65 * Math.min(1, mk[v] * 1.1)); nor[k * 3 + c] = g.nor[v * 3 + c]; O[k * 3 + c] = EX!.open[v * 3 + c]; }
      u2[k * 2] = uv[v * 2]; u2[k * 2 + 1] = uv[v * 2 + 1]; for (let c = 0; c < 4; c++) { si[k * 4 + c] = SI[v * 4 + c]; sw[k * 4 + c] = SW[v * 4 + c]; } });
      for (const v of T0) idx.push(l * n + rem.get(v)!); }
    const G = new T.BufferGeometry(), A = (nn: string, a: any, s: number, norm = false) => G.setAttribute(nn, new T.BufferAttribute(a, s, norm)); const Z = new Float32Array(n * L * 3);
    A('position', pos, 3); A('normal', nor, 3); A('uv', u2, 2); A('skinIndex', si, 4); A('skinWeight', sw, 4, true); A('aGlove', lay, 1); A('aBlink', Z, 3); A('aOpen', O, 3); A('aPain', Z, 3); G.setIndex(idx);
    const m = new T.MeshStandardMaterial({ color: this.look.hair, roughness: 0.62, side: T.DoubleSide, envMapIntensity: 0.5 });
    this.add(G, this.patch(m, 'hair' + kind + (this.look.cutH ?? ''), '', f => f.replace('#include <color_fragment>', `
      float msk=texture2D(tHair,vU).${kind === 'hair' ? 'r' : 'g'}; vec2 q=vU*${kind === 'hair' ? '620.' : '760.'}; vec2 id=floor(q); vec2 fq=fract(q)-.5; float r1=h21(id), r2=h21(id+7.7);
      float hgt=(.45+.55*r1)*smoothstep(.18,.95,msk)*step(r2*.8,msk); ${kind === 'hair' && (this.look.cutH === 'qator' || this.look.cutH === 'tugun') ? 'hgt*=.12+.88*pow(abs(sin(vRest.x*' + (this.look.cutH === 'qator' ? '165.' : '60.') + ')),.6);' : ''} if(vGlove>hgt) discard; float rad=.62*(1.-vGlove/hgt*.75); if(length(fq+(vec2(r1,r2)-.5)*.3)>rad) discard;
      diffuseColor.rgb*=(.22+.78*vGlove)*(.7+.6*r2);`), false), false);
  }
  setFace(blink: number, open: number, pain: number) { this.U.uFace.value.set(blink, open, pain); }
  lookAt(dir: T.Vector3) { const q = this.rig.quat[BI.head]; this.eyeU.uLook.value.copy(dir).applyQuaternion(tq.copy(q).invert()); const l = this.eyeU.uLook.value.normalize(); l.x = clamp(l.x, -0.4, 0.4); l.y = clamp(l.y, -0.3, 0.3); l.z = Math.max(0.8, l.z); }
  sync() {
    for (let i = 0; i < this.bones.length; i++) this.rig.matrix(i, this.bones[i].matrixWorld);
    if (this.belt) { if (this.beltHold) this.belt.g.matrix.copy(this.beltHold); else { // bel tos va umurtqa orasida: ikkalasining o'rtachasi
      this.bones[BI.hips].matrixWorld.decompose(bp, bq, bs); this.bones[BI.spine].matrixWorld.decompose(bp2, bq2, bs); bp.lerp(bp2, 0.45); bq.slerp(bq2, 0.45); this.belt.g.matrix.compose(bp, bq, bs.set(1, 1, 1)); } }
    const h = this.bones[BI.head].matrixWorld; for (const e of this.eyes) { e.matrix.copy(h).multiply(tm.makeTranslation(e.userData.e.x, e.userData.e.y, e.userData.e.z)); }
  }
  /** dunyo nuqtasiga eng yaqin teri nuqtasi: jarohat aynan zarba tekkan joyga tushadi */
  nearest(bone: string, w: T.Vector3): { u: number; v: number; rest: T.Vector3; n: T.Vector3 } {
    const i = BI[bone], p = tv.copy(w).sub(this.rig.pos[i]).applyQuaternion(tq.copy(this.rig.quat[i]).invert()).add(this.rig.rest[i]); const g = gcache[this.rig.id]; let bd = 1e9, bi = 0;
    for (let k = 0; k < N; k += 1) { if (DOM[k] !== i) continue; const dx = g.pos[k * 3] - p.x, dy = g.pos[k * 3 + 1] - p.y, dz = g.pos[k * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = k; } }
    return { u: uv[bi * 2], v: uv[bi * 2 + 1], rest: new T.Vector3(g.pos[bi * 3], g.pos[bi * 3 + 1], g.pos[bi * 3 + 2]), n: new T.Vector3(g.nor[bi * 3], g.nor[bi * 3 + 1], g.nor[bi * 3 + 2]) };
  }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); (m.material as T.Material).dispose(); } for (const e of this.eyes) e.geometry.dispose(); this.wounds.tex.dispose(); this.skeleton.dispose(); this.group.removeFromParent(); }
}
const dt = new T.Vector3(), tq = new T.Quaternion(), tm = new T.Matrix4(), tv = new T.Vector3();
let clothT: T.Texture | null = null;
function cloth() { if (clothT) return clothT; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const im = g.createImageData(64, 64); for (let i = 0; i < 4096; i++) { const x = i % 64, y = i >> 6, v = 120 + ((x + y) % 4 < 2 ? 50 : 0) + Math.random() * 30; im.data.set([v, v, v, 255], i * 4); } g.putImageData(im, 0, 0); clothT = new T.CanvasTexture(c); clothT.wrapS = clothT.wrapT = T.RepeatWrapping; clothT.repeat.set(26, 26); return clothT; }
let blank: T.Texture | null = null; const TAT: Record<string, T.Texture> = {};
function tattoo(k?: string): T.Texture { if (k && TAT[k]) return TAT[k]; if (!blank) { blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; } return blank; }
