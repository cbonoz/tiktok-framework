"""Procedural scenes for the nostalgia format.

Each scene is a 1080x1920 "single shot" that a concept plays under one line of
lowercase text.  Scenes are painted once (base) and then animated with light
per-frame particle / drift work, so a 64 s clip renders in well under a minute.

Public API:
    SCENES                dict name -> scene class
    make_scene(key, rng)  -> object with .base (RGB Image) and .draw(img, t)
    add_text(img, text)   -> draws the lowercase subtitle line onto the frame
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
SS = 2  # supersample factor for the static base painting

FONT_CANDIDATES = [
    "/System/Library/Fonts/HelveticaNeue.ttc",
    "/System/Library/Fonts/Helvetica.ttc",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
]
TEXT_COLOR = (245, 232, 184)
TEXT_SHADOW = (18, 20, 24)
TEXT_Y = 0.535          # vertical centre of the line
TEXT_MAX_W = 940


# ------------------------------------------------------------------ helpers
def _arr(stops):
    """Vertical gradient -> float32 (H,W,3). stops = [(pos, (r,g,b)), ...]."""
    ys = np.linspace(0.0, 1.0, H, dtype=np.float32)
    out = np.zeros((H, W, 3), dtype=np.float32)
    pos = [s[0] for s in stops]
    for c in range(3):
        vals = [s[1][c] for s in stops]
        out[:, :, c] = np.interp(ys, pos, vals)[:, None]
    return out


def _glow(arr, cx, cy, rx, ry, color, strength):
    """Additive elliptical glow to a float image."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = ((xx - cx) / max(rx, 1.0)) ** 2 + ((yy - cy) / max(ry, 1.0)) ** 2
    a = np.clip(1.0 - np.sqrt(d), 0.0, 1.0) ** 2 * strength
    return arr + a[..., None] * np.asarray(color, dtype=np.float32)


def _to_img(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def _big(img):
    """Upscale an RGB image to SS and return (image, draw)."""
    im = img.resize((W * SS, H * SS), Image.LANCZOS)
    return im, ImageDraw.Draw(im)


def _down(img):
    return img.resize((W, H), Image.LANCZOS)


def _mix(a, b, k):
    return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))


def _vignette(arr, strength=0.45, power=2.4):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx - W / 2) / (W / 2)
    ny = (yy - H / 2) / (H / 2)
    r = np.sqrt(nx * nx + ny * ny) / math.sqrt(2.0)
    v = 1.0 - strength * np.clip(r, 0, 1) ** power
    return arr * v[..., None]


def _grain(seed=7):
    """Three faint grain plates that cycle per frame (cheap film texture)."""
    rng = np.random.default_rng(seed)
    plates = []
    for _ in range(3):
        n = rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        n = np.repeat(np.repeat(n, 2, 0), 2, 1)
        g = (n * 5.0)[..., None]
        plates.append(np.repeat(g, 3, axis=2))
    return plates


class _Base:
    """Scene that only needs particles drifting over a painted base."""

    def __init__(self, base, flakes=None):
        self.base = base
        self.flakes = flakes

    def draw(self, img, t):
        if self.flakes is not None:
            self.flakes.draw(img, t)


class Flakes:
    """Falling snow / rain.  x, y, size, fall speed and drift are per-particle."""

    def __init__(self, rng, n=230, speed=(40, 120), size=(0.9, 3.4), drift=-18,
                 color=(248, 250, 253), far_color=(206, 214, 226), spread=None, bbox=None):
        self.color = color
        self.far_color = far_color
        self.spread = spread
        self.bbox = bbox or (0, 0, W, H)
        bx0, by0, bx1, by1 = self.bbox
        self.p = []
        for _ in range(n):
            z = rng.random() ** 1.5                     # 0 far .. 1 near
            self.p.append(dict(
                x=rng.uniform(bx0, bx1), y=rng.uniform(by0, by1),
                v=rng.uniform(*speed) * (0.45 + 0.75 * z),
                s=(size[0] + (size[1] - size[0]) * z) * rng.uniform(0.8, 1.2),
                vx=rng.uniform(drift * 0.4, drift * 1.4) * (0.4 + 0.8 * z),
                ph=rng.uniform(0, 6.283), amp=rng.uniform(3, 16) * (0.4 + 0.7 * z),
                z=z,
            ))

    def draw(self, img, t):
        d = ImageDraw.Draw(img)
        bx0, by0, bx1, by1 = self.bbox
        bw, bh = (bx1 - bx0), (by1 - by0)
        for p in self.p:
            y = by0 + ((p["y"] - by0 + p["v"] * t) % bh)
            x = bx0 + ((p["x"] - bx0 + p["vx"] * t + math.sin(t * 0.55 + p["ph"]) * p["amp"]) % bw)
            if self.spread is not None and y > self.spread:
                continue
            r = p["s"]
            if p["z"] < 0.35:
                c = self.far_color
            elif p["z"] < 0.8:
                c = self.color
            else:
                c = (255, 255, 255)
            d.ellipse((x - r, y - r, x + r, y + r), fill=c)


_GLOW_CACHE = {}


def _glow_sprite(radius, color):
    key = (radius, color)
    if key in _GLOW_CACHE:
        return _GLOW_CACHE[key]
    r = max(2, int(radius))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
    d = np.sqrt(xx * xx + yy * yy) / r
    a = np.clip(1.0 - d, 0, 1) ** 2
    rgba = np.zeros((2 * r + 1, 2 * r + 1, 4), dtype=np.uint8)
    rgba[..., 0] = color[0]
    rgba[..., 1] = color[1]
    rgba[..., 2] = color[2]
    rgba[..., 3] = (a * 255).astype(np.uint8)
    spr = Image.fromarray(rgba, "RGBA")
    _GLOW_CACHE[key] = spr
    return spr


def _paste_glow(img, x, y, radius, color, strength=1.0):
    spr = _glow_sprite(radius, color)
    if strength < 0.99:
        alpha = spr.getchannel("A").point(lambda v: int(v * strength))
        spr = spr.copy()
        spr.putalpha(alpha)
    img.paste(spr, (int(x - spr.width / 2), int(y - spr.height / 2)), spr)


# ------------------------------------------------------------------ scenes
class SnowPines:
    """Looking up through snow-heavy pine boughs into an overcast sky."""

    def __init__(self, rng):
        sky = _arr([(0.0, (176, 187, 201)), (0.28, (219, 225, 232)),
                    (0.52, (232, 236, 240)), (0.80, (194, 203, 214)),
                    (1.0, (138, 149, 164))])
        sky = _glow(sky, W * 0.52, H * 0.30, W * 0.78, H * 0.52, (255, 255, 255), 0.16)
        sky = _vignette(sky, 0.30, 2.2)
        base = _to_img(sky)
        im, d = _big(base)

        def bough(draw, x0, y0, ang, length, width, col, snow_col, n_tuft=9):
            pts_top, pts_bot = [], []
            n = 16
            for i in range(n + 1):
                s = i / n
                w = max(2.0, width * (1 - s) ** 0.85)
                cx = x0 + math.cos(ang) * length * s
                cy = y0 + math.sin(ang) * length * s
                nx, ny = -math.sin(ang), math.cos(ang)
                pts_top.append((cx + nx * w, cy + ny * w))
                pts_bot.append((cx - nx * w, cy - ny * w))
            draw.polygon(pts_top + pts_bot[::-1], fill=col)
            # needle tufts — short, dense, fanning out on both sides
            for i in range(n_tuft * 3):
                s = rng.uniform(0.03, 0.98)
                w = max(2.0, width * (1 - s) ** 0.85)
                cx = x0 + math.cos(ang) * length * s
                cy = y0 + math.sin(ang) * length * s
                for side in (-1, 1):
                    for k in range(2):
                        a2 = ang + side * rng.uniform(0.55, 1.05) + rng.uniform(-0.12, 0.12)
                        L = rng.uniform(0.05, 0.115) * length * (1 - 0.45 * s) + 8
                        ox = cx + (k - 0.5) * rng.uniform(0, 10)
                        draw.line([(ox, cy), (ox + math.cos(a2) * L, cy + math.sin(a2) * L)],
                                  fill=col, width=max(3, int(width * 0.09)))
            # snow loads sitting on the upper side
            for i in range(max(3, int(length / (170 * SS)))):
                s = rng.uniform(0.03, 0.95)
                cx = x0 + math.cos(ang) * length * s
                cy = y0 + math.sin(ang) * length * s
                w = max(2.0, width * (1 - s) ** 0.85)
                nx, ny = -math.sin(ang), math.cos(ang)
                # pick the side that points up the screen (smaller y)
                sg = -1 if ny > 0 else 1
                ox = cx + sg * nx * w * 0.75
                oy = cy + sg * ny * w * 0.75
                rx = rng.uniform(0.16, 0.34) * length * 0.35 * (1 - s * 0.35)
                ry = rx * rng.uniform(0.35, 0.55)
                draw.ellipse([ox - rx, oy - ry, ox + rx, oy + ry], fill=snow_col)

        # far boughs: hazy, lighter, slightly blurred
        far = Image.new("RGBA", im.size, (0, 0, 0, 0))
        dfar = ImageDraw.Draw(far)
        for i in range(9):
            edge = i % 4
            if edge == 0:
                x0, y0, a = rng.uniform(0, W * SS), -40, rng.uniform(0.8, 1.25)
            elif edge == 1:
                x0, y0, a = W * SS + 40, rng.uniform(0, H * SS), rng.uniform(1.9, 2.4)
            elif edge == 2:
                x0, y0, a = rng.uniform(0, W * SS), H * SS + 40, rng.uniform(-1.15, -0.7)
            else:
                x0, y0, a = -40, rng.uniform(0, H * SS), rng.uniform(-0.25, 0.3)
            bough(dfar, x0, y0, a, rng.uniform(520, 780) * SS * 0.95, rng.uniform(50, 78) * SS * 0.95,
                  (96, 112, 118, 210), (226, 232, 238, 235), n_tuft=7)
        far = far.filter(ImageFilter.GaussianBlur(3.0))
        im = Image.alpha_composite(im.convert("RGBA"), far).convert("RGB")
        d = ImageDraw.Draw(im)

        # near boughs: dark, crisp
        for i in range(11):
            edge = i % 4
            if edge == 0:
                x0, y0, a = rng.uniform(0, W * SS), -60, rng.uniform(0.75, 1.25)
            elif edge == 1:
                x0, y0, a = W * SS + 60, rng.uniform(0, H * SS), rng.uniform(1.9, 2.35)
            elif edge == 2:
                x0, y0, a = rng.uniform(0, W * SS), H * SS + 60, rng.uniform(-1.15, -0.75)
            else:
                x0, y0, a = -60, rng.uniform(0, H * SS), rng.uniform(-0.2, 0.35)
            bough(d, x0, y0, a, rng.uniform(360, 660) * SS * 0.95, rng.uniform(44, 72) * SS * 0.95,
                  (16, 27, 24), (238, 242, 246), n_tuft=10)

        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=250, speed=(38, 115), size=(0.8, 3.0), drift=-14)

    def draw(self, img, t):
        self.flakes.draw(img, t)


class SnowField:
    """Snowfield, fence posts and a far tree line under a flat winter sky."""

    def __init__(self, rng):
        sky = _arr([(0.0, (168, 179, 195)), (0.42, (214, 220, 228)),
                    (0.55, (226, 230, 235))])
        sky = _glow(sky, W * 0.62, H * 0.30, W * 0.8, H * 0.45, (255, 252, 244), 0.12)
        ground = _arr([(0.55, (226, 231, 238)), (0.72, (208, 216, 227)),
                       (0.88, (188, 199, 214)), (1.0, (166, 179, 197))])
        arr = sky.copy()
        arr[int(H * 0.55):] = ground[int(H * 0.55):]
        arr = _vignette(arr, 0.32, 2.2)
        base = _to_img(arr)
        im, d = _big(base)

        # far tree line
        tl = []
        x = -20
        while x < W * SS + 20:
            h = rng.uniform(55, 120) * SS
            tl.append((x, H * SS * 0.55 - h))
            x += rng.uniform(26, 60) * SS
        d.polygon(tl + [(W * SS + 20, H * SS * 0.55), (-20, H * SS * 0.55)], fill=(92, 108, 121))
        # a darker nearer tree line
        tl2 = []
        x = -20
        while x < W * SS + 20:
            h = rng.uniform(30, 70) * SS
            tl2.append((x, H * SS * 0.55 - h))
            x += rng.uniform(34, 90) * SS
        d.polygon(tl2 + [(W * SS + 20, H * SS * 0.55), (-20, H * SS * 0.55)], fill=(54, 67, 80))

        # fence: posts + two rails, with snow caps
        fy = H * SS * 0.64
        xs = [W * SS * f for f in (0.03, 0.21, 0.40, 0.60, 0.80, 0.99)]
        for i, px in enumerate(xs):
            top = fy - rng.uniform(120, 160) * SS
            wid = 14 * SS
            d.rectangle([px - wid, top, px + wid, fy + 60 * SS], fill=(52, 44, 40))
            d.ellipse([px - wid * 2.2, top - 22 * SS, px + wid * 2.2, top + 26 * SS],
                      fill=(240, 244, 249))
            if i < len(xs) - 1:
                qx = xs[i + 1]
                for ry in (fy - 110 * SS, fy - 55 * SS):
                    d.line([(px, ry), (qx, ry + 6 * SS)], fill=(66, 56, 50), width=9 * SS)
                    d.line([(px, ry - 6 * SS), (qx, ry)], fill=(232, 238, 244), width=6 * SS)
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=250, speed=(35, 105), size=(0.8, 3.2), drift=-22)

    def draw(self, img, t):
        self.flakes.draw(img, t)


class StreetlightSnow:
    """A single sodium lamp over an empty road, snow falling through the cone."""

    def __init__(self, rng):
        arr = _arr([(0.0, (7, 12, 22)), (0.45, (14, 22, 36)),
                    (0.72, (19, 27, 40)), (0.76, (24, 28, 33)), (1.0, (14, 16, 20))])
        arr = _glow(arr, W * 0.66, H * 0.30, W * 0.52, H * 0.36, (255, 196, 110), 0.42)
        arr = _glow(arr, W * 0.66, H * 0.30, W * 0.10, H * 0.06, (255, 232, 183), 0.85)
        arr = _vignette(arr, 0.48, 2.3)
        base = _to_img(arr)
        im, d = _big(base)

        # pole + arm
        x = int(W * SS * 0.66)
        d.rectangle([x - 12 * SS, H * SS * 0.30, x + 12 * SS, H * SS * 0.80], fill=(10, 12, 16))
        d.line([(x, H * SS * 0.30), (x - 95 * SS, H * SS * 0.285)], fill=(10, 12, 16), width=20 * SS)
        d.ellipse([x - 128 * SS, H * SS * 0.272, x - 70 * SS, H * SS * 0.30], fill=(255, 225, 160))
        # road edge lines
        d.line([(W * SS * 0.40, H * SS * 1.0), (W * SS * 0.55, H * SS * 0.76)], fill=(70, 76, 82), width=10 * SS)
        d.line([(W * SS * 0.92, H * SS * 1.0), (W * SS * 0.73, H * SS * 0.76)], fill=(70, 76, 82), width=10 * SS)
        # a little house silhouette in the dark
        hx, hy = W * SS * 0.13, H * SS * 0.70
        d.rectangle([hx, hy - 80 * SS, hx + 150 * SS, hy + 40 * SS], fill=(11, 15, 22))
        d.polygon([(hx - 16 * SS, hy - 80 * SS), (hx + 75 * SS, hy - 142 * SS),
                   (hx + 166 * SS, hy - 80 * SS)], fill=(11, 15, 22))
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=240, speed=(45, 150), size=(0.9, 3.4), drift=-10)
        self.lamp = (W * 0.66, H * 0.30)

    def draw(self, img, t):
        self.flakes.draw(img, t)


class RainWindow:
    """Rain running down a window with out-of-focus street lights behind it."""

    def __init__(self, rng):
        arr = _arr([(0.0, (11, 17, 27)), (0.5, (17, 26, 40)), (1.0, (11, 15, 22))])
        cols = [(255, 181, 104), (255, 208, 140), (168, 196, 224), (255, 160, 96), (154, 178, 206)]
        for i in range(16):
            cx, cy = rng.uniform(0, W), rng.uniform(0.12, 0.62) * H
            rad = rng.uniform(55, 150)
            col = cols[i % len(cols)]
            arr = _glow(arr, cx, cy, rad, rad, col, rng.uniform(0.22, 0.45))
        arr = _vignette(arr, 0.50, 2.2)
        base = _to_img(arr).filter(ImageFilter.GaussianBlur(6))
        self.base = base
        # rain streaks: x, y, length, speed, phase
        self.streaks = []
        for _ in range(46):
            self.streaks.append(dict(x=rng.uniform(0, W), y=rng.uniform(0, H),
                                     l=rng.uniform(70, 260), v=rng.uniform(160, 420),
                                     w=rng.choice([2, 2, 3, 4])))
        self.drops = []
        for _ in range(26):
            self.drops.append(dict(x=rng.uniform(0, W), y=rng.uniform(0, H),
                                   r=rng.uniform(2, 5)))
        self.rng = rng

    def draw(self, img, t):
        d = ImageDraw.Draw(img)
        for s in self.streaks:
            y = (s["y"] + s["v"] * t) % (H + s["l"]) - s["l"]
            x = s["x"] + math.sin(t * 0.3 + s["x"]) * 3
            d.line([(x, y), (x - 2, y + s["l"])], fill=(168, 182, 200), width=s["w"])
        for p in self.drops:
            y = (p["y"] + 90 * t) % H
            d.ellipse((p["x"] - p["r"], y - p["r"] * 1.5, p["x"] + p["r"], y + p["r"] * 1.5),
                      fill=(208, 220, 235))


class AutumnRoad:
    """A tree-lined road at dusk, leaves crossing the frame."""

    def __init__(self, rng):
        arr = _arr([(0.0, (40, 48, 66)), (0.34, (88, 84, 96)), (0.52, (206, 134, 92)),
                    (0.60, (240, 172, 108)), (0.66, (58, 56, 60)), (1.0, (24, 24, 28))])
        arr = _glow(arr, W * 0.5, H * 0.58, W * 0.55, H * 0.22, (255, 190, 110), 0.35)
        arr = _vignette(arr, 0.42, 2.2)
        base = _to_img(arr)
        im, d = _big(base)
        vx, vy = W * SS * 0.5, H * SS * 0.60
        # road wedge
        d.polygon([(vx - 30 * SS, vy), (vx + 30 * SS, vy),
                   (W * SS * 0.92, H * SS), (W * SS * 0.08, H * SS)], fill=(38, 38, 43))
        # centre dashes
        for i in range(6):
            s0 = (i + 0.2) / 6.4
            s1 = (i + 0.6) / 6.4
            def pt(s, off=0):
                return (vx + (off * (W * SS * 0.36)) * s, vy + (H * SS - vy) * s)
            d.line([pt(s0), pt(s1)], fill=(196, 178, 134), width=int(4 * SS + 4 * SS * s0))
        # tree silhouettes both sides (rough trunks + canopy blobs)
        for side in (-1, 1):
            for i in range(7):
                bx = W * SS * (0.5 + side * (0.18 + i * 0.065))
                by = H * SS * (0.63 + i * 0.055)
                if not (0 < bx < W * SS):
                    continue
                h = rng.uniform(300, 620) * SS * (0.6 + 0.15 * i)
                d.line([(bx, by), (bx + side * rng.uniform(-20, 20) * SS, by - h)],
                       fill=(21, 20, 23), width=int(16 * SS))
                for j in range(5):
                    cx = bx + rng.uniform(-120, 120) * SS
                    cy = by - h + rng.uniform(-80, 160) * SS
                    rr = rng.uniform(70, 150) * SS
                    d.ellipse([cx - rr, cy - rr * 0.8, cx + rr, cy + rr * 0.8],
                              fill=tuple(int(v) for v in (rng.randint(58, 96), rng.randint(42, 62), rng.randint(28, 40))))
        base = _down(im)
        self.base = base
        self.leaves = []
        for _ in range(90):
            self.leaves.append(dict(x=rng.uniform(0, W), y=rng.uniform(0, H),
                                    v=rng.uniform(45, 150), vx=rng.uniform(-60, 40),
                                    r=rng.uniform(2.5, 6.5), ph=rng.uniform(0, 6.28),
                                    c=rng.choice([(150, 82, 40), (176, 110, 48), (118, 66, 34), (198, 140, 70)])))
        self.rng = rng

    def draw(self, img, t):
        d = ImageDraw.Draw(img)
        for l in self.leaves:
            y = (l["y"] + l["v"] * t) % (H + 30) - 15
            x = (l["x"] + l["vx"] * t + math.sin(t * 1.1 + l["ph"]) * 26) % (W + 30) - 15
            rx = l["r"] * (1.0 + 0.5 * abs(math.sin(t * 1.6 + l["ph"])))
            d.ellipse([x - rx, y - l["r"] * 0.5, x + rx, y + l["r"] * 0.5], fill=l["c"])


class SummerDusk:
    """Deep-blue dusk, dark tree line and drifting fireflies."""

    def __init__(self, rng):
        arr = _arr([(0.0, (13, 24, 46)), (0.34, (33, 55, 88)), (0.56, (92, 98, 120)),
                    (0.63, (190, 128, 86)), (0.70, (26, 28, 30)), (1.0, (11, 13, 15))])
        arr = _glow(arr, W * 0.46, H * 0.62, W * 0.6, H * 0.22, (255, 160, 96), 0.28)
        arr = _vignette(arr, 0.46, 2.2)
        base = _to_img(arr)
        im, d = _big(base)
        # tree line
        tl = []
        x = -20
        while x < W * SS + 20:
            tl.append((x, H * SS * 0.66 - rng.uniform(60, 170) * SS))
            x += rng.uniform(28, 74) * SS
        d.polygon(tl + [(W * SS + 20, H * SS * 0.68), (-20, H * SS * 0.68)], fill=(9, 13, 15))
        # a field below
        d.rectangle([0, H * SS * 0.67, W * SS, H * SS], fill=(12, 16, 16))
        # a distant porch light
        d.rectangle([W * SS * 0.74, H * SS * 0.60, W * SS * 0.80, H * SS * 0.635], fill=(10, 12, 14))
        d.rectangle([W * SS * 0.755, H * SS * 0.612, W * SS * 0.782, H * SS * 0.628], fill=(236, 190, 120))
        base = _down(im)
        self.base = base
        self.flies = []
        for _ in range(26):
            self.flies.append(dict(x=rng.uniform(0.05, 0.95) * W, y=rng.uniform(0.60, 0.97) * H,
                                   r=rng.uniform(5, 12), ph=rng.uniform(0, 6.28),
                                   sp=rng.uniform(0.25, 0.7), amp=rng.uniform(20, 70),
                                   bl=rng.uniform(0.5, 1.3)))

    def draw(self, img, t):
        for f in self.flies:
            x = f["x"] + math.sin(t * f["sp"] + f["ph"]) * f["amp"]
            y = f["y"] + math.cos(t * f["sp"] * 0.7 + f["ph"] * 1.7) * f["amp"] * 0.5
            pulse = 0.35 + 0.65 * (0.5 + 0.5 * math.sin(t * f["bl"] + f["ph"]))
            _paste_glow(img, x, y, int(f["r"] * 2.6), (232, 214, 120), pulse * 0.8)
            ImageDraw.Draw(img).ellipse((x - 2.5, y - 2.5, x + 2.5, y + 2.5), fill=(248, 238, 170))


class WavesDusk:
    """Sea at dusk: slow shimmering bands running to the horizon."""

    def __init__(self, rng):
        arr = _arr([(0.0, (30, 36, 62)), (0.26, (66, 74, 108)), (0.43, (168, 122, 112)),
                    (0.46, (222, 154, 110)), (0.47, (96, 104, 128)), (0.72, (44, 62, 88)),
                    (1.0, (18, 28, 42))])
        arr = _glow(arr, W * 0.55, H * 0.45, W * 0.45, H * 0.14, (255, 178, 118), 0.42)
        arr = _vignette(arr, 0.38, 2.3)
        base = _to_img(arr)
        im, d = _big(base)
        d.rectangle([0, H * SS * 0.445, W * SS, H * SS * 0.452], fill=(236, 180, 128))
        base = _down(im)
        self.base = base
        self.horizon = int(H * 0.45)
        self.bands = []
        for i in range(70):
            s = (i + 0.5) / 70
            y = self.horizon + int((H - self.horizon) * (s ** 1.7))
            self.bands.append(dict(y=y, w=rng.uniform(0.1, 0.5), ph=rng.uniform(0, 6.28),
                                   sp=rng.uniform(0.25, 0.8), ln=rng.uniform(40, 200) * (0.5 + s)))

    def draw(self, img, t):
        d = ImageDraw.Draw(img)
        for b in self.bands:
            x = (b["w"] + 0.06 * math.sin(t * b["sp"] + b["ph"])) * W
            y = b["y"] + 3 * math.sin(t * 0.5 + b["ph"])
            d.line([(x - b["ln"], y), (x + b["ln"], y)], fill=(150, 170, 196), width=2)
            if b["y"] > H * 0.75:
                d.line([(W * (1 - b["w"]), y + 9), (W * (1 - b["w"]) + b["ln"], y + 9)],
                       fill=(126, 146, 172), width=2)


class KitchenWindow:
    """A warm kitchen window in a dark house while the snow comes down."""

    def __init__(self, rng):
        arr = _arr([(0.0, (9, 14, 26)), (0.55, (18, 26, 42)), (0.72, (22, 28, 38)),
                    (1.0, (13, 16, 22))])
        arr = _glow(arr, W * 0.46, H * 0.55, W * 0.35, H * 0.22, (255, 180, 96), 0.28)
        arr = _vignette(arr, 0.44, 2.2)
        base = _to_img(arr)
        im, d = _big(base)
        # house mass
        d.rectangle([W * SS * 0.05, H * SS * 0.56, W * SS * 0.95, H * SS * 0.78], fill=(9, 12, 18))
        d.polygon([(W * SS * 0.01, H * SS * 0.56), (W * SS * 0.5, H * SS * 0.46),
                   (W * SS * 0.99, H * SS * 0.56)], fill=(8, 11, 16))
        # lit window
        wx0, wy0, wx1, wy1 = W * SS * 0.36, H * SS * 0.585, W * SS * 0.60, H * SS * 0.70
        d.rectangle([wx0 - 5 * SS, wy0 - 5 * SS, wx1 + 5 * SS, wy1 + 5 * SS], fill=(35, 28, 20))
        d.rectangle([wx0, wy0, wx1, wy1], fill=(247, 196, 120))
        # mullions
        d.line([((wx0 + wx1) / 2, wy0), ((wx0 + wx1) / 2, wy1)], fill=(30, 25, 20), width=8 * SS)
        d.line([(wx0, (wy0 + wy1) / 2), (wx1, (wy0 + wy1) / 2)], fill=(30, 25, 20), width=8 * SS)
        # curtain
        d.polygon([(wx0, wy0), (wx0 + (wx1 - wx0) * 0.22, wy0), (wx0 + 30 * SS, wy1), (wx0, wy1)],
                  fill=(214, 156, 92))
        # snow on the roof
        d.line([(W * SS * 0.01, H * SS * 0.555), (W * SS * 0.5, H * SS * 0.455),
                (W * SS * 0.99, H * SS * 0.555)], fill=(228, 234, 242), width=10 * SS)
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=260, speed=(35, 105), size=(0.8, 3.3), drift=-16)
        # warm spill from the window (soft additive glow redrawn each frame? static on base)

    def draw(self, img, t):
        self.flakes.draw(img, t)


class ChristmasLights:
    """A roofline strung with warm bulbs, twinkling in falling snow."""

    def __init__(self, rng):
        arr = _arr([(0.0, (6, 10, 20)), (0.5, (13, 19, 34)), (0.68, (17, 22, 30)), (1.0, (11, 13, 18))])
        arr = _vignette(arr, 0.46, 2.2)
        base = _to_img(arr)
        im, d = _big(base)
        # house + roofline
        roof = [(W * SS * 0.05, H * SS * 0.66), (W * SS * 0.35, H * SS * 0.55),
                (W * SS * 0.66, H * SS * 0.57), (W * SS * 0.95, H * SS * 0.68)]
        d.polygon(roof + [(W * SS * 0.95, H * SS * 0.86), (W * SS * 0.05, H * SS * 0.86)],
                  fill=(9, 12, 18))
        d.line(roof, fill=(214, 220, 230), width=9 * SS)
        # bulbs along the roofline
        self.bulbs = []
        n = 26
        for i in range(n):
            s = (i + 0.5) / n
            # interpolate along the polyline
            seg = min(int(s * 3), 2)
            t0 = s * 3 - seg
            x = roof[seg][0] + (roof[seg + 1][0] - roof[seg][0]) * t0
            y = roof[seg][1] + (roof[seg + 1][1] - roof[seg][1]) * t0 + 8 * SS
            self.bulbs.append(dict(x=x / SS, y=y / SS, ph=rng.uniform(0, 6.28), sp=rng.uniform(0.8, 2.2),
                                   c=rng.choice([(255, 205, 120), (255, 180, 110), (255, 228, 168), (236, 170, 96)])))
        base = _down(im)
        self.base = base
        self.flakes = Flakes(rng, n=240, speed=(40, 120), size=(0.9, 3.4), drift=-12)

    def draw(self, img, t):
        for b in self.bulbs:
            pulse = 0.45 + 0.55 * (0.5 + 0.5 * math.sin(t * b["sp"] + b["ph"]))
            _paste_glow(img, b["x"], b["y"], 26, b["c"], pulse * 0.75)
            ImageDraw.Draw(img).ellipse((b["x"] - 4, b["y"] - 5, b["x"] + 4, b["y"] + 5), fill=b["c"])
        self.flakes.draw(img, t)


class FogRoad:
    """Fog drifting across a road at first light."""

    def __init__(self, rng):
        arr = _arr([(0.0, (106, 118, 134)), (0.35, (152, 162, 174)), (0.60, (184, 190, 196)),
                    (0.70, (120, 124, 128)), (0.80, (72, 74, 78)), (1.0, (40, 42, 46))])
        arr = _glow(arr, W * 0.5, H * 0.56, W * 0.55, H * 0.25, (240, 236, 224), 0.25)
        arr = _vignette(arr, 0.36, 2.2)
        base = _to_img(arr)
        im, d = _big(base)
        vx, vy = W * SS * 0.5, H * SS * 0.60
        d.polygon([(vx - 26 * SS, vy), (vx + 26 * SS, vy),
                   (W * SS * 0.90, H * SS), (W * SS * 0.10, H * SS)], fill=(58, 60, 64))
        for i in range(5):
            s0 = (i + 0.15) / 5.4
            s1 = (i + 0.55) / 5.4
            d.line([(vx, vy + (H * SS - vy) * s0), (vx, vy + (H * SS - vy) * s1)],
                   fill=(178, 170, 148), width=int(4 * SS + 3 * SS * s0))
        # distant lamp
        lx, ly = W * SS * 0.76, H * SS * 0.55
        d.line([(lx, ly), (lx, H * SS * 0.66)], fill=(52, 56, 60), width=10 * SS)
        d.ellipse([lx - 20 * SS, ly - 12 * SS, lx + 20 * SS, ly + 12 * SS], fill=(236, 220, 180))
        base = _down(im)
        self.base = base
        self.horizon = H * 0.60
        self.bands = [dict(y=rng.uniform(0.58, 0.98) * H, h=rng.uniform(20, 90),
                           v=rng.uniform(4, 16) * (1 if rng.random() > 0.4 else -1),
                           x=rng.uniform(-0.4, 0.8) * W, ph=rng.uniform(0, 6.28),
                           a=rng.uniform(0.10, 0.24)) for _ in range(12)]

    def draw(self, img, t):
        d = ImageDraw.Draw(img)
        for b in self.bands:
            x = (b["x"] + b["v"] * t * 2) % (W * 1.8) - W * 0.4
            y = b["y"] + math.sin(t * 0.2 + b["ph"]) * 8
            # premultiplied translucent white band
            d.ellipse([x, y, x + W * 1.1, y + b["h"]], fill=(214, 220, 224))


SCENES = {
    "snow_pines": SnowPines,
    "snow_field": SnowField,
    "streetlight_snow": StreetlightSnow,
    "rain_window": RainWindow,
    "autumn_road": AutumnRoad,
    "summer_dusk": SummerDusk,
    "waves_dusk": WavesDusk,
    "kitchen_window": KitchenWindow,
    "christmas_lights": ChristmasLights,
    "fog_road": FogRoad,
}

# kept here so the build gate can validate concept JSON without importing PIL
try:  # second-wave, object-first scenes
    from scenes_extra import EXTRA_SCENES
    SCENES.update(EXTRA_SCENES)
except ImportError:  # pragma: no cover
    pass

SCENE_KEYS = tuple(SCENES.keys())


def _plate_look(base, rng):
    """Static photographic finish for a painted plate: soft edge focus,
    low-frequency mottling and fine grain (so flat fills stop looking vector)."""
    w, h = base.size
    blur = base.filter(ImageFilter.GaussianBlur(5))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 * 0.85 + ((yy - h / 2) / (h / 2)) ** 2)
    m = np.clip((r - 0.52) / 0.62, 0, 1)
    m = m * m * (3 - 2 * m)
    img = Image.composite(blur, base, Image.fromarray((m * 95).astype(np.uint8)))
    arr = np.asarray(img).astype(np.float32)
    small = rng.normal(0, 1, (max(2, h // 22), max(2, w // 22))).astype(np.float32)
    comb = np.asarray(Image.fromarray(small).resize((w, h), Image.BICUBIC))
    arr += comb[..., None] * 2.6 + rng.normal(0, 3.0, (h, w, 1)).astype(np.float32)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def make_scene(key, rng):
    if key not in SCENES:
        raise SystemExit(f"unknown scene {key!r}; have {', '.join(SCENES)}")
    return SCENES[key](rng)


_font_cache = {}


def _font(size):
    if size not in _font_cache:
        for path in FONT_CANDIDATES:
            try:
                _font_cache[size] = ImageFont.truetype(path, size)
                break
            except Exception:
                continue
        else:
            _font_cache[size] = ImageFont.load_default()
    return _font_cache[size]


def _fit_font(draw, text, start=66, minimum=34):
    size = start
    while size > minimum:
        f = _font(size)
        box = draw.textbbox((0, 0), text, font=f)
        if box[2] - box[0] <= TEXT_MAX_W:
            return f
        size -= 2
    return _font(minimum)


def make_text_overlay(text):
    """RGBA overlay: soft dark scrim + the lowercase line (sharp at native size)."""
    probe = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    f = _fit_font(probe, text)
    box = probe.textbbox((0, 0), text, font=f)
    w, h = box[2] - box[0], box[3] - box[1]
    x = (W - w) // 2 - box[0]
    y = int(H * TEXT_Y) - h // 2 - box[1]
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [x - 46, y - 26, x + w + 46, y + h + 30], radius=70, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(70))
    ov = Image.new("RGBA", (W, H), (10, 12, 16, 0))
    ov.putalpha(mask.point(lambda v: int(v * 0.34)))
    d = ImageDraw.Draw(ov)
    for dx, dy in ((-2, 3), (2, 3), (0, 4), (0, 6)):
        d.text((x + dx, y + dy), text, font=f, fill=TEXT_SHADOW + (255,))
    d.text((x, y), text, font=f, fill=TEXT_COLOR + (255,))
    return ov, x, y, w, h


def add_text(img, text):
    """Draw the lowercase line: warm cream with a soft dark lift behind it."""
    ov, x, y, w, h = make_text_overlay(text)
    img.paste(ov, (0, 0), ov)
    return x, y, w, h


def finish_base(scene_obj, line):
    img = scene_obj.base.copy()
    add_text(img, line)
    scene_obj.base = img
    return scene_obj
