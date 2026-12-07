"""
Cover pictures for the study space (public/covers/*.webp): small pixel-art
scenes drawn at 400x100 and scaled up 4x without smoothing, so the pixels
stay crisp. Each scene is made from a fixed seed, so running this again
gives the same pictures.

    python3 scripts/make-covers.py
"""

import math
import os
import random

from PIL import Image, ImageDraw

W, H = 400, 100
SCALE = 4
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "covers")


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def hexc(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def sky(img, stops, dither=True, seed=1):
    """A vertical gradient through colour stops, banded like old pixel art."""
    rnd = random.Random(seed)
    px = img.load()
    bands = 18
    for y in range(H):
        t = y / (H - 1)
        # Which pair of stops this row is between.
        for i in range(len(stops) - 1):
            a, b = stops[i], stops[i + 1]
            if a[0] <= t <= b[0]:
                tt = (t - a[0]) / max(1e-6, b[0] - a[0])
                break
        q = round(tt * bands) / bands
        for x in range(W):
            # Ordered dithering between bands.
            qq = q
            if dither and ((x + y) % 2 == 0) and rnd.random() < 0.25:
                qq = min(1, q + 1 / bands)
            px[x, y] = lerp(hexc(a[1]), hexc(b[1]), qq)


def stars(d, n, color, seed, top=60):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.randrange(W), rnd.randrange(top)
        d.point((x, y), fill=color)
        if rnd.random() < 0.12:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                d.point((x + dx, y + dy), fill=lerp(color, (0, 0, 0), 0.4))


def disc(d, cx, cy, r, fill):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill)


def cloud(d, x, y, w, color, seed):
    rnd = random.Random(seed)
    h = max(3, w // 6)
    d.rectangle((x, y, x + w, y + h), fill=color)
    for i in range(3 + w // 18):
        cx = x + rnd.randrange(2, max(3, w - 2))
        r = rnd.randrange(h, h * 2 + 1)
        d.ellipse((cx - r, y + h - r * 2 + 2, cx + r, y + h + 1), fill=color)


def skyline(d, base, color, seed, min_h=10, max_h=40, min_w=8, max_w=22, windows=None, win_rate=0.35, roofs=True):
    rnd = random.Random(seed)
    x = -4
    while x < W:
        w = rnd.randrange(min_w, max_w)
        h = rnd.randrange(min_h, max_h)
        top = base - h
        d.rectangle((x, top, x + w, H), fill=color)
        if roofs and rnd.random() < 0.35:
            # A pitched roof or a little tower.
            if rnd.random() < 0.5:
                for k in range(w // 2 + 1):
                    d.line((x + k, top - k // 2, x + w - k, top - k // 2), fill=color)
            else:
                tw = max(2, w // 4)
                tx = x + rnd.randrange(1, max(2, w - tw))
                d.rectangle((tx, top - rnd.randrange(3, 9), tx + tw, top), fill=color)
        if windows:
            for wy in range(top + 3, H - 2, 4):
                for wx in range(x + 2, x + w - 1, 3):
                    if rnd.random() < win_rate:
                        d.rectangle((wx, wy, wx, wy + 1), fill=rnd.choice(windows))
        x += w + rnd.randrange(0, 3)


def hills(d, base, amp, color, seed, freq=0.02):
    rnd = random.Random(seed)
    ph = rnd.random() * 10
    ph2 = rnd.random() * 10
    for x in range(W):
        y = base - amp * (0.6 * math.sin(x * freq + ph) + 0.4 * math.sin(x * freq * 2.3 + ph2))
        d.line((x, round(y), x, H), fill=color)


def trees(d, base, color, seed, n=40, min_h=10, max_h=30, kind="pine"):
    rnd = random.Random(seed)
    for _ in range(n):
        x = rnd.randrange(-5, W + 5)
        h = rnd.randrange(min_h, max_h)
        if kind == "pine":
            for k in range(h):
                half = round((k / h) * h * 0.32)
                d.line((x - half, base - h + k, x + half, base - h + k), fill=color)
            d.rectangle((x, base - 2, x, base + 2), fill=color)
        else:
            r = h // 3
            d.rectangle((x, base - h + r, x + 1, base), fill=color)
            disc(d, x, base - h + r, r, color)
            disc(d, x - r // 2, base - h + r + 2, r - 1, color)
            disc(d, x + r // 2 + 1, base - h + r + 2, r - 1, color)


def save(img, name):
    os.makedirs(OUT, exist_ok=True)
    big = img.resize((W * SCALE, H * SCALE), Image.NEAREST)
    big.save(os.path.join(OUT, f"{name}.webp"), "WEBP", quality=88, method=6)
    # A small one for pickers.
    img.resize((W, H), Image.NEAREST).save(os.path.join(OUT, f"{name}-small.webp"), "WEBP", quality=85)


# ------------------------------------------------------------------ scenes


def dusk():
    """Warm sunset over rooftops, a radio mast, petals in the air."""
    img = Image.new("RGB", (W, H))
    sky(img, [(0, "#5b4b7a"), (0.35, "#c9788a"), (0.7, "#f4b183"), (1, "#f7d6a0")], seed=2)
    d = ImageDraw.Draw(img)
    disc(d, 300, 62, 16, hexc("#fde3b0"))
    disc(d, 300, 62, 12, hexc("#fff1cf"))
    for i, (y, w) in enumerate(((18, 46), (30, 60), (12, 34))):
        cloud(d, 40 + i * 120, y, w, hexc("#f2a99a") if i != 1 else hexc("#e79393"), 10 + i)
    # The mast.
    mx = 222
    for k in range(48):
        half = 1 + k // 6
        y = 30 + k
        d.point((mx - half, y), fill=hexc("#7a4652"))
        d.point((mx + half, y), fill=hexc("#7a4652"))
        if k % 8 == 0:
            d.line((mx - half, y, mx + half, y), fill=hexc("#7a4652"))
    d.line((mx, 22, mx, 30), fill=hexc("#7a4652"))
    d.point((mx, 21), fill=hexc("#ff6b6b"))
    skyline(d, 86, hexc("#8c4f5c"), 3, 6, 22, windows=[hexc("#f9c784")], win_rate=0.12)
    skyline(d, 100, hexc("#5e3443"), 4, 8, 26, 12, 30, windows=[hexc("#ffd28a"), hexc("#f7a072")], win_rate=0.2)
    # Petals drifting.
    rnd = random.Random(5)
    for _ in range(26):
        x, y = rnd.randrange(W), rnd.randrange(70)
        d.point((x, y), fill=hexc("#ffd1dc"))
        d.point((x + 1, y), fill=hexc("#f5a3b7"))
    save(img, "dusk")


def night():
    """A city at night under stars and a crescent moon."""
    img = Image.new("RGB", (W, H))
    sky(img, [(0, "#0d1026"), (0.6, "#1d2550"), (1, "#3b3f7a")], seed=7)
    d = ImageDraw.Draw(img)
    stars(d, 140, hexc("#e9ecff"), 8, top=70)
    disc(d, 70, 22, 9, hexc("#f6f0c8"))
    disc(d, 74, 19, 8, lerp(hexc("#0d1026"), hexc("#1d2550"), 0.3))
    skyline(d, 80, hexc("#232a55"), 9, 10, 40, windows=[hexc("#6d74b8")], win_rate=0.15)
    skyline(d, 92, hexc("#151a3a"), 10, 14, 50, 10, 24, windows=[hexc("#ffd36e"), hexc("#ffb347"), hexc("#7fd1ff")], win_rate=0.32)
    skyline(d, 100, hexc("#0b0e22"), 11, 6, 20, 14, 30, roofs=False)
    save(img, "night")


def forest():
    """Layers of pine forest in morning mist, light coming through."""
    img = Image.new("RGB", (W, H))
    sky(img, [(0, "#bfe3d0"), (0.5, "#e6f2d9"), (1, "#f5f1d6")], seed=12)
    d = ImageDraw.Draw(img)
    disc(d, 110, 30, 14, hexc("#fffbe6"))
    hills(d, 60, 8, hexc("#a6cdb4"), 13)
    trees(d, 66, hexc("#8bbd9e"), 14, 60, 10, 24)
    hills(d, 74, 6, hexc("#6fa387"), 15)
    trees(d, 82, hexc("#4f8a6c"), 16, 50, 14, 32)
    trees(d, 100, hexc("#2f5f48"), 17, 34, 22, 46)
    # Light rays.
    for k, x0 in enumerate((120, 150, 182)):
        for y in range(10, 90, 1):
            x = x0 + (y - 10) // 3
            if (x + y) % 5 == 0:
                d.point((x, y), fill=hexc("#f4f8e4"))
    save(img, "forest")


def lavender():
    """Soft purple hills, clouds and a small house with a lit window."""
    img = Image.new("RGB", (W, H))
    sky(img, [(0, "#b9b2e6"), (0.55, "#e7c6e8"), (1, "#fbe3ea")], seed=20)
    d = ImageDraw.Draw(img)
    for i, x in enumerate((30, 170, 300)):
        cloud(d, x, 16 + (i % 2) * 10, 50 - i * 6, hexc("#fbf3ff"), 21 + i)
    hills(d, 70, 10, hexc("#a996d6"), 22, 0.015)
    hills(d, 82, 8, hexc("#8a74c4"), 23, 0.025)
    # A little house on the hill.
    hx, hy = 262, 70
    d.rectangle((hx, hy, hx + 12, hy + 9), fill=hexc("#f3e6f2"))
    for k in range(8):
        d.line((hx - 1 + k, hy - k // 1 // 1 if False else hy - k, hx + 13 - k, hy - k), fill=hexc("#7a4f7d"))
    d.rectangle((hx + 3, hy + 3, hx + 5, hy + 5), fill=hexc("#ffd27a"))
    hills(d, 94, 6, hexc("#6b5aa6"), 24, 0.03)
    trees(d, 100, hexc("#56478d"), 25, 14, 10, 20, kind="round")
    save(img, "lavender")


def rain():
    """A rainy evening street: lamps, puddle reflections and rain."""
    img = Image.new("RGB", (W, H))
    sky(img, [(0, "#2c3e50"), (0.6, "#4a6b7c"), (1, "#6f8f99")], seed=30)
    d = ImageDraw.Draw(img)
    skyline(d, 78, hexc("#34495e"), 31, 12, 40, windows=[hexc("#9fb7c4")], win_rate=0.12)
    skyline(d, 88, hexc("#22313f"), 32, 14, 46, 12, 26, windows=[hexc("#ffd479"), hexc("#ff9f68")], win_rate=0.28)
    d.rectangle((0, 88, W, H), fill=hexc("#1d2833"))
    # Lamps and their pools of light.
    for lx in (40, 140, 240, 340):
        d.line((lx, 66, lx, 88), fill=hexc("#0f171f"))
        d.rectangle((lx - 2, 64, lx + 2, 66), fill=hexc("#ffe9a8"))
        for k in range(1, 8):
            d.line((lx - k * 2, 88 + k, lx + k * 2, 88 + k), fill=lerp(hexc("#1d2833"), hexc("#f5d28a"), 0.35 / k + 0.05))
    rnd = random.Random(33)
    for _ in range(220):
        x, y = rnd.randrange(W), rnd.randrange(H)
        d.line((x, y, x - 1, y + 3), fill=hexc("#a9c3d1"))
    save(img, "rain")


def ocean():
    """Dawn over a calm sea, the sun's path on the water."""
    img = Image.new("RGB", (W, H))
    sky(img, [(0, "#8fb8de"), (0.45, "#f6c7b6"), (0.62, "#fbe2bf"), (1, "#fbe2bf")], seed=40)
    d = ImageDraw.Draw(img)
    disc(d, 200, 60, 13, hexc("#fff3d6"))
    for i, x in enumerate((20, 90, 280, 340)):
        cloud(d, x, 14 + (i % 2) * 12, 40, hexc("#fde8e1"), 41 + i)
    # A distant island on the horizon, then the sea in front of it.
    hills(d, 63, 3, hexc("#3e6a8a"), 43, 0.08)
    d.rectangle((0, 63, W, H), fill=hexc("#5b8fb9"))
    d.rectangle((0, 63, W, 63), fill=hexc("#4c7ea6"))
    rnd = random.Random(42)
    for y in range(63, H, 2):
        for _ in range(16):
            x = rnd.randrange(W)
            d.line((x, y, x + rnd.randrange(2, 6), y), fill=hexc("#7fb0d6"))
        # The sun's path.
        half = 4 + (y - 62) // 2
        for x in range(200 - half, 200 + half, 2):
            if rnd.random() < 0.6:
                d.point((x, y), fill=hexc("#fde7b8"))
    save(img, "ocean")


if __name__ == "__main__":
    for scene in (dusk, night, forest, lavender, rain, ocean):
        scene()
    print("covers:", sorted(f for f in os.listdir(OUT) if not f.endswith("-small.webp")))
