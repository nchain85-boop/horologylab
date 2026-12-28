import { L, AT, ESC, PAL, BEATS, FULL, CLICK_HOURS, angles, spring, runDown, swing, rate, tension } from './clock.js';
import * as SH from './shaders.js'; import * as A from './audio.js'; import META from './parts.json';
const $ = s => document.querySelector(s), root = document.documentElement, Q = new URLSearchParams(location.search), { PI, sin, cos, exp, min, max, hypot, abs, floor } = Math, clamp = (x, a, b) => min(b, max(a, x));
const calmQ = matchMedia('(prefers-reduced-motion:reduce)'), calm = () => calmQ.matches || Q.has('calm');
const cv = $('#gl'), gl = Q.has('flat') ? null : cv.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
if (!gl) root.classList.add('flat');

// ---------------------------------------------------------------- state
const dayMs = () => { const d = new Date(); return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds(); };
const real = () => Q.has('t') ? +Q.get('t') + sim : dayMs() / 1000;
let sim = 0; const KEY = 'horologylab'; let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* private window */ }
const st = { h: Q.has('h') ? +Q.get('h') : saved ? runDown(saved.h, Date.now() - saved.at) : 21, turned: 0, tau: real(), slow: 0, k: 1, dark: 0, day: 1, lume: 0, near: 0, zoom: 0, loupe: 1, lens: 0, amp: 0, crown: 0, crownV: 0, crownTo: 0, click: 0 };
st.wind = st.h; st.amp = swing(st.h);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ h: st.h, at: Date.now() })); } catch { /* private window */ } };

// ---------------------------------------------------------------- drawing kit
let W = 0, H = 0, cw = 0, ch = 0, wide = false, qual = 1, ready = false; const view = { cx: 0, cy: 0, s: 9, x0: 3 };
const P = {}, G = {}, sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
function program(n, v, f) { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); P[n] = { p, a, b, u: {} }; }
function linked() { for (const n in P) { const { p, a, b, u } = P[n]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(n + ': ' + gl.getShaderInfoLog(a) + gl.getShaderInfoLog(b) + gl.getProgramInfoLog(p)); for (let i = 0, c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < c; i++) { const q = gl.getActiveUniform(p, i), k = q.name.replace('[0]', ''); u[k] = [gl.getUniformLocation(p, q.name), q.type]; } } }
const SET = { 35676: (l, v) => gl.uniformMatrix4fv(l, false, v), 35665: (l, v) => gl.uniform3fv(l, v), 35664: (l, v) => gl.uniform2fv(l, v), 35666: (l, v) => gl.uniform4fv(l, v), 5126: (l, v) => gl.uniform1f(l, v), 5124: (l, v) => gl.uniform1i(l, v), 35678: (l, v) => gl.uniform1i(l, v) };
let cur; const use = (n, o) => { if (cur !== n) gl.useProgram(P[n].p); cur = n; set(o); }, set = o => { const u = P[cur].u; for (const k in o) if (u[k]) SET[u[k][1]](u[k][0], o[k]); };
const place = (x, y, a, z = 0) => { const c = cos(a), s = sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }, spinX = (a, z) => { const c = cos(a), s = sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, z, 1]); };

async function unpack() { const b = Uint8Array.from(atob('__PARTS__'), c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
const FN = Q.has('lite') ? 128 : 1024; let raw;
async function initGL() {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('no float targets');
  program('part', SH.partV, SH.partF); program('height', SH.partV, SH.depthF); program('coil', SH.coilV, SH.partF); program('hair', SH.hairV, SH.partF); program('coilH', SH.coilV, SH.depthF); program('paper', SH.paperV, SH.paperF); program('lens', SH.lensV, SH.lensF);
  raw ||= await unpack(); const nv = META.verts;
  G.vao = gl.createVertexArray(); gl.bindVertexArray(G.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(raw, 0, nv * 16), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.UNSIGNED_BYTE, false, 16, 6); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 16, 8); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.SHORT, false, 16, 12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(raw, nv * 16), gl.STATIC_DRAW);
  // mainspring: three faces of a strip, refilled as it is wound
  const strip = (n, faces, size, fill) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); const ix = []; for (let f = 0; f < faces; f++) for (let i = 0; i < n; i++) { const a = (f * (n + 1) + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0); if (fill) gl.bufferData(gl.ARRAY_BUFFER, fill, gl.STATIC_DRAW); return { vao, buf, count: ix.length, n }; };
  G.coil = strip(1100, 3, 4); G.coilData = new Float32Array(1101 * 3 * 2 * 4); G.coilH = -1;
  const hn = 620, hd = []; for (const [y0, z0, y1, z1] of [[-1, .5, 1, .5], [1, .5, 1, -1], [-1, -1, -1, .5]]) for (let i = 0; i <= hn; i++) hd.push(i / hn, y0, z0, i / hn, y1, z1); G.hair = strip(hn, 3, 3, new Float32Array(hd));
  G.none = gl.createVertexArray();
  G.h = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.h); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(FN) + 1, gl.RGBA16F, FN, FN); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  G.hd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.hd); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, FN, FN); G.hf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.hf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.h, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.hd);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('height target');
  G.ln = 0; linked(); cur = null; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
}
function lensTarget(n) { if (G.ln === n) return; for (const k of ['lf', 'lr']) if (G[k]) gl.deleteFramebuffer(G[k]); for (const k of ['lc', 'ld']) if (G[k]) gl.deleteRenderbuffer(G[k]); if (G.lt) gl.deleteTexture(G.lt); G.ln = n; const s = min(4, gl.getParameter(gl.MAX_SAMPLES));
  G.lc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.lc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA8, n, n); G.ld = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.ld); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, n, n);
  G.lf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.lf); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, G.lc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.ld);
  G.lt = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.lt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  G.lr = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.lr); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.lt, 0); gl.activeTexture(gl.TEXTURE0); }
function fillCoil(h) { if (abs(h - G.coilH) < .004) return; G.coilH = h; const s = spring(h), n = G.coil.n, d = G.coilData, t = .055; let i = 0;
  for (const [a, z0, b, z1, w] of [[-t, 1.72, t, 1.72, 0], [t, 1.72, t, .1, 1], [-t, .1, -t, 1.72, -1]]) for (let j = 0; j <= n; j++) { const th = j / n * s.T, r = s.at(th), c = cos(-th * 2 * PI), q = sin(-th * 2 * PI); d.set([c * (r + a), q * (r + a), z0, w, c * (r + b), q * (r + b), z1, w], i); i += 8; }
  gl.bindBuffer(gl.ARRAY_BUFFER, G.coil.buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }

// ---------------------------------------------------------------- where things are
const lens = { x: 0, y: 0, tx: 0, ty: 0, r: 74 }, light = { x: -.5, y: .6, tx: -.5, ty: .6 }, lean = { x: 0, y: 0, tx: 0, ty: 0 };
let VP, eye = [0, 0, 0];
function camera() { const z = st.zoom, D = 95, s = view.s * (1 + z * (view.near - 1)), tx = view.x0 * (1 - z), ty = L.CAGE[1] * z, a = .20 + lean.y * .05, b = lean.x * .07, f = [sin(b) * cos(a), -sin(a), cos(a) * cos(b)], r = [cos(b), 0, -sin(b)], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; // f points at the viewer
  const T = [tx, ty, 0]; eye = T.map((v, i) => v + f[i] * D); const ox = view.cx / cw * 2 - 1, oy = 1 - view.cy / ch * 2, kx = s * D * 2 / cw, ky = s * D * 2 / ch, n = 45, F = 520, A1 = (F + n) / (F - n), B1 = -2 * F * n / (F - n), dt = v => v[0] * T[0] + v[1] * T[1] + v[2] * T[2], w0 = D + dt(f), M = new Float32Array(16);
  for (let i = 0; i < 3; i++) { M[i * 4] = kx * r[i] - ox * f[i]; M[i * 4 + 1] = ky * u[i] - oy * f[i]; M[i * 4 + 2] = -A1 * f[i]; M[i * 4 + 3] = -f[i]; } M[12] = -kx * dt(r) + ox * w0; M[13] = -ky * dt(u) + oy * w0; M[14] = A1 * w0 + B1; M[15] = w0; return M; }
const project = (x, y, z) => { const w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; return [((VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w + 1) / 2 * cw, (1 - (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w) / 2 * ch, view.s * (1 + st.zoom * (view.near - 1)) * 95 / w]; };
function unproject(px, py, z) { let x = 0, y = 0; for (let i = 0; i < 4; i++) { const p = project(x, y, z); x += (px - p[0]) / p[2]; y -= (py - p[1]) / p[2]; } return [x, y]; }
function layout() {
  cw = innerWidth; ch = innerHeight; wide = cw >= 760 && cw >= ch; const b = $('#block').getBoundingClientRect(), dpr = min(devicePixelRatio || 1, wide ? 2 : 2.25) * qual;
  if (gl) { const w = max(1, Math.round(cw * dpr)), h = max(1, Math.round(ch * dpr)); if (w !== W || h !== H) { cv.width = W = w; cv.height = H = h; } }
  const top = wide ? 24 : 50, aw = wide ? b.left - 30 : cw, ah = wide ? ch - 48 : b.top - top - 4; view.s = min(aw / (wide ? 50 : 45), ah / (wide ? 40.5 : 37.6)); view.cx = wide ? aw / 2 + 14 : cw / 2; view.cy = top + ah / 2; view.x0 = 3.2; view.near = clamp(min(aw, ah) / (view.s * 13.6), 1.5, 3.4);
  lens.r = wide ? clamp(ch * .125, 92, 150) : clamp(cw * .185, 62, 88); VP = camera(); if (!lens.set) rest(true); hud(); trace(true);
}
function rest(jump) { const p = st.dark && !st.near ? project(-1.2, 14.4, 3.5) : project(L.CAGE[0], L.CAGE[1], 2.5); lens.tx = p[0] + p[2] * 1.2; lens.ty = p[1] - p[2] * 1.4; if (jump) { lens.x = lens.tx; lens.y = lens.ty; lens.set = true; } }
function hud() { const c = project(21.6, 0, 2), w = max(56, c[2] * 6.4), h = max(110, c[2] * 11), e = $('#crown'); e.style.setProperty('--cw', w + 'px'); e.style.setProperty('--ch', h + 'px'); if (gl) e.style.transform = `translate(${min(c[0], cw - w / 2)}px,${c[1]}px)`; e.style.visibility = st.near ? 'hidden' : ''; const t = $('#hint'); t.style.transform = `translate(${min(c[0] + 18, cw - 8)}px,${c[1] - c[2] * 5 - 60}px) translateX(-100%)`; }

// ---------------------------------------------------------------- one frame
const ORDER = 'minute hour cage lume reserve arbor inter crownwheel click ring bridge print balrim barrel fork escape escpinion third centre crown frame'.split(' ');
function poses(a) { const m = {}, at = k => place(AT[k][0], AT[k][1], a[k]); for (const k of ['barrel', 'third', 'centre', 'cage', 'inter', 'crownwheel']) m[k] = at(k); m.arbor = place(...L.BARREL, a.arbor); m.hour = place(0, 0, a.hour); m.minute = place(0, 0, a.minute);
  const c = a.cage, on = (x, r) => place(L.CAGE[0] + x * cos(c), L.CAGE[1] + x * sin(c), c + r); m.escape = on(ESC, a.escape); m.escpinion = on(ESC, a.escpinion); m.fork = on(PAL, a.fork); m.bal = d => on(0, a.balance + d); m.hair = on(0, .4); m.spring = place(...L.BARREL, a.arbor);
  const v = AT.barrel, ca = 222 * PI / 180, cp = [v[0] + 3.84 * cos(ca - .658), v[1] + 3.84 * sin(ca - .658)]; m.click = place(cp[0], cp[1], ca + PI / 2 + .02 + st.click); m.reserve = place(...L.RESERVE, (L.RES_A0 + (L.RES_A1 - L.RES_A0) * st.shown / FULL) * PI / 180 - PI / 2); m.crown = spinX(a.crown, L.STEM_Z); m.still = place(0, 0, 0); return m; }
const part = (n, m, extra) => { const q = META.parts[n]; set({ uM: m, ...extra }); gl.drawElements(gl.TRIANGLES, q[1], gl.UNSIGNED_INT, q[0] * 4); };
function scene(vp, m, a, blur, depth) {
  const key = [light.x, light.y, 1.02], common = { uVP: vp, uEye: eye, uKey: key, uDay: st.day, uLume: st.lume, uH: 0, uForce: -1, uAlpha: 1 };
  if (!depth) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); } else gl.disable(gl.CULL_FACE);
  use(depth ? 'height' : 'part', common); gl.bindVertexArray(G.vao); for (const n of ORDER) if (n !== 'balrim') part(n, m[n] || m.still);
  const N = depth || blur < .035 ? 1 : 7; if (N === 1) { part('balrim', m.bal(0)); part('balarm', m.bal(0)); }
  use(depth ? 'coilH' : 'coil', common); gl.disable(gl.CULL_FACE); gl.bindVertexArray(G.coil.vao); set({ uM: m.spring }); gl.drawElements(gl.TRIANGLES, G.coil.count, gl.UNSIGNED_INT, 0);
  if (depth) return; use('hair', { ...common, uM: m.hair, uTwist: a.balance }); gl.bindVertexArray(G.hair.vao); gl.drawElements(gl.TRIANGLES, G.hair.count, gl.UNSIGNED_INT, 0);
  use('paper', { ...common, uAx: [...AT.centre, ...AT.barrel, ...AT.cage, ...AT.third, ...AT.inter, ...AT.reserve, 0, 0] }); gl.bindVertexArray(G.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (N > 1) { use('part', common); gl.enable(gl.CULL_FACE); gl.bindVertexArray(G.vao); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); for (let i = 0; i < N; i++) { const t = m.bal(((i + .5) / N - .5) * blur); for (const n of ['balarm', 'balrim']) part(n, t, { uAlpha: 1 / (i + 1) }); } gl.depthMask(true); gl.disable(gl.BLEND); }
}
const TOP = new Float32Array([1 / 36, 0, 0, 0, 0, 1 / 36, 0, 0, 0, 0, -1 / 9, 0, 0, 0, 0, 1]);
function draw(dt) {
  const a = angles(st.tau, st.crown, calm() && st.k > .5 ? 0 : st.amp); if (calm() && st.k > .5) { Object.assign(a, angles(floor(st.tau) + .06, st.crown, 0)); a.balanceV = 0; }
  const m = poses(a), blur = min(2.4, abs(a.balanceV) * st.pace * clamp(dt, 0, 1 / 30) * .9); fillCoil(st.shown); VP = camera();
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, G.hf); gl.viewport(0, 0, FN, FN); gl.clearBufferfv(gl.COLOR, 0, [-7, 0, 0, 1]); gl.clear(gl.DEPTH_BUFFER_BIT); scene(TOP, m, a, 0, true); gl.bindTexture(gl.TEXTURE_2D, G.h); gl.generateMipmap(gl.TEXTURE_2D);
  const on = st.lens > .02, M = 2.5, R = lens.r * (.6 + .4 * st.lens), k = W / cw;
  if (on) { const n = Math.round(lens.r * 2.24 * min(k, 2)); lensTarget(n); const lx = lens.x / cw * 2 - 1, ly = 1 - lens.y / ch * 2, h = 1.12 * R / M, sx = cw / 2 / h, sy = ch / 2 / h, V = VP.slice(); for (let i = 0; i < 4; i++) { V[i * 4] = (VP[i * 4] - lx * VP[i * 4 + 3]) * sx; V[i * 4 + 1] = (VP[i * 4 + 1] - ly * VP[i * 4 + 3]) * sy; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.lf); gl.viewport(0, 0, n, n); gl.clear(gl.DEPTH_BUFFER_BIT); scene(V, m, a, blur); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.lf); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.lr); gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); scene(VP, m, a, blur);
  if (on) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.lt); gl.activeTexture(gl.TEXTURE0); use('lens', { uBox: [lens.x / cw * 2 - 1, 1 - lens.y / ch * 2, R * 2 / cw, R * 2 / ch], uT: 1, uKeyD: [light.x, light.y], uDay: st.day, uPx: 1 / (R * k), uOn: min(1, st.lens * 1.3) }); gl.bindVertexArray(G.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }
}

// ---------------------------------------------------------------- time passing
st.shown = st.h; st.pace = 1; st.going = st.h > 0 ? 1 : 0; let heard = 0, touched = -1e9, darkAt = 0, lastSec = -1;
const ease = (x, to, k, dt) => x + (to - x) * (1 - exp(-k * dt));
function update(dt, t = performance.now(), passed = dt) { // passed is the true gap, so a slow frame never costs the watch time
  if (Q.has('t')) sim += dt; const R = real();
  st.h = max(0, st.h - dt / 3600); st.going = ease(st.going, st.h > 0 ? 1 : 0, st.h > 0 ? 3.5 : 1.2, dt); st.amp = ease(st.amp, swing(st.h), 2, dt);
  st.k = ease(st.k, st.slow ? .1 : 1, 7, dt); let step = passed * st.k * (st.h > 0 ? 1 : 0); if (!st.slow && st.h > 0) { let lag = R - st.tau; if (lag > 43200) lag -= 86400; if (lag < -43200) lag += 86400; if (abs(lag) > .015) step += lag * (1 - exp(-passed * 3.2)); if (abs(lag) < .02) step += lag * .2; }
  if (calm() && !st.slow && st.h > 0) step = R - st.tau;
  const b0 = floor(st.tau * BEATS); st.tau += step; st.pace = passed ? clamp(abs(step) / passed, 0, 8) : 1; const b1 = floor(st.tau * BEATS);
  if (b1 > b0) { beat(b1); if (b1 - b0 === 1 && st.pace < 1.6) { const near = clamp(1 - (hypot(lens.x - project(...L.CAGE, 2)[0], lens.y - project(...L.CAGE, 2)[1]) - lens.r * .6) / (view.s * 14), 0, 1), awake = clamp(1 - (t - touched - 9000) / 3000, 0, 1); A.tick((b1 + 1 - st.tau * BEATS) / BEATS / max(st.k, .05), b1 + 1 & 1, awake * max(st.zoom * .16, .16 * near * near * st.lens, st.slow ? .14 : 0), st.k); } }
  // crown follows its clicks with a stiff spring
  for (let i = 0; i < 3; i++) { const d = dt / 3; st.crownV += ((st.crownTo - st.crown) * 5200 - st.crownV * 105) * d; st.crown += st.crownV * d; } if (dt > .04) { st.crown = st.crownTo; st.crownV = 0; } st.shown = clamp(ease(st.shown, st.h, 24, dt), 0, FULL); if (abs(st.shown - st.h) < .003) st.shown = st.h; st.click *= exp(-dt * 38);
  st.day = ease(st.day, st.dark ? 0 : 1, calm() ? 5 : st.dark ? 26 : 34, dt); const since = (t - darkAt) / 1000; st.lume = ease(st.lume, st.dark ? .62 + .5 * exp(-since / 9) : 0, st.dark ? 16 : 30, dt);
  const z0 = st.zoom; st.zoom = calm() ? st.near : ease(st.zoom, st.near, 6.5, dt); if (abs(st.zoom - st.near) < .0005) st.zoom = st.near; if (st.zoom !== z0) { VP = camera(); hud(); if (!lens.held) rest(); } st.lens = ease(st.lens, st.loupe && !lens.away ? 1 : 0, 14, dt);
  lens.x = ease(lens.x, lens.tx, lens.held ? 34 : 14, dt); lens.y = ease(lens.y, lens.ty, lens.held ? 34 : 14, dt); light.x = ease(light.x, light.tx, 7, dt); light.y = ease(light.y, light.ty, 7, dt); lean.x = ease(lean.x, calm() ? 0 : lean.tx, 5, dt); lean.y = ease(lean.y, calm() ? 0 : lean.ty, 5, dt);
  const sec = floor(st.h > 0 || Q.has('t') ? R : st.tau); if (sec !== lastSec) { lastSec = sec; readings(); }
}

// ---------------------------------------------------------------- the title block
const two = n => String(n).padStart(2, '0'), say = s => { $('#live').textContent = s; };
function readings() { const s = lastSec; $('#hms').textContent = `${two(floor(s / 3600) % 24)}:${two(floor(s / 60) % 60)}:${two(s % 60)}`; const h = st.h, mins = Math.ceil(h * 60 - 1e-3), hh = floor(mins / 60), mm = mins % 60; $('#hours').textContent = `${hh} h ${two(mm)} of 72 h`; $('#bar').parentNode.style.setProperty('--p', h / FULL); $('#ptext').textContent = h <= 0 ? 'Stopped. Wind the crown.' : h >= FULL - .02 ? 'Fully wound' : h < 8 ? 'Nearly run down' : 'Mainspring';
  const r = rate(h); $('#rs').textContent = h <= 0 ? 'stopped' : (r > 0 ? '+' : r < 0 ? '\u2212' : '') + abs(r).toFixed(1) + ' s/day'; $('#amp').textContent = Math.round(h > 0 ? swing(h) : 0) + '\u00b0'; $('#pace').textContent = h <= 0 ? 'Stopped' : st.slow ? 'Running slow' : 'On your clock';
  const c = $('#crown'); c.setAttribute('aria-valuenow', Math.round(h)); c.setAttribute('aria-valuetext', `${hh} hours of 72 wound`); }
const FACTS = {
  balance: ['Balance wheel', '28,800 swings an hour make the tick.'], escape: ['Escape wheel', 'Two rubies let its teeth through one by one.'], cage: ['Tourbillon cage', 'Carries the balance round once a minute.'],
  barrel: ['Mainspring', 'Winding pulls these coils in tight.'], ratchet: ['Ratchet wheel', 'Tightens the spring. A click holds it.'], inter: ['Winding wheel', 'Passes your winding on to the spring.'], crownwheel: ['Crown wheel', 'Turns the crown\u2019s motion a corner.'],
  third: ['Third wheel', '75 teeth, one turn in seven and a half minutes.'], centre: ['Centre wheel', '80 teeth, one turn an hour.'], reserve: ['Power reserve', 'Hours left in the spring.'], ring: ['Hour markers', 'Filled with lume. Try the lights off.'], crown: ['Winding crown', 'Gets heavier to turn as the spring fills.'], bridge: ['Bridge', 'Striped on top, polished on every edge.'] };
let named = ''; function name() { const [x, y] = unproject(lens.x, lens.y, 2.4), d = p => hypot(x - p[0], y - p[1]), c = angles(st.tau, 0, 0).cage, e = [L.CAGE[0] + ESC * cos(c), L.CAGE[1] + ESC * sin(c)];
  const k = !st.loupe && !st.near ? 'cage' : d(e) < 1.5 ? 'escape' : d(L.CAGE) < 3.4 ? 'balance' : d(L.CAGE) < 6.6 ? 'cage' : d([0, 0]) > 19 ? (x > 17 && abs(y) < 6 ? 'crown' : 'ring') : d([0, 0]) > 15.4 ? 'ring' : d(L.RESERVE) < 4.9 ? 'reserve' : d(L.BARREL) < 2.4 ? 'ratchet' : d(AT.inter) < 3.8 ? 'inter' : d(AT.crownwheel) < 3 ? 'crownwheel' : d(L.BARREL) < 7.2 ? 'barrel' : d(AT.third) < 5.8 ? 'third' : d([0, 0]) < 6.2 ? 'centre' : 'bridge';
  if (k !== named) { named = k; const [b, t] = k === 'ring' && st.dark ? [FACTS.ring[0], 'Filled with lume, which glows after light.'] : FACTS[k]; $('#part').innerHTML = `<b>${b}</b>${t}`; } }
// timegrapher: one dot a beat, two lines if tick and tock differ
const tr = { c: $('#trace'), d: Array.from({ length: 70 }, (_, i) => (i & 1 ? 2.6 : -2.6) + (Math.random() - .5) * 1.7), w: 0, h: 0, y: 0 };
function trace(size) { const c = tr.c, g = c.getContext('2d'), k = min(2, devicePixelRatio || 1); if (size) { tr.w = c.clientWidth; tr.h = c.clientHeight; c.width = tr.w * k; c.height = tr.h * k; } if (!tr.w) return; const s = getComputedStyle(root); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, tr.w, tr.h); g.fillStyle = s.getPropertyValue('--rule'); for (let x = 11; x < tr.w; x += 20) g.fillRect(x, 0, .5, tr.h); g.fillRect(0, tr.h / 2, tr.w, .5); g.fillStyle = s.getPropertyValue('--blue'); tr.d.forEach((y, i) => { const v = ((y / 40 + .5) % 1 + 1) % 1; g.fillRect(tr.w - (tr.d.length - i) * 2.4 - 3, 5 + v * (tr.h - 11), 1.8, 1.8); }); }
function beat(n) { if (n % 2 && st.pace > 1.6) return; tr.y -= rate(st.h) * .05; tr.d.push(tr.y + (n & 1 ? 2.6 : -2.6) + (Math.random() - .5) * 1.7); while (tr.d.length > 160) tr.d.shift(); if (!(n & 1) || st.slow) trace(); }

// ---------------------------------------------------------------- hands on
let pull = 0, over = 0; const buzz = n => { try { navigator.vibrate?.(n); } catch { /* not allowed */ } };
function wind(px) { // positive winds, negative slips freely on the click
  root.classList.add('used'); touched = performance.now(); pull += px; const per = 8 * tension(st.h);
  while (pull >= per) { pull -= per; if (st.h >= FULL - .01) { over++; st.crownV += 3; if (over === 1) { A.stopHard(); buzz(25); say('Fully wound'); } pull = 0; break; } const was = st.h; st.h = min(FULL, st.h + CLICK_HOURS); st.crownTo += CLICK_HOURS; st.click = -.075; A.click(st.h / FULL); buzz(6); if (was <= 0) say('The watch is running'); }
  while (pull <= -9) { pull += 9; over = 0; A.slip(); } readings(); save(); }
const cr = $('#crown'); let cy0 = null; cr.addEventListener('pointerdown', e => { cr.setPointerCapture(e.pointerId); cy0 = e.clientY; pull = 0; over = 0; cr.classList.add('on'); lens.away = !wide || e.pointerType === 'mouse'; e.preventDefault(); cr.focus({ preventScroll: true }); });
cr.addEventListener('pointermove', e => { if (cy0 === null) return; wind(cy0 - e.clientY); cy0 = e.clientY; }); for (const k of ['pointerup', 'pointercancel']) cr.addEventListener(k, () => { cy0 = null; cr.classList.remove('on'); lens.away = false; });
cr.addEventListener('keydown', e => { const n = { ArrowUp: 1, ArrowRight: 1, PageUp: 8, End: 200 }[e.key]; if (n) { e.preventDefault(); pull = 0; for (let i = 0; i < n && (st.h < FULL - .01 || !i); i++) wind(8 * tension(st.h) + .01); } });
addEventListener('wheel', e => { wind(abs(e.deltaY) * (e.deltaMode ? 30 : 1) * .32); }, { passive: true });

let held = null; const mouse = e => e.pointerType === 'mouse';
function aim(e) { touched = performance.now(); const x = e.clientX, y = e.clientY - (mouse(e) ? 0 : lens.r + 26); lens.tx = clamp(x, 0, cw); lens.ty = clamp(y, 40, ch); const u = clamp((e.clientX - view.cx) / (view.s * 22), -1, 1), v = clamp((view.cy - e.clientY) / (view.s * 20), -1, 1); lean.tx = u; lean.ty = v; light.tx = u * .95 + (abs(u) < .12 ? -.12 : 0); light.ty = v * .8 + .12; }
cv.addEventListener('pointermove', e => { if (!mouse(e) && held !== e.pointerId) return; lens.held = true; lens.away = false; aim(e); }); cv.addEventListener('pointerdown', e => { held = e.pointerId; cv.setPointerCapture(e.pointerId); if (!mouse(e) && !st.loupe) { aim(e); return; } lens.held = true; aim(e); }); for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => { if (held === e.pointerId) held = null; });
cv.addEventListener('pointerleave', e => { if (mouse(e) && held === null) { lens.held = false; rest(); } });
let g0 = null; addEventListener('deviceorientation', e => { if (e.gamma === null || held !== null || calm()) return; g0 ||= [e.gamma, e.beta]; g0[0] += (e.gamma - g0[0]) * .004; g0[1] += (e.beta - g0[1]) * .004; const u = clamp((e.gamma - g0[0]) / 22, -1, 1), v = clamp((e.beta - g0[1]) / 22, -1, 1); if (abs(u) + abs(v) < .03 && !g0.on) return; g0.on = true; light.tx = clamp(-.5 + u * 1.3, -1, 1); light.ty = clamp(.55 - v * 1.2, -.9, .95); lean.tx = u * .6; lean.ty = -v * .6; });
const press = (id, f) => $(id).addEventListener('click', () => { touched = performance.now(); f(); }), mark = (id, v) => $(id).setAttribute('aria-pressed', String(!!v));
const speed = v => { if (st.slow !== v) A.key(); st.slow = v; mark('#slow', v); mark('#full', !v); readings(); }; press('#slow', () => speed(1)); press('#full', () => speed(0));
press('#near', () => { st.near = st.near ? 0 : 1; A.key(); mark('#near', st.near); root.classList.toggle('close', !!st.near); lens.held = false; rest(); hud(); }); press('#loupe', () => { st.loupe = st.loupe ? 0 : 1; A.key(); mark('#loupe', st.loupe); lens.away = false; });
press('#dark', () => { st.dark = st.dark ? 0 : 1; darkAt = performance.now(); A.lightSwitch(!st.dark); buzz(12); mark('#dark', st.dark); named = ''; if (!lens.held) rest(); root.classList.toggle('dark', !!st.dark); $('meta[name=theme-color]').content = st.dark ? '#07090e' : '#f6f7f9'; trace(); });
const snd = $('#sound'); snd.addEventListener('click', async () => { const was = snd.getAttribute('aria-pressed') === 'true'; touched = performance.now(); if (was) A.stop(); else { try { await A.start(); A.key(); } catch { return; } } snd.setAttribute('aria-pressed', String(!was)); snd.textContent = was ? 'Sound off' : 'Sound on'; });

// ---------------------------------------------------------------- running
const perf = Q.has('perf') && document.body.appendChild(Object.assign(document.createElement('pre'), { id: 'perf' })); let acc = [], hold = Q.has('hold'), last = performance.now(), coolQ = 0, bad = 0, nameT = 0;
function loop(now) { requestAnimationFrame(loop); if (hold || !ready || document.hidden) { last = now; return; } if (now - last < (+Q.get('gap') || 7)) return; const ms = now - last; last = now; const dt = min(ms / 1000, .25); update(dt, now, min(ms / 1000, 1)); if (now - nameT > 120) { nameT = now; name(); } if (gl && !root.classList.contains('flat')) draw(dt);
  if (ms < 250) { acc.push(ms); if (acc.length >= 60) { const a = acc.reduce((p, c) => p + c) / acc.length, w = max(...acc); acc = []; if (perf) { const e = gl?.getExtension('WEBGL_debug_renderer_info'); perf.textContent = `${(1000 / a).toFixed(0)} fps, slowest ${w.toFixed(0)} ms, quality ${qual.toFixed(2)}, ${W}x${H}\n${e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''}`; }
    if (Q.has('q')) return; if (a > 21 && qual > .45) { bad++; if (a > 30 || bad > 1) { qual = max(.45, qual * (a > 34 ? .72 : .85)); coolQ = now + 120000; bad = 0; layout(); } } else { bad = 0; if (a < 17.2 && qual < 1 && now > coolQ) { qual = min(1, qual * 1.12); coolQ = now + 40000; layout(); } } } } }
document.addEventListener('visibilitychange', () => { A.pause(document.hidden); last = performance.now(); acc = []; if (document.hidden) save(); }); addEventListener('pagehide', save); setInterval(save, 30000);
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { lens.set = lens.held; layout(); if (!lens.held) rest(true); if (hold && ready && gl) draw(0); }, 120); });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; }); cv.addEventListener('webglcontextrestored', () => { W = H = 0; boot(); }); addEventListener('pageshow', e => { if (e.persisted && gl?.isContextLost()) location.reload(); });
async function boot() { if (Q.has('q')) qual = +Q.get('q'); await Promise.race([Promise.allSettled([document.fonts.load('500 14px Archivo'), document.fonts.load('19px Martian')]), new Promise(r => setTimeout(r, 2500))]); readings();
  if (gl) try { await initGL(); } catch (e) { console.error(e); root.classList.add('flat'); }
  layout(); update(0); name(); if (gl && !root.classList.contains('flat')) draw(0); ready = true; last = performance.now(); root.classList.add('ready'); }
window.__lab = { A, st, lens, light, tr, wind, set: o => Object.assign(st, o), step(s, n = Math.ceil(s * 30)) { let t = performance.now(); for (let i = 0; i < n; i++) { t += s / n * 1000; update(s / n, t); } name(); }, draw(dt = 0) { draw(dt); gl.finish(); }, project, press: id => $(id).click(), hud, rest };
boot(); requestAnimationFrame(loop);
