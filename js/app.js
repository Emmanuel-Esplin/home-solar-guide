// Page controller: reads the controls, runs the model and updates every view.
import { APPLIANCES, ASSUME, BATTERIES, CITIES, INVERTERS, MONTHS, PANELS, SOURCES, WEATHER } from './data.js';
import { DT, SLOTS, dayClimate, dayGeometry, sunAt } from './sun.js';
import { checks, describe, geyserRun, gridWorks, loadSummary, parts, recommend, simulate, slotsFor } from './sim.js';
import { C, clock, niceMax, timeChart } from './charts.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const kw = w => `${(w / 1000).toFixed(Math.abs(w) < 9950 ? 1 : 0)}\u00a0kW`, power = w => Math.abs(w) < 100 ? `${Math.round(w)}\u00a0W` : Math.abs(w) < 995 ? `${Math.round(w / 5) * 5}\u00a0W` : kw(w);
const kwh = x => `${x.toFixed(1)}\u00a0kWh`, slot = h => Math.min(SLOTS - 1, Math.floor(h / DT));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, KEY = 'home-solar-guide-v1';
const PLAY = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2l12 7-12 7z"/></svg>', PAUSE = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 2h4v14H3zM11 2h4v14h-4z"/></svg>';

/* ---------- State ---------- */
const defaults = () => ({
  city: 'jhb', month: new Date().getMonth(), panel: 'cs6r410', panels: 14, inverter: 's5', battery: 'w53', batteries: 2, reserve: 30, water: 'solar',
  geyser: { collector: 'flat', tank: 150, people: 3, set: 60, backup: 'timer', blanket: true },
  apps: APPLIANCES.map(a => ({ id: a.id, qty: a.qty, w: a.w, hours: Math.round(slotsFor(a).reduce((x, y) => x + y, 0) * DT * 100) / 100, essential: a.essential })),
});
const num = (v, lo, hi, d) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const pick = (v, list, d) => list.includes(v) ? v : d;
/** Saved data may be old or edited by hand, so every value is checked before use. */
function load() {
  const d = defaults(); let s;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* start fresh */ }
  if (!s || typeof s !== 'object') return d;
  const ids = l => l.map(x => x.id), g = s.geyser ?? {};
  return {
    city: pick(s.city, ids(CITIES), d.city), month: d.month, panel: pick(s.panel, ids(PANELS), d.panel), panels: Math.round(num(s.panels, 4, 30, d.panels)),
    inverter: pick(s.inverter, ids(INVERTERS), d.inverter), battery: pick(s.battery, ids(BATTERIES), d.battery), batteries: Math.round(num(s.batteries, 1, 6, d.batteries)),
    reserve: num(s.reserve, 10, 80, d.reserve), water: pick(s.water, ['solar', 'electric', 'gas'], d.water),
    geyser: { collector: pick(g.collector, ['flat', 'tubes'], 'flat'), tank: pick(g.tank, [100, 150, 200, 300], 150), people: Math.round(num(g.people, 1, 8, 3)), set: num(g.set, 50, 65, 60), backup: pick(g.backup, ['timer', 'always', 'off'], 'timer'), blanket: typeof g.blanket === 'boolean' ? g.blanket : true },
    apps: d.apps.map(a => { const o = Array.isArray(s.apps) ? s.apps.find(x => x?.id === a.id) ?? {} : {}; return { id: a.id, qty: Math.round(num(o.qty, 0, 99, a.qty)), w: num(o.w, 0, 20000, a.w), hours: num(o.hours, 0, 24, a.hours), essential: typeof o.essential === 'boolean' ? o.essential : a.essential }; }),
  };
}
let cfg = load();
const ui = { hour: 10.5, playing: false, weather: 'average', grid: 'on', boosts: [], node: 'panels', view: 'all', spell: 'one', spellgrid: 'on', ghour: 11, gplaying: false };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* private mode */ } };
const full = () => ({ ...cfg, city: CITIES.find(c => c.id === cfg.city), apps: cfg.apps.map(a => ({ ...APPLIANCES.find(x => x.id === a.id), ...a })) });

let sys, sim, summary, waterKwh, house = null, wire = null, geyser3 = null, dayChart = null, gChart = null, gday = null, gclim = null, nodes = {};

/* ---------- Controls ---------- */
const fill = (el, list) => el.replaceChildren(...list.map(([v, t]) => make('option', { value: v, textContent: t })));
fill($('panel'), PANELS.map(p => [p.id, `Canadian Solar ${p.name}`]));
fill($('inverter'), INVERTERS.map(p => [p.id, p.name]));
fill($('battery'), BATTERIES.map(p => [p.id, `${p.name}, ${p.kwh} kWh`]));
fill($('batteries'), [1, 2, 3, 4, 5, 6].map(n => [n, n]));
fill($('city'), CITIES.map(c => [c.id, c.name])); fill($('month'), MONTHS.map((m, i) => [i, m]));
fill($('gpeople'), [1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, n]));

function bind(id, get, set, event = 'change') { const e = $(id); e.addEventListener(event, () => { set(e.type === 'checkbox' ? e.checked : e.value); refresh(); }); binds.push(() => { if (e.type === 'checkbox') e.checked = get(); else e.value = get(); }); }
const binds = [];
for (const k of ['panel', 'inverter', 'battery', 'city', 'water']) bind(k, () => cfg[k], v => { cfg[k] = v; });
bind('month', () => cfg.month, v => { cfg.month = +v; }); bind('batteries', () => cfg.batteries, v => { cfg.batteries = +v; });
bind('panels', () => cfg.panels, v => { cfg.panels = +v; }, 'input'); bind('reserve', () => cfg.reserve, v => { cfg.reserve = +v; }, 'input');
bind('gbackup', () => cfg.geyser.backup, v => { cfg.geyser.backup = v; }); bind('gcollector', () => cfg.geyser.collector, v => { cfg.geyser.collector = v; });
bind('gtank', () => cfg.geyser.tank, v => { cfg.geyser.tank = +v; }); bind('gpeople', () => cfg.geyser.people, v => { cfg.geyser.people = +v; });
bind('gblanket', () => cfg.geyser.blanket, v => { cfg.geyser.blanket = v; });
bind('gset', () => cfg.geyser.set, v => { cfg.geyser.set = +v; }, 'input');
$('gweather').addEventListener('change', () => refresh()); $('gcut').addEventListener('change', () => refresh());
for (const f of ['build', 'gform']) $(f).addEventListener('submit', e => e.preventDefault());

function segment(id, options, key, after = refresh) {
  const host = $(id);
  host.replaceChildren(...options.map(([v, t]) => { const b = make('button', { type: 'button', textContent: t }); b.dataset.v = v; b.addEventListener('click', () => { ui[key] = v; paint(); after(); }); return b; }));
  const paint = () => { for (const b of host.children) b.setAttribute('aria-pressed', b.dataset.v === ui[key]); };
  paint();
}
segment('weather', WEATHER.map(w => [w.id, w.name]), 'weather');
segment('gridmode', [['on', 'Grid on'], ['evening', 'Power cut 18:00–20:30'], ['off', 'No grid all day']], 'grid');
segment('spell', [['night', 'Normal days and nights'], ['one', 'One cloudy day'], ['three', 'Three cloudy days']], 'spell', () => drawSpell());
segment('spellgrid', [['on', 'Grid on'], ['off', 'Grid off']], 'spellgrid', () => drawSpell());

/* ---------- Refresh everything that depends on the settings ---------- */
let queued = false;
function refresh() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; compute(); }); } }
function compute() {
  save(); sys = full();
  for (const b of binds) b();
  $('panelsOut').value = `${cfg.panels} × ${parts(cfg).panel.w} W = ${(cfg.panels * parts(cfg).panel.w / 1000).toFixed(1)} kW`;
  $('reserveOut').value = `${cfg.reserve}\u00a0%`; $('gsetOut').value = `${cfg.geyser.set} °C`;
  waterKwh = cfg.water === 'gas' ? 0 : geyserRun({ ...cfg.geyser, type: cfg.water }, sys.city, cfg.month, ['average'])[0].elementKwh;
  sim = simulate(sys, [ui.weather], { grid: ui.grid, boosts: ui.boosts }); summary = loadSummary(sys, waterKwh);
  const has = id => cfg.apps.find(a => a.id === id).qty > 0, p = parts(cfg);
  house?.configure({ ...p, panels: cfg.panels, batteries: cfg.batteries, water: cfg.water, collector: cfg.geyser.collector, hasAircon: has('aircon'), hasPool: has('pool') });
  drawChecks(); drawDay(); drawLoad(); drawSpell(); drawDrain(); drawGeyser(); hud(true);
}

function icon(level) {
  const t = document.createElement('template');
  t.innerHTML = { ok: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M5.5 10.500l3 3 6-6.500" fill="none" stroke="#fff" stroke-width="2"/></svg>', warn: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.500l9 16.500H1z" fill="currentColor"/><path d="M10 7v5M10 14v2" stroke="#fff" stroke-width="2"/></svg>', bad: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 1h8l5 5v8l-5 5H6l-5-5V6z" fill="currentColor"/><path d="M6.500 6.500l7 7M13.500 6.500l-7 7" stroke="#fff" stroke-width="2"/></svg>' }[level];
  return t.content.firstChild;
}
function drawChecks() {
  const r = checks(cfg, sys.city, summary.essentialPeak), names = { ok: 'Fine: ', warn: 'Take care: ', bad: 'Problem: ' };
  $('checks').replaceChildren(...r.list.map(c => { const s = make('strong', { textContent: c.title }), li = make('li', { className: c.level }, icon(c.level), make('span', {}, s, c.text)); li.setAttribute('aria-label', names[c.level] + c.title + '. ' + c.text); return li; }));
  const bad = r.list.find(c => c.level === 'bad'), warn = r.list.filter(c => c.level === 'warn').length, v = $('verdict');
  v.className = `verdict ${bad ? 'bad' : ''}`;
  v.textContent = bad ? `${bad.title}. ${bad.text} The solar system stays off until this is fixed.` : warn ? `This works, with ${warn} thing${warn > 1 ? 's' : ''} to watch. See the checks below.` : 'This equipment works well together.';
}

const nightsOf = (city, month, days) => { const g = dayGeometry(city, month), out = []; for (let d = 0; d < days; d++) out.push([d * SLOTS, d * SLOTS + g.sunrise / DT], [d * SLOTS + g.sunset / DT, (d + 1) * SLOTS]); return out; };
const scaled = a => Float64Array.from(a, v => v / 1000);
function energyChart(host, s, opts) {
  const pv = scaled(s.pv), load = scaled(s.load), grid = scaled(s.grid), top = niceMax(Math.max(1, ...pv, ...load, ...grid));
  return timeChart(host, { ...opts,
    panels: [{ title: 'Power (kW)', h: 170, ...top, lines: [{ name: 'Panels can make', color: C.solar, data: pv, fill: true }, { name: 'House uses', color: C.house, data: load }, { name: 'From the grid', color: C.grid, data: grid }] },
      { title: 'Battery charge (%)', h: 84, max: 100, ticks: [0, 50, 100], refs: [{ y: s.keep, name: `Kept for power cuts: ${Math.round(s.keep)}\u00a0%` }], lines: [{ name: 'Battery charge', color: C.battery, data: s.soc, fill: true }] }],
    tip: i => [`Panels ${power(s.pv[i])}`, `House ${power(s.load[i])}`, `Grid ${power(s.grid[i])}`, `Battery ${Math.round(s.soc[i])}\u00a0%`] });
}
function drawDay() {
  dayChart = energyChart($('daychart'), sim, { nights: nightsOf(sys.city, cfg.month, 1) }); dayChart.cursor(ui.hour / DT);
  const t = make('table'), row = (tag, cells) => { const r = t.insertRow(); for (const c of cells) r.append(make(tag, { textContent: c })); };
  row('th', ['Hour', 'Panels', 'House', 'Grid', 'Battery']);
  for (let h = 0; h < 24; h++) { const avg = a => { let s = 0; for (let i = 0; i < 12; i++) s += a[h * 12 + i]; return s / 12; }; row('td', [clock(h), power(avg(sim.pv)), power(avg(sim.load)), power(avg(sim.grid)), `${Math.round(sim.soc[h * 12 + 11])}\u00a0%`]); }
  $('daytable').replaceChildren(t);
}

/* ---------- Live view ---------- */
const tags = Object.fromEntries(['Solar', 'House', 'Inverter', 'Battery', 'Grid', 'Water'].map(k => [k.toLowerCase(), $(`t${k}`)]));
const say = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const span = (el, t) => say(el.querySelector('span'), t);
const span2h = h => h >= 48 ? 'over 2 days' : h >= 1.5 ? `about ${Math.round(h)} hours` : `about ${Math.max(5, Math.round(h * 12) * 5)} minutes`;

function sentence(i) {
  const s = sim, st = s.state[i], pv = s.used[i], bat = s.bat[i], g = s.grid[i], dark = s.pv[i] < 20;
  if (!s.safe) return st === 'grid' ? 'The solar system is off because the equipment doesn’t match. The grid runs the house.' : 'The equipment doesn’t match, so the solar system is off. With no grid, the house is dark.';
  if (st === 'overload') return 'The backed-up circuits want more than the inverter and battery can give, so the inverter shuts down to protect itself. Switch something off.';
  if (st === 'flat') return 'The battery is empty and there isn’t enough sun, so the backed-up circuits are off until the panels or the grid return.';
  const island = st === 'island' ? ' The grid is off, so only the backed-up circuits have power.' : '';
  if (dark) return (bat < -20 ? `It’s dark, so the battery runs the house${g > 20 ? ' and the grid adds the rest' : ''}.` : bat > 20 ? 'It’s dark and the battery is below its reserve, so the grid runs the house and tops the battery up.' : 'It’s dark and the battery is holding its reserve for a power cut, so the grid runs the house.') + island;
  const spare = s.spare[i] > 60 ? ` ${s.soc[i] > 99 ? 'The battery is full, so ' : 'The battery can’t charge any faster, so '}${power(s.spare[i])} goes unused. This is a good time to run something heavy.` : '';
  if (bat > 20 && g <= 20) return `The panels run the house and charge the battery with ${power(bat)}.${spare}${island}`;
  if (bat < -20) return `The panels can’t cover everything, so the battery adds ${power(-bat)}${g > 20 ? ` and the grid ${power(g)}` : ''}.${island}`;
  if (g > 20) return bat > 20 ? `There’s little sun and the battery is below its reserve, so the grid helps to run the house and top the battery up.${island}` : `The panels supply ${power(pv)} and the grid adds ${power(g)}. The battery is holding its reserve.${island}`;
  return `The panels run the whole house.${spare}${island}`;
}
function hud(force) {
  const i = slot(ui.hour), s = sim, T = s.total, tripped = ['flat', 'overload', 'unsafe'].includes(s.state[i]);
  say($('time'), clock(ui.hour)); if (document.activeElement !== $('hour') || ui.playing || force) $('hour').value = ui.hour;
  $('hour').setAttribute('aria-valuetext', clock(ui.hour)); dayChart?.cursor(ui.hour / DT);
  say($('mSolar'), power(s.used[i])); say($('mSolarDay'), `${s.spare[i] > 60 ? `Could make ${power(s.pv[i])}. ` : ''}${kwh(T.pv)} possible today`);
  say($('mHouse'), tripped ? 'No power' : power(s.load[i])); say($('mHouseDay'), `${kwh(T.load)} used today`);
  const b = s.bat[i], left = (s.soc[i] - (s.state[i] === 'grid' ? s.keep : s.floor)) / 100 * s.cap * ASSUME.battery;
  say($('mBattery'), `${Math.round(s.soc[i])}\u00a0%`);
  say($('mBatteryDay'), b > 20 ? `Charging with ${power(b)}` : b < -20 ? `Supplying ${power(-b)}, ${span2h(Math.max(0, left) * 1000 / -b)} left at this rate` : 'Resting');
  say($('mGrid'), gridWorks(ui.grid, i) ? power(s.grid[i]) : 'Off'); say($('mGridDay'), `${kwh(T.grid)} bought today, ${T.load ? Math.round(Math.max(0, T.load - T.grid) / T.load * 100) : 0}\u00a0% self-powered`);
  say($('status'), sentence(i));
  span(tags.solar, power(s.used[i])); span(tags.house, tripped ? 'No power' : power(s.load[i])); span(tags.inverter, tripped ? 'Shut down' : parts(cfg).inverter.name.replace('Sunsynk ', ''));
  span(tags.battery, `${Math.round(s.soc[i])}\u00a0%${b > 20 ? ', charging' : b < -20 ? ', supplying' : ''}`); span(tags.grid, gridWorks(ui.grid, i) ? power(s.grid[i]) : 'Off'); span(tags.water, `${Math.round(s.tank[i])} °C`);
  drawChips(i); drawWiring(i);
}

const chips = new Map();
$('chips').replaceChildren(...APPLIANCES.map(a => { const b = make('button', { type: 'button' }); b.addEventListener('click', () => toggle(a.id)); chips.set(a.id, b); return b; }), make('button', { type: 'button', className: 'link', id: 'unboost', textContent: 'Back to the normal day' }));
$('unboost').addEventListener('click', () => { ui.boosts = []; refresh(); });
function toggle(id) {
  const i = slot(ui.hour), on = sim.profile.each[id], a = cfg.apps.find(x => x.id === id), running = on[i] && (a.qty > 0 || ui.boosts.some(b => b.id === id && b.on));
  if (running) { let e = i; while (e < SLOTS && on[e]) e++; ui.boosts.push({ id, from: i, to: e, on: false }); }
  else ui.boosts.push({ id, from: i, to: Math.min(SLOTS, i + (['kettle', 'micro'].includes(id) ? 2 : 12)), on: true });
  refresh();
}
function drawChips(i) {
  const grid = gridWorks(ui.grid, i), dead = ['flat', 'overload', 'unsafe'].includes(sim.state[i]);
  for (const a of sys.apps) {
    const b = chips.get(a.id), boosted = ui.boosts.some(x => x.id === a.id && x.on), on = !!sim.profile.each[a.id][i] && (a.qty > 0 || boosted), cut = on && ((!grid && !a.essential) || dead);
    b.setAttribute('aria-pressed', on && !cut); b.classList.toggle('cut', cut); say(b, `${a.name}${cut ? ': no power' : on ? `: ${power(a.w * Math.max(1, a.qty))}` : ''}`);
  }
  $('unboost').hidden = !ui.boosts.length;
}

/* ---------- Parts of the house ---------- */
const partInfo = () => {
  const p = parts(cfg), b = p.battery, v = p.inverter;
  return {
    panels: [`${cfg.panels} × Canadian Solar ${p.panel.name}`, `Light knocks electrons loose in the silicon cells and pushes them round the circuit as DC. Each ${p.panel.model} measures ${p.panel.h.toFixed(2)} × ${p.panel.b.toFixed(2)} m, weighs ${p.panel.kg} kg and works at about ${p.panel.vmp} V and ${p.panel.imp} A in full sun. Heat lowers its output by ${Math.abs(p.panel.tP * 100).toFixed(2)}\u00a0% per °C, so a cool, bright day beats a hot one.`],
    inverter: [`${v.name} hybrid inverter`, `It turns DC from the panels and battery into 230 V AC, charges the battery and decides every moment which source to use. Model ${v.model}: ${v.ac / 1000} kW continuous, double that for 10 seconds, up to ${v.dc / 1000} kW of panels and ${v.batA} A to or from the battery.`],
    battery: [`${cfg.batteries} × ${b.name}`, `Lithium iron phosphate (LiFePO4) cells store DC at 51.2 V. Each ${b.model} holds ${b.kwh} kWh, of which ${b.usable} kWh is usable at the recommended 90 % depth of discharge. Together you have ${(b.usable * cfg.batteries).toFixed(1)} kWh to use.`],
    house: ['Your house', `On this day it uses ${kwh(sim.total.load)}. Backed-up circuits such as lights, fridge and Wi-Fi stay on in a power cut. Heavy circuits such as the oven and geyser stay on the grid side.`],
    board: ['Distribution board (DB)', 'The breakers for each circuit. An installer usually splits it in two: backed-up circuits on the inverter’s output, and heavy circuits that only run when the grid is on.'],
    grid: ['The grid', 'It fills any gap that sun and battery leave. When it fails, the inverter disconnects from it within moments so that no power flows back into the street. This simulator doesn’t sell power back; ask your municipality about feed-in tariffs.'],
    water: ['Solar geyser', 'It heats water directly with sunlight and has an electric element for dull days. The solar geyser section below shows the inside.'],
  };
};
function showPart(host, [title, text]) {
  const x = make('button', { type: 'button', className: 'close', textContent: '×' }); x.setAttribute('aria-label', 'Close'); x.addEventListener('click', () => { host.hidden = true; });
  host.replaceChildren(make('h3', { textContent: title }), make('p', { textContent: text }), x); host.hidden = false; host.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
}
const onPart = k => showPart($('part'), partInfo()[k]);
for (const b of document.querySelectorAll('[data-part]')) b.addEventListener('click', () => onPart(b.dataset.part));

/* ---------- Wiring diagram ---------- */
const BOX = { panels: [20, 40, 'Solar panels'], dcbox: [220, 40, 'DC protection'], inverter: [420, 40, 'Hybrid inverter'], backup: [660, 40, 'Backed-up circuits'], battery: [420, 320, 'Battery'], main: [660, 190, 'Main DB board'], heavy: [660, 330, 'Heavy circuits'], grid: [830, 190, 'Meter and grid'] };
const SIZE = { inverter: [170, 86], backup: [170, 86], main: [130, 86], grid: [115, 86], heavy: [170, 86], battery: [170, 86] };
const WIRES = [['pv1', 'dc', 'M170 83H220'], ['pv2', 'dc', 'M370 83H420'], ['bat', 'dc', 'M505 126V320'], ['out', 'ac', 'M590 83H660'], ['gin', 'ac', 'M660 233H560V126'], ['heavy', 'ac', 'M725 276V330'], ['mains', 'ac', 'M830 233H790']];
const STEPS = {
  panels: ['dc', 'Solar panels', 'Panels are joined plus to minus in a chain called a string, and their voltages add up. The string must be long enough to wake the inverter and short enough to stay under its limit on a freezing morning, when voltage is highest.'],
  dcbox: ['dc', 'DC protection', 'A box with a DC isolator, surge arresters and, where strings are joined, fuses. It lets an electrician disconnect the roof safely and takes the hit from nearby lightning.'],
  inverter: ['both', 'Hybrid inverter', 'The meeting point. Its trackers (MPPT) keep adjusting the panels’ voltage to draw the most power, and its switches turn DC into 230 V AC in step with the grid.'],
  battery: ['dc', 'Battery', 'Connects with thick, short cables through a breaker or fuse, because at 51.2 V even modest power means a large current. A data cable lets the battery tell the inverter how fast it may charge.'],
  backup: ['ac', 'Backed-up circuits', 'Lights, plugs, fridge, Wi-Fi and alarm are moved to the inverter’s LOAD output. They keep running when the grid fails, as long as the total stays under the inverter’s rating.'],
  main: ['ac', 'Main distribution board', 'The board you already have. The inverter’s GRID connection joins here through its own breaker, so solar can also feed the heavy circuits while the grid is on.'],
  heavy: ['ac', 'Heavy circuits', 'Geyser, oven, hob and similar. They can use solar during the day, but they switch off in a power cut so they can’t flatten the battery or overload the inverter.'],
  grid: ['ac', 'Meter and grid', 'Power you buy comes in through the meter. If the grid fails, the inverter must disconnect from it at once. This is called anti-islanding, and it protects people working on the lines.'],
};
function buildWiring() {
  const svg = $('diagram'), NS = 'http://www.w3.org/2000/svg', el = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; return e; };
  svg.append(el('text', { x: 20, y: 22, class: 'k' }, 'DC side (orange)'), el('text', { x: 660, y: 22, class: 'k' }, 'AC side (blue)'));
  for (const [id, kind, d] of WIRES) { const f = el('path', { d, class: 'f' }); svg.append(el('path', { d, class: `w ${kind}` }), f); nodes[`w-${id}`] = f; }
  for (const [id, [x, y, name]] of Object.entries(BOX)) {
    const [w, h] = SIZE[id] ?? [150, 86], g = el('g', { class: 'node', tabindex: 0, role: 'button', 'aria-label': name }), v = [el('text', { x: x + w / 2, y: y + 52, 'text-anchor': 'middle', class: 'v' }), el('text', { x: x + w / 2, y: y + 71, 'text-anchor': 'middle', class: 'v' })];
    g.append(el('rect', { x, y, width: w, height: h, rx: 8 }), el('text', { x: x + w / 2, y: y + 28, 'text-anchor': 'middle', class: 't' }, name), ...v); svg.append(g); nodes[id] = { g, v };
    const go = () => { ui.node = id; hud(); }; g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  }
}
let stepShown = '';
function drawWiring(i) {
  const s = sim, p = parts(cfg), poa = s.poa[i], longest = s.layout.trackers ? Math.max(...s.layout.trackers.map(t => t.l)) : 0, strings = s.layout.trackers ? s.layout.trackers.reduce((a, t) => a + t.s, 0) : 0;
  const cell = sys.city.temp[cfg.month] + poa / 800 * 21, volts = poa > 40 && s.safe ? longest * p.panel.vmp * (1 + p.panel.tP * (cell - 25)) : 0;
  const island = !gridWorks(ui.grid, i), tripped = ['flat', 'overload', 'unsafe'].includes(s.state[i]);
  const essential = tripped ? 0 : s.profile.essential[i], heavy = island ? 0 : s.profile.other[i] + s.water[i], amps = w => `${(w / 230).toFixed(1)} A`;
  const vals = {
    panels: [describe(s.layout), volts ? `${Math.round(volts)} V DC` : 'No light, no power'], dcbox: [volts ? `${Math.round(volts)} V DC` : '0 V DC', volts && strings ? `${(s.used[i] / volts / strings).toFixed(1)} A per string` : '0 A'],
    inverter: [p.inverter.name.replace('Sunsynk ', 'Sunsynk '), tripped ? 'Shut down' : 'DC in, 230 V AC out'], battery: ['51.2 V DC', `${(Math.abs(s.bat[i]) / 51.2).toFixed(0)} A ${s.bat[i] > 20 ? 'charging' : s.bat[i] < -20 ? 'supplying' : 'resting'}`],
    backup: [tripped ? '0 V' : '230 V AC, 50 Hz', `${power(essential)}, ${amps(essential)}`], main: [island ? '0 V' : '230 V AC', island ? 'Grid is off' : power(heavy)], heavy: [island ? '0 V' : '230 V AC', `${power(heavy)}, ${amps(heavy)}`], grid: [island ? 'Off' : '230 V AC', island ? 'Disconnected' : power(s.grid[i])],
  };
  for (const [id, v] of Object.entries(vals)) { say(nodes[id].v[0], v[0]); say(nodes[id].v[1], v[1]); nodes[id].g.setAttribute('aria-pressed', ui.node === id); }
  const toBoard = heavy - s.grid[i]; // positive: the inverter helps the heavy circuits
  const flow = (id, w, rev) => nodes[`w-${id}`].setAttribute('class', `f${Math.abs(w) < 20 ? ' off' : ''}${rev ? ' rev' : ''}`);
  flow('pv1', s.used[i]); flow('pv2', s.used[i]); flow('bat', s.bat[i], s.bat[i] < 0); flow('out', essential); flow('gin', island ? 0 : toBoard, toBoard > 0); flow('heavy', heavy); flow('mains', s.grid[i]);
  if (stepShown !== ui.node) {
    stepShown = ui.node; const [kind, title, text] = STEPS[ui.node];
    $('step').replaceChildren(make('h3', {}, title, make('span', { className: `badge ${kind}`, textContent: { dc: 'DC', ac: 'AC', both: 'DC and AC' }[kind] })), make('p', { textContent: text }), nextStep());
  }
}
/** Walks the diagram from the roof to the grid, and scrolls it along on small screens. */
function nextStep() {
  const order = ['panels', 'dcbox', 'inverter', 'battery', 'backup', 'main', 'heavy', 'grid'], to = order[(order.indexOf(ui.node) + 1) % order.length];
  const b = make('button', { type: 'button', className: 'primary', textContent: `Next: ${STEPS[to][1]}` });
  b.addEventListener('click', () => {
    ui.node = to; hud(); $('step').querySelector('button').focus({ preventScroll: true });
    const view = $('diagram').parentElement, [x] = BOX[to]; view.scrollTo({ left: x / 960 * $('diagram').clientWidth - 70, behavior: calm ? 'auto' : 'smooth' });
  });
  return b;
}

/* ---------- Load calculator ---------- */
const rows = new Map();
function buildApps() {
  const head = make('div', { className: 'app head' }, ...['Appliance', 'How many', 'Watts each', 'Hours a day', '', 'kWh a day'].map(t => make('span', { textContent: t }))); head.lastChild.className = 'kwh'; head.setAttribute('aria-hidden', 'true');
  $('apps').replaceChildren(head, ...APPLIANCES.map(a => {
    const get = () => cfg.apps.find(x => x.id === a.id), qty = make('output'), step = d => () => { const x = get(); x.qty = Math.min(99, Math.max(0, x.qty + d)); refresh(); };
    const minus = make('button', { type: 'button', textContent: '−' }), plus = make('button', { type: 'button', textContent: '+' }); minus.setAttribute('aria-label', `One less: ${a.name}`); plus.setAttribute('aria-label', `One more: ${a.name}`); minus.addEventListener('click', step(-1)); plus.addEventListener('click', step(1));
    const field = (key, label, max, st) => { const f = make('input', { type: 'number', min: 0, max, step: st, inputMode: 'decimal' }); f.setAttribute('aria-label', `${a.name}: ${label}`); f.addEventListener('change', () => { get()[key] = num(f.valueAsNumber, 0, max, get()[key]); refresh(); }); return [f, make('div', {}, make('span', { className: 'lab', textContent: label }), f)]; };
    const [w, wf] = field('w', 'Watts each', 20000, 'any'), [h, hf] = field('hours', 'Hours a day', 24, 'any'), back = make('input', { type: 'checkbox' }); back.addEventListener('change', () => { get().essential = back.checked; refresh(); });
    const out = make('span', { className: 'kwh' }), row = make('div', { className: 'app' }, make('span', { className: 'name', textContent: a.name }), make('div', {}, make('span', { className: 'lab', textContent: 'How many' }), make('div', { className: 'qty' }, minus, qty, plus)), wf, hf, make('label', { className: 'check back' }, back, 'On in power cuts'), out);
    rows.set(a.id, { row, qty, w, h, back, out }); return row;
  }));
}
function drawLoad() {
  for (const a of cfg.apps) { const r = rows.get(a.id), e = summary.rows.find(x => x.id === a.id).kwh; r.qty.value = a.qty; r.w.value = a.w; r.h.value = a.hours; r.back.checked = a.essential; r.out.textContent = `${e.toFixed(e < 0.1 && e ? 2 : 1)} kWh`; r.row.classList.toggle('zero', !a.qty); }
  const winter = cfg.water === 'gas' ? 0 : geyserRun({ ...cfg.geyser, type: cfg.water }, sys.city, 5, ['average'])[0].elementKwh;
  const rec = recommend(sys, winter), dl = make('dl', { className: 'mini' }), line = (a, b) => dl.append(make('dt', { textContent: a }), make('dd', { textContent: b }));
  line('Hot water (element)', kwh(waterKwh)); line('Most at one time', `${kw(summary.peak)} at ${clock(summary.peakAt * DT)}`); line('Most on backed-up circuits', kw(summary.essentialPeak)); line('With a motor starting', kw(summary.surge));
  const kids = [make('h3', { textContent: 'You use each day' }), make('p', { className: 'big', textContent: kwh(summary.daily) }), dl];
  if (rec) {
    const c = { ...cfg, ...rec }, p = parts(c), go = make('button', { type: 'button', className: 'primary', textContent: 'Use this system' });
    go.addEventListener('click', () => { for (const k of ['inverter', 'battery', 'batteries', 'panels']) cfg[k] = rec[k]; ui.boosts = []; refresh(); $('home').scrollIntoView(); });
    kids.push(make('div', { className: 'suggest' }, make('h3', { textContent: 'A system to start from' }), make('p', { textContent: `${rec.panels} × Canadian Solar ${p.panel.name}, a ${p.inverter.name} inverter and ${rec.batteries} × ${p.battery.name}.` }),
      make('small', { textContent: `Sized for winter hot water and the weakest month in ${sys.city.name} (${rec.worst.toFixed(1)} kWh a day from each kW of panels), one night of ${kwh(rec.night)} and 25 % headroom on the backed-up circuits.${rec.short ? ' This load needs more panels than this tool covers, so expect to buy the rest from the grid.' : ''}` }), go));
  }
  $('result').replaceChildren(...kids);
}

/* ---------- No sun ---------- */
const SPELL = { night: ['average', 'average', 'average'], one: ['average', 'overcast', 'average'], three: ['average', 'overcast', 'overcast', 'overcast'] };
function drawSpell() {
  if (!sys) return;
  const days = SPELL[ui.spell], s = simulate(sys, days, { grid: ui.spellgrid }), sumDay = (a, d) => { let t = 0; for (let i = d * SLOTS; i < (d + 1) * SLOTS; i++) t += a[i]; return t * DT / 1000; };
  const flat = s.state.findIndex(x => x === 'flat'), off = s.state.filter(x => ['flat', 'overload', 'unsafe'].includes(x)).length * DT, when = i => `day ${Math.floor(i / SLOTS) + 1} at ${clock((i % SLOTS) * DT)}`;
  const g = dayGeometry(sys.city, cfg.month), set = Math.round(g.sunset / DT), dull = days.indexOf('overcast'), parts2 = [];
  if (!s.safe) parts2.push('The equipment doesn’t match, so the solar system is off. Fix it in the simulator first.');
  else {
    if (dull < 0) parts2.push(`The panels stop at about ${clock(g.sunset)} and start again at about ${clock(g.sunrise)}.`);
    else parts2.push(`Under heavy cloud the panels make ${kwh(sumDay(s.pv, dull))} a day instead of ${kwh(sumDay(s.pv, 0))}.`);
    if (ui.spellgrid === 'on') {
      const k = s.soc.findIndex((v, i) => i >= (dull < 0 ? set : dull * SLOTS) && v <= s.keep + 0.3);
      parts2.push(k >= 0 ? `The battery reaches its ${Math.round(s.keep)}\u00a0% reserve on ${when(k)}, and the grid takes over.` : 'The battery stays above its reserve throughout.');
      const d = dull < 0 ? 1 : dull; parts2.push(`You buy ${kwh(sumDay(s.grid, d))} on ${dull < 0 ? 'a normal day' : 'the first cloudy day'}, and the lights stay on.`);
    } else if (flat >= 0) parts2.push(`With no grid the battery runs flat on ${when(flat)}. The backed-up circuits are off for ${Math.round(off)} hours in total, and the inverter restarts whenever the panels make enough.`);
    else if (off) parts2.push(`The backed-up circuits overload the inverter for ${off < 1 ? 'a few minutes' : `${Math.round(off)} hours`}.`);
    else parts2.push(`With no grid the battery falls to ${Math.round(Math.min(...s.soc))}\u00a0% at its lowest and the backed-up circuits stay on. The heavy circuits are off.`);
  }
  $('spelltext').textContent = parts2.join(' ');
  energyChart($('spellchart'), s, { days: days.length, dayNames: days.map((w, d) => `Day ${d + 1}: ${w === 'overcast' ? 'heavy cloud' : 'average'}`), nights: nightsOf(sys.city, cfg.month, days.length) });
}
function drawDrain() {
  const w = +$('drain').value, p = parts(cfg), usable = p.battery.usable * cfg.batteries, max = Math.min(p.inverter.ac, Math.min(p.inverter.batA, p.battery.max * cfg.batteries) * 51.2 * ASSUME.battery * ASSUME.toAC);
  $('drainOut').value = power(w);
  const h = usable * ASSUME.battery * ASSUME.toAC * 1000 / (w + sim.idle);
  $('drainHours').textContent = w > max ? 'Too much' : h >= 48 ? `${(h / 24).toFixed(1)} days` : h >= 1 ? `${h.toFixed(1)} hours` : `${Math.round(h * 60)} minutes`;
  $('drainText').textContent = w > max ? `This battery and inverter can supply ${kw(max)} at most. Run less at once.` : `From full to its 10 % floor: ${usable.toFixed(1)} kWh usable, less losses and about ${Math.round(sim.idle)} W for the inverter itself.`;
}
$('drain').addEventListener('input', drawDrain);

/* ---------- Geyser ---------- */
function drawGeyser() {
  const w = $('gweather').value, days = w === 'third' ? ['overcast', 'overcast', 'overcast'] : [w], g = { ...cfg.geyser, type: 'solar' }, on = $('gcut').checked ? () => false : () => true;
  gday = geyserRun(g, sys.city, cfg.month, days, on).at(-1); gclim = dayClimate(sys.city, cfg.month, days.at(-1));
  const plain = geyserRun({ ...g, type: 'electric', backup: 'always' }, sys.city, cfg.month, days).at(-1);
  const swap = geyserRun({ ...g, blanket: !g.blanket }, sys.city, cfg.month, days, on).at(-1);
  geyser3?.configure({ collector: g.collector, blanket: g.blanket });
  const dl = $('gnums'); dl.replaceChildren(); const line = (a, b) => dl.append(make('dt', { textContent: a }), make('dd', { textContent: b }));
  line('Heat from the sun today', kwh(gday.solarKwh)); line('Electricity used today', kwh(gday.elementKwh)); line('An electric geyser would use', kwh(plain.elementKwh)); line('Heat lost through the tank', kwh(gday.lossKwh)); line(g.blanket ? 'Without the blanket' : 'With a blanket', kwh(swap.lossKwh)); line('Coolest and hottest', `${Math.round(gday.low)} °C and ${Math.round(gday.high)} °C`);
  gChart = timeChart($('gchart'), {
    panels: [{ title: 'Tank (°C)', h: 170, min: 0, max: 80, ticks: [0, 20, 40, 60, 80], refs: [{ y: 60, name: 'Kills Legionella: 60 °C' }, { y: 40, name: 'Shower: 40 °C' }], lines: [{ name: 'Tank temperature', color: C.house, data: gday.temp }] }],
    strips: [{ name: 'Sun heating (pump on)', color: C.solar, on: i => gday.solar[i] > 0 }, { name: 'Element on', color: C.grid, on: i => gday.element[i] > 0 }],
    nights: nightsOf(sys.city, cfg.month, 1), tip: i => [`Tank ${Math.round(gday.temp[i])} °C`, `Sun ${power(gday.solar[i])}`, `Element ${power(gday.element[i])}`] });
  ghud();
}
function ghud() {
  const i = slot(ui.ghour), T = gday.temp[i], sun = gday.solar[i], el = gday.element[i], cut = $('gcut').checked, dark = gclim.poa[i] < 5;
  say($('gtime'), clock(ui.ghour)); $('ghour').value = ui.ghour; $('ghour').setAttribute('aria-valuetext', clock(ui.ghour)); gChart.cursor(ui.ghour / DT);
  span($('gCollector'), `${Math.round(gday.collector[i])} °C`); span($('gTank'), `${Math.round(T)} °C`); span($('gPump'), sun ? 'Running' : 'Stopped'); span($('gElement'), el ? 'On, 3 kW' : 'Off');
  const showers = T < 40 ? 0 : Math.floor(cfg.geyser.tank * (T - ASSUME.waterIn) / (40 - ASSUME.waterIn) / ASSUME.showerPerPerson);
  const heat = sun ? `The sun is adding ${power(sun)} of heat and the pump carries it to the tank.` : dark ? 'It’s dark, so the pump is off and the tank lives on stored heat.' : T >= 74 ? 'The tank is as hot as the controller allows, so the pump has stopped.' : 'There’s too little sun to heat a tank this warm, so the pump stays off.';
  const help = el ? ' The electric element is heating the water.' : T < cfg.geyser.set - 1 && !sun ? cut ? ' The power is off, so the element can’t help.' : cfg.geyser.backup === 'off' ? ' The backup is switched off, so nothing is reheating the water.' : cfg.geyser.backup === 'timer' ? ' The element waits for its next timer slot.' : '' : '';
  say($('gtext'), `${heat}${help} ${showers ? `There’s hot water for about ${showers} short shower${showers > 1 ? 's' : ''}.` : 'The water is too cool for a hot shower.'}`);
}
const G = {
  collector: ['Collector', 'A dark surface under glass absorbs sunlight and passes the heat to liquid in thin pipes. Flat plates are tough and simple. Evacuated tubes lose less heat, so they do better in cold or hazy weather, but cost more and overheat more easily.'],
  tank: ['Tank', 'An insulated cylinder. Hot water rises, so the hottest water sits at the top, where your taps draw from. Cold water enters at the bottom. The colours show this. The pink padded layer round it is a geyser blanket, which slows the loss of heat through the tank wall.'],
  pump: ['Pump and controller', 'The controller compares the collector with the tank and runs the pump only when the roof is hotter. Some systems have no pump: the tank sits above the collector and hot liquid rises by itself (thermosiphon).'],
  element: ['Electric element', 'The same kind of element as in an ordinary geyser. A thermostat stops it at the set temperature. A timer that waits until late afternoon gives the sun first chance to heat the water.'],
};
for (const b of document.querySelectorAll('[data-g]')) b.addEventListener('click', () => showPart($('gpart'), G[b.dataset.g]));

/* ---------- DC and AC ---------- */
const VIEW = {
  all: ['Everything', 'On the left, sunlight pushes electrons one way through the wire. On the right, they only shake back and forth, yet the lamp still lights. Energy travels along the wire almost instantly, while the electrons themselves barely move.'],
  dc: ['DC from the panel', 'Every bar has the same height because the voltage is steady. The electrons drift slowly in one direction, like a bicycle chain that always turns the same way.'],
  inverter: ['Inside the inverter', 'Four switches work in diagonal pairs. One pair sends current through the wire one way, then the other pair sends it back. Real inverters switch thousands of times a second and smooth the result into a clean wave.'],
  ac: ['AC to the house', 'The voltage rises, falls through zero and reverses. A full swing takes 1/50 of a second. In a South African home it peaks at about 325 V, and has the same heating effect as a steady 230 V.'],
};
segment('views', Object.entries(VIEW).map(([k, v]) => [k, v[0]]), 'view', () => { $('wiretext').textContent = VIEW[ui.view][1]; wire?.focus(ui.view); });
$('wiretext').textContent = VIEW.all[1];
const slow = () => { const v = +$('slow').value; $('slowOut').value = `${v} times`; wire?.slow(v); };
$('slow').addEventListener('input', slow); $('sunon').addEventListener('change', e => { wire?.sun(e.target.checked); });

/* ---------- Clocks ---------- */
const buttons = () => { for (const [id, k] of [['play', 'playing'], ['gplay', 'gplaying']]) { $(id).innerHTML = ui[k] ? PAUSE : PLAY; $(id).setAttribute('aria-label', ui[k] ? 'Pause' : 'Play'); } };
for (const [id, k] of [['play', 'playing'], ['gplay', 'gplaying']]) $(id).addEventListener('click', () => { ui[k] = !ui[k]; buttons(); });
$('hour').addEventListener('input', e => { ui.hour = +e.target.value; ui.playing = false; buttons(); hud(); push(); });
$('ghour').addEventListener('input', e => { ui.ghour = +e.target.value; ui.gplaying = false; buttons(); ghud(); push(); });
/** Hand the current moment to the 3D scenes. */
function push() {
  const i = slot(ui.hour), s = sim, sun = sunAt(sys.city, cfg.month, ui.hour), on = id => sim.profile.each[id][i] && cfg.apps.find(a => a.id === id).qty > 0;
  const cloud = ui.weather === 'overcast' ? 1 : ui.weather === 'average' ? 0.3 : 0;
  const trip = ['flat', 'overload', 'unsafe'].includes(s.state[i]);
  house?.update({ sun, light: Math.min(1, s.poa[i] / 900), cloud, pv: s.used[i], bat: s.bat[i], grid: s.grid[i], load: s.load[i], out: s.load[i] - s.grid[i], soc: s.soc[i], dark: on('lights') ? 1 : 0, tv: !!on('tv') && !trip, aircon: !!on('aircon') && !trip, trip });
  const j = slot(ui.ghour), gs = sunAt(sys.city, cfg.month, ui.ghour), geo = dayGeometry(sys.city, cfg.month), w = $('gweather').value;
  geyser3?.update({ sunUp: gs.up, dayPart: (ui.ghour - geo.sunrise) / (geo.sunset - geo.sunrise), light: Math.min(1, gclim.poa[j] / 900), cloud: w === 'clear' ? 0 : w === 'average' ? 0.35 : 1, temp: gday.temp[j], collector: gday.collector[j], pump: gday.solar[j] > 0, element: gday.element[j] > 0, draw: gday.draw[j] > 0 });
}
let last = 0, spoke = 0;
function tick(t) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (ui.playing) ui.hour = (ui.hour + dt * 0.5) % 24;
  if (ui.gplaying) ui.ghour = (ui.ghour + dt * 0.8) % 24;
  if (t - spoke > 120) { spoke = t; if (ui.playing) hud(); if (ui.gplaying) ghud(); }
  push();
}

function notes() {
  const li = (...k) => make('li', {}, ...k), a = ASSUME;
  $('notes').replaceChildren(
    make('p', { textContent: 'Equipment ratings come from manufacturers’ datasheets, and sunshine and temperatures from NASA satellite averages for each place and month. Models are revised, so check the datasheet for the exact unit you are quoted.' }),
    make('ul', { className: 'plain' }, ...SOURCES.map(([t, u]) => li(make('a', { href: u, textContent: t, rel: 'noopener' })))),
    make('h3', { textContent: 'What the simulator assumes' }),
    make('ul', { className: 'plain' },
      li(`A north-facing roof at 26° with no shade, and ${a.pvLoss * 100}\u00a0% lost to dust, wiring and mismatch.`), li(`${a.toAC * 100}\u00a0% efficiency from DC to AC, and ${a.battery * 100}\u00a0% each way through the battery.`),
      li(`Heavy cloud lets ${a.overcast * 100}\u00a0% of clear-sky light through. Clouds on an average day are invented, but the day’s total matches the monthly average.`), li(`The inverter uses ${a.idleBase} W plus ${a.idleShare * 100}\u00a0% of its rating.`),
      li(`Each person uses ${a.showerPerPerson} litres of 40 °C water a day, cold water arrives at ${a.waterIn} °C, and the element is ${a.elementW / 1000} kW.`), li(`A geyser blanket stops ${a.blanket * 100} % of the tank’s heat loss. Studies of electric geysers measured about 18 to 22 %; a new, well-insulated tank gains less.`), li('Appliance wattages are typical values. Yours will differ.'), li('Spare solar power is not sold to the grid.')));
}

/* ---------- Start ---------- */
$('resetall').addEventListener('click', () => { cfg = defaults(); ui.boosts = []; refresh(); });
buildWiring(); buildApps(); notes(); buttons(); compute();
let width = innerWidth, resizing; addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; clearTimeout(resizing); resizing = setTimeout(refresh, 150); } });
requestAnimationFrame(tick);
// The 3D scenes load after the page is usable, and the page works without them.
(async () => {
  try {
    const [h, c, g] = await Promise.all([import('./house3d.js'), import('./current3d.js'), import('./geyser3d.js')]);
    house = h.createHouse($('house'), tags, onPart); wire = c.createCurrent($('wire'), { dc: $('lDc'), inv: $('lInv'), ac: $('lAc') });
    geyser3 = g.createGeyser($('gscene'), { collector: $('gCollector'), tank: $('gTank'), pump: $('gPump'), element: $('gElement') }, k => showPart($('gpart'), G[k]));
    slow(); compute(); push();
    if (!calm && house) { ui.playing = true; buttons(); }
  } catch (e) { console.error(e); for (const s of document.querySelectorAll('.scene')) if (!s.querySelector('canvas')) s.classList.add('no3d'); }
})();
