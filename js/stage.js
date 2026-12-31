// Shared 3D plumbing: renderer, drag to turn, resize, labels, and flowing dots.
import * as T from '../vendor/three.module.min.js';

export const COLOR = { solar: '#f29a1f', house: '#2f86ea', battery: '#17b98c', grid: '#c05cb3' };
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
export function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const b = new T.Mesh(new T.BoxGeometry(w, h, d), typeof m === 'string' ? mat(m) : m);
  b.position.set(x, y, z); b.castShadow = b.receiveShadow = true;
  return b;
}
export function rod(a, b, r, m) {
  const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A);
  const c = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 14), typeof m === 'string' ? mat(m) : m);
  c.position.copy(A).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); c.castShadow = true;
  return c;
}
export const path = pts => {
  const curve = new T.CurvePath(), v = pts.map(p => new T.Vector3(...p));
  for (let i = 1; i < v.length; i++) curve.add(new T.LineCurve3(v[i - 1], v[i]));
  return curve;
};
export function pipe(pts, r, m) {
  const g = new T.Group();
  for (let i = 1; i < pts.length; i++) g.add(rod(pts[i - 1], pts[i], r, m));
  for (const p of pts.slice(1, -1)) { const s = new T.Mesh(new T.SphereGeometry(r, 12, 8), m); s.position.set(...p); g.add(s); }
  return g;
}

/** Dots that travel along a path. set(speed) in metres a second; negative runs backwards, 0 hides them. */
export class Flow extends T.InstancedMesh {
  constructor(curve, color, { gap = 0.55, r = 0.07 } = {}) {
    const len = curve.getLength(), n = Math.max(3, Math.round(len / gap));
    super(new T.SphereGeometry(r, 10, 8), new T.MeshBasicMaterial({ color, toneMapped: false }), n);
    Object.assign(this, { curve, len, speed: 0, phase: 0, m4: new T.Matrix4(), frustumCulled: false, visible: false });
  }
  set(speed) { this.speed = speed; this.visible = Math.abs(speed) > 1e-3; }
  tick(dt) {
    if (!this.visible) return;
    this.phase = (((this.phase + this.speed * dt / this.len) % 1) + 1) % 1;
    for (let i = 0; i < this.count; i++) {
      const p = this.curve.getPointAt((this.phase + i / this.count) % 1);
      this.setMatrixAt(i, this.m4.makeTranslation(p.x, p.y, p.z));
    }
    this.instanceMatrix.needsUpdate = true;
  }
}

export function dispose(root) {
  root.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose?.(); });
  root.removeFromParent();
}

/** view: {target, yaw, pitch, dist, wide} — wide is the scene width that must stay in view. */
export function createStage(host, { view, fov = 34, shadows = true, limits = [0.05, 1.2], onPick, describe }) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); }
  catch { host.classList.add('no3d'); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const canvas = renderer.domElement, scene = new T.Scene(), camera = new T.PerspectiveCamera(fov, 1, 0.1, 400);
  canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', describe);
  host.prepend(canvas);
  const cam = { ...view, target: new T.Vector3(...view.target) }, goal = { ...cam, target: cam.target.clone() }, labels = [];
  let w = 1, h = 1, seen = false, last = 0, frame = () => {};
  const place = () => {
    const need = cam.wide / 2 / Math.tan(fov * Math.PI / 360) / Math.max(0.2, w / h), d = Math.max(cam.dist, need);
    camera.position.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(d).add(cam.target);
    camera.lookAt(cam.target);
  };
  const v = new T.Vector3();
  function loop(t) {
    if (!seen || document.hidden) { last = 0; return; }
    requestAnimationFrame(loop);
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 0.016; last = t;
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 7);
    for (const q of ['yaw', 'pitch', 'dist', 'wide']) cam[q] += (goal[q] - cam[q]) * k;
    cam.target.lerp(goal.target, k);
    place(); frame(dt); renderer.render(scene, camera);
    for (const l of labels) {
      v.set(...l.at).project(camera);
      const half = l.el.offsetWidth / 2, off = l.hidden || v.z > 1;
      l.el.hidden = !!off;
      if (off) continue;
      const x = Math.min(w - half - 6, Math.max(half + 6, (v.x + 1) / 2 * w)), y = Math.min(h - 18, Math.max(18, (1 - v.y) / 2 * h));
      l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
    }
  }
  const wake = () => { if (seen && !last) { last = 0; requestAnimationFrame(loop); } };
  new ResizeObserver(() => {
    w = host.clientWidth; h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }).observe(host);
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { last = 0; requestAnimationFrame(loop); } }, { rootMargin: '80px' }).observe(host);
  document.addEventListener('visibilitychange', wake);

  let drag = null, moved = 0;
  const turn = (dx, dy) => { goal.yaw = Math.max(view.yaw - 1.5, Math.min(view.yaw + 1.5, goal.yaw - dx)); goal.pitch = Math.max(limits[0], Math.min(limits[1], goal.pitch + dy)); };
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy);
    turn(dx * 0.006, e.pointerType === 'touch' ? 0 : dy * 0.005); drag = [e.clientX, e.clientY];
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerup', e => {
    drag = null;
    if (moved > 6 || !onPick) return;
    const r = canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / w * 2 - 1, 1 - (e.clientY - r.top) / h * 2), camera);
    for (const hit of ray.intersectObjects(scene.children, true)) {
      let o = hit.object;
      while (o && !o.userData.part) o = o.parent;
      if (o) { onPick(o.userData.part); return; }
      if (hit.object.isInstancedMesh || hit.object.material?.transparent) continue;
      return;
    }
  });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
    if (k) { e.preventDefault(); turn(-k[0], k[1]); }
  });
  return {
    scene, renderer, camera,
    onFrame(f) { frame = f; },
    look(o) { Object.assign(goal, o, { target: o.target ? new T.Vector3(...o.target) : goal.target }); },
    reset() { Object.assign(goal, view, { target: new T.Vector3(...view.target) }); },
    label(el, at) { const l = { el, at, hidden: false }; labels.push(l); return l; },
  };
}
