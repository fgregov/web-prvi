"""Original saloon piano pieces: composed from seeded motifs over plain functional harmony, and played by a modelled, slightly worn upright.
No existing tune, score or recording is used. usage: python compose.py <out folder>   (needs numpy, scipy and ffmpeg)"""
import sys, os, json, subprocess
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR = 32000
MAJ, MIN = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]
Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'o': (0, 3, 6, 9), '6': (0, 4, 7, 9)}
DEG = {'I': 0, 'II': 2, 'III': 4, 'IV': 5, 'V': 7, 'VI': 9, 'VII': 11, 'bVII': 10, 'bIII': 3, 'bVI': 8, '#IV': 6}
def chord(sym, key):  # e.g. "V7", "VIm", "IIm", "#IVo"
    r = sym; q = ''
    for s in ('m', '7', 'o', '6'):
        if r.endswith(s): q = s; r = r[:-1]; break
    root = (key + DEG[r]) % 12; return root, [(root + i) % 12 for i in Q[q]]
class Piece:
    def __init__(s, name, key, bpm, meter, style, seed, minor=False): s.name, s.key, s.bpm, s.meter, s.style = name, key, bpm, meter, style; s.r = np.random.default_rng(seed); s.scale = [(key + i) % 12 for i in (MIN if minor else MAJ)]; s.minor = minor; s.notes = []; s.beat = 0.0
    def put(s, b, d, m, v, h): s.notes.append((s.beat + b, d, int(m), float(np.clip(v, .15, 1)), h))
    def near(s, pcs, target, lo=60, hi=88):
        c = [m for m in range(lo, hi + 1) if m % 12 in pcs]; return min(c, key=lambda m: (abs(m - target), m))
    def step(s, m, n):
        while n: m += np.sign(n); n -= np.sign(n) if m % 12 in s.scale else 0
        return int(m)
    def left(s, bar, sym, nxt, soft):
        root, pcs = chord(sym, s.key); lo = 36 + (root - 36) % 12; lo = lo - 12 if lo > 46 else lo; fifth = lo + 7 if (lo + 7) % 12 in pcs else lo + 6; mid = sorted({s.near([p], 54, 47, 61) for p in pcs})[:3]; v = .5 if soft else .62; B = bar * s.meter
        if s.style == 'waltz':
            s.put(B, .95, lo if bar % 2 == 0 else fifth, v, 0)
            for k in (1, 2):
                for m in mid: s.put(B + k, .55, m, v * .62, 0)
        elif s.style == 'arp':
            seq = [lo, fifth, lo + 12, mid[-1], lo + 12, fifth, mid[0], mid[-1]][: int(s.meter * 2)]
            for k, m in enumerate(seq): s.put(B + k * .5, 1.1, m, v * (.85 if k == 0 else .55), 0)
        else:
            for k in range(0, int(s.meter), 2):
                m = lo if k == 0 else fifth; s.put(B + k, .8, m, v, 0)
                if s.style == 'stride' and not soft and k == 0: s.put(B + k, .8, m - 12 if m - 12 >= 29 else m + 12, v * .8, 0)
                for q in mid: s.put(B + k + 1, .42, q, v * .66, 0)
            if s.style == 'stride' and nxt and s.r.random() < .3:  # a walk into the next chord
                t = chord(nxt, s.key)[0]; t = 36 + t if t < 11 else 24 + t; s.put(B + s.meter - 1, .45, s.step(t, -2), v * .8, 0); s.put(B + s.meter - .5, .45, s.step(t, -1), v * .85, 0)
    CELLS = {'stride': [[.5, 1, .5, 1, 1], [.5, .5, 1, .5, .5, 1], [1.5, .5, 1, 1], [.5, 1, 1, .5, 1], [.5, .5, .5, .5, 1, 1], [.75, .25, 1, .75, .25, 1]], 'march': [[1, .5, .5, 1, 1], [.75, .25, .75, .25, 1, 1], [1, 1, .5, .5, 1], [.5, .5, .5, .5, 1, 1]],
             'waltz': [[1, 1, 1], [2, 1], [1.5, .5, 1], [1, .5, .5, 1], [.5, .5, .5, .5, 1]], 'arp': [[2, 1, 1], [1.5, .5, 2], [1, 1, 2], [3, 1], [1, .5, .5, 2]]}
    def cell(s):
        c = list(s.CELLS[s.style][s.r.integers(len(s.CELLS[s.style]))]); steps = [0]
        for _ in c[1:]: steps.append(int(np.clip(steps[-1] + s.r.choice([-2, -1, -1, 1, 1, 2, 3, -3], p=[.12, .2, .16, .2, .14, .08, .05, .05]), -4, 5)))
        return c, steps
    def melody(s, bar, sym, cell, reg, close, dress, soft):
        root, pcs = chord(sym, s.key); c, st = cell; b = 0.; v = .58 if soft else .74; prev = None
        base = s.near(pcs, reg)
        for i, (d, k) in enumerate(zip(c, st)):
            strong = abs(b - round(b)) < .01 and int(round(b)) % 2 == 0; m = s.step(base, k)
            if strong or d >= 1: m = s.near(pcs, m)
            if prev is not None and abs(m - prev) > 9: m = s.near(pcs, prev + np.sign(m - prev) * 5)
            if close and i == len(c) - 1: m = s.near([s.key % 12], m)
            acc = v * (1.06 if strong else .9) * (1 + .05 * s.r.standard_normal()); s.put(bar * s.meter + b, d * .92, m, acc, 1)
            if dress == 1 and (strong or d >= 1): s.put(bar * s.meter + b, d * .85, s.near([p for p in pcs if p != m % 12] or pcs, m - 4), acc * .6, 1)
            if dress == 2 and m + 12 <= 96: s.put(bar * s.meter + b, d * .85, m + 12, acc * .72, 1)
            if s.style in ('stride', 'march') and d >= 1 and s.r.random() < .16: s.put(bar * s.meter + b - .09, .1, m - 1, acc * .5, 1)
            prev = m; b += d
        return prev
    def section(s, prog, reg=74, dress=0, soft=False, seed=None):
        r0 = s.r; s.r = np.random.default_rng(seed) if seed is not None else s.r; P = prog.split(); n = len(P); A, B, C = s.cell(), s.cell(), s.cell(); form = ([A, B, A, C] * 8)[:n]
        for i, sym in enumerate(P):
            shape = [0, 2, 4, 1, 3, 5, 2, 0][i % 8]; close = i == n - 1; ce = form[i]
            if close: ce = ([s.meter - 1, 1] if s.style == 'waltz' else [s.meter / 2, s.meter / 2], [2, 0])
            s.left(i, sym, P[i + 1] if i + 1 < n else None, soft); s.melody(i, sym, ce, reg + shape - 2, close, dress, soft)
        s.beat += n * s.meter; s.r = r0
    def intro(s, syms):
        for i, y in enumerate(syms.split()):
            root, pcs = chord(y, s.key); m = s.near(pcs, 72)
            for k in range(int(s.meter)): s.put(i * s.meter + k, .5, s.near(pcs, m + [0, 3, 7, 4][k % 4]), .6, 1)
            s.put(i * s.meter, .9, 36 + (root) % 12, .6, 0)
        s.beat += len(syms.split()) * s.meter
    def end(s):
        root, pcs = chord('Im' if s.minor else 'I', s.key); V = chord('V7', s.key)[1]
        for m in {s.near([p], 67) for p in V}: s.put(0, .8, m, .66, 1)
        s.put(0, .8, 36 + (s.key + 7) % 12, .7, 0)
        for m in {s.near([p], 72) for p in pcs} | {s.near([s.key % 12], 84)}: s.put(1, 2.6, m, .7, 1)
        for m in (36 + s.key % 12, 48 + s.key % 12): s.put(1, 2.6, m, .72, 0)
        s.beat += 5
    def events(s, swing=0., rub=0.):
        q = 60 / s.bpm; r = np.random.default_rng(7); o = []
        for b, d, m, v, h in sorted(s.notes):
            f = b % 1; bb = b + (swing if abs(f - .5) < .02 else 0); t = bb * q + rub * np.sin(bb / s.meter / 4 * 2 * np.pi) * q + r.normal(0, .006) + .25; o.append((max(0, t), max(.07, d * q), m, v * (1 + r.normal(0, .04)), h))
        return sorted(o)
# ---------------------------------------------------------------- the instrument
class Upright:
    def __init__(s): s.c = {}; s.r = np.random.default_rng(3); s.out = {m: s.r.normal(0, 2.2) for m in range(20, 110)}
    def note(s, m, vb):
        if (m, vb) in s.c: return s.c[m, vb]
        v = (vb + 1) / 5; f0 = 440 * 2 ** ((m - 69 + s.out[m] / 100) / 12); T = float(np.interp(m, [28, 60, 96], [4.2, 2.6, 1.0])); t = np.arange(int(T * SR)) / SR; x = np.zeros_like(t); B = 10 ** np.interp(m, [28, 60, 96], [-3.7, -3.35, -2.3]); nk = min(26, int(.42 * SR / f0)); strings = [-1, 1, .25] if m > 44 else [-.6, .6]; det = np.interp(m, [36, 60, 84], [2.0, 4.2, 5.5])
        for k in range(1, nk + 1):
            fk = k * f0 * np.sqrt(1 + B * k * k); a = abs(np.sin(np.pi * k * .121)) / k ** (1.45 - .55 * v) * np.exp(-fk / (1400 + 4200 * v)); 
            if a < 2e-4: continue
            tau = T * .42 / (1 + .16 * k + fk / 5200)
            for i, d in enumerate(strings): x += a / len(strings) * np.sin(2 * np.pi * fk * 2 ** (d * det / 1200) * t + s.r.uniform(0, 6.3)) * (.72 * np.exp(-t / (tau * .45)) + .28 * np.exp(-t / (tau * 1.7)))
        n = int(.03 * SR); knock = s.r.normal(0, 1, n) * np.exp(-np.arange(n) / (.006 * SR)); knock = sosfilt(butter(2, [180, 1900], 'band', fs=SR, output='sos'), knock); x[:n] += knock * .16 * (.4 + v)
        x[: int(.0025 * SR)] *= np.linspace(0, 1, int(.0025 * SR)); x *= .55 + .15 * (60 - min(m, 60)) / 24; s.c[m, vb] = x.astype(np.float32); return s.c[m, vb]
    def play(s, ev):
        L = int((max(t + d for t, d, *_ in ev) + 2.4) * SR); y = np.zeros(L, np.float32)
        for t, d, m, v, h in ev:
            vb = int(np.clip(round(v * 5) - 1, 0, 4)); n = s.note(m, vb); k = int((d + .05) * SR); rel = int(.16 * SR); z = n[: k + rel].copy(); r = max(0, len(z) - k)
            if r: z[k:] *= np.exp(-np.arange(r) / (.035 * SR))
            i = int(t * SR); z = z[: L - i]; y[i:i + len(z)] += z * (v / ((vb + 1) / 5)) * (.82 if h == 0 else 1)
        r = np.random.default_rng(5); n = int(.42 * SR); ir = r.normal(0, 1, n) * np.exp(-np.arange(n) / (.07 * SR)); ir = sosfilt(butter(2, [140, 3800], 'band', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum()); wet = fftconvolve(y, ir)[:L]
        y = y + wet * .28; body = sosfilt(butter(1, [260, 1100], 'band', fs=SR, output='sos'), y); y = y + body * .5; y = sosfilt(butter(2, 7200, fs=SR, output='sos'), y); y = sosfilt(butter(1, 60, 'high', fs=SR, output='sos'), y)
        y /= np.abs(y).max(); y = np.tanh(y * 1.5) / np.tanh(1.5) * .86; f = int(.8 * SR); y[-f:] *= np.linspace(1, 0, f); return y.astype(np.float32)
def pieces():
    a = Piece('Two Bits and a Button', 5, 184, 4, 'stride', 11); a.intro('I V7'); A = 'I VI7 II7 V7 I VI7 II7 V7 I I7 IV #IVo I VI7 V7 I'; B = 'IV IV I I II7 II7 V7 V7 IV IV I VI7 II7 V7 I I'; C = 'V7 V7 I I V7 V7 I I IV #IVo I VI7 II7 V7 I I'
    for p, k in ((A, dict(seed=21)), (A, dict(seed=21, dress=1)), (B, dict(seed=22, reg=77)), (C, dict(seed=23, dress=1, reg=72)), (A, dict(seed=21, dress=2)), (B, dict(seed=24, dress=1, reg=76))): a.section(p, **k)
    a.end()
    b = Piece('Lamplight on Depot Avenue', 7, 150, 3, 'waltz', 31); b.intro('I V7'); A = 'I I VIm VIm IIm V7 I V7 I I VIm VIm IIm V7 I I'; B = 'IV IV I I II7 II7 V7 V7 IV #IVo I VI7 IIm V7 I I'; C = 'VIm VIm III7 III7 VIm VIm II7 V7 I III7 IV #IVo I V7 I I'
    for p, k in ((A, dict(seed=33)), (B, dict(seed=34, reg=77)), (A, dict(seed=33, dress=1)), (C, dict(seed=35, soft=True, reg=72)), (B, dict(seed=34, dress=1)), (A, dict(seed=33, dress=2))): b.section(p, **k)
    b.end()
    c = Piece('Letter Left Unsent', 2, 84, 4, 'arp', 41); A = 'I III7 VIm IV I V7 I V7 I III7 VIm IV IIm V7 I I'; B = 'IV I IIm VIm IV I II7 V7'
    for p, k in ((A, dict(seed=52, soft=True, reg=72)), (B, dict(seed=43, soft=True, reg=76)), (A, dict(seed=52, soft=True, dress=1, reg=74))): c.section(p, **k)
    c.end()
    d = Piece('Mule on the Stairs', 0, 208, 4, 'march', 51); d.intro('V7 V7'); A = 'I I V7 V7 V7 V7 I I I I IV IV II7 V7 I I'; B = 'VIm VIm III7 III7 VIm VIm II7 V7 I I IV #IVo I V7 I I'; C = 'IV IV I I V7 V7 I I7 IV IV I VI7 II7 V7 I I'
    for p, k in ((A, dict(seed=61)), (B, dict(seed=62, reg=72)), (A, dict(seed=61, dress=1)), (C, dict(seed=63, reg=77)), (C, dict(seed=63, dress=2, reg=72)), (B, dict(seed=62, dress=1)), (A, dict(seed=61, dress=2))): d.section(p, **k)
    d.end()
    e = Piece('Copper Dust', 9, 132, 4, 'stride', 71, True); e.intro('Im V7'); A = 'Im Im V7 V7 V7 V7 Im Im IVm IVm Im Im V7 V7 Im Im'; B = 'bIII bIII bVII bVII bVI bVI V7 V7 bIII bVII Im bVI IVm V7 Im Im'
    for p, k in ((A, dict(seed=72, reg=72)), (B, dict(seed=73, reg=76)), (A, dict(seed=72, dress=1)), (B, dict(seed=73, dress=1, reg=74))): e.section(p, **k)
    e.end()
    f = Piece('Last Round, Slow', 10, 108, 3, 'waltz', 81); A = 'I IIIm IV I IV I II7 V7 I IIIm IV I IIm V7 I I'; B = 'VIm IIIm IV I VIm IIIm II7 V7 IV #IVo I VI7 IIm V7 I I'
    for p, k in ((A, dict(seed=82, soft=True)), (B, dict(seed=83, soft=True, reg=76)), (A, dict(seed=82, dress=1, soft=True)), (B, dict(seed=84, soft=True, dress=1, reg=72))): f.section(p, **k)
    f.end()
    return [(a, .08, 0), (b, 0, .05), (c, 0, .09), (d, .03, 0), (e, .1, 0), (f, 0, .08)]
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); up = Upright(); man = []
    for i, (p, sw, rb) in enumerate(pieces()):
        ev = p.events(sw, rb); y = up.play(ev); f = f'{out}/m{i}.ogg'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '56k', '-f', 'ogg', f], input=y.tobytes(), check=True)
        man.append(dict(name=p.name, file=f'm{i}.ogg', seconds=round(len(y) / SR, 2), notes=[z for t, d, m, v, h in ev for z in (round(t * 100), max(5, round(d * 100)), m, h)])); print(p.name, man[-1]['seconds'], len(ev), 'range', min(e[2] for e in ev), max(e[2] for e in ev), os.path.getsize(f) // 1024, 'kB')
    json.dump(man, open(out + '/tracks.json', 'w'), separators=(',', ':'))
