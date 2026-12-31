// Sun position, light on a tilted roof, and air temperature through an average day.
import { ASSUME } from './data.js';

export const SLOTS = 288;          // five-minute steps in a day
export const DT = 24 / SLOTS;      // hours per step
const rad = Math.PI / 180;
const MID = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]; // typical day of each month
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function dayGeometry(city, month) {
  const n = MID[month], B = 2 * Math.PI * (n - 81) / 364;
  const decl = 23.45 * rad * Math.sin(2 * Math.PI * (284 + n) / 365);
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // minutes
  const ws = Math.acos(clamp(-Math.tan(city.lat * rad) * Math.tan(decl), -1, 1));
  const shift = (4 * (city.lon - 30) + eot) / 60; // South African clocks follow 30° E
  return { decl, ws, shift, sunrise: 12 - ws / rad / 15 - shift, sunset: 12 + ws / rad / 15 - shift };
}

/** Sun height and direction. east/north/up are the parts of a unit vector to the sun. */
export function sunAt(city, month, hour) {
  const g = dayGeometry(city, month), w = (hour + g.shift - 12) * 15 * rad, L = city.lat * rad;
  const up = Math.sin(L) * Math.sin(g.decl) + Math.cos(L) * Math.cos(g.decl) * Math.cos(w);
  return { up, east: -Math.cos(g.decl) * Math.sin(w), north: Math.sin(g.decl) * Math.cos(L) - Math.cos(g.decl) * Math.sin(L) * Math.cos(w), w, ...g };
}

// Repeatable passing clouds for an average day, so charts don't change on every redraw.
function clouds(hour) {
  return 0.5 + 0.28 * Math.sin(hour * 5.1 + 0.7) + 0.22 * Math.sin(hour * 11.3 + 2);
}

/** One day of light on a north-facing roof (W/m²) and air temperature, per five-minute step. */
export function dayClimate(city, month, weather, tilt = 26) {
  const day = weather === 'average'
    ? { H: city.ghi[month], D: city.dif[month] }
    : weather === 'clear' ? { H: city.clear[month], D: city.clear[month] * 0.14 }
    : { H: city.clear[month] * ASSUME.overcast, D: city.clear[month] * ASSUME.overcast };
  const g = dayGeometry(city, month), { ws } = g;
  const a = 0.409 + 0.5016 * Math.sin(ws - Math.PI / 3), b = 0.6609 - 0.4767 * Math.sin(ws - Math.PI / 3);
  const k = Math.PI / 24 / (Math.sin(ws) - ws * Math.cos(ws));
  const bm = (day.H - day.D) * 1000, beam = new Float64Array(SLOTS), out = [];
  let plain = 0, broken = 0;
  for (let i = 0; i < SLOTS; i++) {
    const s = sunAt(city, month, (i + 0.5) * DT), c = Math.cos(s.w) - Math.cos(ws);
    const lit = s.up > 0.01 && Math.abs(s.w) < ws;
    const rd = lit ? k * c : 0, rt = rd * (a + b * Math.cos(s.w));
    const B = Math.max(0, rt * day.H * 1000 - rd * day.D * 1000);
    beam[i] = weather === 'average' ? B * clouds((i + 0.5) * DT) : B;
    plain += B; broken += beam[i];
    out.push({ s, lit, dif: rd * day.D * 1000 });
  }
  const fix = broken > 0 && bm > 0 ? plain / broken : 1; // clouds move light around, the daily total stays
  const t = tilt * rad;
  const poa = new Float64Array(SLOTS), temp = new Float64Array(SLOTS), ghi = new Float64Array(SLOTS);
  const swing = weather === 'overcast' ? ASSUME.dayNight / 2 : ASSUME.dayNight;
  for (let i = 0; i < SLOTS; i++) {
    const { s, lit, dif } = out[i], B = beam[i] * fix;
    const facing = Math.max(0, s.up * Math.cos(t) + s.north * Math.sin(t));
    ghi[i] = B + dif;
    poa[i] = lit ? Math.min(1250, B * Math.min(4, facing / Math.max(0.05, s.up)) + dif * (1 + Math.cos(t)) / 2 + ghi[i] * 0.2 * (1 - Math.cos(t)) / 2) : 0;
    temp[i] = city.temp[month] + swing * Math.cos(2 * Math.PI * ((i + 0.5) * DT - 15) / 24);
  }
  return { poa, temp, ghi, ...g };
}
