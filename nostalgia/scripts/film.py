"""Warm filmic grade for the nostalgia format.

Faded blacks, warm highlights / cool shadows, soft desaturation, highlight
bloom (static plate) and organic grain.  Built around cheap PIL operations so
a 14 s render stays fast.

    look = FilmLook(seed=1)
    plate = look.bloom(plate)          # once, on the painted plate
    frame = look.apply(frame, i)       # every frame, before the text overlay
"""
import numpy as np
from PIL import Image, ImageChops, ImageEnhance, ImageFilter


def _clamp8(x):
    return max(0, min(255, int(round(x))))


class FilmLook:
    def __init__(self, seed=1, w=1080, h=1920, grain=4.6, bloom=0.42, lift=0.030):
        rng = np.random.default_rng(seed)
        self.bloom = bloom
        self.lift = lift

        # coarse mono grain plates around mid-grey for ImageChops.overlay
        self.plates = []
        for _ in range(4):
            small = rng.normal(0, grain, (h // 2, w // 2)).astype(np.float32)
            plate = Image.fromarray(small, mode="F").resize((w, h), Image.BICUBIC)
            arr = np.asarray(plate, dtype=np.float32) + 128.0
            self.plates.append(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "L").convert("RGB"))

        # per-channel tone curves (fade + soft S + split tone)
        def base_curve(v):
            x = lift + (v / 255.0) * (1.0 - lift)
            x = x * 0.72 + (x * x * (3.0 - 2.0 * x)) * 0.28
            return x

        r_lut, g_lut, b_lut = [], [], []
        for v in range(256):
            x = base_curve(v)
            r_lut.append(_clamp8((x * (1.0 + 0.045 * x) - 0.010) * 255))   # warm highs
            g_lut.append(_clamp8((x * (1.0 + 0.010 * x)) * 255))
            b_lut.append(_clamp8((x * (0.965 + 0.050 * (1.0 - x))) * 255))  # cool shadows
        self.lut = r_lut + g_lut + b_lut
        self.bloom_lut = [0 if v < 150 else _clamp8((v - 150) * 2.4) for v in range(256)] * 3

    def bloom_plate(self, img):
        if not self.bloom:
            return img
        bright = img.point(self.bloom_lut)
        blur = bright.filter(ImageFilter.GaussianBlur(9))
        soft = blur.point(lambda v: int(v * self.bloom))
        return ImageChops.screen(img, soft)

    def apply(self, img, idx=0):
        out = img.point(self.lut)
        out = ImageEnhance.Color(out).enhance(0.91)
        out = ImageChops.overlay(out, self.plates[idx % 4])
        return out
