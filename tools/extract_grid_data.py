"""Regenerate assets/grid-data.js from assets/banner.png.

Outputs (all in image pixels):
  nodes  – glowing point-like nodes that twinkle (difference-of-Gaussians peaks)
  wires  – smooth paths along the transmission lines (left half), built by chaining
           bright beads that are joined by a visible wire and keep a steady direction
  net    – {nodes, edges} for the network/analytics half; edges only where a line is visible
  curves – the cyan wave and the two pink/purple chart lines

Requires: pip install pillow numpy scipy
Run from the deck folder: python tools/extract_grid_data.py
"""
import json
import math

import numpy as np
from PIL import Image
from scipy import ndimage as nd

im = np.asarray(Image.open('assets/banner.png').convert('RGB')).astype(float)
H, W, _ = im.shape
L = im.mean(2)
R, G, B = im[..., 0], im[..., 1], im[..., 2]

WIRE_MAX_X = 1150   # transmission lines end and the network begins around here
NET_MIN_X = 880

# ---------- Twinkling nodes ----------
dog = nd.gaussian_filter(L, 1.5) - nd.gaussian_filter(L, 6)
peaks = (dog == nd.maximum_filter(dog, size=15)) & (dog > 38) & (L > 200)
nodes = []
for y, x in zip(*np.nonzero(peaks)):
    r, g, b = im[y, x]
    if b < r or y > 640:  # skip warm city lights below the horizon
        continue
    nodes.append([int(x), int(y), round(float(dog[y, x]), 1)])
nodes.sort(key=lambda n: -n[2])

# ---------- Line evidence ----------
ridge = nd.gaussian_filter(L, 1) - nd.gaussian_filter(L, 5)
ridge = nd.maximum_filter(np.where(B > R + 10, ridge, 0), size=3)


def support(a, b, thr=7):
    """Fraction of the straight segment a→b that lies on a visible bright line."""
    n = max(8, int(math.dist(a, b) / 3))
    hits = 0
    for t in np.linspace(0.1, 0.9, n):
        x = a[0] + (b[0] - a[0]) * t
        y = a[1] + (b[1] - a[1]) * t
        hits += ridge[int(round(y)), int(round(x))] > thr
    return hits / n


# ---------- Wires: chains of beads along each transmission line ----------
beads = (dog == nd.maximum_filter(dog, size=11)) & (dog > 12) & (L > 120) & (B > R)
pts = [(int(x), int(y)) for y, x in zip(*np.nonzero(beads)) if y < 620 and x < WIRE_MAX_X]

edges = {i: [] for i in range(len(pts))}
for i, a in enumerate(pts):
    for j, b in enumerate(pts):
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy)
        if dx <= 0 or d < 20 or d > 260:
            continue
        ang = math.degrees(math.atan2(dy, dx))
        if not 2 <= ang <= 50:  # wires run left→right, sagging downward in this view
            continue
        s = support(a, b)
        if s >= 0.78:
            edges[i].append((j, s, ang, d))


def best_next(i, ang):
    best = None
    for j, s, a2, d in edges[i]:
        if ang is not None and abs(a2 - ang) > 9:  # no sudden turns onto a crossing wire
            continue
        score = s - d / 1000 - (abs(a2 - ang) / 100 if ang is not None else 0)
        if best is None or score > best[0]:
            best = (score, j, a2)
    return best


chains = []
for i in sorted(range(len(pts)), key=lambda k: pts[k][0]):
    chain, ang = [i], None
    while (nxt := best_next(chain[-1], ang)):
        _, j, a2 = nxt
        chain.append(j)
        ang = a2 if ang is None else 0.6 * ang + 0.4 * a2
    if len(chain) >= 3 and pts[chain[-1]][0] - pts[chain[0]][0] >= 200:
        chains.append(chain)
chains.sort(key=len, reverse=True)
kept = []
for c in chains:
    if not any(len(set(c) & set(k)) >= len(c) * 0.5 for k in kept):
        kept.append(c)


def catmull_rom(points, step=6):
    p = [points[0]] + points + [points[-1]]
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = (np.array(q, float) for q in p[i - 1:i + 3])
        n = max(2, int(np.linalg.norm(p2 - p1) / step))
        for t in np.linspace(0, 1, n, endpoint=False):
            t2, t3 = t * t, t * t * t
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            out.append([round(float(q[0]), 1), round(float(q[1]), 1)])
    out.append(list(map(float, points[-1])))
    return out


wires = [catmull_rom([list(pts[i]) for i in c]) for c in kept]

# ---------- Network half: graph over visible links ----------
net_nodes = [[x, y] for x, y, _ in nodes if x >= NET_MIN_X]
net_edges = set()
for i, a in enumerate(net_nodes):
    cands = sorted(
        ((math.dist(a, b), j) for j, b in enumerate(net_nodes) if j != i and math.dist(a, b) < 210),
    )[:6]
    linked = [j for d, j in cands if support(a, net_nodes[j], thr=4) >= 0.6][:4]
    if not linked and cands:
        linked = [cands[0][1]]
    for j in linked:
        net_edges.add((min(i, j), max(i, j)))

# ---------- Chart curves ----------
def trace(score, x0, x1, y0, y1, step=6):
    s = nd.gaussian_filter(score, 1.2)
    out, prev = [], None
    for x in range(x0, x1, step):
        lo, hi = (y0, y1) if prev is None else (max(y0, prev - 25), min(y1, prev + 25))
        col = s[lo:hi, x]
        if col.max() < 60:
            continue
        prev = lo + int(col.argmax())
        out.append([x, prev])
    return out


def trace_back(score, x_start, y_start, x_stop, thr=22, step=6):
    """Follow a curve leftwards from its right-hand end point."""
    s = nd.gaussian_filter(score, 1.5)
    y, slope, out = y_start, 0.0, []
    for x in range(x_start, x_stop, -step):
        yp = y - slope * step
        lo, hi = int(yp) - 5, int(yp) + 6
        col = s[lo:hi, x]
        j = int(col.argmax())
        if col[j] < thr:
            break
        ny = lo + j
        slope = 0.7 * slope + 0.3 * ((y - ny) / step)
        y = ny
        out.append([x, y])
    return out[::-1]


purple_score = R + B - 1.6 * G
cyan = trace(G + B - 2 * R, 1476, 1925, 400, 600)
purple = trace(purple_score, 1608, 1915, 50, 380)
purple2 = trace_back(purple_score, 1914, 202, 1560)  # lower pink line, branches off the first

out = {
    'w': W, 'h': H,
    'nodes': nodes,
    'wires': wires,
    'net': {'nodes': net_nodes, 'edges': sorted(net_edges)},
    'curves': [cyan, purple, purple2],
}
with open('assets/grid-data.js', 'w') as f:
    f.write('// Generated by tools/extract_grid_data.py from banner.png (image-pixel coordinates).\n')
    f.write('window.GRID_DATA = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print(f'{len(nodes)} nodes, {len(wires)} wires, {len(net_nodes)} net nodes / {len(net_edges)} links, '
      f'curves: {[len(c) for c in out["curves"]]}')
