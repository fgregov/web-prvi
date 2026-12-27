"""Bakes the shared surface layers of the game.

Usage: python tools/materials.py <folder with the supplied Material_References> [out dir]
Five layers come straight from the supplied references (timber, leather, earth, sandstone, iron); shingles, masonry and
painted boards are cut from the same references; the rest is synthesised here. Every layer tiles, and is divided by its
own mean colour so that a vertex colour decides the hue. Written as one strip: public/tex/surfaces.webp
"""
import sys, os, glob
import numpy as np, cv2
src = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else 'public/tex'
S = 512; rng = np.random.default_rng(1871)
def ref(n):
    im = cv2.imread(glob.glob(os.path.join(src, f'{n}_*.png'))[0])[:, :, ::-1]
    return lin(cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255)
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).astype(np.float32)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
def noise(cells, seed=0, ax=1.0, ay=1.0, oct=4):
    """Periodic value noise in 0..1."""
    r = np.random.default_rng(seed); o = np.zeros((S, S), np.float32); t = 0; a = 1
    for k in range(oct):
        cx, cy = max(1, int(cells * ax * 2 ** k)), max(1, int(cells * ay * 2 ** k))
        g = r.random((cy, cx), np.float32); X = np.arange(S) / S * cx; Y = np.arange(S) / S * cy
        x0, y0 = X.astype(int), Y.astype(int); fx, fy = X - x0, Y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
        x1, y1 = (x0 + 1) % cx, (y0 + 1) % cy; x0 %= cx; y0 %= cy
        v = (g[y0][:, x0] * (1 - fx) + g[y0][:, x1] * fx) * (1 - fy)[:, None] + (g[y1][:, x0] * (1 - fx) + g[y1][:, x1] * fx) * fy[:, None]
        o += v * a; t += a; a *= .5
    return o / t
grey = lambda v: np.repeat(v[:, :, None], 3, 2).astype(np.float32)
roll = lambda a, dx, dy: np.roll(np.roll(a, dx, 1), dy, 0)
timber, leather, earth, sand, iron = [ref(n) for n in (16, 17, 18, 19, 20)]
siding = np.rot90(timber).copy()          # boards along u, as walls and floors expect
fine = grey(.75 + .5 * noise(64, 3, oct=3))

def shingles():
    o = np.zeros((S, S, 3), np.float32); rows = 8; H = S // rows
    for j in range(rows):
        x = 0; xs = []
        while x < S: w = int(rng.integers(34, 62)); xs.append((x, min(S, x + w))); x += w
        for a, b in xs:
            sx, sy = rng.integers(0, S - 64), rng.integers(0, S - H); p = timber[sy:sy + H, sx:sx + (b - a)] * rng.uniform(.6, 1.25)
            p = p * (np.linspace(.55, 1.12, H)[:, None, None]); p[:, :3] *= .28; p[-4 - rng.integers(0, 4):] *= .3
            o[j * H:(j + 1) * H, a:b] = p[:, :b - a]
    return roll(o, 0, 0)
def masonry(rows, wmin, wmax, gap, stone, spread, rough):
    o = grey(np.full((S, S), .16)) * (.8 + .4 * grey(noise(48, 9))); H = S // rows; wob = noise(10, 12) * rough
    yy, xx = np.mgrid[0:S, 0:S]
    for j in range(rows):
        off = int(rng.integers(0, 60)) if wmax > 80 else (j % 2) * wmin // 2; x = 0
        while x < S - 4:
            w = int(rng.integers(wmin, wmax + 1)); w = S - x if S - x - w < wmin * .6 else w
            m = np.zeros((S, S), np.float32); cv2.rectangle(m, (x + gap, j * H + gap), (x + w - gap - 1, (j + 1) * H - gap - 1), 1, -1)
            m = np.clip((cv2.GaussianBlur(m, (0, 0), 1.2 + rough * 3) - .5 + (wob - rough / 2) * .5) * 4 + .5, 0, 1)[:, :, None]
            p = roll(stone, int(rng.integers(0, S)), int(rng.integers(0, S))) * rng.uniform(1 - spread, 1 + spread)
            e = cv2.GaussianBlur(m[:, :, 0], (0, 0), 4)[:, :, None]; p = p * (.62 + .45 * e)
            o = o * (1 - np.roll(m, off, 1)) + np.roll(p * m, off, 1); x += w
    return o
def painted():
    lum = siding.mean(2, keepdims=True); base = np.clip(lum / lum.mean(), .1, 2)
    paint = .86 + .14 * np.clip(base, 0, 1.6); seams = np.clip(lum / cv2.GaussianBlur(lum[:, :, 0], (0, 0), 14)[:, :, None], 0, 1)
    paint = paint * np.clip(seams * 1.35 - .28, .14, 1); chip = np.clip((noise(20, 21, .5, 2) - .66) * 14, 0, 1)[:, :, None]
    dirt = 1 - .16 * grey(noise(5, 22)); return (paint * (1 - chip * .8) + (siding / siding.mean()) * .62 * chip * .8) * dirt
def cloth():
    y, x = np.mgrid[0:S, 0:S]; w = .5 + .25 * np.sin(x * np.pi / 2) * np.sign(np.sin(y * np.pi / 4)) + .2 * np.sin(y * np.pi / 2)
    return grey((.8 + .3 * w) * (.86 + .28 * noise(8, 31)) * (.92 + .16 * noise(90, 32)))
def straw():
    o = np.full((S, S), .45, np.float32)
    for i in range(5200):
        a, b = rng.integers(0, S, 2); t = rng.uniform(-.5, .5) + (np.pi / 2 if rng.random() < .2 else 0); l = rng.integers(20, 70); v = rng.uniform(.25, 1.3)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -80 < a + ox < S + 80 and -80 < b + oy < S + 80: cv2.line(o, (int(a + ox), int(b + oy)), (int(a + ox + np.cos(t) * l), int(b + oy + np.sin(t) * l)), float(v), 1 + (i % 3 == 0), cv2.LINE_AA)
    return grey(o)
def bark():
    n = noise(26, 41, 1, .16); return grey(.35 + 1.1 * np.clip((n - .3) * 2.2, 0, 1)) * (.8 + .4 * grey(noise(60, 42)))
def leaves():
    o = np.full((S, S, 3), .1, np.float32)
    for i in range(3600):
        a, b = rng.integers(0, S, 2); t = rng.uniform(0, 180); l = rng.integers(9, 17); v = rng.uniform(.3, 1.2) * (.45 + .55 * i / 3600); c = np.array([v * rng.uniform(.9, 1.12), v, v * rng.uniform(.7, 1)])
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -20 < a + ox < S + 20 and -20 < b + oy < S + 20: cv2.ellipse(o, (int(a + ox), int(b + oy)), (int(l), int(l * .42)), t, 0, 360, [float(q) for q in c], -1, cv2.LINE_AA); cv2.line(o, (int(a + ox - np.cos(np.radians(t)) * l), int(b + oy - np.sin(np.radians(t)) * l)), (int(a + ox + np.cos(np.radians(t)) * l), int(b + oy + np.sin(np.radians(t)) * l)), [float(q * .72) for q in c], 1, cv2.LINE_AA)
    return o
def grass():
    o = np.repeat((.42 + .3 * noise(9, 51))[:, :, None], 3, 2).astype(np.float32)
    for i in range(9000):
        a, b = rng.integers(0, S, 2); t = -np.pi / 2 + rng.uniform(-.9, .9); l = rng.integers(8, 26); v = rng.uniform(.35, 1.25); c = [float(v * rng.uniform(.92, 1.2)), float(v), float(v * rng.uniform(.6, .9))]
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -30 < a + ox < S + 30 and -30 < b + oy < S + 30: cv2.line(o, (int(a + ox), int(b + oy)), (int(a + ox + np.cos(t) * l), int(b + oy + np.sin(t) * l)), c, 1, cv2.LINE_AA)
    return o * .75 + earth / earth.mean() * .25 * o.mean()
def wallpaper():
    y, x = np.mgrid[0:S, 0:S]; o = np.ones((S, S), np.float32) * .92 + .05 * np.sign(np.sin(x * 2 * np.pi / 64))
    for j in range(8):
        for i in range(8):
            cx, cy = i * 64 + 32 * (j % 2), j * 64 + 32
            for ox in (-S, 0, S):
                for a in range(5): cv2.ellipse(o, (cx + ox + int(np.cos(a * 1.257) * 8), cy + int(np.sin(a * 1.257) * 8)), (6, 4), np.degrees(a * 1.257), 0, 360, .66, -1, cv2.LINE_AA)
                cv2.circle(o, (cx + ox, cy), 3, 1.1, -1, cv2.LINE_AA); cv2.line(o, (cx + ox, cy + 12), (cx + ox, cy + 26), .74, 2, cv2.LINE_AA)
    return grey(o * (.9 + .2 * noise(6, 61)))
layers = [('plank', siding, 1), ('shingle', shingles(), 1), ('stone', masonry(5, 84, 190, 3, np.sqrt(sand) * np.sqrt(sand.mean()), .22, .9), .5), ('paint', painted(), 1), ('plain', fine, 1), ('cloth', cloth(), 1),
          ('brick', masonry(16, 64, 64, 2, np.sqrt(sand) * .5 + .15, .2, .25), .8), ('straw', straw(), 1), ('leather', leather, 1), ('iron', iron, 1), ('earth', earth, 1), ('sandstone', sand, .7),
          ('bark', bark(), 1), ('leaves', leaves(), 1), ('grass', grass(), 1), ('wallpaper', wallpaper(), 1)]
strip = []
for n, a, k in layers:
    a = np.clip(a, 0, None); m = a.mean((0, 1)); d = a / np.maximum(m, 1e-4); L = d.mean(2, keepdims=True); d = L + (d - L) * k      # k keeps or calms the hue variation
    strip.append(np.clip(srgb(d * .25), 0, 1)); print(n, 'clipped %.4f' % (d * .25 > 1).mean())
im = (np.concatenate(strip) * 255 + .5).astype(np.uint8); os.makedirs(out, exist_ok=True)
from PIL import Image
Image.fromarray(im).save(os.path.join(out, 'surfaces.webp'), quality=82, method=6); print(im.shape, os.path.getsize(os.path.join(out, 'surfaces.webp')) // 1024, 'kB')
