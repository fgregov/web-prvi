"""Bakes the shared surface layers from photographed CC0 textures (Poly Haven) and the few drawn ones of tools/materials.py.

Usage: python tools/surfaces.py <folder with <name>_diff/_nor_gl/_disp.jpg> <old surfaces.webp> <old relief.webp> [out dir]
Every layer covers 2 x 2 m, tiles, and is divided by its own mean colour, so that a vertex colour decides the hue.
Written per layer: public/tex/s<NN>.webp (albedo, height in alpha) and public/tex/n<NN>.webp (normal x, y).
"""
import sys, os
import numpy as np, cv2
from PIL import Image
src, old_s, old_r = sys.argv[1:4]; out = sys.argv[4] if len(sys.argv) > 4 else 'public/tex'; S = 1024
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).astype(np.float32)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
Image.MAX_IMAGE_PIXELS = None; OS, OR = [np.asarray(Image.open(p).convert('RGB'), np.float32) / 255 for p in (old_s, old_r)]; T = OS.shape[1] // 4
def load(n, m):
    a = np.asarray(Image.open(os.path.join(src, f'{n}_{m}.jpg')).convert('RGB').resize((S, S), Image.LANCZOS), np.float32) / 255; return a
def slope(h):
    g = np.tile(h, (3, 3))[S - 4:2 * S + 4, S - 4:2 * S + 4]; g = cv2.GaussianBlur(g, (0, 0), 1); return (np.roll(g, 1, 1) - np.roll(g, -1, 1))[4:-4, 4:-4], (np.roll(g, -1, 0) - np.roll(g, 1, 0))[4:-4, 4:-4]
def photo(n, turn=0, k=1, rel=1, flat=0):
    """turn: quarter turns so that boards and grain run along u; k: how much of the hue variation stays; flat: evens out large stains."""
    c, d = lin(load(n, 'diff')), load(n, 'disp').mean(2); q = load(n, 'nor_gl')[:, :, :2] * 2 - 1
    c, d, q = [np.rot90(x, turn).copy() for x in (c, d, q)]
    lo, hi = np.percentile(d, 1), np.percentile(d, 99); h = np.clip((d - lo) / max(hi - lo, 1e-3), 0, 1); dx, dy = slope(h)
    # The relief map keeps the convention of the height field whatever way the picture was turned
    best = max((abs(float((a * dx).mean())) + abs(float((b * dy).mean())), i) for i, (a, b) in enumerate(((q[:, :, 0], q[:, :, 1]), (q[:, :, 1], q[:, :, 0]))))[1]; a, b = (q[:, :, 0], q[:, :, 1]) if best == 0 else (q[:, :, 1], q[:, :, 0])
    a = a * np.sign((a * dx).mean() or 1); b = b * np.sign((b * dy).mean() or 1)
    if flat: m = np.dstack([cv2.GaussianBlur(np.tile(c[:, :, i], (3, 3)), (0, 0), 90)[S:2 * S, S:2 * S] for i in range(3)]); c = c * (1 - flat + flat * c.mean((0, 1)) / np.maximum(m, 1e-3))
    return c, h, a * rel, b * rel, k
def drawn(i, k=1):
    r, c = divmod(i, 4); cut = lambda A: cv2.resize(A[r * T:(r + 1) * T, c * T:(c + 1) * T], (S, S), interpolation=cv2.INTER_AREA if T >= S else cv2.INTER_CUBIC); s, n = cut(OS), cut(OR); return lin(s), n[:, :, 2], n[:, :, 0] * 2 - 1, n[:, :, 1] * 2 - 1, k
def shingles():
    r = np.random.default_rng(1871); w, h, a, b, _ = photo('rough_wood', 0); rows = 9; H = S / rows; C = np.zeros((S, S, 3), np.float32); D = np.zeros((S, S), np.float32)
    for j in range(rows):
        y0, y1 = int(j * H), int((j + 1) * H); x = 0; off = int(r.integers(0, 60))
        while x < S:
            ww = int(r.integers(56, 124)); ww = S - x if S - x - ww < 40 else ww; n = y1 - y0; sx, sy = r.integers(0, S - ww), r.integers(0, S - n); drop = int(r.integers(0, 9)); xs = (np.arange(x, x + ww) + off) % S; t = r.uniform(.6, 1.35)
            edge = np.clip(np.minimum(np.arange(ww), np.arange(ww)[::-1]) / 3., 0, 1); lift = np.linspace(.1, .82, n) + r.uniform(0, .16); lift[n - drop - 1:] = .06; shade = np.linspace(.62, 1.1, n); shade[:7] *= np.linspace(.3, 1, 7); shade[n - drop - 1:] *= .3
            tone = np.array([r.uniform(.95, 1.08), 1, r.uniform(.9, 1.06)]); C[y0:y1, xs] = w[sy:sy + n, sx:sx + ww] * (shade[:, None] * (.35 + .65 * edge)[None])[:, :, None] * t * tone; D[y0:y1, xs] = lift[:, None] * edge[None] + h[sy:sy + n, sx:sx + ww] * .1; x += ww
    D = np.clip(D, 0, 1); dx, dy = slope(D); return C, D, np.clip(dx * 3.2, -.95, .95), np.clip(dy * 2.4, -.95, .95), .8
L = [('plank', photo('rough_wood', 1, .8, 1.1)), ('shingle', shingles()), ('stone', photo('rustic_stone_wall', 0, .6, 1.2)), ('paint', photo('distressed_painted_planks', 1, .55, 1, .5)), ('plain', drawn(4)), ('cloth', photo('rough_linen', 0, .4, 1)),
     ('brick', photo('red_brick', 0, .8, 1.25)), ('straw', drawn(7)), ('leather', photo('fabric_leather_01', 0, .8, 1)), ('iron', photo('rusty_metal_02', 0, .7, 1)), ('earth', photo('dry_ground_rocks', 0, .9, 1.15, .75)), ('sandstone', photo('rock_face', 0, .7, 1.2, .5)),
     ('bark', photo('pine_bark', 0, .7, 1.3)), ('leaves', photo('dry_decay_leaves', 0, 1, 1.1)), ('grass', photo('sparse_grass', 0, .8, 1.2)), ('paper', drawn(15)), ('plaster', photo('damaged_plaster', 0, .5, .8, .5)), ('tin', photo('worn_corrugated_iron', 0, 1, 1.2)),
     ('boards', photo('old_planks_02', 1, .8, 1.1, .4)), ('floor', photo('weathered_brown_planks', 0, .7, 1, .3)), ('track', photo('muddy_tracks', 0, .8, 1.3, .6)), ('gravel', photo('stony_dirt_path', 0, .8, 1.2, .5)), ('cracked', photo('mud_cracked_dry_03', 0, .8, 1.1)), ('mud', photo('brown_mud_02', 0, .8, 1.2, .5))]
total = 0
for i, (n, (c, h, a, b, k)) in enumerate(L):
    d = c / np.maximum(c.mean((0, 1)), 1e-4); l = d.mean(2, keepdims=True); d = l + (d - l) * k; q = (np.dstack([np.clip(srgb(d * .25), 0, 1), h]) * 255 + .5).astype(np.uint8); m = (np.dstack([np.clip(a, -1, 1) * .5 + .5, np.clip(b, -1, 1) * .5 + .5, np.full((S, S), .5)]) * 255 + .5).astype(np.uint8)
    for f, im, u in ((f'{out}/s{i:02}.webp', Image.fromarray(q, 'RGBA'), 80), (f'{out}/n{i:02}.webp', Image.fromarray(m), 80)): im.save(f, quality=u, method=5, exact=True, alpha_quality=70); total += os.path.getsize(f)
    print(i, n, 'over %.3f' % (d * .25 > 1).mean(), 'normals %.2f' % np.hypot(a, b).mean())
print(total // 1024, 'kB')
