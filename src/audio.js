// Every sound is made here. Nothing plays until asked, and nothing hums: a sound only follows a part that moved.
let ctx, out, noise;
const now = () => ctx.currentTime, live = () => ctx && ctx.state === 'running', vary = k => 1 + (Math.random() - .5) * k;
export async function start() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; out.connect(lim).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  await ctx.resume(); out.gain.setTargetAtTime(.5, now(), .05);
}
export function stop() { if (ctx) { out.gain.setTargetAtTime(0, now(), .03); setTimeout(() => ctx.suspend(), 200); } }
export const pause = p => { if (ctx) p ? ctx.suspend() : ctx.resume(); };
function burst(t, len, type, f, q, peak, attack = .0006) { const n = ctx.createBufferSource(); n.buffer = noise; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len); n.connect(b).connect(g).connect(out); n.start(t, Math.random() * 1.5, len + .05); }
function ping(t, f, len, peak) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .001); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .02); }
/** One beat: unlock, push, land. k is the speed (1 or .1): slower is lower and longer. */
export function tick(wait, odd, level, k) { if (!live() || level < .004) return; const t = now() + Math.max(0, wait), p = k < .5 ? .42 : 1, s = k < .5 ? 4.5 : 1, v = level * vary(.5), f = (odd ? 1 : .93) * vary(.05) * p;
  burst(t, .004 * s, 'bandpass', 5200 * f, 3, v * .35); burst(t + .0035 * s, .005 * s, 'bandpass', 4100 * f, 3, v * .5); burst(t + .0085 * s, .011 * s, 'bandpass', 3300 * f, 4, v); ping(t + .0085 * s, 2750 * f, .014 * s, v * .10); }
export function click(w) { if (!live()) return; const t = now(), f = (1 + w * .22) * vary(.06), v = .55 * vary(.3); burst(t, .007, 'bandpass', 3600 * f, 2.2, v); ping(t, 1880 * f, .02, .07); burst(t + .011, .012, 'bandpass', 2100 * f, 2.5, v * .55); ping(t + .011, 420 * f, .028, .09 + .08 * w); }
export function slip() { if (live()) burst(now(), .009, 'bandpass', 5200 * vary(.1), 3, .12 * vary(.4)); }
export function stopHard() { if (live()) { const t = now(); burst(t, .016, 'bandpass', 1500, 1.5, .5); ping(t, 210, .06, .3); } }
export function lightSwitch(on) { if (!live()) return; const t = now(); burst(t, .012, 'bandpass', on ? 2700 : 2200, 1.4, .8); ping(t, on ? 230 : 190, .05, .3); burst(t + .026, .009, 'bandpass', 3500, 2, .28); }
export function key() { if (live()) { burst(now(), .01, 'bandpass', 2400 * vary(.1), 2, .3); ping(now(), 300, .03, .08); } }
export function tink() { if (!live()) return; const t = now(), f = 5200 * vary(.03); ping(t, f, .16, .10); ping(t, f * 1.63, .09, .05); ping(t, f * 2.31, .05, .025); burst(t, .003, 'highpass', 6500, .7, .25); }
export function snap(v = 1) { if (!live()) return; const t = now(); burst(t, .009, 'bandpass', 2900 * vary(.08), 1.8, .45 * v); ping(t, 640 * vary(.04), .035, .14 * v); burst(t + .018, .007, 'bandpass', 4200 * vary(.08), 2.4, .22 * v); }
export function thud() { if (!live()) return; const t = now(); burst(t, .09, 'lowpass', 420, .8, .7, .004); ping(t, 118, .11, .34); burst(t + .012, .05, 'bandpass', 900, .8, .10); }
export function leather() { if (!live()) return; const t = now(); for (let i = 0; i < 5; i++) burst(t + .05 + i * .11 * vary(.4), .10, 'bandpass', 620 * vary(.5), 1.1, .07 * vary(.6), .03); }
export function clasp() { if (!live()) return; const t = now(); burst(t, .014, 'bandpass', 1900, 1.2, .8); ping(t, 205, .16, .5); ping(t, 412, .11, .24); ping(t, 1130, .07, .08); burst(t + .004, .08, 'lowpass', 500, .8, .5, .003); burst(t + .042, .01, 'bandpass', 2600, 2, .22); }
export function gauge(v) { if (live()) { burst(now(), .008, 'bandpass', (1500 - 800 * v) * vary(.06), 3, .22); ping(now(), 330 - 170 * v, .05, .06); } }
