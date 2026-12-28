"""Looks for holes and inside-out parts in src/parts.bin."""
import json, numpy as np
m = json.load(open('src/parts.json')); b = open('src/parts.bin', 'rb').read(); nv = m['verts']
a = np.frombuffer(b[:nv * 16], dtype=[('p', '<i2', 3), ('m', 'u1'), ('x', 'u1'), ('n', 'i1', 4), ('c', '<i2', 2)]); ix = np.frombuffer(b[nv * 16:], '<u4')
for k, (i0, n, _) in m['parts'].items():
    t = ix[i0:i0 + n].reshape(-1, 3); p = a['p'].astype(int); q = p[t]; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]).astype(float); nn = a['n'][t][:, :, :3].astype(float).sum(1); bad = ((f * nn).sum(1) < 0).mean()
    _, w = np.unique(p, axis=0, return_inverse=True); e = w.ravel()[t]; e = np.concatenate([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]]); e = e[e[:, 0] != e[:, 1]]
    net = {}; 
    for x, y in e: net[(min(x, y), max(x, y))] = net.get((min(x, y), max(x, y)), 0) + (1 if x < y else -1)
    print(f"{k:11} vol {(q[:, 0] * f).sum() / 6 / m['scale'] ** 3:9.3f}  normals against faces {bad:.3f}  open edges {sum(v != 0 for v in net.values())} of {len(net)}")
