// DC and AC side by side: electrons in copper, the inverter's switches, and voltage over time.
import * as T from '../vendor/three.module.min.js';
import { COLOR, box, createStage, mat, rod } from './stage.js';

const BARS = 44, E = 26, LEN = 6;
const VIEWS = {
  all: { target: [0, 1.1, 0], yaw: 0, pitch: 0.16, dist: 10.5, wide: 18.4 },
  dc: { target: [-4.6, 1.0, 0], yaw: -0.22, pitch: 0.18, dist: 8.5, wide: 9 },
  inverter: { target: [0, 0.9, 0], yaw: 0.12, pitch: 0.24, dist: 6.5, wide: 5.2 },
  ac: { target: [4.6, 1.0, 0], yaw: 0.22, pitch: 0.18, dist: 8.5, wide: 9 },
};

export function createCurrent(host, els) {
  const st = createStage(host, { view: VIEWS.all, limits: [0.02, 0.9], describe: 'A wire from a solar panel carries DC into an inverter, and a wire from the inverter carries AC to a lamp. Electrons drift one way in the DC wire and shake back and forth in the AC wire.' });
  if (!st) return null;
  const { scene } = st;
  scene.background = new T.Color('#0e2430'); scene.fog = new T.Fog('#0e2430', 12, 34);
  scene.add(new T.HemisphereLight('#d7ecf5', '#29414a', 1.7));
  const key = new T.DirectionalLight('#ffffff', 2.2); key.position.set(4, 9, 7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 5, bottom: -5 }); scene.add(key);
  const floor = new T.Mesh(new T.PlaneGeometry(80, 40).rotateX(-Math.PI / 2), mat('#14313e')); floor.position.y = -1.1; floor.receiveShadow = true; scene.add(floor);

  const wireMat = () => new T.MeshStandardMaterial({ color: '#d98a57', transparent: true, opacity: 0.26, roughness: 0.3, depthWrite: false });
  const electron = new T.SphereGeometry(0.085, 14, 10), ion = new T.SphereGeometry(0.12, 12, 8), m4 = new T.Matrix4();
  const sides = [-1, 1].map(sgn => {
    const x0 = sgn < 0 ? -1.35 - LEN : 1.35, group = new T.Group(); scene.add(group);
    const tube = rod([x0, 0, 0], [x0 + LEN, 0, 0], 0.42, wireMat()); tube.castShadow = false; group.add(tube);
    const ions = new T.InstancedMesh(ion, mat('#b5693c', { transparent: true, opacity: 0.55 }), 26);
    for (let i = 0; i < 26; i++) ions.setMatrixAt(i, m4.makeTranslation(x0 + 0.22 + Math.floor(i / 2) * 0.46, i % 2 ? 0.17 : -0.17, i % 2 ? -0.14 : 0.14));
    const el = new T.InstancedMesh(electron, new T.MeshBasicMaterial({ color: '#7fdcff', toneMapped: false }), E); el.frustumCulled = false;
    const bars = new T.InstancedMesh(new T.BoxGeometry(0.085, 1, 0.085), new T.MeshBasicMaterial({ color: sgn < 0 ? COLOR.solar : COLOR.house, toneMapped: false }), BARS); bars.frustumCulled = false;
    group.add(ions, el, bars, rod([x0, 1.75, 0], [x0 + LEN, 1.75, 0], 0.012, '#6e8c97'));
    return { x0, el, bars, sgn };
  });

  const panel = new T.Group(); panel.position.set(-8.1, 0.35, 0); panel.rotation.set(0, 0.5, -0.35);
  panel.add(box(0.12, 2, 1.7, '#c9d1d6')); const cells = box(0.02, 1.88, 1.58, mat('#17345e', { roughness: 0.25, emissive: '#234f8d', emissiveIntensity: 0.35 }), -0.07); panel.add(cells);
  for (let i = -2; i <= 2; i++) panel.add(box(0.012, 1.88, 0.012, '#88a0b5', -0.085, 0, i * 0.3), box(0.012, 0.012, 1.58, '#88a0b5', -0.085, i * 0.36, 0));
  panel.rotation.set(0, 0.95, -0.4); scene.add(panel);

  const lamp = new T.Group(); lamp.position.set(8.1, 0, 0); scene.add(lamp);
  const bulb = new T.Mesh(new T.SphereGeometry(0.55, 24, 18), new T.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffc454', emissiveIntensity: 1, transparent: true, opacity: 0.92 })); bulb.position.y = 0.75;
  const glow = new T.PointLight('#ffcf7a', 8, 9); glow.position.y = 0.8;
  lamp.add(bulb, glow, rod([0, -0.1, 0], [0, 0.32, 0], 0.24, mat('#b8c2c6', { metalness: 0.5, roughness: 0.4 })), rod([0, -0.4, 0], [0, -0.1, 0], 0.34, '#22424e'), rod([-0.75, 0, 0], [0, -0.05, 0], 0.09, '#d98a57'));

  const shell = new T.Mesh(new T.BoxGeometry(2.5, 2.2, 1.5), new T.MeshStandardMaterial({ color: '#e6f2f5', transparent: true, opacity: 0.13, roughness: 0.1, depthWrite: false })); shell.position.y = 0.15; scene.add(shell);
  const edges = new T.LineSegments(new T.EdgesGeometry(shell.geometry), new T.LineBasicMaterial({ color: '#a9c7d1' })); edges.position.copy(shell.position); scene.add(edges);
  const switches = [[-0.55, 0.65], [0.55, 0.65], [-0.55, -0.35], [0.55, -0.35]].map(([x, y]) => {
    const s = box(0.5, 0.5, 0.5, mat('#33505b', { emissive: '#ff9a1f', emissiveIntensity: 0 }), x, y, 0); scene.add(s); return s;
  });
  const bus = mat('#d98a57');
  for (const y of [1.08, -0.78]) scene.add(rod([-1.1, y, 0], [0.55, y, 0], 0.04, bus));
  scene.add(rod([-1.1, -0.78, 0], [-1.1, 1.08, 0], 0.04, bus));
  for (const x of [-0.55, 0.55]) scene.add(rod([x, -0.78, 0], [x, 1.08, 0], 0.04, bus));
  scene.add(rod([-0.55, 0.15, 0.02], [-0.55, 0.15, 0.5], 0.04, bus), rod([-0.55, 0.15, 0.5], [1.25, 0.15, 0.5], 0.04, bus), rod([0.55, 0.15, 0], [1.25, 0.15, 0], 0.04, bus));

  st.label(els.dc, [-4.35, 3.05, 0]); st.label(els.inv, [0, 1.75, 0.6]); st.label(els.ac, [4.35, 3.05, 0]);
  let t = 0, hz = 0.5, sunny = 1;
  st.onFrame(dt => {
    t += dt;
    const d = st.camera.position.length(); scene.fog.near = d + 3; scene.fog.far = d + 24;
    const phase = 2 * Math.PI * hz * t, now = Math.sin(phase);
    for (const s of sides) {
      for (let i = 0; i < E; i++) {
        const lane = i * 2.399, home = (i + 0.5) / E * LEN;
        const x = s.sgn < 0 ? (home + (sunny ? t * 0.55 : 0)) % LEN : Math.min(LEN - 0.05, Math.max(0.05, home - Math.cos(phase) * 0.42 * sunny));
        s.el.setMatrixAt(i, m4.makeTranslation(s.x0 + x, Math.sin(lane) * 0.24, Math.cos(lane) * 0.24));
      }
      s.el.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < BARS; i++) {
        const back = i / (BARS - 1), v = (s.sgn < 0 ? 0.62 : Math.sin(phase - back * 4 * Math.PI) * 0.95) * sunny, hgt = Math.max(0.03, Math.abs(v));
        const x = s.sgn < 0 ? s.x0 + LEN - back * LEN : s.x0 + back * LEN;
        m4.makeScale(1, hgt, 1).setPosition(x, 1.75 + Math.sign(v || 1) * hgt / 2, 0); s.bars.setMatrixAt(i, m4);
      }
      s.bars.instanceMatrix.needsUpdate = true;
    }
    switches.forEach((s, i) => { const on = sunny && ((i === 0 || i === 3) ? now > 0 : now < 0); s.material.emissiveIntensity = on ? 0.2 + Math.abs(now) * 0.7 : 0; });
    bulb.material.emissiveIntensity = sunny * (0.75 + now * now * 0.45); glow.intensity = sunny * (6 + now * now * 4); cells.material.emissiveIntensity = 0.1 + sunny * 0.4;
  });
  return { focus: k => st.look(VIEWS[k]), slow: x => { t = t * hz / (50 / x); hz = 50 / x; }, sun: on => { sunny = on ? 1 : 0; } };
}
