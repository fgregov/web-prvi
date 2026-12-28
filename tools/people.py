"""Reconstructs rigged 3D people from the supplied turnaround sheets (front, right side, back, face).

  python tools/people.py <folder with the Characters sheets> <out folder>

Shape: silhouettes give the width and depth of every horizontal slice; the face adds the measured profile.
Colour: each texel of an unwrapped atlas is projected into the photo that sees it best. Arms and legs are
straightened, so the bind pose of the game's rig (arms down) needs no rest rotation.
"""
import sys, json, os, numpy as np, cv2
from scipy.ndimage import distance_transform_edt, gaussian_filter1d as g1, gaussian_filter, map_coordinates, median_filter
sys.path.insert(0, os.path.dirname(__file__))
from mask import fg
SRC, OUT = sys.argv[1], sys.argv[2]
A = 1024
PI = np.pi
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# y landmarks in the photo: sole, ankle, knee, crotch, belt, armpit, shoulder, chin, eye, skull; rig heights below
RIG = [0, .10, .50, .875, 1.03, 1.30, 1.47, 1.585, 1.703, 1.825]
C = {
 '01': dict(cx=211, bx=861, y=[855, 795, 610, 445, 362, 228, 158, 125, 72, 20], sx=0, ear=541, arm=[(118, 172), (92, 290), (62, 385), (52, 474)], sarm=[(522, 175), (524, 300), (558, 392), (568, 474)],
      face=(1408, 286, 377, 436, 556), hat=True, hair=(58, 40, 28), legs=(205,)),
 '02': dict(cx=224, bx=870, y=[865, 812, 640, 480, 372, 232, 142, 112, 57, 16], ear=523, arm=[(112, 172), (72, 300), (42, 400), (28, 484)], sarm=[(530, 180), (545, 310), (572, 405), (572, 484)],
      face=(1425, 249, 335, 408, 503), hat=False, hair=(150, 140, 128)),
 '03': dict(cx=214, bx=952, y=[866, 812, 640, 480, 285, 215, 148, 108, 58, 14], ear=577, arm=[(140, 172), (92, 300), (58, 385), (40, 470)], sarm=[(578, 180), (598, 300), (640, 390), (650, 470)],
      face=(1482, 288, 381, 448, 552), hat=False, hair=(48, 32, 25), fem=True),
 '04': dict(cx=200, bx=868, y=[840, 760, 610, 455, 335, 222, 158, 122, 71, 22], ear=525, arm=[(112, 178), (85, 292), (52, 390), (44, 484)], sarm=[(522, 180), (524, 300), (560, 395), (566, 484)],
      face=(1440, 320, 408, 471, 580), hat=True, hair=(24, 20, 19)),
 '05': dict(cx=216, bx=958, y=[853, 795, 630, 470, 335, 232, 152, 113, 59, 14], ear=588, arm=[(110, 180), (72, 295), (36, 395), (24, 472)], sarm=[(592, 180), (600, 300), (626, 400), (628, 474)],
      face=(1476, 269, 358, 429, 547), hat=False, hair=(28, 25, 24)),
}
parts, atlas, ids = {}, {}, {}
def samp(im, x, y):
    return np.stack([map_coordinates(im[..., k], [np.clip(y, 0, im.shape[0] - 1), np.clip(x, 0, im.shape[1] - 1)], order=1) for k in range(3)], -1)
def runs(row):
    d = np.diff(np.r_[0, row.astype(int), 0]); return list(zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)))
def ring(th, hw, zf, zb, zm, p=2.3):
    """Point on a slice: th 0 = front, +90 deg = the person's left (+x). Front and back halves have their own depth."""
    s, c = np.sin(th), np.cos(th); k = (np.abs(s) ** p + np.abs(c) ** p) ** (-1 / p); d = np.where(c > 0, zf - zm, zm - zb)
    return s * k * hw, zm + c * k * d

class Body:
    def __init__(s, k):
        s.k, s.c = k, C[k]; f = [q for q in os.listdir(SRC) if q.startswith(k)][0]; s.im = cv2.imread(os.path.join(SRC, f)).astype(np.float32)[..., ::-1] / 255; s.m = fg(cv2.imread(os.path.join(SRC, f)))
        e = cv2.erode(s.m, np.ones((5, 5))); i = distance_transform_edt(e == 0, return_indices=True)[1]; s.im[:, :s.m.shape[1]] = s.im[:, :s.m.shape[1]][i[0], i[1]]  # the photo's edge colours run on past the silhouette
        s.raw = cv2.imread(os.path.join(SRC, f)).astype(np.float32)[..., ::-1] / 255; s.raw = s.raw ** 2.2; s.lin = s.im ** 2.2; r = s.raw[:, :s.m.shape[1]]; q = (s.m == 0) & (r.min(-1) > .10) & (r.max(-1) - r.min(-1) < .10); q = cv2.dilate(q.astype(np.uint8), np.ones((3, 3))) > 0; j = distance_transform_edt(q, return_indices=True)[1]; s.raw = np.concatenate([s.raw[:, :s.m.shape[1]][j[0], j[1]], s.raw[:, s.m.shape[1]:]], 1); Y = s.c['y']; s.ppm = (Y[0] - Y[8]) / RIG[8]; s.Y = Y; s.tiles = {}; s.at = np.zeros((A, A, 3), np.float32); s.id = np.zeros((A, A), np.uint8)
        s.back = s.c['bx']; s.ry = lambda y: np.interp(y, RIG, Y[::1]) if False else np.interp(y, RIG, Y)
        # side view: centre line of depth, so that hips, ankles and ears all stand over the rig
        def mid(py):
            r = [q for q in runs(s.m[int(py), 440:700] > 0) if q[1] - q[0] > 20]; r = max(r, key=lambda q: q[1] - q[0]); return 440 + (r[0] + r[1]) / 2
        s.zc = lambda y: np.interp(y, [0, .12, .5, 1.03, 1.3, 1.5, 1.6], [mid(s.ry(.16)), mid(s.ry(.16)), mid(s.ry(.5)), mid(s.ry(1.03)) , mid(s.ry(1.3)) + 2, s.c['ear'] + 2, s.c['ear'] - 2])
    def front(s, y, clip=9, side=None):
        """Half widths (toward image left and right) of the slice around the centre line, in metres."""
        row = s.m[int(round(float(s.ry(y))))] > 0; cx = s.c['cx']; lo, hi = max(0, int(cx - 230)), int(cx + 230)
        l = cx
        while l > lo and row[int(l) - 1]: l -= 1
        r = cx
        while r < hi and row[int(r) + 1]: r += 1
        return min(clip, (cx - l) / s.ppm), min(clip, (r - cx) / s.ppm)
    def side(s, y):
        r = [q for q in runs(s.m[int(round(float(s.ry(y)))), 440:710] > 0) if q[1] - q[0] > 14]; r = max(r, key=lambda q: q[1] - q[0]); c = s.zc(y)
        return (440 + r[1] - c) / s.ppm, (440 + r[0] - c) / s.ppm        # zf, zb
    def bake(s, name, tile, P, N, mode, rid=None, extra=None):
        """P, N: H x W x 3 surface samples of the tile."""
        x0, y0, w, h = tile; F = (s.c['cx'] - P[..., 0] * s.ppm, s.ry(P[..., 1])); B = (s.back + P[..., 0] * s.ppm, F[1]); S = (s.zc(P[..., 1]) + P[..., 2] * s.ppm, F[1])
        if mode in ('arm', 'leg'): F, B, S = extra
        if mode in ('torso', 'full'):  # arms and hands hang in front of the sides, so those take their colour from beside them
            y = P[..., 1]; lim = np.interp(y, [.84, 1.1, 1.2, 1.38, 1.48, 1.54], [.135, .135, .13, .128, .16, .05]) if mode == 'torso' else np.interp(y, [.25, .7, .78, 1.1], [.4, .26, .17, .13]); lim = np.maximum(lim, np.interp(y, [1.0, 1.06, 1.3, 1.42, 1.5], [0, .166, .166, .15, 0])) if s.k == '02' else lim; X = np.abs(P[..., 0]); X = np.sign(P[..., 0]) * np.where(X > lim, np.maximum(lim - (X - lim) * .7, lim * (.45 if s.k != '02' else .82)), X) * s.ppm; F, B = (s.c['cx'] - X, F[1]), (s.back + X, F[1])
        src = s.raw if name == 'boot' else s.lin; cf, cb, cs = samp(src, *F), samp(src, *B), samp(src, *S)
        nz, nx = N[..., 2], N[..., 0]; wf, wb, ws = np.maximum(nz, 0) ** 3, np.maximum(-nz, 0) ** 3, np.abs(nx) ** 3
        if mode == 'torso': ws = ws * 0
        if mode == 'full': ws = ws * sm(.76, .70, P[..., 1])
        if mode == 'arm': ws = np.maximum(nx, 0) ** 3 * 1.2
        if mode == 'leg': ws = np.maximum(nx, 0) ** 3 * 1.4
        W = wf + wb + ws + 1e-4; c = (cf * wf[..., None] + cb * wb[..., None] + cs * ws[..., None] + (cf + cb) * .5e-4) / W[..., None]
        if name in ('leg', 'torso') and s.k != '03':  # a hand resting on the thigh is part of the photograph, not of the trousers
            g = np.clip(c, 0, 1).astype(np.float32); la = cv2.cvtColor(g ** (1 / 2.2), cv2.COLOR_RGB2LAB); sk = (la[..., 1] > 11) & (la[..., 0] > 30) & ((P[..., 1] < .99) if name == 'torso' else (P[..., 1] > .70)); sk = cv2.dilate(sk.astype(np.uint8), np.ones((13, 13)))
            c = cv2.inpaint((g ** (1 / 2.2) * 255).round().astype(np.uint8), sk, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255; c = c ** 2.2; roll = np.roll(g, h // 4 if name == 'leg' else w // 7, 0 if name == 'leg' else 1); c = c + sk[..., None] * (roll - cv2.GaussianBlur(roll, (0, 0), 6)) * .8
        s.at[y0:y0 + h, x0:x0 + w] = c; s.tiles[name] = tile; return c
    def add(s, name, tile, rows, cols, fn, mode, weights, open_=False, th=(-PI, PI), extra=None):
        """fn(v, th) -> position. v runs over the part's rows; the tile is baked at full texel resolution."""
        x0, y0, w, h = tile
        def surf(v, t):
            p = fn(v, t); e = 1e-3; a = fn(np.clip(v + e, 0, 1), t) - fn(np.clip(v - e, 0, 1), t); b = fn(v, t + e) - fn(v, t - e); n = np.cross(b, a); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9; return p, n
        tt, vv = np.meshgrid(th[0] + (np.arange(w) + .5) / w * (th[1] - th[0]), 1 - (np.arange(h) + .5) / h); p, n = surf(vv, tt)
        s.bake(name, tile, p, n, mode, extra=extra(vv, tt, p) if extra else None)
        g_t, g_v = np.meshgrid(np.linspace(th[0], th[1], cols), np.asarray(rows)); q, _ = surf(g_v, g_t); u = x0 + (g_t - th[0]) / (th[1] - th[0]) * w; v = y0 + (1 - g_v) * h
        pad = .6; u = np.clip(u, x0 + pad, x0 + w - pad); v = np.clip(v, y0 + pad, y0 + h - pad)
        parts.setdefault(s.k, []).append(dict(name=name, rows=len(rows), cols=cols, pos=q, uv=np.stack([u / A, v / A], -1), w=weights))

def table(f, ys, sig):
    return lambda y, T=(ys, [g1(np.array(a, float), sig, mode='nearest') for a in f]): [np.interp(y, T[0], a) for a in T[1]]

def body(k):
    s = Body(k); c = s.c; fem = c.get('fem'); ys = np.linspace(.80, 1.545, 90); arm = .19 if not fem else .172
    top = lambda y: np.interp(y, [1.27, 1.33, 1.42, 1.47], [9, arm + .012, arm + .004, 9])
    L, R, ZF, ZB = [], [], [], []
    for y in ys:
        l, r = s.front(y, float(top(y))); zf, zb = s.side(y); L.append(l); R.append(r); ZF.append(zf); ZB.append(zb)
    if k == '02':  # the open coat hides the body in the front view below the belt
        pass
    L, R, ZF, ZB = map(np.array, (L, R, ZF, ZB)); hw = np.minimum((L + R) / 2, np.interp(ys, [.8, 1.0, 1.15, 1.6], [.215, .22, .215, .215])); 
    if fem: hw = np.minimum(hw, np.interp(ys, [.8, .98, 1.08, 1.18, 1.3, 1.6], [.19, .165, .128, .135, .17, .2])); ZF = np.minimum(ZF, np.interp(ys, [.8, 1.0, 1.1, 1.25, 1.35, 1.6], [.16, .13, .105, .15, .13, .1])); ZB = np.maximum(ZB, np.interp(ys, [.8, 1.0, 1.1, 1.3, 1.6], [-.15, -.12, -.085, -.1, -.08]))
    # the arm in the side view must not widen the trunk, and the neck closes inside the collar
    ZB = np.maximum(ZB, -.165); nk = sm(1.475, 1.535, ys); hw = hw * (1 - nk) + .062 * nk; ZF = ZF * (1 - nk) + .066 * nk; ZB = ZB * (1 - nk) - .062 * nk
    if k in ('02', '05'): hw[ys < 1.0] = np.minimum(hw[ys < 1.0], .185); ZF[ys < 1.0] = np.minimum(ZF[ys < 1.0], np.interp(ys[ys < 1.0], [.8, 1.0], [.13, .2]))
    s.T = table([hw, ZF, ZB], ys, 1.6); y0, y1 = .84, 1.54
    def torso(v, t):
        y = y0 + v * (y1 - y0); a, f, b = s.T(y); x, z = ring(t, a, f, b, (f + b) / 2 * .6, 2.35); return np.stack([x, y + 0 * x, z], -1)
    s.add('torso', (0, 0, 560, 470), np.linspace(0, 1, 27), 29, torso, 'torso', 'trunk')
    # ── legs: the slice of one leg, moved over the rig's straight leg
    if not fem:
        ly = np.linspace(.075, .95, 80); O, I, CX, F2, B2 = [], [], [], [], []
        for y in ly:
            row = s.m[int(s.ry(y))] > 0; r = [q for q in runs(row[:int(c['cx'])]) if q[1] - q[0] > 12]; a, b = max(r, key=lambda q: q[1]) if r else (c['cx'] - 60, c['cx'])
            if y > .86 or k in ('02', '05') and y > .5: b = np.interp(y, [.5, .86, .95], [c['cx'] - .035 * s.ppm, c['cx'] - 2, c['cx'] - 1])
            if k in ('02', '05') and y > .5: a = c['cx'] - np.interp(y, [.5, .95], [(c['cx'] - s.lega) , .19 * s.ppm])
            elif y <= .5: s.lega = a
            O.append(a); I.append(b); zf, zb = s.side(y); F2.append(min(zf, .14)); B2.append(max(zb, -.14))
        O, I = np.array(O, float), np.array(I, float); hwl = g1((I - O) / 2 / s.ppm, 2); cen = g1((I + O) / 2, 2); hwl = np.minimum(hwl, .105); F2, B2 = g1(np.array(F2), 2), g1(np.array(B2), 2)
        if k in ('02', '05'): u = ly > .52; F2[u] = np.minimum(F2[u], .098); B2[u] = np.maximum(B2[u], -.105)
        def leg(v, t):
            y = .085 + v * .83; a, f, b = (np.interp(y, ly, q) for q in (hwl, F2, B2)); x, z = ring(t, a, f * .96, b * .96, (f + b) / 2, 2.2); return np.stack([.095 + x, y + 0 * x, z], -1)
        def legtex(v, t, p):
            y = p[..., 1]; hm = {'02': .455, '05': .44}.get(k, 9); y = np.where(y > hm, hm - np.abs((y - hm) % .4 - .2) * .7 - .0, y); q = np.interp(y, ly, cen); X = (p[..., 0] - .095) * s.ppm * .93; py = s.ry(y); return ((q - X, py), (s.back - (c['cx'] - q) + X * 0 - X * -1 * 0 - X, py), (s.zc(y) + p[..., 2] * s.ppm * .93, py))
        s.add('leg', (0, 480, 300, 440), np.linspace(0, 1, 19), 17, leg, 'leg', 'leg', extra=legtex)
    # ── boots: measured once (sheet 01), photographed for everyone
    bt = np.array([[0, .046, .197, -.082], [.012, .05, .205, -.088], [.03, .05, .203, -.088], [.05, .048, .188, -.086], [.07, .045, .15, -.084], [.09, .044, .105, -.082], [.12, .047, .078, -.08], [.16, .055, .075, -.082], [.22, .062, .08, -.085], [.26, .064, .08, -.086]])
    if fem: bt = bt * [1, .86, .93, .9]
    else: bt[6:] = [[.115, .043, .08, -.08], [.13, .042, .066, -.072], [.145, .04, .058, -.064], [.16, .036, .05, -.055]]  # hidden under the trouser leg
    def boot(v, t):
        y = np.interp(v, np.linspace(0, 1, 10), bt[:, 0]); a, f, b = (np.interp(v, np.linspace(0, 1, 10), bt[:, i]) for i in (1, 2, 3)); x, z = ring(t, a, f, b, np.where(y < .1, b + (f - b) * .36, 0), 2.25); return np.stack([.095 + x, y + 0 * x, z - .01], -1)
    yb = c['y'][0]; ax = [102, 104, 181, 102, 112][int(k) - 1]; sxx = float(s.zc(.12)); toe = [620, 632, 642, 607, 654][int(k) - 1]; heel = [476, 484, 546, 468, 530][int(k) - 1]
    def boottex(v, t, p):
        X = (p[..., 0] - .095) * s.ppm; y = np.clip(p[..., 1], .012, .2) if not fem else np.clip(p[..., 1], .012, .12); py = yb - 4 - y * s.ppm; Z = heel + 5 + (p[..., 2] + .098) / .293 * (toe - heel - 10); return ((ax - X * .8, py - np.clip(p[..., 2], 0, .2) * 60), (s.back - (c['cx'] - ax) - X * .6, py), (Z, py))
    s.add('boot', (310, 480, 250, 170), np.linspace(0, 1, 10), 17, boot, 'leg', 'boot', extra=boottex)
    # ── arm: sampled along shoulder, elbow, wrist; laid out straight down
    P = np.array(c['arm'], float); Q = np.array(c['sarm'], float); RY = np.array([1.46, 1.175, .915, .70]) if not fem else np.array([1.45, 1.17, .915, .71])
    ay = np.linspace(.90, 1.49, 60); ra = []
    def ax2(y, K): return np.stack([np.interp(y, RY[::-1], K[::-1, i]) for i in (0, 1)], -1)
    for y in ay:
        p = ax2(min(y, 1.44), P); d = ax2(min(y, 1.44) - .02, P) - ax2(min(y, 1.44) + .02, P); d /= np.linalg.norm(d); n = np.array([-d[1], d[0]]); n = n if n[0] < 0 else -n; e = [0, 0]
        for i, sg in enumerate((1, -1)):
            r = 0
            while r < 48:
                q = p + n * sg * r
                if not s.m[int(np.clip(q[1], 0, 886)), int(np.clip(q[0], 0, 1009))]: break
                r += .5
            e[i] = r
        ra.append(min(e[0], e[1] if y < 1.22 else 99) / s.ppm)
    ra = g1(np.clip(np.array(ra), .024, .088), 2); cap = np.sqrt(np.clip(1 - ((ay - 1.425) / .066).clip(0, 1) ** 2, .02, 1)); ra = ra * cap
    if fem: ra = np.minimum(ra, .075)
    def armf(v, t):
        y = .905 + v * .583; a = np.interp(y, ay, ra); x, z = np.sin(t) * a, np.cos(t) * a * 1.06; return np.stack([arm + .012 + x * (1 - .25 * sm(1.4, 1.49, y)) - sm(1.375, 1.485, y) * .066, y - sm(1.4, 1.49, y) * .006 + 0 * x, z - .008], -1)
    def armtex(v, t, p):
        y = p[..., 1]; r = np.interp(y, ay, ra); m = ax2(np.minimum(y, 1.455), P); d = ax2(np.minimum(y, 1.44) - .03, P) - ax2(np.minimum(y, 1.44) + .03, P); d /= np.linalg.norm(d, axis=-1, keepdims=True); n = np.stack([-d[..., 1], d[..., 0]], -1); n *= np.where(n[..., :1] < 0, 1, -1); o = np.sin(t)[..., None] * (r * .88 * s.ppm)[..., None]; f = m + n * o
        q = ax2(np.minimum(y, 1.455), Q); z = np.cos(t) * r * s.ppm * .86; return ((f[..., 0], f[..., 1]), (s.back - (c['cx'] - f[..., 0]), f[..., 1]), (q[..., 0] + z, q[..., 1]))
    s.add('arm', (570, 480, 250, 380), np.linspace(0, 1, 19), 13, armf, 'arm', 'arm', extra=armtex)
    # ── garments that hang free of the legs
    if k in ('02', '03', '05'):
        hem = {'02': .47, '03': .245, '05': .455}[k]; wy = {'02': 1.12, '03': 1.075, '05': 1.12}[k]; gy = np.linspace(hem, wy, 60); G = []
        for y in gy: l, r = s.front(y); zf, zb = s.side(y); G.append([(l + r) / 2, zf, zb])
        G = np.array(G); t0 = s.T(gy); G[:, 0] = np.maximum(np.minimum(G[:, 0], {'02': .29, '03': .36, '05': .30}[k]), t0[0] + .008)
        if k != '03': G[:, 1] = np.clip(G[:, 1], t0[1] + .008, .25); G[:, 2] = np.clip(G[:, 2], -.25, t0[2] - .01)
        else: w = sm(1.06, .95, gy); G[:, 1] = np.maximum(G[:, 1] * w + (t0[1] + .006) * (1 - w), t0[1] + .006); G[:, 2] = np.minimum(G[:, 2] * w + (t0[2] - .006) * (1 - w), t0[2] - .006)
        fn = table(list(G.T), gy, 2)
        def over(v, t):
            y = hem + v * (wy - hem); a, f, b = fn(y); x, z = ring(t, a, f, b, (f + b) / 2 * .7, 2.1); return np.stack([x, y + 0 * x, z], -1)
        th = {'02': (.92, 2 * PI - .92), '03': (-PI, PI), '05': (-1.5, 1.5)}[k]
        s.add('over', (570, 0, 454, 470), np.linspace(0, 1, 16), 29 if k != '05' else 17, over, 'full', 'drape', th=th)
    # ── hand skin and hair strands for the procedural pieces
    hx, hy = c['arm'][2]; patch = s.lin[int(hy) + 18:int(hy) + 44, int(hx) - 11:int(hx) + 9]; s.at[870:1014, 570:714] = cv2.GaussianBlur(cv2.resize(patch, (144, 144), interpolation=cv2.INTER_CUBIC), (0, 0), 3); s.tiles['hand'] = (570, 870, 144, 144)
    return s
# ── region ids: 1 skin 2 hair 3 outer (vest, coat, apron) 4 shirt 5 trousers/skirt 6 leather 7 accent
SEED = {'01': dict(torso=[(3, 150, 250), (3, 275, 300), (3, 860, 220), (4, 212, 260), (4, 210, 320), (7, 210, 180), (6, 205, 362), (5, 200, 395)], arm=[(4, 110, 220), (4, 82, 296), (1, 66, 370), (1, 75, 340)], leg=[(5, 1, 1)]),
 '02': dict(torso=[(3, 135, 220), (3, 300, 260), (3, 870, 230), (7, 220, 260), (7, 200, 330), (4, 200, 135), (4, 250, 140), (6, 200, 405), (6, 235, 145)], arm=[(3, 1, 1)], leg=[(5, 1, 1)], over=[(3, 1, 1)]),
 '03': dict(torso=[(4, 175, 180), (4, 214, 150), (4, 950, 200), (3, 210, 220), (3, 210, 285), (3, 175, 200)], arm=[(4, 1, 1)], over=[(3, 210, 340), (3, 200, 580), (3, 175, 420), (5, 214, 690), (5, 110, 600), (5, 950, 500), (5, 130, 560)]),
 '04': dict(torso=[(4, 200, 250), (4, 165, 300), (4, 868, 200), (3, 157, 250), (3, 250, 250), (5, 200, 380), (5, 868, 370), (1, 203, 165)], arm=[(4, 110, 220), (4, 88, 285), (1, 62, 370), (1, 72, 335)], leg=[(5, 1, 1)]),
 '05': dict(torso=[(4, 150, 190), (4, 280, 190), (4, 920, 200), (3, 215, 240), (3, 200, 300), (3, 240, 280), (1, 214, 160)], arm=[(4, 110, 220), (4, 72, 260), (1, 50, 360), (1, 62, 330)], leg=[(5, 1, 1)], over=[(3, 1, 1)])}
def regions(s):
    lab = cv2.cvtColor((np.clip(s.at, 0, 1) ** (1 / 2.2)).astype(np.float32), cv2.COLOR_RGB2LAB); lab = cv2.GaussianBlur(lab, (0, 0), 2.5); src = cv2.GaussianBlur(cv2.cvtColor(s.im.astype(np.float32), cv2.COLOR_RGB2LAB), (0, 0), 3)
    for n, (x, y, w, h) in s.tiles.items():
        if n == 'boot': s.id[y:y + h, x:x + w] = 6; continue
        if n == 'hand': s.id[y:y + h, x:x + w] = 1; continue
        sd = SEED[s.k].get(n, []); 
        if not sd: continue
        if len(sd) == 1: s.id[y:y + h, x:x + w] = sd[0][0]; continue
        q = np.stack([src[p[2], p[1]] for p in sd]); d = ((lab[y:y + h, x:x + w, None] - q) ** 2 * [.35, 1, 1]).sum(-1); r = np.array([p[0] for p in sd])[d.argmin(-1)].astype(np.uint8)
        yy = 1 - (np.arange(h) + .5) / h
        if n == 'arm':  # one cuff line, not a colour guess for every texel
            cut = {'01': .57, '04': .60, '05': .66}[s.k]; r[:] = np.where(yy[:, None] > cut, 4, 1)
        Y0, Y1 = {'torso': (.84, 1.54), 'over': ({'02': .47, '03': .245, '05': .455}.get(s.k, 0), 1.09)}.get(n, (0, 1)); Yr = (Y0 + yy * (Y1 - Y0))[:, None]; t = np.abs((np.arange(w) + .5) / w * 2 - 1)[None] * 180
        if n == 'torso':
            if s.k in ('01', '04'): r = np.where(Yr < 1.0, 5, np.where((Yr >= 1.045) & (r == 5), 4, r))
            if s.k == '01': r = np.where((Yr < 1.2) & (r == 7), 3, r); r = np.where((Yr > 1.05) & (r == 6), 3, r); r = np.where((t > 60) & (Yr > 1.045), 3, r)
            if s.k == '02': r = np.where((Yr < 1.0) & (r != 6), np.where(t < 58, 5, 3), r); r = np.where((Yr < 1.33) & (r == 4), 7, r); r = np.where((Yr > 1.1) & (r == 6) & (Yr < 1.33), 7, r); r = np.where((Yr >= 1.33) & (r == 6), 3, r); r = np.where(t > 62, 3, r)
            if s.k == '03': r = np.where((t < np.interp(Yr, [1.0, 1.1, 1.2, 1.36], [80, 80, 42, 36])) & (Yr < 1.36), 3, np.where(Yr < 1.085, 5, 4))
            if s.k == '04': r = np.where((r == 1) & (t < 25) & (Yr > 1.38), 1, np.where(Yr < 1.0, 5, 4))
            if s.k == '05': r = np.where((t < np.interp(Yr, [1.1, 1.25, 1.38], [88, 52, 42])) & (Yr < 1.38), 3, np.where(Yr < 1.03, 5, np.where((r == 1) & (t < 25) & (Yr > 1.4), 1, np.where(lab[y:y + h, x:x + w, 1] < 9, 3, 4))))
        if n == 'over': r = np.where((t < np.interp(Yr, [.45, 1.07], [52, 78])) & (Yr > .46), 3, 5)
        r = np.broadcast_to(r, (h, w)).astype(np.uint8)
        s.id[y:y + h, x:x + w] = median_filter(r, 9)
S = {k: body(k) for k in C}
# the lawman's star is modelled separately, so that only the law wears one
q = (np.clip(S['02'].at, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8); mk = np.zeros(q.shape[:2], np.uint8); cv2.circle(mk, (218, 98), 24, 1, -1); S['02'].at[:] = (cv2.inpaint(q, mk, 7, cv2.INPAINT_TELEA).astype(np.float32) / 255) ** 2.2
for s in S.values(): regions(s)
def tidy(s, name):
    """One garment, one region: specks that the colour test left inside a coat or an apron go to whatever surrounds them."""
    r = s.id.copy()
    for _ in range(3):
        for v in np.unique(r):
            if v == 0: continue
            n, lab, st, _c = cv2.connectedComponentsWithStats((r == v).astype(np.uint8), connectivity=4)
            for i in range(1, n):
                if st[i, cv2.CC_STAT_AREA] < (500 if v == 4 and name == '02' else 2600):
                    m = lab == i; ring_ = cv2.dilate(m.astype(np.uint8), np.ones((5, 5))) > 0; q = r[ring_ & ~m]; q = q[q > 0]
                    if len(q): r[m] = np.bincount(q).argmax()
    b = np.stack([gaussian_filter((r == v).astype(np.float32), 2.2) for v in range(8)]).argmax(0); s.id[:] = np.where(r > 0, np.where(b > 0, b, r), 0)
for k, s in S.items():
    if k in ('02', '05'): tidy(s, k)
q = (np.clip(S['02'].at, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8); g = q.max(-1); mk = ((g > 105) & (S['02'].id == 3)).astype(np.uint8); mk[140:] = 0; mk[:55] = 0; mk[:, 240:] = 0; mk = cv2.dilate(mk, np.ones((9, 9)))  # the pale pocket handkerchief that the projection smeared over the coat
S['02'].at[:] = (cv2.inpaint(q, mk, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255) ** 2.2; S['02'].id[(mk > 0) & (S['02'].id == 4)] = 3; S['02'].id[:135, :224][S['02'].id[:135, :224] == 7] = 3

# ── heads: y is measured from the eye line, in metres
HT = 512; UW = lambda t: np.sign(t) * np.interp(np.abs(t), [0, 1.15, PI], [0, .33, .5]) + .5; TH = lambda u: np.sign(u - .5) * np.interp(np.abs(u - .5), [0, .33, .5], [0, 1.15, PI])
Y0, Y1 = -.195, .148; lerp_ = lambda a, b, t: a + (b - a) * t
class Head:
    def __init__(h, k, clean=False, kind=None):
        h.kind = kind; s = S[k]; c = s.c; h.k, h.s, h.clean = k, s, clean; cx, ey, ny, my, chy = c['face']; h.fem = c.get('fem', False); h.sc = (chy - ey) / (.118 if not h.fem else .113); h.m = (ey - my) / h.sc; h.n = (ey - ny) / h.sc; h.ch = -(.118 if not h.fem else .113)
        h.eye0, h.eyeS = c['y'][8], c['y'][8]; ys = np.linspace(-.20, .15, 176); h.ys = ys; hat = c['hat']; ear = c['ear']; W, F, B = [], [], []
        gen = np.interp(ys, [-.2, -.135, -.122, -.105, -.085, -.06, -.03, 0, .04, .07, .095, .11, .121, .126], [.062, .056, .056, .056, .062, .069, .0735, .0755, .0755, .071, .058, .04, .016, .001]) * (.94 if h.fem else 1)
        gf = np.interp(ys, [-.2, .0, .03, .06, .09, .11, .121, .126], [.05, .085, .092, .088, .068, .045, .02, .001]); gb = np.interp(ys, [-.2, -.12, -.08, -.03, .03, .07, .1, .118, .126], [-.075, -.07, -.078, -.095, -.105, -.1, -.075, -.04, -.002])
        for i, y in enumerate(ys):
            py = int(round(h.eye0 - y * s.ppm)); r = [q for q in runs(s.m[max(0, py), 440:700] > 0) if q[1] - q[0] > 6]
            zf, zb, a = gf[i], gb[i], gen[i]
            if r:
                lo, hi = 440 + min(q[0] for q in r), 440 + max(q[1] for q in r); f, b = (hi - ear) / s.ppm, (lo - ear) / s.ppm
                brim = hat and y > .02
                if not brim and y > -.17: zf = f if y < .03 or not hat else zf; zb = max(b, -.17) if y > -.10 else zb; l, rr = s.front(y + 1.703); a = max(a, min((l + rr) / 2, .118)) if y > -.09 else a
                if y < -.125: zf = min(f, .06)
            elif not hat and y > .09: a, zf, zb = .001, .001, -.001
            W.append(a); F.append(zf); B.append(zb)
        if not hat:  # the crown closes smoothly
            tp = (h.eye0 - 13) / s.ppm; e = np.sqrt(np.clip(1 - ((ys - tp + .055) / .055).clip(0, 1) ** 2, 0, 1)); m = ys > tp - .055; W, F, B = map(np.array, (W, F, B)); i0 = np.flatnonzero(m)[0]; W[m] = W[i0] * e[m]; F[m] = F[i0] * e[m]; B[m] = B[i0] * e[m]
        h.gen = g1(gen, 1.5); h.W, h.F, h.B = g1(np.array(W), 2), g1(np.array(F), .8), g1(np.array(B), 2)
        # cheeks: the smooth face without nose, lips and chin
        n, m = h.n, h.m; P = lambda y: np.interp(y, ys, h.F); b0 = P(.026) - .004; h.base = lambda y: np.interp(y, [-.2, h.ch - .02, h.ch + .004, h.ch + .02, m, n, 0, .026, .05, .15], [P(-.2), P(h.ch - .02), P(h.ch + .004), P(h.ch + .02) - .004, P(m) - .010, (P(m) + b0) / 2 - .004, b0 - .010, b0, P(.05), P(.15)])
        h.top = ys[np.flatnonzero(h.W > .004)[-1]]
    def pos(h, v, t):
        y = Y0 + v * (h.top - Y0); yy = np.interp(y, h.ys, h.W); g = np.interp(y, h.ys, h.gen); zf, zb, b = np.interp(y, h.ys, h.F), np.interp(y, h.ys, h.B), h.base(y); at = np.abs(t)
        a = g + (yy - g) * sm(.9, 1.35, at) if True else yy; zm = np.where(y > -.1, -.006, -.008 + 0 * y); p = 2.35 - .25 * sm(-.05, -.11, y)
        x, z = ring(t, a, np.minimum(b, zf + .02), zb, zm, p); x = np.where(at < 1.4, np.sign(t) * np.minimum(np.abs(x), np.abs(np.sin(t)) * 9), x); f = np.cos(t) > 0
        n, m, c = h.n, h.m, h.ch; ax = np.abs(x); d = zf - b
        w = np.interp(y, [c - .02, c, c + .02, m - .012, m, m + .012, n - .004, n + .004, n + .014, -.004, .02, .05], [.05, .03, .026, .024, .026, .02, .0175, .0165, .0125, .0085, .02, .06])
        z = z + np.where(f, d * np.exp(-(ax / w) ** 2 * np.where((y > n - .008) & (y < .004), 1.0, .8)), 0)
        z = z + np.where(f, -.0075 * np.exp(-((ax - .032) / .0155) ** 2 - ((y - .001) / .012) ** 2) + .0045 * np.exp(-((ax - .032) / .0095) ** 2 - ((y + .0005) / .0062) ** 2) + .0035 * np.exp(-((ax - .03) / .02) ** 2 - ((y - .019) / .007) ** 2), 0)
        z = z + np.where(f, .003 * np.exp(-((ax - .012) / .0055) ** 2 - ((y - n - .005) / .006) ** 2), 0)
        ear = np.exp(-((z + .004) / .013) ** 2 - ((y + .012) / .024) ** 2) * (at > 1.0) * (at < 2.2) * (yy - g < .02); x = x + np.sign(t) * ear * .012
        return np.stack([x, y + 0 * x, z], -1)
    def bake(h):
        H = HT; uu, vv = np.meshgrid((np.arange(H) + .5) / H, 1 - (np.arange(H) + .5) / H); t = TH(uu); p = h.pos(vv, t); e = 2e-3; n = np.cross(h.pos(vv, t + e) - h.pos(vv, t - e), h.pos(np.clip(vv + e, 0, 1), t) - h.pos(np.clip(vv - e, 0, 1), t)); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
        s, c = h.s, h.s.c; cx, ey, *_ = c['face']; x, y, z = p[..., 0], p[..., 1], p[..., 2]; full = cv2.imread(os.path.join(SRC, [q for q in os.listdir(SRC) if q.startswith(h.k)][0])).astype(np.float32)[..., ::-1] / 255; L = full ** 2.2
        wx, wy = x.copy(), y.copy()
        if h.kind:  # the same skull, other features: eyes, brows, nose and lips are resized in place
            E, BR, NW, MX, MY = {'young': (.92, .004, 1.10, 1.07, .84), 'elder': (1.07, -.0025, .96, .95, 1.22), 'broad': (1.03, .0015, .86, .90, .76)}[h.kind]; sx = np.sign(x); ex, eyy = np.abs(x) - .032, y - .001
            k = np.exp(-(ex / .021) ** 4 - (eyy / .0125) ** 4); wx += sx * ex * (E - 1) * k; wy += eyy * (E - 1) * k
            wy -= BR * np.exp(-((np.abs(x) - .034) / .026) ** 4 - ((y - .021) / .012) ** 2)
            k = np.exp(-(x / .022) ** 4 - ((y - h.n - .006) / .016) ** 4); wx += x * (NW - 1) * k
            k = np.exp(-(x / .034) ** 4 - ((y - h.m) / .016) ** 4); wx += x * (MX - 1) * k; wy += (y - h.m) * (MY - 1) * k
        if h.kind == 'broad': wx = -wx
        F = samp(L, cx + wx * h.sc, ey - wy * h.sc); Sd = samp(s.lin, c['ear'] + z * s.ppm, h.eye0 - y * s.ppm); Bk = samp(s.lin, s.back + x * s.ppm, h.eye0 - y * s.ppm); fr = samp(s.lin, c['cx'] - x * s.ppm, h.eye0 - y * s.ppm)
        at = np.abs(t); m = (at < .8) & (y > -.09) & (y < .02); g = np.median(F[m], 0) / np.median(Sd[(at > 1.0) & (at < 1.35) & (y > -.07) & (y < 0)], 0); g = np.clip(g, .75, 1.35); Sd, Bk = Sd * g, Bk * g
        wf = sm(1.32, .92, at + sm(-.02, .03, y) * .12); wb = sm(1.95, 2.35, at); o = F * wf[..., None] + (1 - wf)[..., None] * (Sd * (1 - wb)[..., None] + Bk * wb[..., None])
        hair = np.array(c['hair'], np.float32) / 255; rng = np.random.default_rng(int(h.k)); st = gaussian_filter(rng.normal(size=(H, H)), (26, .8), mode='wrap'); st = st / st.std(); st2 = gaussian_filter(rng.normal(size=(H, H)), (60, 2.2), mode='wrap'); st2 /= st2.std(); strands = (hair ** 2.2)[None, None] * np.clip(1 + .42 * st + .28 * st2, .15, 2.6)[..., None]
        rid = np.ones((H, H), np.uint8); pores = gaussian_filter(rng.normal(size=(H, H)), 1.0); pores /= pores.std(); blot = gaussian_filter(rng.normal(size=(H, H)), 14); blot /= blot.std()
        def forehead():
            q = o[(y > -.05) & (y < -.018) & (at < .75) & (np.abs(x) > .028)]; return np.median(q, 0) * (1.0 + .05 * pores + .07 * blot - 1.6 * np.exp(-((y - .056) / .0012) ** 2) * .03)[..., None]
        if c['hat']:  # what the hat hid: brow skin from below its shadow, hair above
            lim = {'01': .034 + .003 * np.sin(x * 210) + .002 * st2, '04': .046}[h.k]; yr = np.where(y > lim, 2 * lim - y, y); F2 = samp(L, cx + x * h.sc, ey - np.clip(yr, .028, 1) * h.sc) if h.k == '04' else o * 0 + forehead(); k = sm(lim - .008, lim + .002, y) * wf; o = o * (1 - k[..., None]) + F2 * 1.12 * k[..., None]
            line = .066 + .012 * np.cos(x * 34) - .10 * sm(.75, 1.25, at) + st2 * .0022; sideh = {'01': (at > 1.28) & (y > -.03), '04': (at > 1.5) & (y > -.02)}[h.k] & (y > .022 - .0 * y); k = np.maximum(sm(line - .004, line + .004, y), sideh * 1.0); k = gaussian_filter(k, 1.2); o = o * (1 - k[..., None]) + strands * k[..., None]
        lum = o @ np.array([.21, .72, .07]); sk = np.median(o[(at < .7) & (y > -.05) & (y < -.01) & (np.abs(x) > .028)], 0); hl = hair ** 2.2 
        lo = np.log(np.maximum(o, 1e-3)); dsk = np.abs(lo - np.log(sk)) @ np.array([.5, 1, .8]); dh = np.abs(lo - np.log(np.maximum(hl, 2e-3))) @ np.array([.5, 1, .8]); ishair = gaussian_filter((dh < dsk * {'02': 1.0, '04': .72}.get(h.k, .95)).astype(float), 2.5) > .5
        fz = (at < .95) & (y > h.ch) & (y < .034); beardy = fz & (y < h.n + .003); eyes = (np.abs(np.abs(x) - .032) < .021) & (np.abs(y - .001) < .0095) & (at < 1); brow = fz & (y > .009) & (y < .034)
        rid[ishair & (y > h.ch - .01) & ~((y < .009) & fz & ~beardy)] = 2; rid[(y < -.10) & (at > 1.2)] = 1; rid[eyes] = 1; mouth = (np.abs(x) < .026) & (np.abs(y - h.m) < .0065) & (at < 1); rid[mouth & (rid != 2)] = 1
        if c['hat']: rid[k > .5] = 2
        if h.k == '02': rid[(at < 1.25) & (y > .034)] = 1
        if h.k in ('03', '05', '02'): rid[(at > 1.9) & (y > -.085)] = 2
        if h.clean:  # shaved: skin colour diffused in from the cheeks, with fine pores and a trace of stubble
            far = {'01': 1.42, '02': .78, '04': .86, '05': .95}[h.k] + .05 * blot; low = h.ch - .03 if h.k != '02' else h.m - .035; zone = (at < far) & (y < h.n + .0015 - .012 * sm(.25, .9, at) * (h.k != '01')) & (y > low + .004 * blot) & ~((np.abs(x) < .025) & (np.abs(y - h.m) < .0062))
            if h.k == '01': zone |= (at < far) & (at > .75) & (y < -.018 - .02 * sm(1.1, .75, at)) & (y > h.ch - .03)
            zone = cv2.dilate(zone.astype(np.uint8), np.ones((5, 5))); q = (np.clip(o, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); keep = gaussian_filter(zone.astype(float), 5)[..., None]
            D = 128; z8 = cv2.resize(zone, (D, D), interpolation=cv2.INTER_NEAREST) > 0; side = cv2.resize((at > 1.2).astype(np.uint8), (D, D), interpolation=cv2.INTER_NEAREST) > 0; q8 = cv2.resize(q.astype(np.float32), (D, D), interpolation=cv2.INTER_AREA); sk8 = np.median(q[(at < .8) & (at > .3) & (y > -.045) & (y < -.018)], 0).astype(np.float32); f8 = np.where(z8[..., None], sk8, q8); f8[side & ~z8] = sk8 * .9
            for _ in range(900): b8 = cv2.blur(f8, (3, 3)); f8 = np.where(z8[..., None], b8, f8)
            f = cv2.resize(f8, (H, H), interpolation=cv2.INTER_CUBIC); f = f * .7 + (sk8 * 1.02) * .3; shade = 1 - .12 * np.exp(-((y - h.m + .013) / .007) ** 2) * (np.abs(x) < .024) - .22 * sm(h.ch + .022, h.ch - .012, y) - .10 * sm(.7, 1.4, at) - .10 * np.exp(-((np.abs(x) - .036 + (y - h.n) * .5) / .006) ** 2) * (y < h.n + .003) * (y > h.m - .012); nf = np.exp(-(x / .005) ** 2) * (y > h.m + .006) * (y < h.n - .004); f = f * (shade + .028 * pores + .035 * blot - .06 * nf)[..., None]
            stub = np.exp(-((y - h.m) / .05) ** 2) * (.05 + .03 * np.clip(gaussian_filter(rng.normal(size=(H, H)), .7) * 2, -1, 1)); f = f * (1 - stub[..., None] * np.array([1.3, 1, .7])); q = q * (1 - keep) + f * keep
            o = (np.clip(q, 0, 255) / 255) ** 2.2; rid[(zone > 0)] = 1; rid[mouth] = 1
        if h.kind:
            fc = (sm(1.15, .85, at) * sm(h.ch - .012, h.ch + .004, y) * sm(.062, .05, y) * (gaussian_filter((rid != 2).astype(float), 3)))[..., None]; g8 = (np.clip(o, 0, 1) ** (1 / 2.2)).astype(np.float32); mole = ((np.abs(np.abs(x) - .0572) < .0045) & (np.abs(y + .0272) < .0045) & (at < 1.2)).astype(np.uint8)
            if h.kind == 'young': g8 = cv2.inpaint((g8 * 255).astype(np.uint8), mole, 5, cv2.INPAINT_TELEA).astype(np.float32) / 255
            soft = cv2.bilateralFilter(g8, 11, .09, 7); fine_ = g8 - cv2.GaussianBlur(g8, (0, 0), 5)
            keepf = np.exp(-((np.abs(x) - .032) / .019) ** 4 - ((y - .003) / .013) ** 4) + np.exp(-(x / .026) ** 4 - ((y - h.m) / .009) ** 4); keepf = np.clip(keepf, 0, 1)[..., None]
            if h.kind == 'young':
                r2 = np.random.default_rng(7); dots = np.zeros((H, H), np.float32); ii = np.argwhere((at < .9) & (y > -.045) & (y < .012) & (np.abs(np.abs(x) - .026) < .026)); ii = ii[r2.integers(0, len(ii), 260)]
                for (a_, b_) in ii: cv2.circle(dots, (int(b_), int(a_)), 1, float(r2.uniform(.12, .5)), -1, cv2.LINE_AA)
                g9 = soft + .007 * pores[..., None] - cv2.GaussianBlur(dots, (0, 0), .8)[..., None] * np.array([.10, .17, .19]); g9 = g9 * np.array([1.05, 1.01, .985]); lipk = np.exp(-(x / .024) ** 4 - ((y - h.m) / .0085) ** 2)[..., None]; g9 = g9 * (1 - lipk * np.array([-.03, .12, .08]))
            elif h.kind == 'elder':
                g9 = soft + fine_ * 1.05 + .008 * pores[..., None]
                def line(x0, y0, x1, y1, w, a, bow=0.0): tt = np.clip(((np.abs(x) - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1); return a * np.exp(-(((np.abs(x) - x0 - tt * (x1 - x0) - bow * np.sin(tt * 3.14)) ** 2 + (y - y0 - tt * (y1 - y0)) ** 2) / w ** 2)) * np.sin(np.clip(tt * 2.8 + .17, 0, 3.14))
                cr = line(.019, h.n + .004, .031, h.m - .004, .0016, .16, .003) + line(.026, h.m - .003, .029, h.m - .02, .0014, .11) + sum(line(.049, .003 + q_ * .004, .062, .006 + q_ * .008, .0008, .1) for q_ in (-1, 0, 1)) + line(.022, -.0095, .043, -.0105, .0013, .12, 0) + sum(np.exp(-((y - .036 - q_ * .008 - .001 * np.sin(x * 90 + q_)) / .0008) ** 2) * (np.abs(x) < .042) * .075 for q_ in (0, 1, 2)) + line(.006, .012, .008, .028, .001, .1)
                g9 = g9 * (1 - cr[..., None]) * np.array([1.0, .985, .97])
            else: g9 = soft * .6 + g8 * .4 + .015 * pores[..., None]; lipk = np.exp(-(x / .026) ** 4 - ((y - h.m) / .0105) ** 2)[..., None]; g9 = g9 * (1 - lipk * np.array([.06, .16, .12]))
            g9 = g9 * (1 - keepf * .75) + g8 * keepf * .75 if h.kind != 'broad' else g9; o = np.clip(g8 * (1 - fc) + g9 * fc, 0, 1) ** 2.2
        for v, lim_ in ((2, 420), (1, 160)):  # specks of beard on clean skin and of skin in the hair
            n_, lab, st_, _c = cv2.connectedComponentsWithStats((rid == v).astype(np.uint8), connectivity=8)
            for i_ in range(1, n_):
                if st_[i_, cv2.CC_STAT_AREA] < lim_: rid[lab == i_] = 3 - v
        # the oval of the face is skin; hair there is only brows, moustache and beard
        browz = (np.abs(np.abs(x) - .034) < .023) & (np.abs(y - .021 - .1 * (.03 - np.abs(x)) * (np.abs(x) > .03)) < .0095)
        oval = (at < (1.24 if h.k == '05' else .98) - (.5 if h.k == '05' else .25) * sm(.02, .055, y)) & (y > h.n + .004) & (y < .05 + .004 * st2); rid[oval & (rid == 2) & ~browz] = 1
        if h.k == '05':  # dark hair on dark skin: the hairline is drawn, not guessed
            up = np.where(at < .8, .05 + .004 * st2, np.where(at < 1.32, lerp_(.05, -.022, sm(.8, 1.08, at)) + .002 * st2, -.075)); keep_ = (rid == 2) & (at < .98) & (y < h.n + .003); rid[(y > h.ch - .01) & ~browz] = 1; rid[(y > up)] = 2; rid[keep_] = 2; rid[(at > 1.36) & (at < 1.72) & (y < .012) & (y > -.045)] = 1
        if h.clean or h.fem: rid[(rid == 2) & (at < 1.0) & (y < h.n + .002)] = 1
        nk = sm(-.118, -.134, y)[..., None]
        if h.fem: rid[(y < -.125)] = 4
        else: base = np.median(o[(at < .7) & (y > -.05) & (y < -.01) & (np.abs(x) > .028)], 0); o = o * (1 - nk) + base * (.62 + .04 * pores + .06 * blot - .12 * sm(.8, 2, at))[..., None] * nk; rid[y < -.13] = 1
        rid = median_filter(rid, 5); return np.clip(o, 0, 1), rid
    def mesh(h):  # rows around the lip line are doubled, so the jaw can open
        m, n, c = h.m, h.n, h.ch; ys = [Y0, -.17, -.145, -.13, c - .004, c + .003, c + .012, c + .024, m - .015, m - .008, m - .0035, m - .0002, m + .0002, m + .004, m + .009, (m + n) / 2 + .003, n - .003, n + .003, n + .009, n + .017, -.019, -.012, -.0065, -.002, .002, .0065, .012, .019, .027, .038, .052, .066, .08, .093, h.top - .02, h.top - .010, h.top - .004, h.top]; ys = np.array(sorted(ys)); keep = [i for i in range(len(ys)) if ys[i] <= h.top]; ys = ys[keep]
        t = np.concatenate([np.linspace(0, .62, 9), [.74, .88, 1.03, 1.18, 1.32, 1.46, 1.6, 1.78, 2.05, 2.4, 2.77, PI]]); t = np.concatenate([-t[:0:-1], t]); g_t, g_v = np.meshgrid(t, (ys - Y0) / (h.top - Y0)); p = h.pos(g_v, g_t); i = int(np.argmin(np.abs(ys - (m - .0002)))); return p, np.stack([UW(g_t), 1 - g_v], -1), i
HL = [('01', 0), ('02', 0), ('03', 0), ('04', 0), ('05', 0), ('01', 1), ('02', 1), ('04', 1), ('05', 1), ('03', 0, 'young'), ('03', 0, 'elder'), ('03', 0, 'broad')]
if '--body' not in sys.argv:
    HS = [Head(q[0], bool(q[1]), q[2] if len(q) > 2 else None) for q in HL]; tex = [h.bake() for h in HS]
    if '--heads' in sys.argv:
        pal = np.array([[0, 0, 0], [230, 180, 150], [90, 50, 20]], np.uint8); cv2.imwrite(OUT + '/heads.png', np.concatenate([np.concatenate([(q[0][..., ::-1] ** (1 / 2.2) * 255).astype(np.uint8) for q in tex], 1), np.concatenate([pal[q[1]][..., ::-1] for q in tex], 1)], 0))
if __name__ == '__main__' and '--body' in sys.argv:
    v = np.concatenate([np.clip(s.at, 0, 1) ** (1 / 2.2) for s in S.values()], 1); cv2.imwrite(OUT + '/atlas.png', (v[..., ::-1] * 255).astype(np.uint8)); pal = np.array([[0, 0, 0], [230, 180, 150], [90, 50, 20], [200, 60, 60], [70, 120, 220], [70, 170, 70], [150, 100, 40], [230, 220, 60]], np.uint8)
    cv2.imwrite(OUT + '/ids.png', np.concatenate([pal[s.id][..., ::-1] for s in S.values()], 1))
if '--body' not in sys.argv and '--heads' not in sys.argv:
    # ── export: textures (layers 0-4 bodies, 5-7 heads four to a layer) and quantised grids with bone weights
    L = [np.clip(s.at, 0, 1) for s in S.values()] + [np.zeros((A, A, 3)) for _ in range(3)]; I = [s.id for s in S.values()] + [np.zeros((A, A), np.uint8) for _ in range(3)]
    for i, (c, r) in enumerate(tex): l, q = 5 + i // 4, i % 4; x, y = (q % 2) * HT, (q // 2) * HT; L[l][y:y + HT, x:x + HT] = c; I[l][y:y + HT, x:x + HT] = r
    for i in range(8):  # bleed colours into the empty space, so mipmaps never pick up black
        e = L[i].sum(-1) > 1e-4; q = distance_transform_edt(~e, return_indices=True)[1]; L[i] = L[i][q[0], q[1]]
    os.makedirs(OUT, exist_ok=True); st = np.concatenate(L, 0); cv2.imwrite(OUT + '/people.webp', (st[..., ::-1] ** (1 / 2.2) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
    cv2.imwrite(OUT + '/regions.png', np.concatenate([cv2.resize(i, (512, 512), interpolation=cv2.INTER_NEAREST) for i in I], 0) * 30, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    means = [[(np.round(L[i][I[i] == r].mean(0), 4).tolist() if (I[i] == r).sum() > 60 else None) for r in range(8)] for i in range(5)] + [[(np.round(tex[i][0][tex[i][1] == r].mean(0), 4).tolist() if (tex[i][1] == r).sum() > 60 else None) for r in range(3)] for i in range(len(HS))]
    blob, meta = [], {'body': [], 'head': [], 'mean': means}; off = 0
    def put(a):
        global off
        q = np.round(a.reshape(-1) * 16000).astype(np.int16); blob.append(q.tobytes()); o = off; off += q.size; return o
    for k in C: meta['body'].append([dict(n=p['name'], r=p['rows'], c=p['cols'], p=put(p['pos']), u=put(p['uv'])) for p in parts[k]])
    for i, h in enumerate(HS):
        p, uv, lip = h.mesh(); q = i % 4; uv = np.clip(uv, .002, .998) * .5 + [(q % 2) * .5, (q // 2) * .5]; meta['head'].append(dict(r=p.shape[0], c=p.shape[1], p=put(p), u=put(uv), lip=lip, l=5 + i // 4, y=[round(float(v), 4) for v in (h.m, h.n, h.ch, h.top)], w=round(float(np.interp(.06, h.ys, h.gen)), 4)))
    meta['hand'] = [570 / A, 870 / A, 144 / A]
    open(OUT + '/people.bin', 'wb').write(b''.join(blob)); json.dump(meta, open(OUT + '/people.json', 'w'), separators=(',', ':')); print('int16 values', off, 'files', {f: os.path.getsize(OUT + '/' + f) for f in os.listdir(OUT)})
