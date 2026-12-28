"""Shapes every part of the movement. Run: python3 blender/parts.py  (needs bpy, shapely, fonttools, numpy)
Units are millimetres, x right, y towards 12 o'clock, z towards the viewer. Writes src/parts.bin and src/parts.json."""
import bpy, json, math, sys
import numpy as np
from math import pi, cos, sin, hypot
from shapely.geometry import Polygon, Point, LineString, MultiPolygon, box
from shapely.ops import unary_union
from shapely import affinity as A
sys.path.insert(0, 'blender')
from layout import *

M = {k: i for i, k in enumerate('perlage geneva gold steel blue ruby lume ink spring satin titan rhodium'.split())}
P = {}  # part name -> list of (pos, normal, material, finish centre, triangles)

# ---- meshes ---------------------------------------------------------------
def add(name, v, f, mat, centre=(0, 0), sharp=34):
    v = np.asarray(v, float); f = np.asarray(f, int)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-9; f, fn, ar = f[ok], fn[ok], ar[ok]
    un = fn / ar[:, None]; key = {}; at = {}
    q = np.round(v, 4)
    for i, t in enumerate(f):
        for k in t: at.setdefault(tuple(q[k]), []).append(i)
    c = cos(math.radians(sharp)); pos, nor, tri = [], [], []
    for i, t in enumerate(f):
        o = []
        for k in t:
            nb = np.unique(at[tuple(q[k])]); s = nb[un[nb] @ un[i] > c]; n = fn[s].sum(0); n /= np.linalg.norm(n) + 1e-12
            h = (*q[k], *np.round(n, 2))
            if h not in key: key[h] = len(pos); pos.append(v[k]); nor.append(n)
            o.append(key[h])
        tri.append(o)
    P.setdefault(name, []).append((np.array(pos), np.array(nor), M[mat], centre, np.array(tri)))

def plate(name, shape, z0, z1, mat, bevel=.06, centre=(0, 0)):
    """A flat part with real thickness and a cut, polished edge."""
    if shape.is_empty: return
    for g in (shape.geoms if hasattr(shape, 'geoms') else [shape]):
        g = g.simplify(.004); cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
        for ring in [g.exterior, *g.interiors]:
            p = list(ring.coords)[:-1]; s = cu.splines.new('POLY'); s.points.add(len(p) - 1); s.use_cyclic_u = True
            for a, b in zip(s.points, p): a.co = (b[0], b[1], 0, 1)
        h = (z1 - z0) / 2; b = min(bevel, h * .9); cu.extrude = h - b; cu.bevel_depth = b; cu.bevel_resolution = 0; cu.offset = -b
        o = bpy.data.objects.new('o', cu); bpy.context.collection.objects.link(o); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
        v = np.array([x.co for x in me.vertices]); f = np.array([t.vertices for t in me.loop_triangles]); v[:, 2] += (z0 + z1) / 2
        # caps must face outwards
        n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); vol = (v[f[:, 0]] * n).sum()
        if vol < 0: f = f[:, ::-1]
        add(name, v, f, mat, centre); bpy.data.objects.remove(o)

def lathe(name, prof, mat, at=(0, 0), n=40, sharp=30, axis='z', z=0):
    """prof: (radius, height) from the bottom up, outside facing outwards."""
    v, f = [], []; k = len(prof)
    for i in range(n):
        a = 2 * pi * i / n
        for r, h in prof: v.append((r * cos(a), r * sin(a), h))
    for i in range(n):
        for j in range(k - 1):
            a, b, c, d = i * k + j, (i + 1) % n * k + j, (i + 1) % n * k + j + 1, i * k + j + 1; f += [(a, b, c), (a, c, d)]
    v = np.array(v)
    if axis == 'x': v = np.stack([v[:, 2], v[:, 0], v[:, 1]], 1)
    v += (*at, z); add(name, v, f, mat, at, sharp)

# ---- 2D shapes ------------------------------------------------------------
def disc(r, x=0, y=0, n=0): return Point(x, y).buffer(r, quad_segs=n or max(8, int(10 + r * 3)))
def ring(a, b, x=0, y=0, n=0): return disc(b, x, y, n).difference(disc(a, x, y, n))
def pol(r, a): return (r * cos(a), r * sin(a))
def soft(g, r): return g.buffer(r, quad_segs=5).buffer(-2 * r, quad_segs=5).buffer(r, quad_segs=5)   # rounds inner and outer corners
def fillet(g, r): return g.buffer(r, quad_segs=6).buffer(-r, quad_segs=6)                          # rounds inner corners only
def bar(pts, w): return LineString(pts).buffer(w / 2, quad_segs=8)
def taper(p, q, a, b):
    d = math.atan2(q[1] - p[1], q[0] - p[0]) + pi / 2; u = (cos(d), sin(d))
    return Polygon([(p[0] + u[0] * a / 2, p[1] + u[1] * a / 2), (q[0] + u[0] * b / 2, q[1] + u[1] * b / 2), (q[0] - u[0] * b / 2, q[1] - u[1] * b / 2), (p[0] - u[0] * a / 2, p[1] - u[1] * a / 2)])

def gear(z, m, leaf=False):
    r = z * m / 2; p = 2 * pi / z; pts = []
    prof = [(-1.35, -.30), (-1.2, -.235), (0, -.225), (.45, -.175), (.8, -.09), (.98, 0), (.8, .09), (.45, .175), (0, .225), (-1.2, .235), (-1.35, .30)] if not leaf else \
           [(-1.35, -.32), (-1.1, -.17), (0, -.185), (.45, -.13), (.72, 0), (.45, .13), (0, .185), (-1.1, .17), (-1.35, .32)]
    for i in range(z):
        for d, a in prof: pts.append(pol(r + d * m, p * (i + a)))   # tooth 0 points along +x
    return Polygon(pts).buffer(0)

def wheel(name, z, m, z0, z1, rim, hub, n, w, mat='gold', rot=0, bevel=.045, curved=0):
    r = z * m / 2 - 1.35 * m - rim; cut = ring(hub, r)
    for i in range(n):
        a = rot + 2 * pi * i / n; pts = [pol(hub * .3 + (r + .5 - hub * .3) * t, a + curved * t * t) for t in np.linspace(0, 1, 12)]
        cut = cut.difference(bar(pts, w))
    cut = unary_union([g.buffer(-.16, quad_segs=6).buffer(.16, quad_segs=6) for g in getattr(cut, 'geoms', [cut])])
    plate(name, gear(z, m).difference(cut), z0, z1, mat, bevel)

def pinion(name, z, m, z0, z1, mat='steel'): plate(name, gear(z, m, True), z0, z1, mat, .03)
def screw(name, x, y, z, r=.62, turn=0, mat='blue'):
    slot = A.rotate(box(-r * 2, -r * .15, r * 2, r * .15), turn, origin=(0, 0)); s = A.translate(disc(r, n=9).difference(slot), x, y)
    plate(name, s, z - .1, z + .2, mat, .07, (x, y)); plate(name, disc(r * .94, x, y), z - .15, z + .03, mat, .01, (x, y))
def jewel(name, x, y, z, r=.62, chaton=True):
    """A pressed ruby bearing: gold collar, domed ruby with an oil cup, steel pivot."""
    if chaton: lathe(name, [(r * 1.0, z), (r * 1.05, z + .1), (r * 1.38, z + .13), (r * 1.48, z + .06), (r * 1.48, z - .12)][::-1], 'gold', (x, y), 32)
    lathe(name, [(0, z + .0)] + [(r * k, z + h) for k, h in ((.2, .005), (.36, .05), (.5, .12), (.7, .135), (.88, .11), (1.0, .06), (1.02, -.1))], 'ruby', (x, y), 32, 60)
    P[name][-1] = flip(P[name][-1])
    lathe(name, [(.17 * r, z - .1), (.17 * r, z + .1), (.1 * r, z + .14), (0, z + .15)], 'steel', (x, y), 14, 50)
def flip(p): return (p[0], -p[1], p[2], p[3], p[4][:, ::-1])
def post(name, x, y, z0, z1, r=.45, mat='steel'): lathe(name, [(r, z0), (r, z1 - .05), (r - .05, z1), (0, z1)], mat, (x, y), 20)

font = None
def text(name, s, x, y, z, size, rot=0, mat='ink', h=.035, track=1.0):
    global font
    if font is None:
        from fontTools.ttLib import TTFont; from fontTools.varLib.instancer import instantiateVariableFont as inst
        t = TTFont('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'); t = inst(t, {'wght': 520, 'wdth': 112}); t.flavor = None; t.save('/tmp/archivo.ttf'); font = bpy.data.fonts.load('/tmp/archivo.ttf')
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = font; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = h / 2; c.space_character = track; c.resolution_u = 3
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    v = np.array([q.co for q in me.vertices]); f = np.array([t.vertices for t in me.loop_triangles]); keep = v[f][:, :, 2].min(1) > 0; f = f[keep]
    r = math.radians(rot); v = np.stack([v[:, 0] * cos(r) - v[:, 1] * sin(r) + x, v[:, 0] * sin(r) + v[:, 1] * cos(r) + y, v[:, 2] + z], 1); add(name, v, f, mat); bpy.data.objects.remove(o)

bpy.ops.wm.read_factory_settings(use_empty=True)
B, C, T3, K, W1, W2, R = BARREL, CENTRE, THIRD, CAGE, INTER, CROWNW, RESERVE

# ---- the frame ------------------------------------------------------------
# mainplate: a ring with struts to every bearing
s = ring(14.7, 17.5)
for a, b, w in [((-16, 7), B, 2.6), ((16, 9), B, 2.6), ((-16, -4.6), C, 2.3), (C, T3, 2.2), (T3, (16, -6.6), 2.4), (C, B, 2.0), (W2, (17, 0), 5), (R, (-16, -2), 3)]: s = s.union(bar([a, b], w))
for c, r in ((B, 2.6), (C, 1.9), (T3, 1.6), (R, 1.7), (W2, 1.9)): s = s.union(disc(r, *c))
s = s.union(ring(6.5, 8.1, *K).intersection(disc(17, 0, 0))); s = fillet(s, .7).difference(disc(6.5, *K))
plate('frame', s, -2.3, -1.2, 'perlage', .14)
for x, y in ((-15.9, 7.1), (15.6, 8.8), (-15.9, -4.6), (15.8, -6.4), (-10.6, -12.6), (10.6, -12.6)): screw('frame', x, y, -1.2, .7, (x * 37 + y * 11) % 180)
for c in (B, C, T3): jewel('frame', c[0], c[1], -1.2, .5)

# lower tourbillon bridge with the fixed wheel the cage walks around
s = ring(1.0, 2.0)
for a in (180, 235, 305): s = s.union(taper((0, 0), pol(7.2, math.radians(a)), 1.5, 1.1))
s = fillet(s, .5).difference(disc(1.0)); s = A.translate(s, *K).intersection(disc(17))
plate('frame', s, .62, .9, 'rhodium', .07, K)
for a in (180, 235, 305): x, y = pol(7.2, math.radians(a)); post('frame', K[0] + x, K[1] + y, -1.2, .75, .8, 'rhodium'); screw('frame', K[0] + x, K[1] + y, .8, .55, a * 1.7)
plate('frame', A.translate(gear(FIXED, MF).difference(disc(FIXED * MF / 2 - .75)), *K), .92, 1.12, 'gold', .03, K)
s = ring(1.4, 2.9)
plate('frame', A.translate(unary_union([bar([pol(1.2, a), pol(2.8, a)], .5) for a in (.5, .5 + 2 * pi / 3, .5 + 4 * pi / 3)]), *K), .9, 1.1, 'gold', .04, K)

# upper bridge: Geneva stripes, polished edges
TOP = 2.9; s = None
def go(pts, w): 
    global s; g = bar(pts, w); s = g if s is None else s.union(g)
go([(-14.9, 7.0), (-8.6, 7.2), B], 1.9); go([B, (4.0, 12.0), (8.0, 13.4)], 1.7); go([B, W1], 1.7); go([W1, W2], 1.9); go([W2, (14.6, 3.6)], 1.9)
go([B, (-.5, 4), C], 1.7); go([C, (2.6, -2.4), T3], 1.6); go([T3, (10, -4.9), (14.9, -6.2)], 1.8); go([C, (-5, -.9), R], 1.6); go([R, (-14.9, -3.6)], 1.8)
for c, r in ((B, 2.1), (C, 1.5), (T3, 1.35), (W1, 1.6), (W2, 1.5), (R, 1.35), ((-14.9, 7.0), 1.3), ((8.0, 13.4), 1.3), ((14.7, 3.7), 1.2), ((14.9, -6.2), 1.25), ((-14.9, -3.7), 1.25)): s = s.union(disc(r, *c))
s = fillet(s, .8); s = s.difference(disc(1.15, *B))
plate('bridge', s, 2.2, TOP, 'geneva', .13)
for x, y in ((-14.9, 7.0), (8.0, 13.4), (14.7, 3.7), (14.9, -6.2), (-14.9, -3.7)): screw('bridge', x, y, TOP, .72, (x * 53 + y * 17) % 180); post('bridge', x, y, -1.2, 2.3, 1.0, 'rhodium')
jewel('bridge', *T3, TOP, .62); jewel('bridge', *R, TOP, .5)

# seconds ring round the cage
s = ring(5.72, 6.55); plate('bridge', A.translate(s, *K), 2.95, 3.2, 'satin', .05, K)
for a in (150, 30, 208, 332): x, y = pol(6.35, math.radians(a)); post('bridge', K[0] + x, K[1] + y, -1.2 if a > 180 else 2.6, 3.0, .3, 'rhodium')
for i in range(60):
    a = i * pi / 30; r0 = 5.86 if i % 5 == 0 else 6.1; plate('print', A.translate(taper(pol(r0, a), pol(6.4, a), *(2 * [.09 if i % 5 == 0 else .045])), *K), 3.2, 3.215, 'ink', .001)

# chapter ring
plate('ring', ring(15.7, 18.2, n=60), 2.7, 3.35, 'satin', .16)
for a in range(0, 360, 60): x, y = pol(17.4, math.radians(a + 30)); post('ring', x, y, -1.2 - .3, 2.75, .5, 'rhodium')
for i in range(240):
    a = pi / 2 - i * pi / 120
    if i % 4 and i % 20: r0, w = 17.75, .035
    elif i % 20: r0, w = 17.4, .07
    else: continue
    plate('print', taper(pol(r0, a), pol(17.95, a), w, w), 3.35, 3.365, 'ink', .001)
for i in range(12):
    a = pi / 2 - i * pi / 6; two = [(-.5,), (.5,)] if i == 0 else [(0,)]
    for (o,) in two:
        L, wd = (1.6, .62) if i % 3 else (1.6, .74)
        base = A.rotate(box(15.9, o - wd / 2 - .15, 15.9 + L + .3, o + wd / 2 + .15), a, origin=(0, 0), use_radians=True); lum = A.rotate(box(16.05, o - wd / 2, 16.05 + L, o + wd / 2), a, origin=(0, 0), use_radians=True)
        plate('ring', base.difference(lum), 3.35, 3.8, 'steel', .045); plate('lume', lum, 3.35, 3.72, 'lume', .04)

# power reserve scale
a0, a1 = map(math.radians, (RES_A0, RES_A1)); arc = Polygon([pol(3.5, a) for a in np.linspace(a0 + .1, a1 - .1, 60)] + [pol(4.7, a) for a in np.linspace(a1 - .07, a0 + .07, 60)])
plate('bridge', A.translate(arc, *R), 2.95, 3.2, 'satin', .05, R)
for i in range(25):
    a = a0 + (a1 - a0) * i / 24; big = i % 8 == 0; plate('print', A.translate(taper(pol(3.62, a), pol(4.12 if big else 3.85, a), *(2 * [.1 if big else .05])), *R), 3.2, 3.215, 'ink', .001)
    if big: x, y = pol(4.42, a); text('print', str(i * 3), R[0] + x, R[1] + y, 3.2, .62, 0)
for a in (RES_A0 + 14, RES_A1 - 14): x, y = pol(3.9, math.radians(a)); post('bridge', R[0] + x, R[1] + y, -1.2, 3.0, .3, 'rhodium')

# ---- power ---------------------------------------------------------------
g = gear(NB, MB).difference(disc(6.7, n=30)); plate('barrel', g, -.2, .4, 'gold', .05)
lathe('barrel', [(6.95, .38), (6.95, 1.88), (6.88, 1.95), (6.7, 1.95), (6.63, 1.88), (6.63, 0)], 'gold', n=120)
fl = disc(6.72, n=30).difference(disc(1.0)); plate('barrel', fl, -.18, .02, 'gold', .02)
post('arbor', 0, 0, -.6, 3.75, 1.02); wheel('arbor', NR, MR, 3.02, 3.32, .5, 1.35, 5, .5, 'steel', bevel=.06); screw('arbor', 0, 0, 3.7, .95, 20)
def wind(name, z, m, n, hub, rot): wheel(name, z, m, 3.02, 3.32, .55, hub, n, .55, 'steel', rot, .06, .5); post(name, 0, 0, 2.6, 3.3, .7); screw(name, 0, 0, 3.32, .72, 60)
wind('inter', NI, MR, 5, 1.1, .2); wind('crownwheel', NW, MR, 4, 1.05, 0)
# click that lets the ratchet turn one way
c = Polygon([(-.05, .5), (.5, .32), (1.9, .1), (2.35, -.28), (2.42, -.12), (2.1, .42), (.6, .72), (0, .6)]).union(disc(.55)); plate('click', soft(c, .04), 3.02, 3.3, 'steel', .05); screw('click', 0, 0, 3.3, .42, 100)
# crown, stem and winding pinion, turning about x
def xplate(name, shape, x0, x1, mat, bevel):
    plate('_', shape, x0, x1, mat, bevel); 
    for p in P.pop('_'): P.setdefault(name, []).append((p[0][:, [2, 0, 1]], p[1][:, [2, 0, 1]], p[2], p[3], p[4]))
n = 44; fl = Polygon([pol(4.2 + .17 * (1 if (i % 4) in (1, 2) else -1), 2 * pi * i / (n * 4)) for i in range(n * 4)])
xplate('crown', fl, 19.6, 23.6, 'titan', .22)
lathe('crown', [(2.6, 18.5), (2.6, 19.3), (3.7, 19.35), (3.9, 19.62)], 'titan', n=60, axis='x')
lathe('crown', [(3.92, 23.55), (3.75, 23.8), (3.0, 24.05), (1.6, 24.2), (0, 24.25)], 'titan', n=60, axis='x', sharp=40)
lathe('crown', [(.6, 11.2), (.6, 18.6)], 'steel', n=24, axis='x'); xplate('crown', gear(14, .16, True), 12.6, 14.2, 'steel', .08); lathe('crown', [(.9, 14.2), (.9, 14.7), (.6, 14.8)], 'steel', n=24, axis='x')
lathe('ring', [(2.1, 17.4), (2.1, 18.35), (1.9, 18.45), (.7, 18.45)], 'titan', n=48, axis='x', z=STEM_Z)

# ---- going train ----------------------------------------------------------
wheel('centre', NC, MC, -.72, -.42, .75, 1.0, 5, .6); pinion('centre', PC, MB, -.45, .55); post('centre', 0, 0, -1.4, 5.7, .38)
wheel('third', NT, MT, .18, .46, .7, .95, 5, .55); pinion('third', PT, MC, -.95, .2); post('third', 0, 0, -1.4, 3.0, .22)

# ---- tourbillon: cage, escapement, balance ---------------------------------
pinion('cage', PK, MT, -.1, .62); post('cage', 0, 0, -.8, 1.3, .55); 
pil = [math.radians(a) for a in (60, 180, 300)]
s = ring(5.0, 5.42, n=30).union(disc(1.0))
for a in pil: s = s.union(taper((0, 0), pol(5.2, a), .75, .6))
s = s.union(taper((0, 0), (5.2, 0), .7, .7)).union(disc(.75, ESC, 0)).union(disc(.6, PAL, 0)); s = fillet(s, .3); plate('cage', s, 1.3, 1.55, 'steel', .06)
for a in pil: x, y = pol(5.12, a); lathe('cage', [(.24, 1.5), (.24, 1.8), (.17, 1.95), (.17, 3.7), (.24, 3.85), (.24, 4.02)], 'steel', (x, y), 16)
s = disc(.95)
for a in pil: s = s.union(taper((0, 0), pol(5.12, a), .72, .36)).union(disc(.46, *pol(5.12, a)))
s = fillet(s, .45); plate('cage', s, 4.0, 4.28, 'steel', .1)
for a in pil: screw('cage', *pol(5.12, a), 4.28, .3, math.degrees(a) + 40)
jewel('cage', 0, 0, 4.28, .46); jewel('cage', PAL, 0, 1.55, .26)
# blued seconds pointer, on the arm at 180 degrees
plate('cage', Polygon([(-5.2, .2), (-5.2, -.2), (-6.05, 0)]).union(bar([(-4.6, 0), (-5.3, 0)], .4)), 4.02, 4.2, 'blue', .05)
# escape wheel: 20 club teeth, tooth tip 0 along +x, turning clockwise
pts = []; p = 2 * pi / ESC_T
for i in range(ESC_T):
    for r, a in ((1.16, .10), (1.40, .055), (1.5, 0.), (1.545, -.16), (1.40, -.21), (1.22, -.33), (1.155, -.5), (1.15, -.75)): pts.append(pol(r, p * (i + a)))
g = Polygon(pts[::-1]).buffer(0); cut = ring(.42, .98)
for i in range(4): cut = cut.difference(bar([(0, 0), pol(1.3, i * pi / 2 + .3)], .2))
plate('escape', g.difference(cut), 1.86, 2.02, 'steel', .025); post('escape', 0, 0, .9, 2.2, .16); 
pinion('escpinion', PE, MF, .86, 1.3)
# pallet fork: pivot at the origin, balance towards -x, escape wheel towards +x
arm = []
for sgn in (1, -1):
    tip = (ESC - PAL - ESC_R * cos(LOCK), sgn * ESC_R * sin(LOCK)); d = (sgn * .16); arm.append(tip)
s = disc(.3).union(taper((0, 0), (-.95, 0), .3, .2))
for t in arm: s = s.union(bar([(0, 0), (t[0] * .25, t[1] * .78), (t[0] * .62, t[1] * 1.18)], .24))
s = s.union(taper((-.9, 0), (-1.2, 0), .2, .66)).difference(box(-1.4, -.1, -1.02, .1)); plate('fork', fillet(s, .1), 1.84, 2.04, 'steel', .035)
for t, sgn in zip(arm, (1, -1)):
    a = math.atan2(-t[1], (ESC - PAL) - t[0]) ; st = A.rotate(box(-.62, -.11, .03, .11), a + sgn * .22, origin=(0, 0), use_radians=True); plate('fork', A.translate(st, *t), 1.80, 2.08, 'ruby', .02)
post('fork', 0, 0, 1.5, 2.2, .1)
# balance: free-sprung, gold inertia screws in a steel rim
s = ring(3.3, 3.72, n=26); plate('balrim', s, 2.72, 3.18, 'gold', .07)
for i in range(12):
    a = i * pi / 6 + pi / 12
    v = []; 
    lathe('_', [(.2, 0), (.2, .3), (.15, .36), (0, .36)], 'gold', n=12, axis='x')
    for q in P.pop('_'):
        r = np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]]); pos = q[0] @ r.T + (3.68 * cos(a), 3.68 * sin(a), 2.95); P.setdefault('balrim', []).append((pos, q[1] @ r.T, q[2], (0, 0), q[4]))
s = disc(.62)
for i in range(3): s = s.union(taper((0, 0), pol(3.42, pi / 2 + i * 2 * pi / 3), .52, .34))
plate('balarm', fillet(s, .35), 2.82, 3.06, 'gold', .06); post('balarm', 0, 0, 1.6, 4.2, .15)
plate('balarm', disc(.62), 2.12, 2.26, 'steel', .03); plate('balarm', disc(.1, .5, 0), 1.72, 2.2, 'ruby', .02); plate('balarm', ring(.14, .34), 3.35, 3.6, 'gold', .04)

# ---- hands ----------------------------------------------------------------
def hand(name, L, w, z0, z1, hub, tail, lum0, lum1):
    s = Polygon([(-.24 * w, -tail), (.24 * w, -tail), (.3 * w, 0), (w * .5, L * .72), (0, L), (-w * .5, L * .72), (-.3 * w, 0)]).union(disc(hub)); s = fillet(s, .3)
    f = lambda y: w * (.3 + .2 * y / (L * .72)) if y < L * .72 else w * .5 * (L - y) / (L * .28)
    inner = Polygon([(-f(lum0) + .2, lum0), (f(lum0) - .2, lum0), (f(L * .72) - .2, L * .72), (.05, lum1), (-.05, lum1), (-f(L * .72) + .2, L * .72)])
    slot = Polygon([(-.3 * w + .22, hub + .55), (.3 * w - .22, hub + .55), (f(lum0) - .26, lum0 - .5), (-f(lum0) + .26, lum0 - .5)])
    plate(name, s.difference(inner).difference(slot).difference(disc(.4)), z0, z1, 'blue', .09); plate(name, inner, z0 + .02, z1 - .03, 'lume', .03)
hand('hour', 9.6, 1.75, 4.85, 5.08, 1.15, 2.6, 4.9, 8.6); hand('minute', 15.1, 1.45, 5.35, 5.57, .95, 3.6, 7.4, 14.2)
lathe('minute', [(.72, 5.55), (.72, 5.75), (.6, 5.86), (0, 5.9)], 'steel', n=32)
s = Polygon([(-.13, -1.2), (.13, -1.2), (.1, 0), (.05, 3.75), (-.05, 3.75), (-.1, 0)]).union(disc(.42)); plate('reserve', fillet(s, .15), 3.4, 3.56, 'blue', .04); post('reserve', 0, 0, 2.6, 3.7, .2)

# ---- write ----------------------------------------------------------------
meta, blob, tot = {}, [], [0, 0]; S = 1200
VB, IB = [], []; nv = ni = 0
for name, ps in P.items():
    i0 = ni
    for pos, nor, mat, cen, tri in ps:
        a = np.zeros(len(pos), dtype=[('p', '<i2', 3), ('m', 'u1'), ('x', 'u1'), ('n', 'i1', 4), ('c', '<i2', 2)]); a['p'] = np.round(pos * S); a['m'] = mat; a['n'][:, :3] = np.round(nor * 127); a['c'] = np.round(np.array(cen) * S)
        assert np.abs(pos).max() * S < 32767, name
        VB.append(a.tobytes()); IB.append((tri + nv).astype('<u4').ravel()); nv += len(pos); ni += tri.size
    top = max(q[0][:, 2].max() for q in ps); meta[name] = [i0, ni - i0, round(float(top), 2)]
json.dump({'scale': S, 'verts': nv, 'parts': meta}, open('src/parts.json', 'w')); open('src/parts.bin', 'wb').write(b''.join(VB) + np.concatenate(IB).tobytes())
print(nv, 'verts', ni // 3, 'tris'); print({k: v[1] // 3 for k, v in meta.items()})
