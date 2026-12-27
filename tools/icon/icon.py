"""Draws the program icon: a dusk over two mesas, and the bell of Last Ember. Original artwork made of plain shapes.
Usage: python tools/icon/icon.py desktop/icon.png desktop/icon.ico"""
import math, sys
from PIL import Image, ImageDraw, ImageFilter

N = 1024
def grad(stops):
    im = Image.new('RGB', (1, N)); q = im.load()
    for y in range(N):
        t = y / (N - 1)
        for (a, c), (b, d) in zip(stops, stops[1:]):
            if a <= t <= b: k = (t - a) / (b - a); q[0, y] = tuple(round(u + (v - u) * k) for u, v in zip(c, d)); break
    return im.resize((N, N))
sky = grad([(0, (38, 30, 44)), (0.34, (122, 58, 52)), (0.6, (224, 128, 62)), (0.72, (246, 190, 104)), (1, (246, 190, 104))]); d = ImageDraw.Draw(sky)
glow = Image.new('L', (N, N), 0); ImageDraw.Draw(glow).ellipse((232, 400, 792, 960), fill=170); sky.paste((255, 222, 150), (0, 0), glow.filter(ImageFilter.GaussianBlur(90)))
d.polygon([(0, 742), (60, 640), (96, 628), (120, 560), (262, 548), (300, 640), (372, 668), (420, 742)], fill=(120, 52, 44))
d.polygon([(600, 742), (668, 660), (716, 640), (748, 520), (934, 512), (962, 600), (1024, 640), (1024, 742)], fill=(98, 42, 40))
d.rectangle((0, 736, N, N), fill=(44, 30, 28)); d.polygon([(0, 800), (300, 752), (700, 770), (1024, 744), (1024, 1024), (0, 1024)], fill=(32, 23, 23))
# The bell with its yoke
def bell(dr, dx, dy, c, dark):
    for x0, x1 in ((236, 274), (750, 788)): dr.rectangle((x0 + dx, 214 + dy, x1 + dx, 880 + dy), fill=dark)
    dr.rounded_rectangle((196 + dx, 196 + dy, 828 + dx, 250 + dy), 14, fill=dark)
    l = [(512 - 34, 262), (512 + 34, 262)]; right = [(560, 292), (620, 330), (652, 400), (664, 500), (686, 610), (742, 690), (752, 726)]
    dr.polygon([(x + dx, y + dy) for x, y in [l[1], *right, *[(1024 - x, y) for x, y in reversed(right)], l[0]]], fill=c)
    dr.rounded_rectangle((264 + dx, 706 + dy, 760 + dx, 754 + dy), 20, fill=c); dr.ellipse((462 + dx, 716 + dy, 562 + dx, 816 + dy), fill=dark)
sh = Image.new('L', (N, N), 0); bell(ImageDraw.Draw(sh), 14, 20, 150, 150); sky.paste((14, 9, 10), (0, 0), sh.filter(ImageFilter.GaussianBlur(16)))
bell(d, 0, 0, (206, 154, 74), (34, 23, 22))
lit = Image.new('L', (N, N), 0); q = ImageDraw.Draw(lit); q.polygon([(430, 300), (482, 282), (446, 420), (424, 560), (396, 690), (318, 690), (366, 600), (386, 420)], fill=150); sky.paste((255, 226, 158), (0, 0), lit.filter(ImageFilter.GaussianBlur(14)))
dk = Image.new('L', (N, N), 0); q = ImageDraw.Draw(dk); q.polygon([(590, 320), (650, 400), (662, 500), (684, 610), (738, 700), (640, 700), (612, 560), (606, 420)], fill=140); sky.paste((104, 62, 34), (0, 0), dk.filter(ImageFilter.GaussianBlur(16)))
d.line([(352, 640), (672, 640)], fill=(150, 100, 48), width=9)
mask = Image.new('L', (N, N), 0); ImageDraw.Draw(mask).rounded_rectangle((16, 16, N - 16, N - 16), 190, fill=255)
out = Image.new('RGBA', (N, N), (0, 0, 0, 0)); out.paste(sky, (0, 0), mask); ImageDraw.Draw(out).rounded_rectangle((16, 16, N - 17, N - 17), 190, outline=(52, 34, 28, 255), width=14)
out.resize((512, 512), Image.LANCZOS).save(sys.argv[1], optimize=True); out.save(sys.argv[2], sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
