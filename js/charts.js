// Time charts drawn as SVG, with a shared crosshair and tooltip.
import { DT, SLOTS } from './sun.js';
const NS = 'http://www.w3.org/2000/svg';
export const C = { solar: '#d97a00', house: '#1f6fd1', battery: '#12a07a', grid: '#a8459c' };
const el = (n, a = {}, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
export const clock = h => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

/**
 * panels: [{title, max, ticks, unit, h, area?, lines: [{key, name, color, data}], refs: [{y, name}]}]
 * strips: [{name, color, on: i => bool}]
 */
export function timeChart(host, { panels, strips = [], days = 1, dayNames, nights, tip }) {
  host.textContent = '';
  const W = Math.max(300, host.clientWidth || 700), L = 38, R = 10, n = panels[0].lines[0].data.length, x = i => L + i / n * (W - L - R);
  const all = panels.flatMap(p => p.lines);
  if (all.length > 1 || strips.length) {
    const lg = document.createElement('div'); lg.className = 'legend';
    for (const l of [...all, ...strips]) { const s = document.createElement('span'), i = document.createElement('i'); i.style.background = l.color; s.append(i, l.name); lg.append(s); }
    host.append(lg);
  }
  let H = 0; const tops = panels.map(p => { const t = H + 26; H = t + p.h + 12; return t; });
  const stripTop = H + 6; H += strips.length * 20 + (strips.length ? 6 : 0) + 20;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': panels.map(p => p.title).join('. ') });
  for (const [a, b] of nights ?? []) svg.append(el('rect', { x: x(a), y: tops[0], width: Math.max(0, x(b) - x(a)), height: H - tops[0] - 20, fill: '#10262f', opacity: 0.055 }));
  panels.forEach((p, k) => {
    const top = tops[k], y = v => top + p.h - Math.min(1, Math.max(0, (v - (p.min ?? 0)) / (p.max - (p.min ?? 0)))) * p.h;
    svg.append(el('text', { x: 0, y: top - 11, class: 'cap' }, p.title));
    for (const t of p.ticks) svg.append(el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: '#ccd8dc' }), el('text', { x: L - 7, y: y(t) + 4, 'text-anchor': 'end' }, t));
    for (const l of p.lines) {
      let d = ''; const st = days > 1 ? 2 : 1;
      for (let i = 0; i < n; i += st) d += `${i ? 'L' : 'M'}${x(i + 0.5).toFixed(1)} ${y(l.data[i]).toFixed(1)}`;
      if (l.fill) svg.append(el('path', { d: `${d}L${x(n)} ${y(p.min ?? 0)}L${L} ${y(p.min ?? 0)}Z`, fill: l.color, opacity: 0.12 }));
      svg.append(el('path', { d, fill: 'none', stroke: l.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    }
    for (const r of p.refs ?? []) svg.append(el('line', { x1: L, x2: W - R, y1: y(r.y), y2: y(r.y), stroke: '#4d626b', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }), el('text', { x: W - R, y: y(r.y) - 5, 'text-anchor': 'end' }, r.name));
  });
  strips.forEach((s, k) => {
    const y = stripTop + k * 20; svg.append(el('rect', { x: L, y: y + 3, width: W - L - R, height: 10, fill: '#dbe5e8', rx: 2 }));
    for (let i = 0, a = -1; i <= n; i++) { const on = i < n && s.on(i); if (on && a < 0) a = i; if (!on && a >= 0) { svg.append(el('rect', { x: x(a), y: y + 3, width: Math.max(1.5, x(i) - x(a)), height: 10, fill: s.color, rx: 2 })); a = -1; } }
  });
  if (days === 1) for (let h = 0; h <= 24; h += W < 460 ? 6 : 3) svg.append(el('text', { x: x(h / DT), y: H - 4, 'text-anchor': h ? h === 24 ? 'end' : 'middle' : 'start' }, `${String(h).padStart(2, '0')}:00`));
  else for (let d = 0; d < days; d++) {
    if (d) svg.append(el('line', { x1: x(d * SLOTS), x2: x(d * SLOTS), y1: tops[0], y2: H - 20, stroke: '#8fa2a9' }));
    svg.append(el('text', { x: x((d + 0.5) * SLOTS), y: H - 4, 'text-anchor': 'middle' }, W < 520 ? `Day ${d + 1}` : dayNames[d]));
  }
  const now = el('line', { y1: tops[0] - 4, y2: H - 20, stroke: '#10262f', 'stroke-width': 1.5, visibility: 'hidden' }), hair = el('line', { y1: tops[0] - 4, y2: H - 20, stroke: '#10262f', visibility: 'hidden' });
  const hit = el('rect', { x: L, y: 0, width: W - L - R, height: H, fill: 'transparent' }); svg.append(now, hair, hit); host.append(svg);
  const box = document.createElement('div'); box.className = 'tip'; box.hidden = true; host.append(box);
  hit.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * n)));
    hair.setAttribute('x1', x(i + 0.5)); hair.setAttribute('x2', x(i + 0.5)); hair.setAttribute('visibility', 'visible');
    box.textContent = ''; const b = document.createElement('b'); b.textContent = `${days > 1 ? `Day ${Math.floor(i / SLOTS) + 1}, ` : ''}${clock((i % SLOTS) * DT)}`; box.append(b);
    for (const line of tip(i)) box.append(document.createElement('br'), line);
    box.hidden = false; const px = x(i + 0.5) / W * r.width; box.style.left = `${px > r.width / 2 ? px - box.offsetWidth - 12 : px + 12}px`; box.style.top = `${tops[0] + (host.querySelector('.legend')?.offsetHeight ?? 0)}px`;
  });
  hit.addEventListener('pointerleave', () => { box.hidden = true; hair.setAttribute('visibility', 'hidden'); });
  return { cursor: i => { now.setAttribute('x1', x(i)); now.setAttribute('x2', x(i)); now.setAttribute('visibility', 'visible'); } };
}
export function niceMax(kw) { const m = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25].find(v => v >= kw) ?? Math.ceil(kw / 10) * 10; return { max: m, ticks: [0, m / 2, m] }; }
