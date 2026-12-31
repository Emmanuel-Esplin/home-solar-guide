// A pumped solar geyser, cut open to show the water, the electric element and the pump.
import * as T from '../vendor/three.module.min.js';
import { Flow, box, createStage, dispose, mat, path, pipe, rod } from './stage.js';

const stops = [[12, '#2f6fb5'], [30, '#4fa0c9'], [42, '#f1b35a'], [55, '#ea7a35'], [72, '#c9302c']].map(([t, c]) => [t, new T.Color(c)]);
export function heat(temp, out = new T.Color()) {
  for (let i = 1; i < stops.length; i++) if (temp <= stops[i][0] || i === stops.length - 1) {
    const [a, A] = stops[i - 1], [b, B] = stops[i];
    return out.copy(A).lerp(B, Math.min(1, Math.max(0, (temp - a) / (b - a))));
  }
}
export function createGeyser(host, els, onPick) {
  const st = createStage(host, {
    view: { target: [0.2, 1.75, 0], yaw: 0.16, pitch: 0.17, dist: 12, wide: 11.6 }, limits: [0.02, 0.9], onPick,
    describe: 'A solar collector connected by pipes and a pump to a hot water tank that is cut open to show the water and the electric element inside.',
  });
  if (!st) return null;
  const { scene } = st;
  scene.background = new T.Color();
  const hemi = new T.HemisphereLight('#eef8ff', '#8c8473', 1.4), key = new T.DirectionalLight('#fff2d8', 2.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.normalBias = 0.03;
  key.position.set(-6, 9, 8); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 7, bottom: -5 }); scene.add(hemi, key);
  const floor = new T.Mesh(new T.CircleGeometry(60, 40).rotateX(-Math.PI / 2), mat('#d8cdbb')); floor.receiveShadow = true; scene.add(floor); scene.fog = new T.Fog('#ffffff', 22, 60);

  // Roof slab and collector, facing the viewer and leaning back
  const roof = new T.Group(); roof.position.set(-3.1, 1.75, -0.2); roof.rotation.x = 0.72; scene.add(roof);
  roof.add(box(3.4, 0.16, 3.6, '#8a4b3a')); for (let i = -3; i <= 3; i++) roof.add(box(3.4, 0.05, 0.05, '#743b2d', 0, 0.09, i * 0.5));
  scene.add(rod([-4.5, 0, -1.2], [-4.5, 2.7, -1.2], 0.08, '#8d7862'), rod([-1.7, 0, -1.2], [-1.7, 2.7, -1.2], 0.08, '#8d7862'));
  const wrap = new T.Group();
  let coll = null, collMat = null;
  function configure({ collector, blanket }) {
    wrap.visible = blanket;
    if (coll) dispose(coll);
    coll = new T.Group(); coll.userData.part = 'collector'; coll.position.y = 0.2; roof.add(coll);
    collMat = mat('#141a22', { roughness: 0.2, emissive: '#ff5a1f', emissiveIntensity: 0 });
    if (collector === 'tubes') {
      for (let i = 0; i < 13; i++) { const x = -1.2 + i * 0.2; coll.add(rod([x, 0, -1.15], [x, 0, 1.35], 0.075, collMat)); }
      coll.add(box(2.7, 0.24, 0.26, '#b9c3c8', 0, 0.03, -1.3));
    } else {
      coll.add(box(2.6, 0.14, 2.8, '#aeb8bd'), box(2.46, 0.03, 2.66, collMat, 0, 0.07, 0));
      for (let i = 0; i < 8; i++) coll.add(rod([-1.05 + i * 0.3, 0.1, -1.25], [-1.05 + i * 0.3, 0.1, 1.25], 0.025, '#b8693a'));
      const glassTop = new T.Mesh(new T.BoxGeometry(2.5, 0.02, 2.7), new T.MeshStandardMaterial({ color: '#cfe8f2', transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false })); glassTop.position.y = 0.15; coll.add(glassTop);
    }
  }

  // Tank: back half of the shell stays, so the inside is visible
  const tank = new T.Group(); tank.position.set(2.6, 2.75, -0.2); tank.userData.part = 'tank'; scene.add(tank);
  const R = 1.02, L = 3.2, half = (r, m) => { const g = new T.Mesh(new T.CylinderGeometry(r, r, L, 48, 1, true, 0, Math.PI), m); g.rotation.z = Math.PI / 2; g.rotation.y = 0; return g; };
  const shell = half(R + 0.17, mat('#eef1f2', { side: T.DoubleSide })), foam = half(R + 0.02, mat('#f0d99b', { side: T.DoubleSide })); shell.castShadow = true;
  for (const m of [shell, foam]) { m.rotation.set(Math.PI * 1.5, 0, Math.PI / 2, 'XYZ'); tank.add(m); }
  for (const x of [-L / 2, L / 2]) { const c = new T.Mesh(new T.CylinderGeometry(R + 0.17, R + 0.17, 0.06, 48), mat('#dfe5e7')); c.rotation.z = Math.PI / 2; c.position.x = x; tank.add(c); }
  // Geyser blanket: a foil-faced quilt round the tank, with lagging on the pipes beside it
  const foil = mat('#cfd6da', { side: T.DoubleSide, metalness: 0.55, roughness: 0.38 }), quilt = mat('#f2b9c0', { side: T.DoubleSide, roughness: 1 }), THICK = R + 0.36;
  const cover = half(THICK, foil); cover.rotation.set(Math.PI * 1.5, 0, Math.PI / 2, 'XYZ'); cover.castShadow = true; wrap.add(cover);
  for (const x of [-L / 2, L / 2]) { const e = new T.Mesh(new T.RingGeometry(R + 0.17, THICK, 40, 1, -Math.PI / 2, Math.PI), quilt); e.rotation.y = Math.PI / 2; e.position.x = x; wrap.add(e); }
  for (const s of [1, -1]) wrap.add(box(L, 0.19, 0.03, quilt, 0, s * (R + 0.265), 0));
  for (const x of [-1, 0, 1]) { const b = new T.Mesh(new T.TorusGeometry(THICK + 0.01, 0.03, 8, 40, Math.PI), mat('#41545c')); b.rotation.set(0, Math.PI / 2, 0); b.rotation.z = -Math.PI / 2; b.position.x = x; wrap.add(b); }
  wrap.add(rod([-2.75, 0.5, 0], [-1.72, 0.5, 0], 0.15, '#41545c'), rod([-2.35, -0.7, 0], [-1.72, -0.7, 0], 0.15, '#41545c'), rod([1.66, 0.7, 0], [2.5, 0.7, 0], 0.15, '#41545c'));
  tank.add(wrap);
  const wg = new T.CylinderGeometry(R, R, L - 0.08, 48, 1); wg.rotateZ(Math.PI / 2);
  wg.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(wg.attributes.position.count * 3), 3));
  const water = new T.Mesh(wg, new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, roughness: 0.12, depthWrite: false })); tank.add(water);
  const elMat = mat('#8c959a', { emissive: '#ff3a12', emissiveIntensity: 0, metalness: 0.5, roughness: 0.35 });
  const element = new T.Group(); element.userData.part = 'element';
  element.add(pipe([[1.55, -0.3, 0.2], [-0.7, -0.3, 0.2], [-0.7, -0.62, 0.2], [1.55, -0.62, 0.2]], 0.075, elMat), box(0.24, 0.62, 0.5, '#33454c', 1.7, -0.46, 0.2)); tank.add(element);
  tank.add(rod([1.6, 0.05, 0.1], [0.2, 0.05, 0.1], 0.035, '#b8c2c6'));
  scene.add(box(0.14, 1.5, 1.4, '#9b8a74', 1.5, 0.75, -0.2), box(0.14, 1.5, 1.4, '#9b8a74', 3.7, 0.75, -0.2));

  const hotPts = [[-1.75, 2.8, -1.15], [-1.0, 2.95, -0.9], [-1.0, 3.25, -0.2], [1.0, 3.25, -0.2]], coldPts = [[1.0, 2.05, -0.2], [0.1, 2.05, -0.2], [0.1, 0.55, 0.9], [-1.75, 0.55, 0.95]];
  const hotM = mat('#c4552f'), coldM = mat('#3c79b0');
  scene.add(pipe(hotPts, 0.07, hotM), pipe(coldPts, 0.07, coldM));
  const loopFlow = [new Flow(path(hotPts), '#ffd0a8', { gap: 0.32, r: 0.105 }), new Flow(path(coldPts), '#bfe2ff', { gap: 0.32, r: 0.105 })];
  const pump = new T.Group(); pump.userData.part = 'pump'; pump.position.set(0.1, 1.3, 0.35); pump.add(rod([0, 0, -0.18], [0, 0, 0.26], 0.27, '#2f6f73')); const spin = box(0.36, 0.07, 0.04, '#ffffff', 0, 0, 0.29); pump.add(spin); scene.add(pump);
  const mainsPts = [[5.6, 0.4, 0], [4.9, 0.4, 0], [4.9, 2.1, -0.2], [4.15, 2.1, -0.2]], outPts = [[4.15, 3.45, -0.2], [5.4, 3.45, -0.2], [5.4, 2.6, 0.2]];
  scene.add(pipe(mainsPts, 0.06, coldM), pipe(outPts, 0.06, hotM), rod([5.4, 2.6, 0.2], [5.4, 2.48, 0.2], 0.24, '#c3ccd0'));
  const useFlow = [new Flow(path(mainsPts), '#bfe2ff', { gap: 0.32, r: 0.09 }), new Flow(path(outPts), '#ffd0a8', { gap: 0.32, r: 0.09 })];
  const drops = Array.from({ length: 5 }, (_, i) => new Flow(path([[5.24 + i * 0.08, 2.45, 0.2], [5.1 + i * 0.15, 0.1, 0.25]]), '#8fcbe8', { gap: 0.24, r: 0.035 }));
  scene.add(...loopFlow, ...useFlow, ...drops);

  const sun = new T.Mesh(new T.SphereGeometry(0.62, 24, 18), new T.MeshBasicMaterial({ color: '#ffcf4d', fog: false })), cloud = new T.Group(), cm = new T.MeshStandardMaterial({ color: '#c5ced2', roughness: 1, transparent: true });
  for (const [x, y, r] of [[0, 0, 0.62], [0.65, -0.1, 0.45], [-0.65, -0.12, 0.47], [0.2, 0.3, 0.42]]) { const m = new T.Mesh(new T.SphereGeometry(r, 16, 12), cm); m.position.set(x, y, 0); cloud.add(m); }
  cloud.position.set(-2.9, 4.35, 0.2); scene.add(sun, cloud);
  const N = 22, rays = new T.InstancedMesh(new T.BoxGeometry(0.03, 0.42, 0.03), new T.MeshBasicMaterial({ color: '#ffbf3a', transparent: true, opacity: 0.9 }), N); rays.frustumCulled = false; scene.add(rays);

  const lab = { collector: st.label(els.collector, [-3.4, 0.35, 1.5]), tank: st.label(els.tank, [2.6, 4.5, 0]), pump: st.label(els.pump, [0.1, 0.72, 1.3]), element: st.label(els.element, [2.7, 1.25, 0.9]) };
  let s = null, time = 0;
  const c = new T.Color(), a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), m4 = new T.Matrix4(), one = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0);
  let painted = null;
  st.onFrame(dt => {
    if (!s) return;
    time += dt;
    const day = Math.min(1, Math.max(0, (s.sunUp + 0.06) / 0.25));
    scene.background.copy(c.set('#182a3c').lerp(new T.Color(s.cloud > 0.7 ? '#c2ccd0' : '#bfe0ee'), day)); scene.fog.color.copy(scene.background);
    hemi.intensity = 0.7 + day * 0.9; key.intensity = 0.25 + day * 2.3 * (1 - s.cloud * 0.8);
    const across = Math.min(1, Math.max(0, s.dayPart)); sun.position.set(-5.2 + across * 5, 3.6 + Math.sin(across * Math.PI) * 1.1, 0.4); sun.visible = s.sunUp > 0; sun.material.color.set(s.cloud > 0.7 ? '#e9dcae' : '#ffcf4d');
    cloud.visible = s.cloud > 0.1; cm.opacity = 0.35 + s.cloud * 0.6; cloud.position.x = sun.position.x + 0.25 + Math.sin(time * 0.3) * 0.15; cloud.position.z = 1.3; cloud.position.y = s.sunUp > 0 ? sun.position.y - 0.2 : 4.3;
    if (painted !== s.temp) {
      painted = s.temp; const pos = wg.attributes.position, col = wg.attributes.color;
      for (let i = 0; i < pos.count; i++) { heat(s.temp + pos.getY(i) / R * Math.min(9, Math.max(0, s.temp - 17) * 0.25), c); col.setXYZ(i, c.r, c.g, c.b); }
      col.needsUpdate = true;
    }
    collMat.emissiveIntensity = Math.max(0, (s.collector - 45) / 60) * 0.16;
    elMat.emissiveIntensity = s.element ? 2.2 + Math.sin(time * 4) * 0.3 : 0;
    for (const f of loopFlow) { f.set(s.pump ? 0.9 : 0); f.tick(dt); }
    if (s.pump) spin.rotation.z -= dt * 8;
    for (const f of useFlow) { f.set(s.draw ? 0.9 : 0); f.tick(dt); } for (const f of drops) { f.set(s.draw ? 2.4 : 0); f.tick(dt); }
    const n = s.sunUp > 0.02 ? Math.round(N * s.light) : 0; rays.visible = n > 0;
    for (let i = 0; i < N && n; i++) {
      if (i >= n) { rays.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
      b.set(-4.2 + (i * 0.618 % 1) * 2.3, 0.9 + (i * 0.382 % 1) * 1.7, 0); b.z = -0.1 + (1.75 - b.y) * 1.1 + 0.3; a.copy(sun.position); a.x += (b.x + 3.05) * 0.75;
      const t = 0.15 + ((time * 0.4 + i * 0.37) % 1) * 0.85; q.setFromUnitVectors(up, b.clone().sub(a).normalize());
      rays.setMatrixAt(i, m4.compose(a.lerp(b, t), q, one));
    }
    rays.instanceMatrix.needsUpdate = true;
  });
  return { configure, update: x => { s = x; }, reset: st.reset };
}
