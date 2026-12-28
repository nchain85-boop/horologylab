const H = `#version 300 es
precision highp float; precision highp int;
`;
// Studio, finishes and film tone shared by every surface
const LIGHT = `
uniform vec3 uKey, uEye, uMood; uniform float uDay, uLume, uClear, uDeep, uTime; uniform sampler2D uH;
const float HS = 72., HN = 1024.;
vec4 field(vec2 p, float mm) { vec4 f = textureLod(uH, p / HS + .5, max(0., log2(mm * HN / HS))); vec2 a = abs(p); return mix(f, vec4(uClear, 0., 0., 1.), smoothstep(32., 35.5, max(a.x, a.y))); }
// water swallows red first, then green, then everything
vec3 water(vec3 c, float extra) { if (uDeep < .001) return c; float d = uDeep; return c * exp(-d * vec3(4.4, 1.55, 1.0) - extra * d * d * 1.25) + vec3(.0, .016, .034) * smoothstep(0., .5, d); }
float caustic(vec2 p) { vec2 q = p * .16; float a = 0.; for (int i = 0; i < 3; i++) { float t = uTime * .35 + float(i) * 2.1; q += vec2(cos(q.y * 1.7 + t), sin(q.x * 1.5 - t)) * .55; a += abs(sin(q.x + q.y * .7)); } return pow(1. - a / 3., 3.) * 2.4; }
// contact darkness: how far a spot sits below what is around it
float hollow(vec3 p) { float o = 0.; o += .55 * clamp((field(p.xy, .35).r - p.z) / .9, 0., 1.); o += .6 * clamp((field(p.xy, 1.1).r - p.z) / 2.4, 0., 1.); o += .5 * clamp((field(p.xy, 3.2).r - p.z) / 5.5, 0., 1.); return exp(-1.5 * o); }
// soft shadow: walk towards the lamp, looking at a wider and wider patch
float shade(vec3 p, float soft) { float s = 1., t = .16; vec2 d = uKey.xy / uKey.z; float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.2))) * 43758.5) * .12;
  for (int i = 0; i < 11; i++) { float h = t * (1. + j), w = .10 + h * soft; float g = field(p.xy + d * h, w).r - (p.z + h); s = min(s, 1. - smoothstep(-.1 * w, 1.1 * w + .14, g)); t *= 1.52; if (p.z + t > 6.6) break; } return s; }
float slab(float x, float c, float w, float s) { return smoothstep(c - w - s, c - w + s, x) - smoothstep(c + w - s, c + w + s, x); }
vec3 studio(vec3 r, float s) {
  s = .05 + s; float up = smoothstep(-.35, .75, r.z);
  float v = mix(.045, .17, up);                                                // grey room
  v += 1.05 * slab(r.x * .82 + r.y * .57, .60, .15, s) * up;                    // long window, right
  v += .60 * slab(r.x * .9 - r.y * .43, -.66, .10, s) * up;                    // thin window, left
  v += .8 * slab(r.y, -.80, .14, s) * smoothstep(-.6, .1, r.z);              // the white bench in front
  v -= .20 * slab(r.x * .82 + r.y * .57, .24, .10, s);                        // black card beside the window
  vec3 k = normalize(uKey); float q = 1. - dot(r, k); v += 2.3 * (1. - smoothstep(.02, .10 + s * .5, q)) / (1. + s * 5.);
  vec3 c = v * mix(vec3(.93, .97, 1.05), vec3(1.03, 1., .96), clamp(r.x * .5 + .5, 0., 1.));
  vec3 n = vec3(.010, .015, .026) * (.5 + up) + vec3(.05, .075, .12) * slab(r.x * .9 - r.y * .43, -.66, .06, s);
  return mix(n, max(c, 0.) * uMood, uDay); }
vec3 film(vec3 c) { c = max(c, 0.); c = c * (1. + c * .10) / (1. + c * .55) * 1.42; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.06); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
const vec3 GLOW = vec3(.10, .95, .74);
vec3 lumeLight(vec3 p) { float n = field(p.xy, .9).g * .34 + field(p.xy, 2.6).g * .85 + field(p.xy, 6.5).g * .8; return GLOW * n * uLume; }
`;
export const partV = H + `
layout(location=0) in vec3 p; layout(location=1) in float m; layout(location=2) in vec3 n; layout(location=3) in vec2 c;
uniform mat4 uVP, uM; uniform vec3 uLift; uniform float uScale, uFold, uCurl; out vec3 vW, vN, vL, vP; out vec2 vT; flat out int vMat;
void main() { vec3 q = p * uScale, k = n; vL = vec3(q.xy - c * uScale, q.z);
  if (uFold >= 0.) { // the flap: flat, then round a hinge, then flat again, easing down at its front edge
    const float R = 12.5, L = 39.27; float a = min(q.y, L) / R * uFold, over = max(q.y - L, 0.), g = q.z; float ca = cos(a), sa = sin(a); vec2 o = uFold > .001 ? vec2(sa, 1. - ca) * R / uFold : vec2(min(q.y, L), 0.); o += vec2(ca, sa) * over; float dr = smoothstep(40., 90., over) * uFold; o.y -= 19. * dr * dr; float sl = -atan(38. * dr * (dr > 0. && dr < 1. ? 1. : 0.) * .03); a -= -sl * uFold;
    q = vec3(q.x, o + vec2(-sin(a), cos(a)) * g); k = vec3(n.x, n.y * cos(a) - n.z * sin(a), n.y * sin(a) + n.z * cos(a)); }
  if (uCurl > 0.) { float s = abs(q.y) - 24., sg = sign(q.y), a = clamp(s / 7., 0., 1.5708) * uCurl, dz = q.z + 4.6 - .0; if (s > 0.) { float y = 24. + 7. * sin(a) / max(uCurl, .01), z = -7. * (1. - cos(a)) / max(uCurl, .01); if (s > 10.996) { y += (s - 10.996) * cos(a); z -= (s - 10.996) * sin(a); } q.y = sg * (y + dz * sin(a)); q.z = mix(q.z, -4.6 + z + dz * cos(a), uCurl); k = vec3(n.x, sg * (n.y * sg * cos(a) + n.z * sin(a)), n.z * cos(a) - n.y * sg * sin(a)); } }
  vec4 w = uM * vec4(q, 1.); vW = w.xyz; vP = vW + uLift; vN = mat3(uM) * k; vT = mat2(uM) * vec2(1., 0.); vMat = int(m + .5); gl_Position = uVP * vec4(vP, 1.); }`;
export const partF = H + LIGHT + `
in vec3 vW, vN, vL, vP; in vec2 vT; flat in int vMat; out vec4 o; uniform float uAlpha, uShow, uOpen; uniform int uForce; uniform vec3 uCase; uniform vec2 uDial;
vec3 b16() { return vec3(1., .33, .04); }
float h2(vec2 x) { return fract(sin(dot(x, vec2(41.3, 289.1))) * 43758.5); }
float blob(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
float h1(float x) { return fract(sin(x * 91.7) * 4731.3); }
float grain(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f) * 2. - 1.; }
float fine(float x, float f) { float w = fwidth(x) * f; return grain(x * f) * (1. - smoothstep(.35, 1.1, w)); }
void main() {
  if (uShow < .995 && fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00584)))) > uShow) discard;
  int m = uForce >= 0 ? uForce : vMat; vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0. && m == 8) N = -N;
  mat2 rot = mat2(vT.x, vT.y, -vT.y, vT.x); float flatTop = smoothstep(.93, .985, N.z), side = 1. - smoothstep(.12, .3, abs(N.z));
  vec3 F = vec3(.8), G = vec3(1., 0., 0.); float across = 0., sig = .05, ro = .10, cut = 0.; vec2 l = vL.xy; float rad = length(l);
  vec2 ring = rad > .02 ? rot * vec2(-l.y, l.x) / rad : vec2(1., 0.);
  if (m == 0) { F = vec3(.74, .75, .77);                                       // perlage: overlapping round spots
    const float s = .95; vec2 bestd = l; float bestk = -1.; vec2 id = floor(l / vec2(s, s * .8));
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = id + vec2(i, j); vec2 cc = (c + .5 + vec2(mod(c.y, 2.) * .5 - .25, 0.)) * vec2(s, s * .8); vec2 d = l - cc; float k = 10. + c.y * -10. + c.x; if (dot(d, d) < .42 * s * s && (bestk < -.5 || k > bestk || bestk == -1.)) { bestk = k; bestd = d; } }
    float r = length(bestd); G = vec3(-bestd.y, bestd.x, 0.) / max(r, .01); across = r; sig = .16; ro = .08; cut = smoothstep(.48, .62, r) * .16; }
  else if (m == 1) { F = vec3(.70, .71, .725); const vec2 d = vec2(.829, .559); float u = dot(l, vec2(-d.y, d.x)) / .92, t = fract(u) - .5; G = vec3(d, 0.); N = normalize(N + flatTop * vec3(-d.y, d.x, 0.) * t * .20); across = dot(l, d); G = vec3(-d.y, d.x, 0.); sig = .07; ro = .10; cut = smoothstep(.45, .5, abs(t)) * .16; }
  else if (m == 2) { F = vec3(1., .69, .30) * .95; G = vec3(ring, 0.); across = rad; sig = .17; }
  else if (m == 3) { F = vec3(.64, .66, .69); G = vec3(ring, 0.); across = rad; sig = .12; ro = .08; }
  else if (m == 4) { F = mix(vec3(.018, .055, .36), vec3(.16, .10, .50), pow(1. - max(dot(N, V), 0.), 2.)); G = vec3(ring, 0.); across = rad; sig = .05; ro = .07; }
  else if (m == 8) { F = vec3(.52, .56, .64); G = vec3(ring, 0.); sig = .10; ro = .09; }
  else if (m == 9) { F = vec3(.68, .69, .70); G = vec3(ring, 0.); across = rad; sig = .17; ro = .12; }
  else if (m == 10) { F = vec3(.50, .49, .475) * uCase.x + vec3(.93, .53, .36) * uCase.y + vec3(.20, .205, .215) * uCase.z; vec2 q = vL.yz - vec2(0., 0.); G = vec3(0., normalize(vec2(-(vW.z - 2.), vW.y) + 1e-4)); across = vL.x + length(vec2(vW.y, vW.z - 2.)) * step(.5, abs(N.x)); sig = .10; ro = .17; flatTop = 1.; side = 0.; }
  else if (m == 11) { F = vec3(.70, .705, .72); G = vec3(ring, 0.); across = rad; sig = .16; ro = .10; }
  else if (m == 12) { F = vec3(.66, .65, .63) * uCase.x + vec3(.95, .56, .39) * uCase.y; G = vec3(ring, 0.); across = rad + vL.z * 1.3; sig = .105; ro = .085; flatTop = smoothstep(.55, .75, N.z);
    if (uCase.z > .01) { vec2 q = l * vec2(.55, .5) + vL.z * .4; q += (vec2(blob(q * .9), blob(q * .9 + 7.)) - .5) * 2.6; float v = blob(q * vec2(.8, 2.6)), v2 = blob(q * vec2(3.4, 1.1) + 9.); float chip = smoothstep(.35, .65, v) * .6 + smoothstep(.45, .6, v2) * .4; F += uCase.z * mix(vec3(.018, .019, .022), vec3(.135, .14, .15), chip * (.6 + .4 * h2(floor(q * 5.)))); ro = mix(ro, .24, uCase.z); sig *= 1. - .6 * uCase.z; } }
  float brushed = max(flatTop, side * .5); if (m == 10) brushed = 1.; if (side > .5 && m != 10 && m != 12) { G = vec3(0., 0., 1.); across = atan(l.y, l.x) * rad; sig = .10; }
  G = normalize(G - N * dot(G, N) + 1e-5); vec3 A = cross(N, G); float ndv = max(dot(N, V), .02);
  if (brushed > .1) N = normalize(N + A * brushed * (fine(across, 13.) * .055 + fine(across, 47.) * .075));
  sig *= brushed; ro = mix(.045, ro, brushed);
  float ao = 1., sh = 1.; if (uOpen < .98) { ao = mix(hollow(vW + vec3(0., 0., .04)), 1., uOpen * .72); sh = mix(shade(vW + N * .05, .16), 1., uOpen * .85); } vec3 col, glow = vec3(0.);
  vec3 K = normalize(uKey); float ndl = max(dot(N, K), 0.);
  if (m == 17) { vec3 r = reflect(-V, N); float fr = (.010 + .34 * pow(1. - ndv, 4.)) * mix(.35, 1., smoothstep(.0, .35, abs(N.z))); vec3 g = film(studio(r, .02) * vec3(.72, .84, 1.35)) * fr * 1.5 + pow(max(dot(r, K), 0.), 500.) * vec3(.62, .70, .85) * uDay; vec3 c = water(g, .6); o = vec4(c * uShow, clamp(fr * 1.3, 0., 1.) * uShow); return; }
  else if (m >= 14 && m != 17) { // leather, thread, rubber, print, suede
    vec3 b = vec3(.33, .125, .042); float sp = .10, gl = 26.; if (m == 14) { vec2 q = vL.xy * 2.3; float a = blob(q) * .5 + blob(q * 2.3) * .35 + blob(q * 5.1) * .15, fx = 1. - smoothstep(.25, .9, fwidth(q.x)); vec2 g = vec2(dFdx(a), dFdy(a)); b *= mix(.78, 1.16, a * fx + .45 * (1. - fx)) * (.86 + .28 * blob(vL.xy * .13)); N = normalize(N + vec3(blob(q * 1.7 + 3.) - .5, blob(q * 1.7 + 11.) - .5, 0.) * .34 * fx); }
    else if (m == 15) { b = vec3(.80, .74, .62); sp = .03; } else if (m == 16) { b = vec3(.95, .30, .035); sp = .3; } else if (m == 18) { b = vec3(.80, .78, .72); sp = .03; } else { b = vec3(.42, .385, .345) * (.88 + .24 * blob(vL.xy * 7.)) * (.92 + .16 * blob(vL.xy * .5)); sp = 0.; }
    ndl = max(dot(N, K), 0.); vec3 hh = normalize(K + V); col = b * (ndl * sh * .92 + (.30 + .22 * N.z) * ao) * uMood + sp * pow(max(dot(N, hh), 0.), gl) * sh * uMood; col *= mix(.02, 1., uDay); glow += b * lumeLight(vW) * 1.2; }
  else if (m == 13) { float q = rad / 15.6; vec3 en = mix(vec3(.40, .135, .018), vec3(.012, .006, .005), smoothstep(.12, .98, q)); en *= .55 + .9 * (ndl * sh + .25 * ao);
    vec2 u = l * .62; float w = 0., ww = 0.; for (int i = 0; i < 3; i++) { float t = float(i) * 1.0472 + .3; vec2 d = vec2(cos(t), sin(t)); float x = dot(u, vec2(-d.y, d.x)) + (blob(u * .5 + float(i) * 5.) - .5) * .5, k = floor(x * 2.2), pz = step(.52, blob(vec2(dot(u, d) * .45 + k * 3.7, k * 1.31 + float(i) * 9.))); float v = h1(k + float(i) * 13.); w = mix(w, .25 + .75 * v, pz * step(abs(fract(x * 2.2) - .5), .43)); }
    vec3 me = vec3(.115, .125, .14) * (.6 + 1.5 * w); vec3 r = reflect(-V, N); me = me * (studio(r, .30) * 1.5 + ndl * sh * .75 + .12) * mix(.6, 1., ao); float fr = .035 + .9 * pow(1. - ndv, 5.);
    col = (en * mix(.02, 1., uDay) * ao + studio(r, .015) * fr) * uDial.x + me * uDial.y; col /= max(uDial.x + uDial.y, .01); glow += lumeLight(vW) * vec3(.10); }
  else if (m == 5) { // ruby: light gathers on the far side of the dome
    vec3 r = reflect(-V, N); float fr = .06 + .94 * pow(1. - ndv, 5.); float far = pow(clamp(dot(normalize(vec3(-K.xy, K.z * .4)), normalize(N * vec3(1., 1., .5))), 0., 1.), 2.);
    vec3 b = vec3(.26, .002, .014) * (.30 + .7 * ndl * sh) + vec3(.62, .006, .026) * (far * 1.2 * mix(.4, 1., sh) + .16); col = b * mix(.02, 1., uDay) * mix(.5, 1., ao) + studio(r, .02) * fr * 1.3; }
  else if (m == 6) { float nd = ndl * .75 * sh + .42 * ao; col = vec3(.83, .87, .76) * nd * mix(.004, 1., uDay) * exp(-uDeep * 7.); glow += GLOW * uLume * (1.05 + .25 * fine(l.x * 1.3 + l.y, 9.)) * (.72 + .28 * N.z); }
  else if (m == 7) { col = vec3(.022, .026, .034) * (.5 + ndl * sh) * mix(.03, 1., uDay); }
  else { // metal
    vec3 e = vec3(0.); float w0 = 0.; for (int i = -2; i <= 2; i++) { float x = float(i) * .72, w = exp(-x * x * .6); vec3 n2 = normalize(N + A * sig * x); e += studio(reflect(-V, n2), ro + sig * .5) * w; w0 += w; } e /= w0;
    vec3 Hh = normalize(V + K); float hn = max(dot(Hh, N), .02), ha = dot(Hh, A) / hn, hg = dot(Hh, G) / hn; float aA = ro * .8 + sig * 1.1, aG = ro * .8;
    float d = exp(-(ha * ha / (aA * aA) + hg * hg / (aG * aG))) / (12.57 * aA * aG + .012); float occ = mix(ao, 1., .12);
    vec3 fr = F + (1. - F) * pow(1. - ndv, 5.); col = fr * e * occ * mix(.62, 1., sh); col += fr * min(d, 9.) * ndl * sh * .52 * mix(.03, 1., uDay); col *= 1. - cut * brushed; col += F * (.02 + .055 * ndl * sh) * ao * mix(.01, 1., uDay); glow += F * lumeLight(vW) * (.35 + .65 * N.z) * 1.1; }
  if (m >= 5 && m <= 7) glow += lumeLight(vW) * vec3(.05);
  if (uDeep > .001 && m != 6 && m != 16) col *= 1. + caustic(vW.xy) * .9 * smoothstep(0., .06, uDeep) * (1. - smoothstep(.12, .6, uDeep)) * max(N.z, 0.);
  vec3 c = pow(m == 16 && uDeep > .001 ? film(b16() * 1.3) : water(film(col), .45), vec3(2.2)) + pow(film(glow), vec3(2.2)); o = vec4(pow(min(c, 1.), vec3(1. / 2.2)), uAlpha); }`;
export const depthF = H + `flat in int vMat; in vec3 vW; out vec4 o; void main() { o = vec4(vW.z, vMat == 6 ? 1. : 0., 0., 1.); }`;
// springs: a strip described by (turn position, across, side)
export const coilV = H + `layout(location=0) in vec4 a; uniform mat4 uVP, uM; uniform vec3 uLift; out vec3 vW, vN, vL, vP; out vec2 vT; flat out int vMat;
void main() { vec4 w = uM * vec4(a.xyz, 1.); vec2 u = length(a.xy) > 0. ? normalize(a.xy) : vec2(1., 0.); vec3 n = a.w == 0. ? vec3(0., 0., 1.) : vec3(u * a.w, 0.); vW = w.xyz; vL = a.xyz; vN = mat3(uM) * n; vT = mat2(uM) * vec2(1., 0.); vMat = 8; vP = vW + uLift; gl_Position = uVP * vec4(vP, 1.); }`;
export const hairV = H + `layout(location=0) in vec3 a; uniform mat4 uVP, uM; uniform float uTwist; uniform vec3 uLift; out vec3 vW, vN, vL, vP; out vec2 vT; flat out int vMat;
void main() { const float T = 6.2832 * 9.; float u = a.x, th = T * u + uTwist * (1. - u) , r = mix(.32, 2.35, u) - uTwist * .034 * sin(3.1416 * min(u * 1.08, 1.)) * (.3 + u); r += a.y * .028; if (u > .995) r += .25; vec2 d = vec2(cos(th), sin(th)); vec4 w = uM * vec4(d * r, 3.42 + a.z * .13, 1.);
  vec3 n = abs(a.z) > .5 && a.y * a.y < .5 ? vec3(d * sign(a.y + .001), 0.) : vec3(0., 0., 1.); vW = w.xyz; vL = vec3(d * r, 0.); vN = mat3(uM) * n; vT = mat2(uM) * vec2(1., 0.); vMat = 8; vP = vW + uLift; gl_Position = uVP * vec4(vP, 1.); }`;
// the drawing the movement floats over
export const paperV = H + `const vec2 q[4] = vec2[4](vec2(-1., -1.), vec2(1., -1.), vec2(-1., 1.), vec2(1., 1.)); uniform mat4 uVP; uniform float uFloor; out vec3 vW; void main() { vW = vec3(q[gl_VertexID] * 420., uFloor); gl_Position = uVP * vec4(vW, 1.); }`;
export const paperF = H + LIGHT + `
in vec3 vW; out vec4 o; uniform vec2 uAx[7]; uniform vec3 uTint; uniform float uFloor, uOpen, uCased;
float ln(float d, float w) { float f = fwidth(d); return clamp((w * .5 + f * .5 - abs(d)) / max(f, 1e-5), 0., 1.) * min(1., w / f + .25); }
float dash(float t) { float x = mod(t, 5.2); return smoothstep(0., .1, x) * (1. - smoothstep(3.4, 3.5, x)) + smoothstep(4.0, 4.1, x) * (1. - smoothstep(4.6, 4.7, x)); }
void main() { vec2 p = vW.xy; float px = fwidth(p.x), a = 0.; vec2 g = abs(fract(p / 5. + .5) - .5) * 5., f = abs(fract(p + .5) - .5);
  a = max(a, .11 * max(ln(g.x, .03), ln(g.y, .03))); a = max(a, .05 * max(ln(f.x, .02), ln(f.y, .02)) * smoothstep(.12, .06, px));
  a = max(a, .5 * max(ln(p.x, .045) * dash(p.y), ln(p.y - uAx[0].y, .045) * dash(p.x))); for (int i = 1; i < 3; i++) a = max(a, .36 * ln(p.y - uAx[i].y, .045) * dash(p.x + float(i)));
  for (int i = 3; i < 6; i++) { vec2 d = normalize(uAx[i] - uAx[0]); float s = dot(p, d); a = max(a, .3 * ln(dot(p, vec2(-d.y, d.x)), .045) * dash(s)); }
  float r = length(p), th = atan(p.x, p.y) / 6.28319 * 60.; a = max(a, .42 * ln(r - 21.2, .045)); a = max(a, .22 * ln(r - 27.5, .045)); a = max(a, .16 * ln(r - 41., .045));
  float q = abs(fract(th + .5) - .5) * 6.28319 / 60. * r, q5 = abs(fract(th / 5. + .5) - .5) * 6.28319 / 12. * r; a = max(a, .42 * ln(q, .045) * step(21.2, r) * step(r, 21.9)); a = max(a, .5 * ln(q5, .05) * step(21.2, r) * step(r, 23.));
  vec3 d = vec3(uKey.xy / uKey.z, 1.); float s = 0.; vec2 c = p + d.xy * 6.; for (int i = 0; i < 6; i++) { float h = (3.5 + float(i) * 1.6) * (1. + uOpen * 1.2); vec2 e = p + d.xy * h; vec4 m = field(e, 1.1 + h * .22 + uOpen * 3.); s += clamp((m.r - uClear) / 8.6, 0., 1.) / 6.; }
  float near = clamp((field(p, 5.).r - uClear) / 9., 0., 1.); if (abs(p.x) > 60. || abs(p.y) > 60.) { s = 0.; near = 0.; }
  s *= 1. - .45 * uOpen; near *= 1. - .6 * uOpen;
  float light = .985 - .010 * length((p - vec2(uKey.x, uKey.y) * 14.) / 30.); vec3 day = vec3(.966, .970, .976) * uTint * light; day *= mix(vec3(1.), vec3(.60, .635, .70), clamp(s * 1.05, 0., 1.)); day *= 1. - .22 * near; day = mix(day, vec3(.067, .094, .153), a * .62);
  vec3 nite = vec3(.022, .029, .043) * (1.1 - .5 * near); nite = mix(nite, vec3(.33, .43, .52), a * .30); vec3 gl = lumeLight(vW); nite = pow(pow(nite, vec3(2.2)) + gl * .055, vec3(1. / 2.2));
  float dith = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; day *= 1. + (min(caustic(p), 1.5) - .3) * .24 * smoothstep(0., .06, uDeep) * (1. - smoothstep(.12, .6, uDeep)); o = vec4(water(mix(nite, day, uDay), 1.5) + dith, 1.); }`;
// the glass itself
export const lensV = H + `const vec2 q[4] = vec2[4](vec2(-1., -1.), vec2(1., -1.), vec2(-1., 1.), vec2(1., 1.)); uniform vec4 uBox; out vec2 v; void main() { v = q[gl_VertexID] * 1.5; gl_Position = vec4(uBox.xy + v * uBox.zw, 0., 1.); }`;
export const lensF = H + `in vec2 v; out vec4 o; uniform sampler2D uT; uniform vec2 uKeyD; uniform float uDay, uPx, uOn;
void main() { float r = length(v), aa = uPx * 1.2; vec2 d = v / max(r, 1e-4); const float R0 = .885;
  float sh = (1. - smoothstep(.80, 1.42, length(v + vec2(uKeyD.x, uKeyD.y) * .16))) * .34 * mix(.3, 1., uDay); vec4 c = vec4(0., 0., 0., sh);
  if (r < R0 + aa) { float b = r * r / (R0 * R0), k = 1. + .13 * b * b, e = .020 * b * b * b; vec3 g; g.r = texture(uT, .5 + v * (k - e) * .5 / 1.12).r; g.g = texture(uT, .5 + v * k * .5 / 1.12).g; g.b = texture(uT, .5 + v * (k + e) * .5 / 1.12).b;
    float rim = smoothstep(.80, 1., r / R0); g *= 1. - .34 * rim * rim; float sp = max(dot(d, normalize(uKeyD + 1e-4)), 0.); g += rim * rim * pow(sp, 6.) * .38 * mix(.12, 1., uDay); g += .07 * mix(.1, 1., uDay) * smoothstep(.02, .0, abs(length(v - uKeyD * .16) - .72) - .05) * pow(sp, 5.); c = vec4(g, 1.); }
  float ring = smoothstep(R0 - aa, R0 + aa, r) * (1. - smoothstep(1. - aa, 1. + aa, r)); float t = (r - R0) / (1. - R0); float n = (t - .5) * 2.; float l = dot(d, normalize(uKeyD + 1e-4)) * n;
  float base = .055 + .16 * smoothstep(-.3, 1., l) + .75 * pow(max(l, 0.), 10.) + .10 * pow(max(-l, 0.), 5.); float kn = smoothstep(.44, .5, t) * (1. - smoothstep(.93, .97, t)); base *= 1. - .55 * kn * smoothstep(.15, .75, abs(fract(atan(v.y, v.x) * 19.1) - .5) * 2.);
  float br = smoothstep(.0, .03, t) * (1. - smoothstep(.17, .21, t)); vec3 m = mix(vec3(.95, .98, 1.06) * base, vec3(1.05, .80, .46) * (.45 + .6 * smoothstep(-.6, .8, dot(d, normalize(uKeyD + 1e-4)))), br) * mix(.22, 1.15, uDay); c = mix(c, vec4(m, 1.), ring); o = vec4(c.rgb * c.a, c.a) * uOn; if (r > 1.) o = vec4(0., 0., 0., sh * uOn); }`;

// air rising past the glass
export const bubbleV = H + `const vec2 q[4] = vec2[4](vec2(-1., -1.), vec2(1., -1.), vec2(-1., 1.), vec2(1., 1.)); void main() { gl_Position = vec4(q[gl_VertexID], 0., 1.); }`;
export const bubbleF = H + `out vec4 o; uniform float uTime, uPx, uDeep, uMany; float h(float x) { return fract(sin(x * 127.1) * 43758.5); }
void main() { vec2 p = gl_FragCoord.xy / uPx; vec4 c = vec4(0.); for (int k = 0; k < 2; k++) { float cell = k == 0 ? 46. : 88., i = floor(p.x / cell), id = i + float(k) * 71.; float v = (38. + 46. * h(id + 3.)) * (k == 0 ? .8 : 1.25), gap = 260. + 340. * h(id + 9.), y = p.y - uTime * v + h(id) * 900., n = floor(y / gap), id2 = id * 7. + n; if (h(id2) > uMany) continue;
    float r = (k == 0 ? 1.4 : 2.6) + (k == 0 ? 2.6 : 6.) * h(id2 + 5.) * h(id2 + 2.); vec2 b = vec2((i + .5) * cell + (h(id2 + 1.) - .5) * (cell - 2. * r - 10.) + sin(uTime * 2.2 + id2) * 3., (n + .5) * gap); vec2 d = vec2(p.x - b.x, y - b.y); float l = length(d) / r; if (l < 1.15) { float a = 1. - smoothstep(1. - .8 / r, 1. + .4 / r, l), rim = a * smoothstep(.45, 1., l), sp = 1. - smoothstep(.10, .26, length(d / r - vec2(-.35, .4))); c += vec4(vec3(.75, .92, 1.) * (rim * .55 + sp * a * .8), rim * .22 + sp * a * .5) * (1. - uDeep * .45); } } o = c * smoothstep(0., .03, uDeep); }`;
