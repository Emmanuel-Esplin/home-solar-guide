// The home in 3D. North is towards the viewer, so the roof you see is the one that faces the sun.
import * as T from '../vendor/three.module.min.js';
import { COLOR, Flow, box, createStage, dispose, mat, path, pipe, rod } from './stage.js';

const TILT = 26 * Math.PI / 180, RIDGE = 5.05, HALF = 5;
const slopeAt = d => [RIDGE - d * Math.sin(TILT), d * Math.cos(TILT)]; // d metres down from the ridge → y, z
const WALLX = 5.1;

export function createHouse(host, labelEls, onPick) {
  const st = createStage(host, {
    view: { target: [3.1, 2.7, 0], yaw: 0.16, pitch: 0.25, dist: 27, wide: 25 }, limits: [0.08, 1.1], onPick,
    describe: 'A house seen from the north with solar panels on the roof, an inverter, batteries and a distribution board on the wall, and a grid pole. Drag or use the arrow keys to turn it.',
  });
  if (!st) return null;
  const { scene } = st;
  const sky = new T.Mesh(new T.SphereGeometry(180, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { top: { value: new T.Color() }, low: { value: new T.Color() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.01, 0.3, h)), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  scene.add(sky);
  scene.fog = new T.Fog('#cfe3ea', 45, 150);
  const hemi = new T.HemisphereLight('#dff1ff', '#8d8a63', 1), sun = new T.DirectionalLight('#fff3da', 3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 90 });
  sun.target.position.set(3, 0, 0);
  scene.add(hemi, sun, sun.target);
  const disc = new T.Mesh(new T.SphereGeometry(3.2, 20, 14), new T.MeshBasicMaterial({ color: '#ffe6a0', fog: false }));
  scene.add(disc);

  // Stars
  const sp = [];
  for (let i = 0; i < 420; i++) { const a = i * 2.39996, y = 0.06 + 0.94 * ((i * 0.6180339) % 1), r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 170, y * 170, Math.sin(a) * r * 170); }
  const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(sp, 3)), new T.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, fog: false }));
  scene.add(stars);

  // Ground and garden
  const ground = new T.Mesh(new T.CircleGeometry(150, 48).rotateX(-Math.PI / 2), mat('#8fa75f'));
  ground.receiveShadow = true; scene.add(ground);
  scene.add(box(3, 0.06, 7, '#cbbfa9', -1.6, 0.03, 8), box(9, 0.08, 4, '#c9c4ba', 9, 0.04, 1.6));
  const leaf = mat('#5f8a48', { flatShading: true });
  for (const [x, z, s] of [[-12, -3, 1.5], [-10.5, 5, 0.8], [17.5, -6, 1.6], [-14, 7, 1.1], [0, -12, 1.7], [9, -11, 1.4]]) {
    const t = new T.Group(); t.add(rod([0, 0, 0], [0, 1.4, 0], 0.14, '#7b5b41'));
    for (const [a, b, c, r] of [[0, 2.2, 0, 1], [0.6, 1.8, 0.2, 0.7], [-0.5, 1.9, -0.2, 0.75]]) { const m = new T.Mesh(new T.IcosahedronGeometry(r, 1), leaf); m.position.set(a, b, c); m.castShadow = true; t.add(m); }
    t.position.set(x, 0, z); t.scale.setScalar(s); scene.add(t);
  }

  // House
  const wall = mat('#f3e9da'), tile = mat('#8a4b3a', { roughness: 0.9 }), trim = mat('#ffffff');
  const house = new T.Group(); house.userData.part = 'house';
  house.add(box(11.6, 2.75, 8.4, wall, -1.7, 1.37, 0));
  const gable = new T.Shape(); gable.moveTo(-4.2, 0); gable.lineTo(4.2, 0); gable.lineTo(0, 2.05);
  const gg = new T.Mesh(new T.ExtrudeGeometry(gable, { depth: 11.6, bevelEnabled: false }).rotateY(Math.PI / 2), wall);
  gg.position.set(-7.5, 2.75, 0); gg.castShadow = true; house.add(gg);
  const slopeLen = HALF / Math.cos(TILT);
  for (const side of [1, -1]) {
    const [y, z] = slopeAt(slopeLen / 2), r = box(12.8, 0.14, slopeLen, tile, -1.7, y - 0.12, side * z);
    r.rotation.x = side * TILT; house.add(r);
  }
  house.add(rod([-8.1, RIDGE, 0], [4.7, RIDGE, 0], 0.12, tile));
  const glass = mat('#9fc4d4', { roughness: 0.25, emissive: '#ffca72', emissiveIntensity: 0 }), tvGlass = mat('#9fc4d4', { roughness: 0.25, emissive: '#ffca72', emissiveIntensity: 0 });
  for (const [x, w, g] of [[-5.6, 2, glass], [1, 1.6, glass], [3, 1.2, tvGlass]]) house.add(box(w + 0.2, 1.4, 0.1, trim, x, 1.5, 4.23), box(w, 1.2, 0.12, g, x, 1.5, 4.25), box(0.06, 1.2, 0.14, trim, x, 1.5, 4.26));
  house.add(box(1.25, 2.2, 0.1, trim, -1.6, 1.1, 4.23), box(1.05, 2.1, 0.14, '#2f6f73', -1.6, 1.05, 4.25));
  scene.add(house);
  const ac = new T.Group(); ac.add(box(1, 0.8, 0.4, '#e9ecec', -3.3, 0.45, 4.55));
  const fan = new T.Group(); for (let i = 0; i < 3; i++) { const b = box(0.09, 0.52, 0.02, '#5b686c'); b.rotation.z = i * Math.PI / 3; fan.add(b); } fan.position.set(-3.3, 0.45, 4.78); ac.add(fan); scene.add(ac);
  const pool = new T.Group(); pool.add(box(5.4, 0.12, 3, '#e4ddd0', -6.5, 0.06, 9.4), box(4.8, 0.1, 2.4, mat('#43b3c8', { roughness: 0.15 }), -6.5, 0.1, 9.4)); scene.add(pool);

  // Equipment wall
  scene.add(box(7.2, 2.9, 0.25, wall, WALLX + 3.6, 1.45, -0.1), box(7.5, 0.1, 1.1, '#5d6b6e', WALLX + 3.6, 2.98, 0.3));
  const inv = new T.Group(); inv.userData.part = 'inverter'; inv.position.set(9.1, 1.72, 0.17); scene.add(inv);
  const invBody = box(0.78, 1.12, 0.3, '#f7f8f8'), screen = box(0.4, 0.22, 0.02, mat('#10333a', { emissive: '#39d0b0', emissiveIntensity: 0.9 }), 0, 0.2, 0.16);
  inv.add(invBody, box(0.78, 0.1, 0.31, '#f29a1f', 0, -0.4, 0), screen);
  const led = box(0.08, 0.08, 0.03, new T.MeshBasicMaterial({ color: '#35d28a' }), 0, -0.1, 0.16); inv.add(led);
  const db = new T.Group(); db.userData.part = 'board'; db.position.set(11.1, 1.75, 0.1); scene.add(db);
  db.add(box(0.95, 0.8, 0.18, '#e8ecec'), box(0.8, 0.3, 0.05, '#25343a', 0, 0.05, 0.09));
  for (let i = 0; i < 7; i++) db.add(box(0.07, 0.14, 0.05, i ? '#dfe5e6' : '#c0392b', -0.3 + i * 0.1, 0.05, 0.13));
  const pole = new T.Group(); pole.userData.part = 'grid'; scene.add(pole);
  pole.add(rod([14.6, 0, -1.5], [14.6, 6.6, -1.5], 0.13, '#7a5f49'), box(1.8, 0.12, 0.12, '#7a5f49', 14.6, 6.1, -1.5));
  for (const dx of [-0.7, 0.7]) pole.add(rod([14.6 + dx, 6.15, -1.5], [40, 7, -14 + dx], 0.02, '#3c4a4e'), rod([14.6 + dx, 6.15, -1.5], [14.6 + dx, 6.4, -1.5], 0.06, '#e8ecec'));

  // Cables and the dots that show energy moving
  const dc = mat('#a85f06'), acm = mat('#235f9e'), gridm = mat('#7b3a73');
  const routes = {
    pv: [[4.1, slopeAt(1.4)[0] + 0.12, slopeAt(1.4)[1]], [5, 3.5, 0.55], [5.3, 2.72, 0.28], [9.1, 2.72, 0.28], [9.1, 2.28, 0.28]],
    bat: [[7.9, 0.62, 0.42], [8.55, 0.62, 0.42], [8.55, 1.0, 0.36], [8.9, 1.0, 0.3], [8.9, 1.16, 0.25]],
    ac: [[9.3, 1.16, 0.25], [9.3, 0.9, 0.3], [10.9, 0.9, 0.3], [10.9, 1.35, 0.2]],
    grid: [[14.6, 5.6, -1.4], [11.3, 3.05, 0.2], [11.3, 2.15, 0.2]],
    load: [[11.35, 1.35, 0.2], [11.35, 0.22, 0.5], [4.6, 0.22, 0.5], [4.1, 0.6, 0.5]],
  };
  const flows = {}, hue = { pv: COLOR.solar, bat: COLOR.battery, ac: COLOR.house, grid: COLOR.grid, load: COLOR.house };
  for (const [k, pts] of Object.entries(routes)) {
    scene.add(pipe(pts, 0.035, k === 'grid' ? gridm : k === 'pv' || k === 'bat' ? dc : acm));
    flows[k] = new Flow(path(pts), hue[k], { gap: 0.42, r: 0.085 }); scene.add(flows[k]);
  }

  // Light arriving on the roof
  const N = 46, rays = new T.InstancedMesh(new T.BoxGeometry(0.035, 0.9, 0.035), new T.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.75, depthWrite: false }), N);
  rays.frustumCulled = false; scene.add(rays);
  const seeds = Array.from({ length: N }, (_, i) => [((i * 0.7548) % 1), ((i * 0.5698) % 1), ((i * 0.3819) % 1)]);

  // Clouds
  const cloudMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0 }), clouds = new T.Group();
  for (let i = 0; i < 9; i++) {
    const c = new T.Group();
    for (const [x, y, r] of [[0, 0, 1.5], [1.6, -0.2, 1.1], [-1.6, -0.25, 1.15], [0.6, 0.6, 1]]) { const m = new T.Mesh(new T.SphereGeometry(r, 16, 12), cloudMat); m.position.set(x, y, 0); m.scale.y = 0.62; c.add(m); }
    c.position.set(-26 + i * 7, 11 + (i * 37 % 5) * 0.9, -14 - (i * 53 % 9)); c.scale.setScalar(1 + (i % 3) * 0.35); clouds.add(c);
  }
  scene.add(clouds);

  const labels = {
    solar: st.label(labelEls.solar, [-1.2, 5.75, 0.6]), house: st.label(labelEls.house, [-1.6, 3.0, 5.2]), inverter: st.label(labelEls.inverter, [9.1, 3.75, 0.2]),
    battery: st.label(labelEls.battery, [6.9, -0.25, 2.2]), grid: st.label(labelEls.grid, [14.2, 5.0, -1.4]), water: st.label(labelEls.water, [-7.2, 5.5, 1.2]),
  };

  let built = null, socBars = [], now = null, time = 0;
  const cellMat = mat('#16263f', { roughness: 0.28, metalness: 0.25 }), frameMat = mat('#c9d1d6', { roughness: 0.4, metalness: 0.4 });

  function configure({ panel, panels, battery, batteries, water, collector, hasAircon, hasPool }) {
    if (built) dispose(built);
    built = new T.Group(); scene.add(built); socBars = [];
    ac.visible = hasAircon; pool.visible = hasPool;
    const roof = new T.Group(); roof.userData.part = 'panels';
    const left = water === 'solar' ? -5.3 : -7.9, wide = 4.5 - left, deep = slopeLen - 0.35;
    let scale = 1, cols, rows;
    for (; scale > 0.4; scale -= 0.02) { cols = Math.floor(wide / (panel.b * scale + 0.03)); rows = Math.floor(deep / (panel.h * scale + 0.04)); if (cols * rows >= panels) break; }
    const w = panel.b * scale, h = panel.h * scale, used = Math.ceil(panels / cols), perRow = Math.ceil(panels / used);
    for (let i = 0; i < panels; i++) {
      const r = Math.floor(i / perRow), inRow = Math.min(perRow, panels - r * perRow), c = i % perRow;
      const [y, z] = slopeAt((deep - used * (h + 0.04)) / 2 + 0.2 + (r + 0.5) * (h + 0.04)), g = new T.Group();
      g.position.set((left + 4.5) / 2 + (c - (inRow - 1) / 2) * (w + 0.03), y + 0.08, z); g.rotation.x = TILT;
      g.add(box(w, 0.05, h, frameMat), box(w - 0.05, 0.02, h - 0.05, cellMat, 0, 0.025, 0), box(w - 0.05, 0.004, 0.02, '#8fa3b5', 0, 0.037, 0));
      for (const x of [-1, 1]) g.add(box(0.008, 0.004, h - 0.06, '#53677c', x * w / 6, 0.037, 0));
      roof.add(g);
    }
    built.add(roof);
    if (water === 'solar') {
      const g = new T.Group(); g.userData.part = 'water';
      const [y, z] = slopeAt(2.4); g.position.set(-6.75, y + 0.1, z); g.rotation.x = TILT;
      if (collector === 'tubes') { for (let i = 0; i < 12; i++) g.add(rod([-0.95 + i * 0.172, 0.07, -0.95], [-0.95 + i * 0.172, 0.07, 1.05], 0.055, mat('#1c2a4d', { roughness: 0.2 }))); g.add(box(2.15, 0.16, 0.18, '#b9c3c8', 0, 0.09, -1)); }
      else for (const x of [-0.53, 0.53]) g.add(box(1, 0.1, 2, '#aeb8bd', x, 0, 0), box(0.92, 0.02, 1.92, mat('#0c1116', { roughness: 0.15 }), x, 0.06, 0));
      g.add(rod([-1.05, 0.38, -1.5], [1.05, 0.38, -1.5], 0.32, '#e6eaeb'));
      built.add(g);
    }
    const S = 1.3, bw = battery.size[0] * S, bh = battery.size[1] * S * 1.05, bd = battery.size[2] * S + 0.06, colsB = Math.min(3, batteries);
    const bats = new T.Group(); bats.userData.part = 'battery';
    for (let i = 0; i < batteries; i++) {
      const c = i % 3, r = Math.floor(i / 3), g = new T.Group();
      g.position.set(6.55 + (c - (colsB - 1) / 2) * (bw + 0.07), 0.2 + bh / 2 + r * (bh + 0.08), 0.12 + bd / 2);
      g.add(box(bw, bh, bd, '#f2f4f4'), box(0.11, bh * 0.72, 0.02, '#26363b', 0, 0, bd / 2 + 0.005));
      const bar = box(0.085, bh * 0.69, 0.03, new T.MeshBasicMaterial({ color: COLOR.battery })); bar.position.z = bd / 2 + 0.01; g.add(bar);
      socBars.push([bar, bh * 0.69]); bats.add(g);
    }
    built.add(bats);
    labels.water.hidden = water !== 'solar';
  }

  const C = (a, b, t) => new T.Color(a).lerp(new T.Color(b), Math.min(1, Math.max(0, t)));
  /** s: {sun, light 0..1, cloud 0..1, pv, bat, grid, load, out, soc, dark, tv, aircon, trip} in watts */
  function update(s) { now = s; }
  const speed = w => Math.abs(w) < 15 ? 0 : Math.sign(w) * (0.5 + Math.sqrt(Math.abs(w) / 1000) * 0.9);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), dir = new T.Vector3(), one = new T.Vector3(1, 1, 1), p = new T.Vector3();
  st.onFrame(dt => {
    if (!now) return;
    time += dt;
    const s = now, el = s.sun.up, day = Math.min(1, Math.max(0, (el + 0.08) / 0.3)), gold = Math.max(0, 1 - Math.abs(el - 0.05) / 0.22) * (1 - s.cloud);
    sky.material.uniforms.top.value.copy(C(C('#0a1526', '#3f8fce', day), '#8b9aa3', s.cloud ** 2 * day * 0.85));
    sky.material.uniforms.low.value.copy(C(C(C('#1b2b41', '#cfe6ee', day), '#c3cacc', s.cloud ** 2 * day * 0.85), '#f0a062', gold * (0.25 + day * 0.4)));
    scene.fog.color.copy(sky.material.uniforms.low.value);
    stars.material.opacity = Math.max(0, 1 - day * 1.6) * (1 - s.cloud);
    hemi.intensity = 0.95 + day * (1.55 - s.cloud * 0.5); hemi.color.copy(C('#7f9cc9', '#e6f3ff', day));
    // The viewer looks south, so east is on the left.
    dir.set(-s.sun.east, Math.max(0.04, el), s.sun.north).normalize();
    sun.position.copy(dir).multiplyScalar(42).add(sun.target.position);
    sun.intensity = el > 0 ? Math.min(1, el * 5) * 3.4 * (1 - s.cloud * 0.9) : 0; sun.color.copy(C('#ffb36b', '#fff4e0', el * 2.4));
    disc.position.set(-s.sun.east, el, s.sun.north).multiplyScalar(150); disc.visible = el > -0.03 && s.cloud < 0.7;
    cloudMat.opacity = s.cloud * 0.95; cloudMat.color.copy(C('#39485c', s.cloud > 0.7 ? '#aab3b8' : '#ffffff', day)); clouds.visible = s.cloud > 0.02;
    clouds.children.forEach((c, i) => { c.position.x += dt * (0.25 + (i % 3) * 0.12); if (c.position.x > 38) c.position.x = -32; });
    const lit = s.trip ? 0 : s.dark;
    glass.emissiveIntensity = lit * 1.6; tvGlass.emissive.set(s.tv ? '#8fc6ff' : '#ffca72');
    tvGlass.emissiveIntensity = s.trip ? 0 : s.tv ? (1.1 + 0.35 * Math.sin(time * 5) * Math.sin(time * 2.3)) * (1 - day * 0.7) : lit * 1.6;
    if (s.aircon) fan.rotation.z += dt * 9;
    flows.pv.set(speed(s.pv)); flows.bat.set(-speed(s.bat)); flows.ac.set(speed(s.out)); flows.grid.set(speed(s.grid)); flows.load.set(speed(s.load));
    for (const f of Object.values(flows)) f.tick(dt);
    led.material.color.set(s.trip ? '#ff4b3e' : '#35d28a'); screen.material.emissiveIntensity = s.trip ? 0.1 : 0.9;
    for (const [bar, h] of socBars) { bar.scale.y = Math.max(0.02, s.soc / 100); bar.position.y = -h / 2 + h * bar.scale.y / 2; }
    const shown = el > 0.03 ? Math.round(N * s.light) : 0; rays.visible = shown > 0;
    if (shown) {
      q.setFromUnitVectors(up, dir);
      for (let i = 0; i < N; i++) {
        const [a, b, c] = seeds[i], t = 1 - ((time * 0.45 + c) % 1), [y, z] = slopeAt(0.4 + b * 4.6);
        p.set(-7.8 + a * 12, y, z).addScaledVector(dir, 0.6 + t * 8);
        m4.compose(p, q, one); if (i >= shown) m4.makeScale(0, 0, 0);
        rays.setMatrixAt(i, m4);
      }
      rays.instanceMatrix.needsUpdate = true;
    }
  });
  return { configure, update, reset: st.reset, look: st.look };
}
