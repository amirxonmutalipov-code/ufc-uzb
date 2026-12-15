import * as T from 'three'; import { loadTextures, FighterModel } from '../src/fighter/model'; import { Rig } from '../src/fighter/rig'; import * as PO from '../src/fighter/pose'; import { ROSTER } from '../src/fighter/roster';
const W = window as any; (async () => {
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); document.body.append(r.domElement); r.toneMapping = T.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  await loadTextures(4); const sc = new T.Scene(); sc.background = new T.Color('#30343a'); const cam = new T.PerspectiveCamera(30, innerWidth / innerHeight, .05, 50);
  sc.add(new T.HemisphereLight('#cfdcff', '#665544', 1.1)); const l = new T.SpotLight('#fff3e2', 120, 0, .5, .5); l.position.set(2.2, 4.5, 3.5); l.target.position.set(0, 1, 0); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -.0004; l.shadow.normalBias = .012; sc.add(l, l.target); const l2 = new T.SpotLight('#9fc4ff', 60, 0, .6, .5); l2.position.set(-3, 3, -3); sc.add(l2, l2.target);
  const fl = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshStandardMaterial({ color: '#888' })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
  const ms: any = {}; W.mk = (id: string, pose: string, x = 0, yaw = 0) => { const f = ROSTER.find(f => f.id === id)!; const rig = new Rig(id); rig.root.set(x, 0, 0); rig.yaw = yaw; rig.solve((PO as any)[pose]); const m = new FighterModel(rig, f.look); sc.add(m.group); ms[id] = m; };
  W.clear = () => { for (const k in ms) ms[k].dispose(); }; W.ms = ms;
  W.shot = (p: number[], t: number[], fov = 30) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(p[0], p[1], p[2]); cam.lookAt(t[0], t[1], t[2]); r.render(sc, cam); }; W.ready = 1;
})();
