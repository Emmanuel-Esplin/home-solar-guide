import test from 'node:test';
import assert from 'node:assert/strict';
import { APPLIANCES, BATTERIES, CITIES, INVERTERS, PANELS } from '../js/data.js';
import { SLOTS, DT, dayClimate, dayGeometry, sunAt } from '../js/sun.js';
import * as S from '../js/sim.js';

const jhb = CITIES[0];
const base = (o = {}) => ({
  city: jhb, month: 5, panel: 'cs6r410', panels: 14, inverter: 's5', battery: 'w53', batteries: 2, reserve: 30,
  apps: APPLIANCES.map(a => ({ ...a })), water: 'solar',
  geyser: { collector: 'flat', tank: 150, people: 3, set: 60, backup: 'timer' }, ...o,
});
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('the sun passes to the north and the day is longer in December', () => {
  const noon = sunAt(jhb, 5, 12.1);
  assert.ok(noon.north > 0.6 && noon.up > 0.6);
  assert.ok(sunAt(jhb, 5, 8).east > 0 && sunAt(jhb, 5, 16).east < 0);
  const len = m => { const g = dayGeometry(jhb, m); return g.sunset - g.sunrise; };
  near(len(11), 13.7, 0.3); near(len(5), 10.5, 0.3);
  near(dayGeometry(jhb, 5).sunrise, 6.9, 0.25);
});

test('hourly light adds up to the monthly NASA figure', () => {
  for (const city of CITIES) for (const m of [0, 5, 9]) for (const [w, want] of [['average', city.ghi[m]], ['clear', city.clear[m]]]) {
    const total = dayClimate(city, m, w).ghi.reduce((a, b) => a + b, 0) * DT / 1000;
    near(total, want, want * 0.04, `${city.id} ${m} ${w}`);
  }
});

test('a year in Johannesburg yields a realistic amount per kW', () => {
  const year = Array.from({ length: 12 }, (_, m) => S.yieldPerKw(jhb, m) * 30.4).reduce((a, b) => a + b);
  assert.ok(year > 1500 && year < 1950, String(year));
});

test('string layouts respect voltage limits and use every panel', () => {
  for (const p of PANELS) for (const inv of INVERTERS) for (let n = 4; n <= 30; n++) {
    const L = S.layout(p, inv, n, -5);
    if (!L.trackers) continue;
    assert.equal(L.trackers.reduce((a, t) => a + t.s * t.l, 0), n);
    for (const t of L.trackers) {
      assert.ok(t.l * L.vocCold <= inv.vmax && t.l * L.vmpHot >= inv.vlo && t.s <= inv.per);
    }
  }
});

test('the 600 W panel is refused on the 5 kW inverter and accepted on the 8 kW', () => {
  assert.equal(S.checks(base({ panel: 'cs7l600', panels: 10 }), jhb).ok, false);
  assert.equal(S.checks(base({ panel: 'cs7l600', panels: 14, inverter: 's8' }), jhb).ok, true);
});

test('appliance hours are honoured exactly', () => {
  for (const a of APPLIANCES) for (const h of [0, 0.25, 1, 3.5, 12, 24]) {
    near(S.slotsFor(a, h).reduce((x, y) => x + y, 0) * DT, h, DT / 2 + 1e-9, `${a.id} ${h}`);
  }
});

test('energy balances in every step', () => {
  for (const grid of ['on', 'evening', 'off']) for (const water of ['solar', 'electric', 'gas']) for (const w of ['clear', 'average', 'overcast']) {
    const r = S.simulate(base({ water }), [w, w], { grid });
    for (let i = 0; i < r.load.length; i++) {
      assert.ok(r.soc[i] >= r.floor - 0.6 && r.soc[i] <= 100.001, `soc ${r.soc[i]}`);
      assert.ok(r.used[i] <= r.pv[i] + 1e-6 && r.grid[i] >= 0);
      if (!['grid', 'island'].includes(r.state[i])) continue;
      const need = r.load[i] + r.idle, dc = r.used[i] - r.bat[i]; // DC left for the AC side
      const topUp = r.grid[i] > 0 && r.bat[i] > 0 && r.used[i] - r.bat[i] < 0;
      if (!topUp && !(r.bat[i] > 0 && r.grid[i] > 0)) near(dc * 0.965 + r.grid[i], need, 1, `${grid} ${water} ${w} ${i}`);
    }
  }
});

test('no sun: panels stop at night, heavy cloud cuts output, and an off-grid battery runs flat', () => {
  const sunny = S.simulate(base(), ['average']), dull = S.simulate(base(), ['overcast']);
  assert.equal(sunny.pv[0], 0);
  assert.ok(dull.total.pv < sunny.total.pv * 0.4);
  assert.ok(dull.total.grid > sunny.total.grid);
  const off = S.simulate(base({ panels: 14 }), ['overcast', 'overcast', 'overcast'], { grid: 'off' });
  assert.ok(off.state.includes('flat'));
  assert.ok(off.total.grid === 0);
});

test('in an outage only the backed-up circuits are fed', () => {
  const r = S.simulate(base(), ['average'], { grid: 'evening' }), i = Math.round(18.2 / DT);
  assert.equal(r.state[i], 'island');
  assert.equal(r.grid[i], 0);
  assert.ok(r.unmet[i] >= 1500);
});

test('switching something on by hand raises the load', () => {
  const at = Math.round(14 / DT), r = S.simulate(base(), ['average']);
  const b = S.simulate(base(), ['average'], { boosts: [{ id: 'kettle', from: at, to: at + 2, on: true }] });
  near(b.load[at] - r.load[at], 2000, 1);
});

test('a solar geyser cools without sun or backup, and the element rescues it', () => {
  const g = { type: 'solar', collector: 'flat', tank: 150, people: 3, set: 60, backup: 'off' };
  const dull = ['overcast', 'overcast', 'overcast'];
  assert.ok(S.geyserRun(g, jhb, 5, dull).at(-1).high < 40);
  const help = S.geyserRun({ ...g, backup: 'timer' }, jhb, 5, dull).at(-1);
  assert.ok(help.high >= 59 && help.elementKwh > 3);
  const sun = S.geyserRun({ ...g, backup: 'timer' }, jhb, 5, ['clear'])[0];
  const electric = S.geyserRun({ ...g, type: 'electric', backup: 'timer' }, jhb, 5, ['clear'])[0];
  assert.ok(sun.elementKwh < electric.elementKwh * 0.6, `${sun.elementKwh} ${electric.elementKwh}`);
});

test('the suggested system passes its own checks', () => {
  for (const city of CITIES) for (const p of PANELS) for (const scale of [0.4, 1, 2]) {
    const c = base({ city, panel: p.id, apps: APPLIANCES.map(a => ({ ...a, w: a.w * scale })) });
    const r = S.recommend(c, 3);
    assert.ok(r, `${city.id} ${p.id}`);
    assert.ok(S.checks({ ...c, ...r }, city).ok);
  }
});

test('product data is complete', () => {
  for (const x of [...PANELS, ...INVERTERS, ...BATTERIES]) assert.ok(x.model && x.name);
  for (const c of CITIES) for (const k of ['ghi', 'clear', 'dif', 'temp']) assert.equal(c[k].length, 12);
});

test('winter hot water leads to a bigger suggested system than summer', () => {
  const c = base(), kwh = m => S.geyserRun({ ...c.geyser, type: 'solar' }, jhb, m, ['average'])[0].elementKwh;
  assert.ok(kwh(5) > kwh(11));
  assert.ok(S.recommend(c, kwh(5)).kwp > S.recommend(c, kwh(11)).kwp);
});

test('a geyser blanket keeps the water hotter and saves about a fifth of the loss', () => {
  const g = { type: 'solar', collector: 'flat', tank: 150, people: 1, set: 60, backup: 'off' };
  const clim = dayClimate(jhb, 5, 'overcast'), bare = S.geyserDay({ ...g, people: 0 }, clim, 60), wrapped = S.geyserDay({ ...g, people: 0, blanket: true }, clim, 60);
  assert.ok(wrapped.end > bare.end + 1);
  near(wrapped.lossKwh / bare.lossKwh, 0.81, 0.03);
  const e = b => S.geyserRun({ ...g, type: 'electric', people: 3, backup: 'always', blanket: b }, jhb, 5, ['average', 'average'])[1].elementKwh;
  assert.ok(e(true) <= e(false));
});
