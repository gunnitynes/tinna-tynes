"""Abstract stage-light placeholder pictures (no people): beams through haze onto an empty floor.
Run: python3 tools/placeholders.py  -> img/svid-1.jpg ... Replace them from /admin/ with real photos."""
import numpy as np
from PIL import Image, ImageFilter
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'img')
rng = np.random.default_rng(7)

def noise(h, w, scale, seed):
    r = np.random.default_rng(seed)
    small = r.random((max(2, h // scale), max(2, w // scale)))
    im = Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255

def beam(h, w, x0, y0, x1, y1, width, soft=1.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = x1 - x0, y1 - y0
    L = np.hypot(dx, dy)
    t = ((xx - x0) * dx + (yy - y0) * dy) / (L * L)
    px, py = x0 + t * dx, y0 + t * dy
    d = np.hypot(xx - px, yy - py)
    rad = width * np.clip(t, 0, 1.2) + 4
    v = np.clip(1 - d / rad, 0, 1) ** (1.6 * soft)
    v *= np.clip(t, 0, 1) ** 0.25 * np.clip((1.15 - t) / 0.25, 0, 1)
    return v

def pool(h, w, cx, cy, rx, ry):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    return np.exp(-d * 2.2)

SCENES = [
    # (w, h, beams[(x0,y0,x1,y1,width,colour)], pools[(cx,cy,rx,ry,colour)])
    (1600, 2000, [(0.5, -0.05, 0.5, 0.82, 0.30, (1.0, .78, .52))], [(0.5, .84, .34, .06, (1.0, .74, .5))]),
    (2000, 1300, [(0.15, -0.1, 0.42, 0.85, 0.22, (.55, .7, 1.0)), (0.85, -0.1, 0.58, 0.85, 0.22, (1.0, .42, .3))],
     [(0.5, .86, .2, .07, (1.0, .65, .6))]),
    (1600, 2000, [(0.9, -0.05, 0.38, 0.9, 0.26, (1.0, .9, .8))], [(0.36, .9, .26, .05, (1.0, .9, .8))]),
    (2000, 1300, [(x, -0.08, x + .02, .9, .08, (1.0, .35, .22)) for x in (.2, .36, .52, .68, .84)],
     [(0.5, .9, .5, .05, (1.0, .4, .3))]),
    (1600, 2000, [(0.5, 1.1, 0.5, 0.05, 0.34, (.6, .85, 1.0))], []),
    (2000, 1300, [(0.08, 0.45, 0.95, 0.52, 0.12, (1.0, .82, .6))], [(0.7, .82, .3, .06, (1.0, .82, .6))]),
]

for i, (w, h, beams, pools) in enumerate(SCENES, 1):
    img = np.zeros((h, w, 3), np.float32)
    haze = 0.55 + 0.45 * noise(h, w, 90, i) * noise(h, w, 60, i + 50)
    for (x0, y0, x1, y1, wd, c) in beams:
        b = beam(h, w, x0 * w, y0 * h, x1 * w, y1 * h, wd * min(w, h)) * haze
        img += b[..., None] * np.array(c, np.float32) * 0.9
    for (cx, cy, rx, ry, c) in pools:
        p = pool(h, w, cx * w, cy * h, rx * w, ry * h)
        img += p[..., None] * np.array(c, np.float32) * 0.8
    # floor line + dust
    img += (noise(h, w, 3, i + 9) > 0.985)[..., None] * img.mean(-1, keepdims=True) * 2
    img = 1 - np.exp(-img * 1.6)                    # filmic roll-off
    img += (rng.random((h, w, 1)) - 0.5) * 0.05     # grain
    img = np.clip(img, 0, 1) ** 1.05
    out = Image.fromarray((img * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    out.save(os.path.join(OUT, f'svid-{i}.jpg'), quality=82, optimize=True, progressive=True)
    print('svid-%d.jpg' % i, w, h)
