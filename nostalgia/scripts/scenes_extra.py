"""Specific, place-first scenes for the nostalgia format (second wave).

These replace the generic "month changing" backdrops with a single recognisable
object the line can hang on: a car radio, a porch light, a radiator, a stair,
a pegboard, a pool, an answering machine.

Imported and merged into scenes.SCENES at the bottom of scenes.py.
"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from scenes import (SS, W, H, Flakes, _arr, _big, _down, _glow, _mix, _paste_glow,
                    _to_img, _vignette)

# ------------------------------------------------------------------ helpers
_LIGHT = (255, 214, 150)


def _font(size):
    for p in ("/System/Library/Fonts/HelveticaNeue.ttc", "/System/Library/Fonts/Helvetica.ttc"):
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            continue
    return ImageFont.load_default()


def _text_c(d, xy, s, font, fill):
    """Text centred on xy."""
    box = d.textbbox((0, 0), s, font=font)
    d.text((xy[0] - (box[2] - box[0]) / 2 - box[0], xy[1] - (box[3] - box[1]) / 2 - box[1]),
           s, font=font, fill=fill)


class CarDash:
    """Inside a car at night: rain-misted glass, green radio display."""

    def __init__(self, rng):
        arr = _arr([(0.0, (6, 9, 16)), (0.30, (11, 17, 28)), (0.55, (15, 21, 33)),
                    (0.63, (8, 11, 16)), (0.66, (13, 15, 19)), (1.0, (6, 7, 9))])
        cols = [(255, 189, 116), (255, 222, 176), (176, 201, 228), (255, 170, 110), (208, 196, 160)]
        for i in range(11):
            cx = rng.uniform(0, W) if i > 1 else (W * 0.16 if i else W * 0.82)
            cy = rng.uniform(0.12, 0.52) * H
            arr = _glow(arr, cx, cy, rng.uniform(40, 130), rng.uniform(28, 80),
                        cols[i % len(cols)], rng.uniform(0.18, 0.42))
        arr = _vignette(arr, 0.55, 2.0)
        base = _to_img(arr)
        im, d = _big(base)

        # dash mass
        d.rounded_rectangle([-30 * SS, H * SS * 0.655, W * SS + 30 * SS, H * SS * 1.06],
                            radius=120 * SS, fill=(11, 12, 15))
        d.arc([-30 * SS, H * SS * 0.62, W * SS + 30 * SS, H * SS * 0.72],
              start=200, end=340, fill=(29, 31, 37), width=4 * SS)
        # radio face
        rx0, rx1, ry0, ry1 = W * SS * 0.255, W * SS * 0.745, H * SS * 0.735, H * SS * 0.845
        d.rounded_rectangle([rx0, ry0, rx1, ry1], radius=16 * SS, fill=(19, 21, 25))
        d.rounded_rectangle([rx0, ry0, rx1, ry0 + 6 * SS], radius=8 * SS, fill=(37, 40, 46))
        # display
        sx0, sy0, sx1, sy1 = W * SS * 0.32, H * SS * 0.757, W * SS * 0.68, H * SS * 0.812
        d.rounded_rectangle([sx0, sy0, sx1, sy1], radius=6 * SS, fill=(7, 24, 17))
        f = _font(int(27 * SS))
        _text_c(d, ((sx0 + sx1) / 2, (sy0 + sy1) / 2), "TRACK 7", f, (111, 216, 150))
        # small side glyph + "repeat"
        f2 = _font(int(9 * SS))
        _text_c(d, (sx1 - 26 * SS, sy0 + 16 * SS), "REP", f2, (54, 110, 78))
        # buttons + knobs
        for i in range(6):
            bx = rx0 + (30 + i * 25) * SS
            d.rounded_rectangle([bx, H * SS * 0.822, bx + 19 * SS, H * SS * 0.834],
                                radius=3 * SS, fill=(60, 63, 70))
        d.ellipse([rx1 - 62 * SS, H * SS * 0.816, rx1 - 22 * SS, H * SS * 0.856], fill=(34, 36, 41))
        # steering-wheel arc, bottom left foreground
        d.arc([-120 * SS, H * SS * 0.80, W * SS * 0.44, H * SS * 1.45], start=272, end=352,
              fill=(8, 9, 11), width=46 * SS)
        # roof / A-pillars = windshield frame
        d.polygon([(0, 0), (W * SS, 0), (W * SS, H * SS * 0.055), (0, H * SS * 0.055)], fill=(6, 7, 10))
        d.polygon([(0, 0), (W * SS * 0.085, 0), (W * SS * 0.012, H * SS * 0.70), (0, H * SS * 0.70)],
                  fill=(6, 7, 10))
        d.polygon([(W * SS, 0), (W * SS * 0.915, 0), (W * SS * 0.988, H * SS * 0.70), (W * SS, H * SS * 0.70)],
                  fill=(6, 7, 10))
        # rear-view mirror
        d.rectangle([W * SS * 0.492, 0, W * SS * 0.508, H * SS * 0.07], fill=(8, 9, 11))
        d.rounded_rectangle([W * SS * 0.40, H * SS * 0.055, W * SS * 0.60, H * SS * 0.102],
                            radius=14 * SS, fill=(10, 11, 14))
        d.rounded_rectangle([W * SS * 0.408, H * SS * 0.062, W * SS * 0.592, H * SS * 0.094],
                            radius=9 * SS, fill=(19, 23, 30))
        # dash vents + gauge binnacle
        d.rounded_rectangle([W * SS * 0.44, H * SS * 0.698, W * SS * 0.56, H * SS * 0.722],
                            radius=8 * SS, fill=(15, 16, 19))
        for k in range(5):
            d.line([(W * SS * (0.46 + k * 0.02), H * SS * 0.702), (W * SS * (0.46 + k * 0.02), H * SS * 0.718)],
                   fill=(6, 7, 9), width=3 * SS)
        for gx in (0.20, 0.30):
            d.arc([W * SS * (gx - 0.045), H * SS * 0.762, W * SS * (gx + 0.045), H * SS * 0.822],
                  start=200, end=340, fill=(196, 160, 96), width=4 * SS)
        base = _down(im)
        self.base = base
        self.flakes = None
        self.streaks = [dict(x=rng.uniform(0, W), y=rng.uniform(0, H * 0.62),
                             l=rng.uniform(30, 110), v=rng.uniform(26, 70),
                             w=rng.choice([1, 2, 2])) for _ in range(56)]
        self.phase = rng.uniform(0, 6.28)

    def draw(self, img, t):
        # a streetlight sweeps past every ~5 s
        cycle = (t + self.phase) % 5.2
        if cycle < 1.9:
            k = cycle / 1.9
            x = -240 + k * (W + 480)
            _paste_glow(img, x, H * 0.36, 420, (255, 198, 126), 0.30 * math.sin(math.pi * k))
        d = ImageDraw.Draw(img)
        for st in self.streaks:
            y = (st["y"] + st["v"] * t) % (H * 0.63)
            d.line([(st["x"], y), (st["x"] - 2, y + st["l"])], fill=(98, 112, 136), width=st["w"])


class PorchLight:
    """A porch at night: one warm fixture, snow on the steps."""

    def __init__(self, rng):
        arr = _arr([(0.0, (7, 11, 20)), (0.35, (13, 20, 32)), (0.62, (21, 28, 38)),
                    (0.86, (33, 36, 42)), (1.0, (20, 22, 25))])
        arr = _glow(arr, W * 0.42, H * 0.30, W * 0.30, H * 0.16, (255, 195, 118), 0.36)
        arr = _vignette(arr, 0.50, 2.1)
        base = _to_img(arr)
        im, d = _big(base)

        # clapboard wall, right of the frame
        d.rectangle([W * SS * 0.30, H * SS * 0.10, W * SS, H * SS * 0.95], fill=(32, 39, 49))
        for y in range(int(H * SS * 0.12), int(H * SS * 0.95), 46 * SS):
            d.line([(W * SS * 0.30, y), (W * SS, y)], fill=(24, 30, 39), width=5 * SS)
        # door
        dx0, dx1, dy0, dy1 = W * SS * 0.50, W * SS * 0.80, H * SS * 0.33, H * SS * 0.865
        d.rectangle([dx0 - 16 * SS, dy0 - 22 * SS, dx1 + 16 * SS, dy1], fill=(54, 62, 72))
        d.rectangle([dx0, dy0, dx1, dy1], fill=(96, 108, 120))
        # door glass
        gx0, gx1, gy0, gy1 = dx0 + 30 * SS, dx1 - 30 * SS, dy0 + 40 * SS, dy0 + 420 * SS
        d.rectangle([gx0, gy0, gx1, gy1], fill=(28, 38, 52))
        d.line([(gx0, gy0 + 40 * SS), (gx1 * 0.6, gy1)], fill=(48, 64, 84), width=12 * SS)
        # door panels
        d.rectangle([dx0 + 30 * SS, gy1 + 34 * SS, dx1 - 30 * SS, dy1 - 40 * SS],
                    outline=(70, 80, 92), width=4 * SS)
        # knob
        d.ellipse([dx1 - 70 * SS, H * SS * 0.61, dx1 - 36 * SS, H * SS * 0.63], fill=(201, 169, 108))
        # house number
        f = _font(int(26 * SS))
        _text_c(d, (W * SS * 0.415, H * SS * 0.385), "14", f, (206, 194, 168))
        # fixture
        fx, fy = W * SS * 0.415, H * SS * 0.285
        d.rectangle([fx - 16 * SS, fy - 12 * SS, fx + 16 * SS, fy + 52 * SS], fill=(18, 20, 24))
        d.rounded_rectangle([fx - 46 * SS, fy + 6 * SS, fx + 46 * SS, fy + 46 * SS], radius=10 * SS,
                            fill=(30, 32, 36))
        d.ellipse([fx - 30 * SS, fy + 4 * SS, fx + 30 * SS, fy + 48 * SS], fill=(255, 222, 158))
        # steps
        for i, (w0, y) in enumerate([(0.36, 0.845), (0.29, 0.885), (0.22, 0.928)]):
            xw = W * SS * w0
            h = H * SS * (0.05 if i < 2 else 0.10)
            d.rectangle([W * SS * 0.56 - xw, H * SS * y, W * SS * 0.56 + xw, H * SS * y + h],
                        fill=(104, 106, 108) if i % 2 == 0 else (86, 88, 92))
            d.rounded_rectangle([W * SS * 0.56 - xw, H * SS * y - 8 * SS, W * SS * 0.56 + xw, H * SS * y + 10 * SS],
                                radius=8 * SS, fill=(226, 231, 238))
        # doormat
        d.rectangle([W * SS * 0.40, H * SS * 0.872, W * SS * 0.72, H * SS * 0.900], fill=(37, 33, 30))
        d.rectangle([W * SS * 0.415, H * SS * 0.878, W * SS * 0.705, H * SS * 0.894],
                    outline=(74, 62, 50), width=3 * SS)
        # railing + post, left
        d.rectangle([W * SS * 0.17, H * SS * 0.70, W * SS * 0.215, H * SS * 0.965], fill=(44, 40, 38))
        d.rounded_rectangle([W * SS * 0.155, H * SS * 0.685, W * SS * 0.23, H * SS * 0.71],
                            radius=10 * SS, fill=(228, 233, 240))
        for i in range(4):
            x = W * SS * (0.235 + i * 0.062)
            d.rectangle([x, H * SS * 0.735, x + 11 * SS, H * SS * 0.86], fill=(26, 28, 32))
        d.line([(W * SS * 0.20, H * SS * 0.735), (W * SS * 0.50, H * SS * 0.775)],
               fill=(34, 36, 40), width=12 * SS)
        # snow cap on rail
        d.line([(W * SS * 0.20, H * SS * 0.727), (W * SS * 0.50, H * SS * 0.767)],
               fill=(228, 233, 240), width=7 * SS)
        # snowy shrub far left
        for i in range(5):
            cx = W * SS * rng.uniform(0.02, 0.16)
            cy = H * SS * rng.uniform(0.78, 0.90)
            rr = rng.uniform(50, 95) * SS
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(17, 21, 27))
            d.ellipse([cx - rr * 0.8, cy - rr * 1.05, cx + rr * 0.8, cy - rr * 0.25],
                      fill=(214, 220, 230))
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=220, speed=(34, 100), size=(0.8, 3.0), drift=-12)
        self.lamp = (W * 0.415, H * 0.292)

    def draw(self, img, t):
        self.flakes.draw(img, t)
        _paste_glow(img, self.lamp[0], self.lamp[1], 120, (255, 197, 120),
                    0.72 + 0.05 * math.sin(t * 5.1) + 0.03 * math.sin(t * 11.7))


class RadiatorWindow:
    """Ice on the window; the radiator under it; a mug on the sill."""

    def __init__(self, rng):
        arr = _arr([(0.0, (30, 34, 39)), (0.4, (37, 41, 47)), (0.7, (29, 32, 37)), (1.0, (20, 21, 24))])
        arr = _glow(arr, W * 0.50, H * 0.31, W * 0.42, H * 0.26, (206, 214, 224), 0.18)
        arr = _glow(arr, W * 0.02, H * 0.82, W * 0.30, H * 0.20, (255, 184, 112), 0.22)
        arr = _vignette(arr, 0.46, 2.1)
        base = _to_img(arr)
        im, d = _big(base)

        wx0, wx1, wy0, wy1 = W * SS * 0.26, W * SS * 0.74, H * SS * 0.13, H * SS * 0.505
        # day outside the glass
        d.rectangle([wx0, wy0, wx1, wy1], fill=(196, 205, 216))
        # blurred tree line outside
        d.rectangle([wx0, H * SS * 0.40, wx1, wy1], fill=(206, 213, 222))
        for i in range(7):
            cx = wx0 + (wx1 - wx0) * (i + 0.5) / 7
            d.rectangle([cx - 8 * SS, H * SS * 0.30, cx + 8 * SS, H * SS * 0.47], fill=(150, 160, 172))
            d.ellipse([cx - 46 * SS, H * SS * 0.42, cx + 46 * SS, H * SS * 0.50], fill=(168, 177, 188))
        # frost at the corners (staying inside the glass)
        for cx, cy, sx, sy in ((wx0, wy0, 1, 1), (wx1, wy0, -1, 1), (wx0, wy1, 1, -1), (wx1, wy1, -1, -1)):
            for k in range(6):
                d.line([(cx, cy + sy * (10 + k * 22) * SS), (cx + sx * (70 + k * 16) * SS, cy + sy * 4 * SS)],
                       fill=(232, 236, 241), width=3 * SS)
        # frame
        d.rectangle([wx0 - 26 * SS, wy0 - 26 * SS, wx1 + 26 * SS, wy1 + 26 * SS],
                    outline=(74, 72, 68), width=22 * SS)
        d.line([((wx0 + wx1) / 2, wy0), ((wx0 + wx1) / 2, wy1)], fill=(74, 72, 68), width=14 * SS)
        d.line([(wx0, (wy0 + wy1) / 2), (wx1, (wy0 + wy1) / 2)], fill=(74, 72, 68), width=14 * SS)
        # sill
        d.rectangle([wx0 - 70 * SS, wy1 + 26 * SS, wx1 + 70 * SS, wy1 + 64 * SS], fill=(92, 86, 78))
        # curtains
        for side in (0, 1):
            bx0 = (wx0 - 120 * SS) if side == 0 else (wx1 + 30 * SS)
            bx1 = bx0 + 140 * SS
            d.rectangle([bx0, wy0 - 60 * SS, bx1, wy1 + 70 * SS], fill=(64, 58, 56))
            for k in range(5):
                lx = bx0 + (bx1 - bx0) * (k + 0.5) / 5
                d.line([(lx, wy0 - 60 * SS), (lx + (10 if side == 0 else -10) * SS, wy1 + 70 * SS)],
                       fill=(50, 46, 45), width=5 * SS)
        # mug on the sill
        mx, my = W * SS * 0.57, wy1 + 26 * SS
        d.rounded_rectangle([mx, my - 74 * SS, mx + 60 * SS, my], radius=10 * SS, fill=(222, 214, 196))
        d.arc([mx + 48 * SS, my - 56 * SS, mx + 82 * SS, my - 18 * SS], -80, 90, fill=(222, 214, 196),
              width=8 * SS)
        # radiator
        rx0, rx1 = W * SS * 0.22, W * SS * 0.78
        ry0, ry1 = H * SS * 0.575, H * SS * 0.80
        for i in range(15):
            fx = rx0 + (rx1 - rx0) * i / 14
            w = 30 * SS
            d.rounded_rectangle([fx - w / 2, ry0, fx + w / 2, ry1], radius=12 * SS, fill=(102, 104, 106))
            d.rounded_rectangle([fx - w / 2 + 6 * SS, ry0 + 8 * SS, fx - w / 2 + 14 * SS, ry1 - 10 * SS],
                                radius=4 * SS, fill=(128, 130, 132))
        d.rounded_rectangle([rx0 - 40 * SS, ry1 - 26 * SS, rx1 + 40 * SS, ry1 + 6 * SS],
                            radius=10 * SS, fill=(84, 86, 88))
        # feet + inlet pipe (grounds the radiator, looks installed)
        d.rectangle([rx0 - 6 * SS, ry1 + 6 * SS, rx0 + 26 * SS, H * SS * 0.845], fill=(66, 68, 70))
        d.rectangle([rx1 - 26 * SS, ry1 + 6 * SS, rx1 + 6 * SS, H * SS * 0.845], fill=(66, 68, 70))
        d.rectangle([rx0 - 78 * SS, ry1 + 10 * SS, rx0 - 52 * SS, H * SS * 0.845], fill=(92, 92, 92))
        d.ellipse([rx0 - 84 * SS, ry1 - 34 * SS, rx0 - 48 * SS, ry1 + 2 * SS], fill=(122, 110, 94))
        # baseboard
        d.rectangle([0, H * SS * 0.822, W * SS, H * SS * 0.848], fill=(24, 25, 28))
        # bed corner, foreground: pillow + duvet
        d.rounded_rectangle([-100 * SS, H * SS * 0.865, W * SS * 0.46, H * SS * 1.10], radius=90 * SS,
                            fill=(46, 42, 40))
        d.rounded_rectangle([-60 * SS, H * SS * 0.905, W * SS * 0.20, H * SS * 0.975], radius=70 * SS,
                            fill=(186, 180, 166))
        d.rounded_rectangle([W * SS * 0.12, H * SS * 0.895, W * SS * 0.46, H * SS * 0.985], radius=60 * SS,
                            fill=(112, 102, 88))
        d.rectangle([0, H * SS * 0.975, W * SS, H * SS], fill=(14, 15, 17))
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=90, speed=(20, 55), size=(0.7, 2.2), drift=-8,
                             color=(250, 252, 255), far_color=(214, 220, 230),
                             bbox=(int(W * 0.27), int(H * 0.14), int(W * 0.73), int(H * 0.50)))

    def draw(self, img, t):
        self.flakes.draw(img, t)


class Staircase:
    """Looking up the stairs; one tread is worn brighter than the rest."""

    def __init__(self, rng):
        arr = _arr([(0.0, (17, 18, 22)), (0.4, (26, 25, 26)), (0.62, (34, 30, 28)), (1.0, (14, 13, 13))])
        arr = _glow(arr, W * 0.30, H * 0.10, W * 0.24, H * 0.18, (226, 214, 196), 0.30)
        arr = _vignette(arr, 0.5, 2.0)
        base = _to_img(arr)
        im, d = _big(base)

        # light shaft first (behind the stairs)
        d.polygon([(W * SS * 0.17, H * SS * 0.19), (W * SS * 0.33, H * SS * 0.19),
                   (W * SS * 0.62, H * SS * 0.68), (W * SS * 0.22, H * SS * 0.60)],
                  fill=(74, 64, 48))
        cx = W * SS * 0.53
        # 9 steps, bottom wide, top narrow, rising up the frame
        n = 9
        for i in range(n):
            s = i / (n - 1)                     # 0 = bottom
            y = H * SS * (0.985 - 0.44 * s)
            w = W * SS * (0.50 - 0.30 * s)
            rise = H * SS * (0.060 - 0.022 * s)
            # riser
            d.rectangle([cx - w, y - rise, cx + w, y], fill=(32 + i * 3, 28 + i * 2, 23 + i * 2))
            # tread edge (lit from above)
            d.rectangle([cx - w, y - rise - 12 * SS, cx + w, y - rise], fill=(104 + i * 3, 82 + i * 3, 60 + i * 2))
            # runner
            rw = w * 0.42
            d.rectangle([cx - rw, y - rise, cx + rw, y], fill=(70, 30, 31))
            d.rectangle([cx - rw, y - rise - 10 * SS, cx + rw, y - rise], fill=(104, 46, 44))
            # the worn step (third from the bottom)
            if i == 2:
                d.rectangle([cx - w, y - rise - 12 * SS, cx + w, y - rise], fill=(176, 136, 88))
                d.line([(cx - w, y - rise - 12 * SS), (cx + w, y - rise - 12 * SS)],
                       fill=(236, 208, 158), width=4 * SS)
                d.arc([cx - w * 0.5, y - rise - 20 * SS, cx - w * 0.05, y - rise + 8 * SS],
                      start=200, end=330, fill=(92, 70, 46), width=3 * SS)
        # banister, right side
        bx = cx + W * SS * 0.52
        d.line([(W * SS * 0.985, H * SS * 0.94), (cx + W * SS * 0.27, H * SS * 0.52)],
               fill=(40, 30, 22), width=16 * SS)
        for k in range(8):
            s = k / 7
            x = W * SS * (0.985 - 0.30 * s * 0.95)
            y = H * SS * (0.94 - 0.42 * s)
            d.line([(x, y), (x, y - 60 * SS + 34 * SS * s)], fill=(32, 26, 20), width=7 * SS)
        # newel post bottom right
        d.rectangle([W * SS * 0.95, H * SS * 0.86, W * SS * 1.0, H * SS * 1.02], fill=(36, 28, 21))
        # landing window up top left
        d.rectangle([W * SS * 0.16, H * SS * 0.045, W * SS * 0.32, H * SS * 0.19], fill=(216, 206, 190))
        d.rectangle([W * SS * 0.16, H * SS * 0.045, W * SS * 0.32, H * SS * 0.19],
                    outline=(58, 50, 42), width=10 * SS)
        d.line([(W * SS * 0.24, H * SS * 0.045), (W * SS * 0.24, H * SS * 0.19)],
               fill=(58, 50, 42), width=8 * SS)
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=70, speed=(4, 14), size=(0.6, 1.8), drift=2,
                             color=(223, 208, 176), far_color=(150, 138, 116),
                             bbox=(int(W * 0.24), int(H * 0.20), int(W * 0.74), int(H * 0.70)))

    def draw(self, img, t):
        self.flakes.draw(img, t)


class GaragePegboard:
    """A pegboard in the garage, every tool in its outline, light on the floor."""

    def __init__(self, rng):
        arr = _arr([(0.0, (150, 140, 122)), (0.30, (122, 112, 96)), (0.70, (92, 82, 68)),
                    (0.86, (76, 68, 58)), (1.0, (54, 49, 44))])
        arr = _glow(arr, W * 0.06, H * 0.62, W * 0.5, H * 0.5, (255, 222, 170), 0.34)
        arr = _vignette(arr, 0.42, 2.0)
        base = _to_img(arr)
        im, d = _big(base)

        # pegboard
        px0, px1, py0, py1 = W * SS * 0.10, W * SS * 0.90, H * SS * 0.12, H * SS * 0.70
        d.rectangle([px0, py0, px1, py1], fill=(160, 134, 94))
        for x in range(int(px0 + 24 * SS), int(px1), 38 * SS):
            for y in range(int(py0 + 24 * SS), int(py1), 38 * SS):
                d.ellipse([x, y, x + 5 * SS, y + 5 * SS], fill=(126, 104, 70))
        d.rectangle([px0, py0, px1, py1], outline=(96, 76, 50), width=12 * SS)

        def shadow(x0, y0, x1, y1):
            d.rectangle([x0 + 8 * SS, y0 + 8 * SS, x1 + 8 * SS, y1 + 8 * SS], fill=(132, 108, 72))

        # hammer, centre
        hx, hy = W * SS * 0.50, H * SS * 0.40
        shadow(hx - 10 * SS, hy - 16 * SS, hx + 10 * SS, hy + 190 * SS)
        d.rounded_rectangle([hx - 12 * SS, hy + 8 * SS, hx + 12 * SS, hy + 180 * SS], radius=8 * SS,
                            fill=(58, 38, 24))
        d.rounded_rectangle([hx - 78 * SS, hy - 22 * SS, hx + 78 * SS, hy + 26 * SS], radius=10 * SS,
                            fill=(74, 76, 80))
        d.rounded_rectangle([hx - 78 * SS, hy - 22 * SS, hx - 40 * SS, hy + 26 * SS], radius=10 * SS,
                            fill=(58, 60, 64))
        # saw, left
        sx, sy = W * SS * 0.25, H * SS * 0.30
        shadow(sx - 80 * SS, sy, sx + 66 * SS, sy + 260 * SS)
        d.polygon([(sx - 76 * SS, sy), (sx + 64 * SS, sy), (sx + 30 * SS, sy + 250 * SS)],
                  fill=(64, 66, 70))
        d.rounded_rectangle([sx - 94 * SS, sy - 16 * SS, sx + 26 * SS, sy + 40 * SS], radius=12 * SS,
                            fill=(92, 60, 34))
        # level, right
        lx, ly = W * SS * 0.72, H * SS * 0.24
        shadow(lx - 150 * SS, ly, lx + 150 * SS, ly + 44 * SS)
        d.rounded_rectangle([lx - 150 * SS, ly, lx + 150 * SS, ly + 44 * SS], radius=8 * SS,
                            fill=(196, 168, 84))
        d.ellipse([lx - 40 * SS, ly + 14 * SS, lx - 12 * SS, ly + 42 * SS], fill=(60, 100, 80))
        d.ellipse([lx + 60 * SS, ly + 14 * SS, lx + 88 * SS, ly + 42 * SS], fill=(60, 100, 80))
        # pliers hanging right of the hammer
        qx, qy = W * SS * 0.66, H * SS * 0.42
        shadow(qx - 12 * SS, qy, qx + 34 * SS, qy + 150 * SS)
        d.line([(qx, qy), (qx - 26 * SS, qy + 110 * SS)], fill=(120, 40, 30), width=14 * SS)
        d.line([(qx + 20 * SS, qy), (qx + 44 * SS, qy + 110 * SS)], fill=(120, 40, 30), width=14 * SS)
        d.line([(qx - 6 * SS, qy + 76 * SS), (qx + 30 * SS, qy + 72 * SS)], fill=(58, 60, 64), width=8 * SS)
        # screwdrivers, small row
        for k in range(4):
            ax = W * SS * (0.14 + k * 0.045)
            d.line([(ax, H * SS * 0.56), (ax, H * SS * 0.64)], fill=(172, 124, 40), width=12 * SS)
            d.line([(ax, H * SS * 0.64), (ax, H * SS * 0.70)], fill=(60, 62, 66), width=6 * SS)

        # workbench
        d.rectangle([W * SS * 0.03, H * SS * 0.70, W * SS * 0.97, H * SS * 0.775], fill=(70, 52, 36))
        d.rectangle([W * SS * 0.03, H * SS * 0.70, W * SS * 0.97, H * SS * 0.722], fill=(96, 72, 48))
        d.rectangle([W * SS * 0.03, H * SS * 0.775, W * SS * 0.97, H * SS * 0.86], fill=(52, 40, 30))
        for k in range(3):
            bx0 = W * SS * (0.08 + k * 0.30)
            d.rectangle([bx0, H * SS * 0.795, bx0 + W * SS * 0.26, H * SS * 0.835],
                        outline=(36, 28, 21), width=4 * SS)
        # paint cans on the bench
        for k, (cx, r) in enumerate([(0.14, 46), (0.23, 38)]):
            d.rectangle([W * SS * cx - r * SS, H * SS * 0.655, W * SS * cx + r * SS, H * SS * 0.70],
                        fill=(74, 74, 78) if k == 0 else (168, 164, 154))
            d.ellipse([W * SS * cx - r * SS, H * SS * 0.64, W * SS * cx + r * SS, H * SS * 0.672],
                      fill=(88, 88, 92) if k == 0 else (186, 182, 172))
        # jar of nails
        jx = W * SS * 0.83
        d.rounded_rectangle([jx, H * SS * 0.655, jx + 70 * SS, H * SS * 0.70], radius=6 * SS,
                            fill=(180, 178, 168))
        for k in range(10):
            d.line([(jx + rng.uniform(6, 60) * SS, H * SS * 0.66), (jx + rng.uniform(6, 64) * SS, H * SS * 0.695)],
                   fill=(56, 56, 60), width=3 * SS)

        # concrete floor + light patch
        d.rectangle([0, H * SS * 0.86, W * SS, H * SS], fill=(56, 55, 52))
        d.polygon([(W * SS * 0.02, H * SS * 0.86), (W * SS * 0.42, H * SS * 0.86),
                   (W * SS * 0.62, H * SS), (W * SS * 0.12, H * SS)], fill=(168, 148, 112))
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=90, speed=(3, 10), size=(0.7, 2.2), drift=6,
                             color=(245, 229, 190), far_color=(170, 156, 126),
                             bbox=(int(W * 0.05), int(H * 0.30), int(W * 0.62), int(H * 0.96)))

    def draw(self, img, t):
        self.flakes.draw(img, t)


class PoolLights:
    """An empty pool at dusk, the underwater lights just switched on."""

    def __init__(self, rng):
        arr = _arr([(0.0, (24, 30, 52)), (0.22, (42, 48, 78)), (0.34, (92, 78, 96)),
                    (0.38, (140, 108, 108)), (0.42, (50, 72, 88)), (0.72, (26, 66, 86)),
                    (0.88, (54, 70, 78)), (1.0, (38, 42, 44))])
        arr = _glow(arr, W * 0.5, H * 0.36, W * 0.6, H * 0.12, (240, 160, 120), 0.22)
        # underwater lights, four warm-cool spots
        for i, cx in enumerate((0.22, 0.42, 0.60, 0.78)):
            arr = _glow(arr, W * cx, H * 0.72, 120, 80, (110, 220, 230), 0.42)
        arr = _vignette(arr, 0.42, 2.0)
        base = _to_img(arr)
        im, d = _big(base)

        # star field
        for i in range(110):
            x, y = rng.uniform(0, W) * SS, rng.uniform(0.02, 0.34) * H * SS
            r = rng.uniform(0.6, 1.6) * SS
            d.ellipse([x - r, y - r, x + r, y + r], fill=(206, 210, 226))
        # tree line
        tl = []
        x = -20
        while x < W * SS + 20:
            tl.append((x, H * SS * 0.375 - rng.uniform(30, 130) * SS))
            x += rng.uniform(26, 60) * SS
        d.polygon(tl + [(W * SS + 20, H * SS * 0.39), (-20, H * SS * 0.39)], fill=(13, 18, 24))
        # pool coping (far edge)
        d.rectangle([0, H * SS * 0.385, W * SS, H * SS * 0.425], fill=(146, 148, 146))
        # pool edge at the bottom
        d.rectangle([0, H * SS * 0.88, W * SS, H * SS], fill=(92, 92, 90))
        # lane rope across the pool
        ry = H * SS * 0.655
        d.line([(W * SS * 0.06, ry), (W * SS * 1.0, ry - 24 * SS)], fill=(206, 204, 190), width=5 * SS)
        for k in range(12):
            bx = W * SS * (0.05 + k * 0.082)
            by = ry - (bx - W * SS * 0.06) * (24 * SS) / (W * SS * 0.94)
            d.ellipse([bx - 16 * SS, by - 16 * SS, bx + 16 * SS, by + 16 * SS],
                      fill=(240, 240, 232) if k % 2 == 0 else (204, 78, 60))
        # ladder (left)
        for k in (0.10, 0.145):
            d.line([(W * SS * k, H * SS * 0.405), (W * SS * k, H * SS * 0.575)], fill=(176, 180, 184), width=10 * SS)
        for yy in (0.455, 0.515):
            d.line([(W * SS * 0.098, H * SS * yy), (W * SS * 0.148, H * SS * yy)], fill=(176, 180, 184), width=8 * SS)
        # diving board (right)
        d.rectangle([W * SS * 0.66, H * SS * 0.405, W * SS * 1.02, H * SS * 0.44], fill=(176, 178, 176))
        d.rectangle([W * SS * 0.84, H * SS * 0.43, W * SS * 0.90, H * SS * 0.52], fill=(64, 66, 68))
        base = _down(im)
        self.base = base
        self.bands = []
        for i in range(46):
            s = (i + 0.5) / 46
            y = H * 0.43 + (H * 0.44) * (s ** 1.4)
            self.bands.append(dict(y=y, w=rng.uniform(0.08, 0.5), ph=rng.uniform(0, 6.28),
                                   sp=rng.uniform(0.25, 0.8), ln=rng.uniform(60, 240)))
        self.rng = rng

    def draw(self, img, t):
        d = ImageDraw.Draw(img)
        for b in self.bands:
            x = (b["w"] + 0.05 * math.sin(t * b["sp"] + b["ph"])) * W
            y = b["y"] + 4 * math.sin(t * 0.5 + b["ph"])
            d.line([(x - b["ln"], y), (x + b["ln"], y)], fill=(126, 190, 206), width=2)
        for i, cx in enumerate((0.22, 0.42, 0.60, 0.78)):
            _paste_glow(img, W * cx, H * 0.72, 130, (120, 224, 236),
                        0.36 + 0.08 * math.sin(t * 1.6 + i * 1.7))


class AnsweringMachine:
    """A landline table in the hall; the little red number keeps blinking."""

    def __init__(self, rng):
        arr = _arr([(0.0, (50, 44, 38)), (0.35, (58, 51, 44)), (0.68, (44, 39, 34)),
                    (0.80, (58, 48, 38)), (1.0, (32, 26, 20))])
        arr = _glow(arr, W * 0.18, H * 0.24, W * 0.38, H * 0.30, (255, 196, 112), 0.20)
        arr = _vignette(arr, 0.48, 2.0)
        base = _to_img(arr)
        im, d = _big(base)

        # wallpaper stripes
        for x in range(0, int(W * SS), 60 * SS):
            d.rectangle([x, 0, x + 28 * SS, H * SS * 0.78], fill=(52, 46, 40))
        # picture frame
        d.rectangle([W * SS * 0.58, H * SS * 0.12, W * SS * 0.84, H * SS * 0.34],
                    outline=(96, 76, 46), width=14 * SS)
        d.rectangle([W * SS * 0.60, H * SS * 0.14, W * SS * 0.82, H * SS * 0.32], fill=(74, 86, 92))
        # wall lamp glow fixture left
        d.rectangle([W * SS * 0.10, H * SS * 0.16, W * SS * 0.115, H * SS * 0.30], fill=(40, 34, 28))
        d.polygon([(W * SS * 0.035, H * SS * 0.25), (W * SS * 0.18, H * SS * 0.25),
                   (W * SS * 0.155, H * SS * 0.155), (W * SS * 0.06, H * SS * 0.155)],
                  fill=(206, 168, 110))

        # table
        d.rectangle([W * SS * 0.10, H * SS * 0.735, W * SS * 0.94, H * SS * 0.825], fill=(58, 38, 24))
        d.rectangle([W * SS * 0.10, H * SS * 0.735, W * SS * 0.94, H * SS * 0.758], fill=(98, 66, 40))
        d.rectangle([W * SS * 0.10, H * SS * 0.825, W * SS * 0.94, H * SS * 1.02], fill=(28, 20, 14))

        # answering machine
        mx0, mx1, my0, my1 = W * SS * 0.30, W * SS * 0.68, H * SS * 0.605, H * SS * 0.745
        d.rounded_rectangle([mx0, my0, mx1, my1], radius=14 * SS, fill=(40, 40, 43))
        d.rounded_rectangle([mx0 + 14 * SS, my0 + 16 * SS, mx0 + 170 * SS, my0 + 122 * SS],
                            radius=8 * SS, fill=(18, 26, 22))
        self.led_xy = (mx0 + 70 * SS, my0 + 66 * SS)
        f_led = _font(int(40 * SS))
        self._dummy = f_led
        # speaker grille
        for i in range(6):
            d.line([(mx1 - 120 * SS, my0 + 28 * SS + i * 14 * SS), (mx1 - 34 * SS, my0 + 28 * SS + i * 14 * SS)],
                   fill=(26, 26, 28), width=5 * SS)
        # buttons
        for i in range(4):
            bx = mx0 + 40 * SS + i * 46 * SS
            d.rounded_rectangle([bx, my1 - 46 * SS, bx + 34 * SS, my1 - 18 * SS], radius=4 * SS,
                                fill=(62, 62, 66))
        # phone (right): base + handset
        px0, px1 = W * SS * 0.72, W * SS * 0.90
        d.rounded_rectangle([px0, H * SS * 0.625, px1, H * SS * 0.745], radius=12 * SS, fill=(56, 54, 52))
        d.rounded_rectangle([px0 + 16 * SS, H * SS * 0.575, px1 - 16 * SS, H * SS * 0.625], radius=22 * SS,
                            fill=(70, 68, 64))
        d.rounded_rectangle([px0 + 40 * SS, H * SS * 0.585, px1 - 40 * SS, H * SS * 0.61], radius=8 * SS,
                            fill=(38, 37, 36))
        # coiled cord
        pts = [(px1 - 10 * SS, H * SS * 0.70)]
        for k in range(12):
            pts.append((px1 + (40 + k * 8) * SS, H * SS * (0.71 + 0.006 * math.sin(k * 1.9))))
        d.line(pts, fill=(30, 30, 32), width=6 * SS, joint="curve")
        base = _down(im)
        self.base = base

    def draw(self, img, t):
        # blinking red "2"
        phase = (t % 1.6) / 1.6
        k = 0.25 + 0.75 * max(0.0, math.sin(math.pi * min(1.0, phase / 0.55)) if phase < 0.55 else 0.0)
        d = ImageDraw.Draw(img)
        x, y = self.led_xy
        f = _font(40)
        col = (int(40 + 200 * k), int(24 + 40 * k), int(20 + 20 * k))
        box = d.textbbox((0, 0), "2", font=f)
        d.text((x / SS - (box[2] - box[0]) / 2 - box[0], y / SS - (box[3] - box[1]) / 2 - box[1]),
               "2", font=f, fill=col)
        if k > 0.5:
            _paste_glow(img, x / SS, y / SS, 40, (255, 76, 40), (k - 0.4) * 0.55)


EXTRA_SCENES = {
    "car_dash": CarDash,
    "porch_light": PorchLight,
    "radiator_window": RadiatorWindow,
    "staircase": Staircase,
    "garage_pegboard": GaragePegboard,
    "pool_lights": PoolLights,
    "answering_machine": AnsweringMachine,
}
