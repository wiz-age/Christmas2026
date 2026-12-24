"""Bake a 4 × 3 sRGB atlas of softly defocused rooms. Run with Python, Pillow and numpy."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE = 384
Y, X = np.mgrid[:SIZE, :SIZE].astype(np.float32) / SIZE


def haze(layer, radius):
    return np.asarray(layer.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255


def room(index):
    rng = np.random.default_rng(2412 + index)

    def noise(n, m):
        im = Image.fromarray(rng.standard_normal((n, m), dtype=np.float32))
        return np.asarray(im.resize((SIZE, SIZE), Image.Resampling.BICUBIC))

    def glow(x, y, w, h):
        return np.exp(-(((X - x) / w) ** 2 + ((Y - y) / h) ** 2))

    # Plaster, a little reflected light from the ceiling, shelves and books.
    light = 0.47 + 0.13 * glow(0.5, 0.39, 0.49, 0.52) + 0.036 * noise(5, 6)
    light += 0.019 * noise(40, 2)
    background = Image.new('L', (SIZE, SIZE))
    d = ImageDraw.Draw(background)
    left = rng.choice([-22, 250])
    if index not in (2, 5, 8, 10):
        d.rectangle((left, 82, left + 140, 384), fill=61)
        d.rectangle((left - 9, 73, left + 149, 86), fill=156)
        for shelf in range(151, SIZE, 72):
            d.rectangle((left, shelf, left + 140, shelf + 9), fill=185)
            for x in range(left + 6, left + 134, 12):
                if rng.random() < 0.83:
                    d.rectangle((x, shelf - rng.integers(12, 54), x + 11, shelf),
                                fill=int(rng.integers(75, 173)))
    else:
        for x in range(33, SIZE, 57):
            d.rectangle((x, 0, x + 4, SIZE), fill=75)
    light *= 1 - haze(background, 5)

    # Focus falls off behind the glass. Keep the silhouettes softer than the highlights.
    shadows, lamps = (Image.new('L', (SIZE, SIZE)) for _ in range(2))
    d, f = ImageDraw.Draw(shadows), ImageDraw.Draw(lamps)
    cx = int(rng.integers(125, 159)) if left > 0 else int(rng.integers(226, 264))
    cy = int(rng.integers(110, 163))
    kind = index % 4
    if kind == 0:  # Brass pendant or table lamp
        if index == 4:
            cy = 213
            d.line((cx, cy, cx, SIZE), fill=212, width=7)
            d.ellipse((cx - 39, 316, cx + 39, 349), fill=213)
        else:
            d.line((cx, 0, cx, cy), fill=219, width=3)
        d.rectangle((cx - 9, cy - 49, cx + 9, cy - 24), fill=160)
        shade = [(cx - 34, cy - 39), (cx + 34, cy - 39), (cx + 59, cy + 23), (cx - 59, cy + 23)]
        d.polygon(shade, fill=117)
        f.polygon(shade, fill=94)
        for x in range(-30, 31, 10):
            f.line((cx + x, cy - 38, cx + x * 1.7, cy + 22), fill=34, width=3)
        f.ellipse((cx - 59, cy + 16, cx + 59, cy + 29), fill=241)
        d.ellipse((cx - 62, cy + 14, cx + 62, cy + 32), fill=180)
        light += 0.21 * glow(cx / SIZE, cy / SIZE + 0.17, 0.21, 0.16)
    elif kind == 1:  # Folded paper star
        d.line((cx, 0, cx, cy), fill=200, width=2)
        points = []
        for i in range(14):
            a, r = i * np.pi / 7, 81 if i % 2 == 0 else 26
            points.append((cx + np.sin(a) * r, cy - np.cos(a) * r))
        for i, p in enumerate(points):
            f.polygon([(cx, cy), points[i - 1], p], fill=214 if i % 2 else 57)
        d.polygon(points, fill=106)
        light += 0.084 * glow(cx / SIZE, cy / SIZE, 0.25, 0.25)
    elif kind == 2:  # A lit spruce seen through the frost
        for y in range(67, 370, 3):
            r = (y - 48) * 0.36 * (0.78 + 0.22 * np.sin(y * 0.23))
            for sign in (-1, 1):
                x = cx + sign * r * rng.uniform(0.81, 1.13)
                d.line((cx, y, x, y + rng.uniform(5, 33)), fill=int(rng.integers(151, 239)), width=9)
        for _ in range(53):
            y = rng.uniform(96, 335)
            x = cx + rng.uniform(-0.255, 0.255) * (y - 57)
            f.ellipse((x - 3, y - 3, x + 3, y + 3), fill=255)
    else:  # A stepped Nordic candle bridge
        for i in range(-3, 4):
            x, y = 191 + i * 37, 185 + 27 * abs(i)
            d.rectangle((x - 6, y, x + 6, SIZE), fill=163)
            d.rectangle((x - 9, y + 47, x + 9, SIZE), fill=234)
            f.ellipse((x - 4, y - 20, x + 4, y - 3), fill=255)
            light += 0.27 * glow(x / SIZE, (y - 9) / SIZE, 0.064, 0.089)
    d.rectangle((0, int(rng.integers(337, 374)), SIZE, SIZE), fill=161)
    light *= 1 - haze(shadows, 2.7)
    light += 0.88 * haze(lamps, 1.6) + 0.38 * haze(lamps, 9.0)

    for distance in (X, 1 - X):
        edge = rng.uniform(0.08, 0.19) + 0.056 * np.cos(Y * 5.1) + 0.011 * noise(6, 1)
        fold = distance / edge
        drape = np.clip((edge - distance) * 84 + 0.5, 0, 1)
        light *= 1 - drape * (0.43 + 0.18 * np.cos(fold * 17) + 0.09 * np.sin(fold * 26))

    # Frost and condensation are much closer than the room. The warm illuminant
    # and its HDR intensity are supplied per pane in cabins.js, not burned in here.
    border = np.minimum.reduce([X, Y, 1 - X, 1 - Y])
    grain = noise(SIZE, SIZE)
    ice = np.clip(1 - 11 * border + 0.16 * noise(22, 22) + 0.13 * grain, 0, 1)
    light = np.clip(light + 0.012 * grain + 0.016 * noise(9, 112), 0.018, 1)
    rgb = np.stack([light, light ** 1.13, light ** 1.35], axis=-1)
    rgb += ice[..., None] ** 2 * np.array([0.18, 0.28, 0.50])
    srgb = 1.055 * np.minimum(rgb, 1) ** (1 / 2.4) - 0.055
    return Image.fromarray(np.round(255 * srgb).astype(np.uint8))


if __name__ == '__main__':
    atlas = Image.new('RGB', (SIZE * 4, SIZE * 3))
    for tile in range(12):
        atlas.paste(room(tile), (tile % 4 * SIZE, tile // 4 * SIZE))
    dest = Path(__file__).resolve().parents[1] / 'public' / 'surfaces' / 'windows.webp'
    dest.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(dest, quality=92, method=6)
