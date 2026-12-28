"""Bakes the shared surface layers of the game.

Usage: python tools/materials.py <folder with the supplied Material_References> [out dir]
Five layers come straight from the supplied references (timber, leather, earth, sandstone, iron); shingles, masonry and
painted boards are cut from the same references; the rest is synthesised here. Every layer tiles, and is divided by its
own mean colour so that a vertex colour decides the hue. Two sheets of 4 x 5 tiles are written:
public/tex/surfaces.webp      albedo
public/tex/relief.webp        normal x, normal y, height (roughness and occlusion follow from them in the loader)
"""
import sys, os, glob
import numpy as np, cv2
src = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else 'public/tex'
S = 1024; K = S // 512; rng = np.random.default_rng(1871)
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
fine = grey(.75 + .5 * noise(64, 3, oct=4))
HEIGHT = {}

def shingles():
    o = np.zeros((S, S, 3), np.float32); rows = 8; H = S // rows; hh = np.zeros((S, S), np.float32)
    for j in range(rows):
        x = 0; xs = []
        while x < S: w = int(rng.integers(34 * K, 62 * K)); xs.append((x, min(S, x + w))); x += w
        for a, b in xs:
            sx, sy = rng.integers(0, S - 64 * K), rng.integers(0, S - H); p = timber[sy:sy + H, sx:sx + (b - a)] * rng.uniform(.6, 1.25)
            p = p * (np.linspace(.55, 1.12, H)[:, None, None]); p[:, :3] *= .28; p[-K * 4 - rng.integers(0, 4 * K):] *= .3
            lift = rng.uniform(0, .25); hh[j * H:(j + 1) * H, a:b] = (np.linspace(.15, .75, H)[:, None] + lift) * np.clip(np.minimum(np.arange(b - a), np.arange(b - a)[::-1]) / (3. * K), .1, 1)[None]
            o[j * H:(j + 1) * H, a:b] = p[:, :b - a]
    HEIGHT['shingle'] = hh * .8 + o.mean(2) / o.mean() * .1
    return roll(o, 0, 0)
def masonry(name, rows, wmin, wmax, gap, stone, spread, rough):
    wmin *= K; wmax *= K; gap *= K; hh = np.zeros((S, S), np.float32)
    o = grey(np.full((S, S), .16)) * (.8 + .4 * grey(noise(48, 9))); H = S // rows; wob = noise(10, 12) * rough
    yy, xx = np.mgrid[0:S, 0:S]
    for j in range(rows):
        off = int(rng.integers(0, 60 * K)) if wmax > 80 * K else (j % 2) * wmin // 2; x = 0
        while x < S - 4:
            w = int(rng.integers(wmin, wmax + 1)); w = S - x if S - x - w < wmin * .6 else w
            m = np.zeros((S, S), np.float32); cv2.rectangle(m, (x + gap, j * H + gap), (x + w - gap - 1, (j + 1) * H - gap - 1), 1, -1)
            m = np.clip((cv2.GaussianBlur(m, (0, 0), (1.2 + rough * 3) * K) - .5 + (wob - rough / 2) * .5) * 4 + .5, 0, 1)[:, :, None]
            p = roll(stone, int(rng.integers(0, S)), int(rng.integers(0, S))) * rng.uniform(1 - spread, 1 + spread)
            e = cv2.GaussianBlur(m[:, :, 0], (0, 0), 4 * K)[:, :, None]; p = p * (.62 + .45 * e)
            o = o * (1 - np.roll(m, off, 1)) + np.roll(p * m, off, 1); hh = np.maximum(hh, np.roll(e[:, :, 0] * m[:, :, 0] * rng.uniform(.75, 1), off, 1)); x += w
    HEIGHT[name] = hh * .8 + noise(40, 77) * .2
    return o
def painted():
    lum = siding.mean(2, keepdims=True); base = np.clip(lum / lum.mean(), .1, 2)
    paint = .86 + .14 * np.clip(base, 0, 1.6); seams = np.clip(lum / cv2.GaussianBlur(lum[:, :, 0], (0, 0), 14 * K)[:, :, None], 0, 1)
    paint = paint * np.clip(seams * 1.35 - .28, .14, 1); chip = np.clip((noise(20, 21, .5, 2, 5) - .64) * 14, 0, 1)[:, :, None]; HEIGHT['paint'] = np.clip(lum / lum.mean(), 0, 1.4)[:, :, 0] * .42 * (seams[:, :, 0] * .6 + .4) + .25 * (1 - chip[:, :, 0])
    dirt = 1 - .16 * grey(noise(5, 22)); return (paint * (1 - chip * .8) + (siding / siding.mean()) * .62 * chip * .8) * dirt
def cloth():
    y, x = np.mgrid[0:S, 0:S]; w = .5 + .25 * np.sin(x * np.pi / 2 / K) * np.sign(np.sin(y * np.pi / 4 / K)) + .2 * np.sin(y * np.pi / 2 / K)
    return grey((.8 + .3 * w) * (.86 + .28 * noise(8, 31)) * (.92 + .16 * noise(90, 32)))
def straw():
    o = np.full((S, S), .45, np.float32)
    for i in range(5200):
        a, b = rng.integers(0, S, 2); t = rng.uniform(-.5, .5) + (np.pi / 2 if rng.random() < .2 else 0); l = rng.integers(20 * K, 70 * K); v = rng.uniform(.25, 1.3)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -160 < a + ox < S + 160 and -160 < b + oy < S + 160: cv2.line(o, (int(a + ox), int(b + oy)), (int(a + ox + np.cos(t) * l), int(b + oy + np.sin(t) * l)), float(v), K + K * (i % 3 == 0), cv2.LINE_AA)
    return grey(o)
def bark():
    n = noise(26, 41, 1, .16); return grey(.35 + 1.1 * np.clip((n - .3) * 2.2, 0, 1)) * (.8 + .4 * grey(noise(60, 42)))
def leaves():
    o = np.full((S, S, 3), .1, np.float32)
    for i in range(3600):
        a, b = rng.integers(0, S, 2); t = rng.uniform(0, 180); l = rng.integers(9 * K, 17 * K); v = rng.uniform(.3, 1.2) * (.45 + .55 * i / 3600); c = np.array([v * rng.uniform(.9, 1.12), v, v * rng.uniform(.7, 1)])
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -40 < a + ox < S + 40 and -40 < b + oy < S + 40: cv2.ellipse(o, (int(a + ox), int(b + oy)), (int(l), int(l * .42)), t, 0, 360, [float(q) for q in c], -1, cv2.LINE_AA); cv2.line(o, (int(a + ox - np.cos(np.radians(t)) * l), int(b + oy - np.sin(np.radians(t)) * l)), (int(a + ox + np.cos(np.radians(t)) * l), int(b + oy + np.sin(np.radians(t)) * l)), [float(q * .72) for q in c], 1, cv2.LINE_AA)
    return o
def grass():
    o = np.repeat((.42 + .3 * noise(9, 51))[:, :, None], 3, 2).astype(np.float32)
    for i in range(16000):
        a, b = rng.integers(0, S, 2); t = -np.pi / 2 + rng.uniform(-.9, .9); l = rng.integers(8 * K, 26 * K); v = rng.uniform(.35, 1.25); c = [float(v * rng.uniform(.92, 1.2)), float(v), float(v * rng.uniform(.6, .9))]
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -60 < a + ox < S + 60 and -60 < b + oy < S + 60: cv2.line(o, (int(a + ox), int(b + oy)), (int(a + ox + np.cos(t) * l), int(b + oy + np.sin(t) * l)), c, 1, cv2.LINE_AA)
    return o * .75 + earth / earth.mean() * .25 * o.mean()
def wallpaper():
    y, x = np.mgrid[0:S, 0:S]; o = np.ones((S, S), np.float32) * .92 + .05 * np.sign(np.sin(x * 2 * np.pi / (64 * K)))
    for j in range(8):
        for i in range(8):
            cx, cy = (i * 64 + 32 * (j % 2)) * K, (j * 64 + 32) * K
            for ox in (-S, 0, S):
                for a in range(5): cv2.ellipse(o, (cx + ox + int(np.cos(a * 1.257) * 8 * K), cy + int(np.sin(a * 1.257) * 8 * K)), (6 * K, 4 * K), np.degrees(a * 1.257), 0, 360, .66, -1, cv2.LINE_AA)
                cv2.circle(o, (cx + ox, cy), 3 * K, 1.1, -1, cv2.LINE_AA); cv2.line(o, (cx + ox, cy + 12 * K), (cx + ox, cy + 26 * K), .74, 2 * K, cv2.LINE_AA)
    # Old paper: yellowed seams, damp creeping down from the ceiling, a few tears
    damp = np.clip((noise(3, 62, 2, 1) - .55) * 5, 0, 1); return grey(o * (.88 + .24 * noise(6, 61)) * (1 - .22 * damp)) * np.array([1, .985 - .0, .96])
def boards(name, rows, gap, wear, seed, joint):
    """Separate boards along u with their own tone, cup, joints and two nails at every end."""
    r = np.random.default_rng(seed); o = np.zeros((S, S, 3), np.float32); h = np.zeros((S, S), np.float32); edges = np.linspace(0, S, rows + 1).astype(int); dark = np.zeros((S, S), np.float32)
    base = siding / siding.mean()
    for j in range(rows):
        a, b = edges[j], edges[j + 1]; H = b - a; cuts = sorted(int(q) for q in r.integers(0, S, int(r.integers(1, joint + 1)))); cuts = [c for i, c in enumerate(cuts) if i == 0 or c - cuts[i - 1] > 150 * K]
        tone = 1; sy = int(r.integers(0, S)); strip_ = np.roll(base, sy, 0)[:H]; strip_ = np.roll(strip_, int(r.integers(0, S)), 1); prof = np.clip(np.minimum(np.arange(H), np.arange(H)[::-1]) / (2.2 * K), 0, 1) * (.86 + .14 * np.cos(np.linspace(-1.3, 1.3, H)))
        row = strip_ * r.uniform(.72, 1.18); hr = np.repeat((prof * r.uniform(.8, 1))[:, None], S, 1)
        for i, c in enumerate(cuts):
            n = cuts[(i + 1) % len(cuts)]; w = (n - c) % S or S; xs = (np.arange(w) + c) % S; t = r.uniform(.76, 1.2); row[:, xs] = np.roll(strip_, int(r.integers(0, S)), 1)[:, xs] * t; hr[:, xs] = (prof * r.uniform(.74, 1))[:, None]
            for q in range(-gap, gap): hr[:, (c + q) % S] *= .15; row[:, (c + q) % S] *= .3
            for side in (-1, 1):
                for f in (.24, .76): cv2.circle(dark, ((c + side * 11 * K) % S, a + int(H * f) + int(r.integers(-K, K + 1))), int(1.7 * K), 1, -1, cv2.LINE_AA)
        o[a:b] = row; h[a:b] = hr; o[a:a + gap] *= .22; o[b - gap:b] *= .3; h[a:a + gap] = 0; h[b - gap:b] = .05
    d = cv2.GaussianBlur(dark, (0, 0), 3.2 * K); streak = cv2.GaussianBlur(np.roll(dark, 5 * K, 0), (0, 0), sigmaX=1.3 * K, sigmaY=8 * K) * 3; o = o * (1 - .75 * dark[:, :, None]) * (1 - np.clip(d * 1.6 + streak * wear, 0, .42)[:, :, None]) * (1 - wear * .3 * grey(noise(7, seed + 1))); lum = o.mean(2) / o.mean()
    crack = np.clip((.36 - noise(90, seed + 2, .12, 2)) * 9, 0, 1) * wear; o = o * (1 - .45 * crack[:, :, None]); HEIGHT[name] = np.clip(h * .72 + np.clip(lum, 0, 1.5) * .16 - crack * .16 - dark * .22, 0, 1); return o
def plaster():
    n = noise(5, 81, oct=6); trowel = cv2.GaussianBlur(noise(30, 82, .4, 1.4), (0, 0), 2 * K); crack = np.zeros((S, S), np.float32); r = np.random.default_rng(83)
    for i in range(9):
        x, y = r.uniform(0, S, 2); t = r.uniform(0, 6.28)
        for _ in range(int(r.integers(60, 190))):
            t += r.normal(0, .34); nx, ny = x + np.cos(t) * 5 * K, y + np.sin(t) * 5 * K
            for ox in (-S, 0, S):
                for oy in (-S, 0, S): cv2.line(crack, (int(x + ox), int(y + oy)), (int(nx + ox), int(ny + oy)), 1, 1 + K // 2, cv2.LINE_AA)
            x, y = nx % S, ny % S
    gone = np.clip((noise(6, 84, oct=5) - .775) * 22, 0, 1); stain = np.clip((noise(3, 85, 3, .8, 4) - .5) * 2.2, 0, 1); HEIGHT['plaster'] = np.clip(.62 + (trowel - .5) * .5 + (n - .5) * .2 - crack * .5 - gone * .4, 0, 1)
    lath = siding / siding.mean() * .5; o = grey(.86 + .22 * n) * (1 - .34 * crack[:, :, None]); o = o * (1 - .24 * stain[:, :, None] * np.array([.7, .95, 1.3])); return o * (1 - gone[:, :, None]) + (grey(lath.mean(2)) * .62 * np.array([1.06, 1., .92]) + .12) * gone[:, :, None]
def tin():
    x = np.arange(S) / S * 26 * 2 * np.pi; w = np.repeat((.5 + .5 * np.sin(x))[None], S, 0).astype(np.float32); rust = np.clip((noise(6, 91, 3, .7, 6) - .42) * 3.4, 0, 1); lap = np.zeros((S, S), np.float32); lap[:3 * K] = 1; lap[S // 2:S // 2 + 3 * K] = 1
    HEIGHT['tin'] = np.clip(w * .9 - lap * .3 - rust * .06 * noise(90, 92), 0, 1); o = grey(.78 + .3 * w) * (.86 + .28 * grey(noise(12, 93, 2, .3))); r3 = np.array([.8, .47, .3]) * (.55 + .8 * noise(40, 94))[:, :, None]; return (o * (1 - rust[:, :, None]) + r3 * rust[:, :, None]) * (1 - .55 * lap[:, :, None])
layers = [('plank', siding, 1), ('shingle', shingles(), 1), ('stone', masonry('stone', 5, 84, 190, 3, np.sqrt(sand) * np.sqrt(sand.mean()), .22, .9), .5), ('paint', painted(), 1), ('plain', fine, 1), ('cloth', cloth(), 1),
          ('brick', masonry('brick', 16, 64, 64, 2, np.sqrt(sand) * .5 + .15, .24, .25), .8), ('straw', straw(), 1), ('leather', leather, 1), ('iron', iron, 1), ('earth', earth, 1), ('sandstone', sand, .7),
          ('bark', bark(), 1), ('leaves', leaves(), 1), ('grass', grass(), 1), ('wallpaper', wallpaper(), 1), ('plaster', plaster(), 1), ('tin', tin(), 1), ('boards', boards('boards', 9, 2 * K, 1, 101, 2), .7), ('floor', boards('floor', 12, K, .45, 111, 3), .8)]
DEPTH = dict(plank=5, shingle=11, stone=13, paint=4.5, plain=1.6, cloth=2.4, brick=8, straw=6, leather=3, iron=2.4, earth=6, sandstone=9, bark=11, leaves=5, grass=5, wallpaper=.7, plaster=4.5, tin=13, boards=6.5, floor=4.5)
alb, rel = [], []
for n, a, k in layers:
    a = np.clip(a, 0, None).astype(np.float32); m = a.mean((0, 1)); d = a / np.maximum(m, 1e-4); L = d.mean(2, keepdims=True); d = L + (d - L) * k      # k keeps or calms the hue variation
    h = HEIGHT.get(n); lum = np.clip(L[:, :, 0], 0, 2.4)
    if h is None: low = cv2.GaussianBlur(np.tile(lum, (3, 3)), (0, 0), 60 * K)[S:2 * S, S:2 * S]; h = np.clip(.5 + (lum - low) * .42, 0, 1)
    h = h.astype(np.float32); g = np.tile(h, (3, 3))[S - 8:2 * S + 8, S - 8:2 * S + 8]; g = cv2.GaussianBlur(g, (0, 0), .7 * K); dx = (np.roll(g, 1, 1) - np.roll(g, -1, 1))[8:-8, 8:-8] * DEPTH[n]; dy = (np.roll(g, -1, 0) - np.roll(g, 1, 0))[8:-8, 8:-8] * DEPTH[n]; q = 1 / np.sqrt(dx * dx + dy * dy + 1)
    alb.append(np.clip(srgb(d * .25), 0, 1)); rel.append(np.dstack([.5 + dx * q * .5, .5 + dy * q * .5, h])); print(n, 'clipped %.4f' % (d * .25 > 1).mean(), 'height %.2f..%.2f' % (h.min(), h.max()))
os.makedirs(out, exist_ok=True)
from PIL import Image
for name, l, qual in (('surfaces', alb, 80), ('relief', rel, 82)):
    im = (np.concatenate([np.concatenate(l[r * 4:r * 4 + 4], 1) for r in range(5)]) * 255 + .5).astype(np.uint8); f = os.path.join(out, name + '.webp'); Image.fromarray(im).save(f, quality=qual, method=5); print(im.shape, os.path.getsize(f) // 1024, 'kB')
