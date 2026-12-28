// The mechanism: tooth counts in, angles out. No drawing here, so it can be tested.
import L from './layout.json';
const { PI, floor, hypot, sqrt, cos, sin, atan2, exp, min, max } = Math, TAU = 2 * PI;
export { L };
const meet = (a, ra, b, rb, s) => { const d = hypot(b[0] - a[0], b[1] - a[1]), x = (ra * ra - rb * rb + d * d) / (2 * d), h = sqrt(ra * ra - x * x), u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; return [a[0] + u[0] * x - u[1] * h * s, a[1] + u[1] * x + u[0] * h * s]; };
export const AT = { barrel: L.BARREL, centre: L.CENTRE, cage: L.CAGE, reserve: L.RESERVE, crownwheel: [11, 0] };
AT.third = meet(AT.centre, (L.NC + L.PT) * L.MC / 2, AT.cage, (L.NT + L.PK) * L.MT / 2, 1);
AT.inter = meet(AT.barrel, (L.NR + L.NI) * L.MR / 2, AT.crownwheel, (L.NI + L.NW) * L.MR / 2, 1);
export const ESC = (L.FIXED + L.PE) * L.MF / 2, PAL = ESC - L.ESC_R / cos(L.LOCK);
export const BEATS = 8, FULL = 72, HOURS_PER_TURN = L.NB / L.PC, CLICK_HOURS = .5, FORK = 5.2 * PI / 180;
const ang = (a, b) => atan2(b[1] - a[1], b[0] - a[0]);
// angle of wheel b (nb teeth) meshing with wheel a (na teeth, at angle x); phi points from a to b; tooth meets gap
export const mate = (x, na, nb, phi) => phi + PI - PI / nb + na / nb * (phi - x);

/** Beats counted so far, moving in sharp steps. x is time in beats. */
export function stepped(x) { const n = floor(x), f = x - n, w = .075; if (f < w) { const t = f / w; return n - 1 + t * t * (3 - 2 * t); } const u = (f - w) / .16; return n + (u < 1 ? .045 * sin(u * TAU * 1.5) * (1 - u) * (1 - u) : 0); }
/** How far the balance swings, in degrees, for the hours left in the spring. */
export const swing = h => h <= 0 ? 0 : h < 2 ? 150 + 45 * h : 240 + 68 * (1 - exp(-(h - 2) / 22));
export const rate = h => h <= 0 ? 0 : Math.round((swing(h) - 285) * .16 * 10) / 10;   // seconds a day
/** Hours left after the watch has been away for a while. */
export const runDown = (h, ms) => max(0, min(FULL, h) - max(0, ms) / 3600e3);
/** Force the crown pushes back with: 1 when slack, rising steeply near full. */
export const tension = h => 1 + 1.3 * (h / FULL) ** 2.2;

export function angles(sec, wind, amp) {
  const x = sec * BEATS, b = stepped(x), a = {}, d = PI / 180, n = floor(x), f = x - n;
  a.cage = (-90 - b * 360 / 60 / BEATS) * d;
  a.third = mate(a.cage, L.PK, L.NT, ang(AT.cage, AT.third));
  a.centre = mate(a.third, L.PT, L.NC, ang(AT.third, AT.centre));
  a.barrel = mate(a.centre, L.PC, L.NB, ang(AT.centre, AT.barrel));
  a.escape = (180 * d - L.LOCK) - b * PI / L.ESC_T;
  a.escpinion = mate(-a.cage, L.FIXED, L.PE, 0);
  const side = k => (((k % 2) + 2) % 2 ? 1 : -1) * FORK, t = min(1, f / .06); a.fork = side(n - 1) + (side(n) - side(n - 1)) * t * t * (3 - 2 * t);
  a.balance = amp * d * sin(PI * (x - .03)); a.balanceV = amp * d * PI * BEATS * cos(PI * (x - .03));   // radians, radians a second
  a.minute = -sec / 3600 * TAU - 0; a.hour = -sec / 43200 * TAU;
  a.arbor = wind / HOURS_PER_TURN * TAU; a.inter = mate(a.arbor, L.NR, L.NI, ang(AT.barrel, AT.inter)); a.crownwheel = mate(a.inter, L.NI, L.NW, ang(AT.inter, AT.crownwheel));
  a.crown = -a.arbor * L.NR / 14;
  return a;
}

/** The mainspring: packed round the arbor for the first `core` turns, against the wall for the rest. Its length never changes. */
const S = L.SPRING, r0 = S.ra + S.pitch, r1 = S.rb - .06, CROSS = 1.3, p = S.pitch;
const LEN = .5 * (r1 * r1 - r0 * r0) / p * .5;   // half the free area, in units of 2 pi
const shape = (th, core, T) => { const i = r0 + p * th, o = r1 - p * (T - th), t = min(1, max(0, (th - core) / CROSS)), k = t * t * (3 - 2 * t); return i + (o - i) * k; };
const length = (core, T) => { let s = 0; const n = 400; for (let i = 0; i < n; i++) s += shape((i + .5) / n * T, core, T); return s * T / n; };
function turnsFor(core) { let a = core, b = 30; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; length(core, m) < LEN ? a = m : b = m; } return a; }
const T0 = turnsFor(0), CMAX = (() => { let a = 0, b = 22; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; turnsFor(m) - T0 < FULL / HOURS_PER_TURN ? a = m : b = m; } return a; })();
export function spring(h) { const want = h / HOURS_PER_TURN; let a = 0, b = CMAX; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; turnsFor(m) - T0 < want ? a = m : b = m; } const T = turnsFor(a); return { T, core: a, extra: T - T0, at: th => shape(th, a, T), length: length(a, T) }; }
