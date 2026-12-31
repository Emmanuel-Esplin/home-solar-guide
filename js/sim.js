// The energy model. No page code in here, so every rule can be tested on its own.
import { ASSUME, VBAT, INVERTERS, BATTERIES, PANELS, COLLECTORS } from './data.js';
import { SLOTS, DT, dayClimate } from './sun.js';

const byId = (list, id) => list.find(x => x.id === id);
export const parts = c => ({ panel: byId(PANELS, c.panel), inverter: byId(INVERTERS, c.inverter), battery: byId(BATTERIES, c.battery) });
const sum = a => a.reduce((s, x) => s + x, 0);

/* ---------- Panel strings ---------- */

/** The shortest and longest string that keeps the voltage inside the inverter's limits. */
export function stringLimits(panel, inv, cold) {
  const low = Math.min(0, cold);
  const vocCold = panel.voc * (1 + panel.tV * (low - 25));
  const vmpCold = panel.vmp * (1 + panel.tP * (low - 25));
  const vmpHot = panel.vmp * (1 + panel.tP * (ASSUME.hotCell - 25));
  return { vocCold, vmpCold, vmpHot, max: Math.floor(Math.min(inv.vmax / vocCold, inv.vhi / vmpCold)), min: Math.ceil(inv.vlo / vmpHot) };
}

/** Share the panels over the inverter's trackers. Strings on one tracker must match. */
export function layout(panel, inv, count, cold) {
  const lim = stringLimits(panel, inv, cold), choices = [{ s: 0, l: 0 }];
  for (let s = 1; s <= inv.per; s++) for (let l = lim.min; l <= lim.max; l++) choices.push({ s, l });
  let best = null;
  const visit = (k, left, picked) => {
    if (left < 0) return;
    if (k === inv.trackers) {
      if (left) return;
      const used = picked.filter(p => p.s), strings = sum(used.map(p => p.s));
      const lens = used.map(p => p.l), spread = Math.max(...lens) - Math.min(...lens);
      const clip = sum(used.map(p => Math.max(0, p.s * panel.imp - inv.imax) * p.l));
      const score = clip * 10 + strings * 10 + spread;
      if (used.length && (!best || score < best.score)) best = { score, trackers: used };
      return;
    }
    for (const ch of choices) if (!k || ch.s * ch.l <= picked[k - 1].s * picked[k - 1].l) visit(k + 1, left - ch.s * ch.l, [...picked, ch]);
  };
  visit(0, count, []);
  return { ...lim, trackers: best?.trackers ?? null };
}

/** Design checks an installer would run. level: ok, warn or bad. */
export function checks(c, city, peakW = 0) {
  const { panel, inverter: inv, battery: bat } = parts(c), out = [], L = layout(panel, inv, c.panels, city.cold);
  const add = (level, title, text) => out.push({ level, title, text });
  const kw = x => (x / 1000).toFixed(1).replace(/\.0$/, '');
  if (!L.trackers) {
    add('bad', 'The panels can’t be wired into valid strings', `Each string needs ${L.min} to ${L.max} of these panels, and this inverter takes up to ${inv.trackers * inv.per} strings. Change the number of panels.`);
  } else {
    const longest = Math.max(...L.trackers.map(t => t.l)), v = Math.round(longest * L.vocCold);
    add('ok', 'String voltage is safe', `${describe(L)}. On the coldest morning the longest string reaches ${v} V, and the inverter’s limit is ${inv.vmax} V.`);
  }
  const strings = L.trackers ? Math.max(...L.trackers.map(t => t.s)) : 1;
  if (strings * panel.isc > inv.iscMax) add('bad', 'Panel current is too high for this inverter', `The panels can push ${(strings * panel.isc).toFixed(1)} A into an input rated for ${inv.iscMax} A. Choose another panel, or an inverter from 8 kW up.`);
  else if (strings * panel.imp > inv.imax * 1.02) add('warn', 'The inverter will clip some current', `The panels offer ${(strings * panel.imp).toFixed(1)} A and the input uses up to ${inv.imax} A, so a little power is lost in full sun.`);
  else add('ok', 'Panel current fits', `Up to ${(strings * panel.isc).toFixed(1)} A into an input rated for ${inv.iscMax} A.`);
  const dc = c.panels * panel.w;
  if (dc > inv.dc) add('bad', 'Too many panels for this inverter', `${kw(dc)} kW of panels is over the ${kw(inv.dc)} kW limit.`);
  else add('ok', 'Panel power fits', `${kw(dc)} kW of panels on an inverter that accepts ${kw(inv.dc)} kW.`);
  const give = Math.min(inv.batA, bat.max * c.batteries) * VBAT;
  const calm = bat.rec * c.batteries * VBAT;
  if (give < inv.ac * 0.98) add('warn', 'The battery limits the inverter', `${c.batteries} × ${bat.name.replace('Sunsynk ', '')} can deliver ${kw(give)} kW, less than the inverter’s ${kw(inv.ac)} kW. During an outage at night, ${kw(give)} kW is your limit.`);
  else if (calm < inv.ac * 0.5) add('warn', 'The battery will work hard', `Its recommended current gives ${kw(calm)} kW. It can do more, but adding a battery is gentler on it.`);
  else add('ok', 'The battery can keep up', `It can deliver ${kw(give)} kW to the inverter.`);
  if (peakW > inv.ac) add('warn', 'Your backed-up circuits can overload the inverter', `They can reach ${kw(peakW)} kW together, and the inverter is rated for ${kw(inv.ac)} kW. Run big appliances one at a time during an outage.`);
  return { list: out, layout: L, ok: !out.some(x => x.level === 'bad') };
}
export function describe(L) {
  if (!L.trackers) return 'No valid layout';
  const all = L.trackers.flatMap(t => Array(t.s).fill(t.l)), groups = {};
  for (const l of all) groups[l] = (groups[l] || 0) + 1;
  return Object.entries(groups).reverse().map(([l, n]) => `${n} string${n > 1 ? 's' : ''} of ${l}`).join(' and ');
}

/* ---------- Household load ---------- */

/** Which five-minute steps an appliance runs in, when its default hours are stretched to `hours`. */
export function slotsFor(app, hours) {
  const on = new Uint8Array(SLOTS), runs = app.runs.map(([s, h]) => [Math.round(s / DT), Math.max(1, Math.round(h / DT))]);
  const base = sum(runs.map(r => r[1])), want = Math.max(0, Math.min(SLOTS, Math.round((hours ?? base * DT) / DT)));
  if (!want) return on;
  const spans = runs.map(([s, n]) => [s, s + Math.max(want < runs.length ? 0 : 1, Math.floor(n * Math.min(1, want / base)))]);
  let have = 0;
  const set = i => { const k = (i + SLOTS) % SLOTS; if (have < want && !on[k]) { on[k] = 1; have++; } };
  for (const [a, b] of spans) for (let i = a; i < b; i++) set(i);
  for (let guard = 0; have < want && guard < SLOTS; guard++) for (const s of spans) set(s[1]++);
  return on;
}

/** boosts: [{id, from, to, on}] switches an appliance on or off by hand, in steps. */
export function loadProfile(c, boosts = []) {
  const essential = new Float64Array(SLOTS), other = new Float64Array(SLOTS), each = {};
  for (const a of c.apps) {
    const on = slotsFor(a, a.hours);
    for (const b of boosts) if (b.id === a.id) for (let i = b.from; i < b.to; i++) on[(i + SLOTS) % SLOTS] = b.on ? 1 : 0;
    const qty = boosts.some(b => b.id === a.id && b.on) ? Math.max(1, a.qty) : a.qty;
    each[a.id] = on;
    const into = a.essential ? essential : other;
    for (let i = 0; i < SLOTS; i++) if (on[i]) into[i] += a.w * qty;
  }
  return { essential, other, each };
}

export function loadSummary(c, waterKwh = 0) {
  const p = loadProfile(c), rows = c.apps.map(a => ({ id: a.id, kwh: sum(p.each[a.id]) * DT * a.w * a.qty / 1000 }));
  const active = c.apps.filter(a => a.qty > 0);
  const extra = active.map(a => a.w * (a.surge - 1)); // only one motor starts at a time
  let peakAt = 0;
  for (let i = 0; i < SLOTS; i++) if (p.essential[i] + p.other[i] > p.essential[peakAt] + p.other[peakAt]) peakAt = i;
  return {
    rows, daily: sum(rows.map(r => r.kwh)) + waterKwh, essentialPeak: Math.max(...p.essential),
    peak: p.essential[peakAt] + p.other[peakAt], peakAt,
    surge: Math.max(...p.essential) + Math.max(0, ...active.filter(a => a.essential).map(a => a.w * (a.surge - 1))),
    surgeAll: p.essential[peakAt] + p.other[peakAt] + Math.max(0, ...extra), profile: p,
  };
}

/* ---------- Geyser ---------- */

const DRAWS = [[6, 1, 0.45], [19, 1.5, 0.45], [12.5, 0.5, 0.10]]; // [start, hours, share of the day's water]
/** g: {type: 'electric'|'solar', collector, tank, people, set, backup: 'timer'|'always'|'off', blanket: bool} */
export function geyserDay(g, clim, T0, gridOn = () => true) {
  const C = g.tank * 4186 / 3600, UA = ASSUME.geyserUA * (g.tank / 150) ** 0.67 * (g.blanket ? 1 - ASSUME.blanket : 1); // Wh/K, W/K
  const area = g.tank / 100 * 1.35, col = COLLECTORS[g.collector] ?? COLLECTORS.flat;
  const o = { temp: new Float64Array(SLOTS), solar: new Float64Array(SLOTS), element: new Float64Array(SLOTS), draw: new Float64Array(SLOTS), loss: new Float64Array(SLOTS), collector: new Float64Array(SLOTS) };
  let T = T0, heating = false;
  for (let i = 0; i < SLOTS; i++) {
    const h = (i + 0.5) * DT, G = clim.poa[i], Ta = clim.temp[i];
    let gain = 0;
    if (g.type === 'solar') {
      const d = T + 5 - Ta; // the collector runs a little hotter than the tank
      gain = T < 75 ? Math.max(0, area * (col.eta0 * G - col.a1 * d - col.a2 * d * Math.abs(d))) : 0;
      if (gain < 40) gain = 0; // the controller leaves the pump off for a trickle
      o.collector[i] = gain ? T + 5 + gain / 100 : Math.min(95, Ta + col.eta0 * G / (col.a1 + 3));
    }
    const timer = (h >= 4 && h < 6) || (h >= 16.5 && h < 18.5);
    const allowed = (g.backup === 'always' || (g.backup === 'timer' && timer)) && gridOn(i);
    if (!allowed || T >= g.set) heating = false; else if (T < g.set - 4 || (g.backup === 'timer' && T < g.set - 1)) heating = true;
    const el = heating ? ASSUME.elementW : 0;
    let draw = 0;
    for (const [s, n, share] of DRAWS) if (h >= s && h < s + n) {
      const mixed = g.people * ASSUME.showerPerPerson * share / n; // litres an hour at 40 °C
      draw += mixed * 4186 / 3600 * (Math.min(40, T) - ASSUME.waterIn);
    }
    o.loss[i] = UA * (T - Ta);
    T += (gain + el - Math.max(0, draw) - UA * (T - Ta)) * DT / C;
    o.temp[i] = T; o.solar[i] = gain; o.element[i] = el; o.draw[i] = Math.max(0, draw);
  }
  return { ...o, end: T, solarKwh: sum(o.solar) * DT / 1000, elementKwh: sum(o.element) * DT / 1000, lossKwh: sum(o.loss) * DT / 1000, low: Math.min(...o.temp), high: Math.max(...o.temp) };
}
export function geyserRun(g, city, month, days, gridOn) {
  let T = g.set, res = [];
  const warm = dayClimate(city, month, 'average');
  for (let i = 0; i < 5; i++) T = geyserDay(g, warm, T).end;
  for (const w of days) { const r = geyserDay(g, dayClimate(city, month, w), T, gridOn); T = r.end; res.push(r); }
  return res;
}

/* ---------- Whole system ---------- */

export const gridWorks = (mode, i) => mode === 'on' || (mode === 'evening' && !(i * DT >= 18 && i * DT < 20.5));

/** Power the panels hand to the inverter at a given light level and air temperature. */
export function pvPower(panel, inv, count, L, G, Ta) {
  if (!L.trackers || G <= 0) return 0;
  const cell = Ta + (panel.nmot - 20) / 800 * G;
  const one = panel.w * G / 1000 * (1 + panel.tP * (cell - 25)) * (1 - ASSUME.pvLoss);
  let p = 0;
  for (const t of L.trackers) {
    const want = t.s * panel.imp * G / 1000;
    p += t.s * t.l * one * Math.min(1, inv.imax / Math.max(want, 0.01));
  }
  return Math.max(0, Math.min(p, inv.dc));
}

/**
 * Runs the system for each day in `days` after settling on average days first.
 * c: {city, month, panel, panels, inverter, battery, batteries, reserve, apps, water, geyser}
 */
export function simulate(c, days, { grid = 'on', boosts = [] } = {}) {
  const { panel, inverter: inv, battery: bat } = parts(c), city = c.city;
  const L = layout(panel, inv, c.panels, city.cold);
  const safe = checks(c, city).ok; // an unsafe design is never switched on
  const cap = bat.kwh * c.batteries, floor = cap - bat.usable * c.batteries, keep = Math.max(floor, cap * c.reserve / 100);
  const outA = Math.min(inv.batA, bat.max * c.batteries) * VBAT, inA = Math.min(inv.batA, bat.chg * c.batteries) * VBAT;
  const idle = ASSUME.idleBase + ASSUME.idleShare * inv.ac;
  const N = days.length * SLOTS, keys = ['pv', 'used', 'load', 'bat', 'grid', 'soc', 'unmet', 'spare', 'water', 'tank', 'poa'];
  const out = Object.fromEntries(keys.map(k => [k, new Float64Array(N)])), state = new Array(N);
  const plan = loadProfile(c), touched = loadProfile(c, boosts);
  let soc = cap * 0.6, tank = c.geyser.set;
  const warmups = 4, all = [...Array(warmups).fill('average'), ...days];
  all.forEach((weather, d) => {
    const real = d >= warmups, clim = dayClimate(city, c.month, weather), k = (d - warmups) * SLOTS;
    const mode = real || grid === 'off' ? grid : 'on', gridOn = i => gridWorks(mode, i);
    const geyser = c.water === 'gas' ? null : geyserDay({ ...c.geyser, type: c.water }, clim, tank, gridOn);
    if (geyser) tank = geyser.end;
    const prof = real && d === all.length - 1 ? touched : plan;
    for (let i = 0; i < SLOTS; i++) {
      const on = gridOn(i), heat = geyser ? geyser.element[i] : 0;
      const want = prof.essential[i] + (on ? prof.other[i] + heat : 0);
      const raw = safe ? pvPower(panel, inv, c.panels, L, clim.poa[i], clim.temp[i]) : 0;
      let used = 0, batW = 0, gridW = 0, unmet = on ? 0 : prof.other[i], what = 'ok';
      const need = want + idle, lowest = on ? keep : floor;
      const canGive = safe ? Math.min(outA, Math.max(0, soc - lowest) * 1000 / DT) * ASSUME.battery : 0; // DC watts at the inverter
      const canTake = safe ? Math.min(inA, Math.max(0, cap - soc) * 1000 / DT / ASSUME.battery) : 0;
      const pvAC = Math.min(raw * ASSUME.toAC, inv.ac);
      const supply = Math.min(inv.ac, pvAC + canGive * ASSUME.toAC);
      let served = want;
      if (!on && (need > supply + 1 || want > inv.ac)) {
        what = !safe ? 'unsafe' : want > inv.ac ? 'overload' : pvAC + canGive < 50 || soc - floor < 0.05 ? 'flat' : 'overload';
        unmet += want; served = 0;
      }
      const asked = served ? served + idle : 0, fromPV = Math.min(pvAC, asked);
      used = fromPV / ASSUME.toAC;
      const short = asked - fromPV;
      if (short > 0) { const b = Math.min(short, Math.max(0, inv.ac - fromPV), canGive * ASSUME.toAC); batW = -b / ASSUME.toAC; gridW = on ? short - b : 0; }
      const over = Math.max(0, raw - used), charge = Math.min(over, canTake);
      if (charge > 0 && batW === 0) { batW = charge; used += charge; }
      if (on && safe && batW === 0 && soc < keep - 0.01) { const top = Math.min(1500, canTake, (keep - soc) * 1000 / DT); batW = top; gridW += top / ASSUME.toAC; }
      soc += (batW > 0 ? batW * ASSUME.battery : batW / ASSUME.battery) * DT / 1000;
      soc = Math.min(cap, Math.max(0, soc));
      if (real) {
        const j = k + i;
        out.pv[j] = raw; out.used[j] = used; out.load[j] = served; out.bat[j] = batW; out.grid[j] = gridW; out.soc[j] = soc / cap * 100;
        out.unmet[j] = unmet; out.spare[j] = raw - used; out.water[j] = served ? heat : 0; out.tank[j] = geyser ? geyser.temp[i] : 0; out.poa[j] = clim.poa[i];
        state[j] = on ? 'grid' : what === 'ok' ? 'island' : what;
      }
    }
  });
  const kwh = k => sum(out[k]) * DT / 1000;
  const total = { pv: kwh('pv'), load: kwh('load'), grid: kwh('grid'), spare: kwh('spare'), unmet: kwh('unmet'), used: kwh('used'), water: kwh('water') };
  total.own = total.load ? Math.max(0, 1 - total.grid / Math.max(total.load, total.grid)) : 0;
  return { ...out, state, total, cap, floor: floor / cap * 100, keep: keep / cap * 100, layout: L, safe, idle, profile: touched };
}

/** Energy one kilowatt of these panels delivers on an average day, before battery losses. */
export function yieldPerKw(city, month, panel = PANELS[0]) {
  const c = dayClimate(city, month, 'average');
  let e = 0;
  for (let i = 0; i < SLOTS; i++) {
    const cell = c.temp[i] + (panel.nmot - 20) / 800 * c.poa[i];
    e += c.poa[i] / 1000 * (1 + panel.tP * (cell - 25)) * (1 - ASSUME.pvLoss);
  }
  return e * DT * ASSUME.toAC;
}

/** A starting point: smallest inverter, battery and panel count that cover this home. */
export function recommend(c, waterKwh) {
  const panel = parts(c).panel, s = loadSummary(c, waterKwh), p = s.profile;
  const worst = Math.min(...c.city.ghi.map((_, m) => yieldPerKw(c.city, m, panel)));
  const kwp = s.daily * 1.15 / worst;
  let night = 0;
  const clim = dayClimate(c.city, 5, 'average');
  for (let i = 0; i < SLOTS; i++) if (clim.poa[i] < 150) night += p.essential[i] + p.other[i];
  night = night * DT / 1000 * 1.1;
  const minAC = Math.max(s.essentialPeak * 1.25, s.peak, s.surge / 2);
  const want = Math.max(1, Math.ceil(kwp * 1000 / panel.w));
  let pick = null;
  for (const inv of INVERTERS) {
    if (inv.ac < minAC && inv !== INVERTERS.at(-1)) continue;
    const fits = n => n <= 30 && checks({ ...c, inverter: inv.id, panels: n }, c.city).ok;
    let n = null;
    for (let k = want; k <= 30 && n === null; k++) if (fits(k)) n = k;
    const short = n === null;
    for (let k = Math.min(want, 30); k > 0 && n === null; k--) if (fits(k)) n = k;
    if (n === null) continue;
    pick = { inverter: inv.id, panels: n, short };
    if (!short) break;
  }
  if (!pick) return null;
  const inv = byId(INVERTERS, pick.inverter);
  let bat = null;
  for (const b of BATTERIES.slice(1)) for (let q = 1; q <= 6; q++) {
    const energy = b.usable * q, power = Math.min(inv.batA, b.max * q) * VBAT;
    if (energy >= night && power >= Math.min(inv.ac * 0.95, minAC * 1.05) && (!bat || energy < bat.energy - 0.1 || (energy < bat.energy + 0.5 && q < bat.batteries))) bat = { battery: b.id, batteries: q, energy };
  }
  bat ??= { battery: 'w106', batteries: 6, energy: 57 };
  return { ...pick, battery: bat.battery, batteries: bat.batteries, kwp, night, minAC, daily: s.daily, worst };
}
