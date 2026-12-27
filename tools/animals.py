"""Bakes the horse and the cow of the supplied sheets into two texture layers (public/people/animals.webp).
usage: python tools/animals.py <Animals folder> public/people
Upper 800 rows: the side view, colours extended over the background. Lower 224 rows: coat, hoof and hair patches."""
import sys, os, numpy as np, cv2
from scipy.ndimage import distance_transform_edt, gaussian_filter
SRC, OUT = sys.argv[1], sys.argv[2]
def bg(im):  # the backdrop is a smooth grey: fit it and keep what differs
    lab = cv2.cvtColor(im.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); h, w = lab.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); u, v = xx / w * 2 - 1, yy / h * 2 - 1
    X = np.stack([u ** i * v ** j for i in range(4) for j in range(6)], -1).reshape(-1, 24); B = lab.reshape(-1, 3); ok = np.ones(h * w, bool); ok[(np.abs(u.ravel()) < .72) & (v.ravel() < .9)] = False
    for it in range(8):
        i = np.flatnonzero(ok)[::11]; c = np.linalg.lstsq(X[i], B[i], rcond=None)[0]; e = np.sqrt((((B - X @ c) * [.8, 1.6, 1.6]) ** 2).sum(-1)); ok = e < max(4, 14 - it * 2)
    m = (e.reshape(h, w) > 7).astype(np.uint8); m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5))), cv2.MORPH_OPEN, np.ones((3, 3)))
    n, l, st, _ = cv2.connectedComponentsWithStats(1 - m)
    for i in range(1, n):
        if st[i, 4] < 6000: m[l == i] = 1
    return m
def layer(f, box, patches):
    im = cv2.imread(os.path.join(SRC, f)); x, y, w, h = box; c = im[y:y + h, x:x + w]; m = cv2.erode(bg(c), np.ones((5, 5)))
    i = distance_transform_edt(m == 0, return_indices=True)[1]; c = c[i[0], i[1]]; out = np.zeros((1024, 1024, 3), np.uint8); out[:800] = cv2.resize(c, (1024, 800), interpolation=cv2.INTER_CUBIC)
    for k, (a, b, d, e, flat) in enumerate(patches):
        q = im[b:b + e, a:a + d].astype(np.float32)
        if flat: l = gaussian_filter(q, (24, 24, 0)); q = q / l * l.mean((0, 1))
        out[800:, k * 256:k * 256 + 256] = cv2.resize(np.clip(q, 0, 255).astype(np.uint8), (256, 224), interpolation=cv2.INTER_AREA)
    return out, m
a, ma = layer('14_Riding_Horse.png', (366, 4, 756, 580), [(760, 620, 390, 390, True), (1205, 872, 118, 80, False), (1072, 210, 30, 200, False), (470, 690, 200, 120, False)])
b, mb = layer('15_Ranch_Cattle.png', (382, 8, 808, 492), [(1165, 535, 360, 210, True), (1262, 905, 60, 80, False), (396, 330, 24, 80, False), (690, 720, 200, 140, False)])
cv2.imwrite(OUT + '/animals.webp', np.concatenate([a, b], 0), [cv2.IMWRITE_WEBP_QUALITY, 86]); print(os.path.getsize(OUT + '/animals.webp'))
for l in (a, b): print('coat mean', ((l[800:, :256].reshape(-1, 3)[:, ::-1] / 255.) ** 2.2).mean(0).round(4), 'hair', ((l[800:, 512:768].reshape(-1, 3)[:, ::-1] / 255.) ** 2.2).mean(0).round(4))
if len(sys.argv) > 3: cv2.imwrite(sys.argv[3], np.concatenate([np.concatenate([a, b], 1), cv2.resize(np.concatenate([cv2.resize(ma, (1024, 800)), cv2.resize(mb, (1024, 800))], 1), (2048, 800))[..., None].repeat(3, -1) * 255], 0)[::2, ::2])
