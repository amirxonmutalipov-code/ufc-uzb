import * as T from 'three'; import { loadTextures, FighterModel } from '../src/fighter/model'; import { Rig } from '../src/fighter/rig'; import { ROSTER } from '../src/fighter/roster'; import { POS, SHOT, SPRAWL, DOWN_BACK, DOWN_FRONT, KNEEL } from '../src/combat/grapdef'; import { attach } from '../src/fighter/attach';
const W = window as any; (async () => {
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); document.body.append(r.domElement); r.toneMapping = T.ACESFilmicToneMapping; r.autoClear = false;
  await loadTextures(2); const sc = new T.Scene(); sc.background = null; r.setClearColor('#3a3f46'); const cam = new T.PerspectiveCamera(30, 1, .05, 50);
  sc.add(new T.HemisphereLight('#ffffff', '#887766', 2)); const l = new T.DirectionalLight('#fff3e2', 2.5); l.position.set(2, 4, 3); sc.add(l);
  const fl = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshStandardMaterial({ color: '#999' })); fl.rotation.x = -Math.PI / 2; sc.add(fl, new T.GridHelper(4, 20));
  const A = new Rig('temirov'), B = new Rig('rourke'); const ma = new FighterModel(A, ROSTER[0].look, 'fighter', 0), mb = new FighterModel(B, { ...ROSTER[1].look, shorts: '#a01818' }, 'fighter', 0); sc.add(ma.group, mb.group);
  W.grid = (names: string[], cols: number) => { const cw = innerWidth / cols, rows = Math.ceil(names.length * 2 / cols), ch = innerHeight / rows; r.setScissorTest(true); r.setViewport(0, 0, innerWidth, innerHeight); r.setScissor(0, 0, innerWidth, innerHeight); r.clear();
    names.forEach((n, k) => { const S: any = { SHOT, SPRAWL, DOWN_BACK, DOWN_FRONT, KNEEL }; if (S[n]) { A.solve(S[n]); mb.group.visible = false; } else { mb.group.visible = true; const p = (POS as any)[n]; A.solve(p.top); B.solve(p.bot); for (let q = 0; q < 3; q++) { attach(A, B, p.aTop, A, 1); attach(B, A, p.aBot, A, 1); A.solve(p.top); B.solve(p.bot); } } for (const R of [A, B]) for (const o in R.ov) R.ov[o].w = 0; ma.sync(); mb.sync();
      [[2.6, 1.5, 1.9], [-2.6, 1.3, -.9]].forEach((c, q) => { const i = k * 2 + q, x = (i % cols) * cw, y = innerHeight - (Math.floor(i / cols) + 1) * ch; r.setViewport(x, y, cw, ch); r.setScissor(x, y, cw, ch); cam.aspect = cw / ch; cam.updateProjectionMatrix(); cam.position.set(c[0], c[1], c[2]); cam.lookAt(0, .5, 0); r.render(sc, cam); }); }); };
  W.ready = 1;
})();
