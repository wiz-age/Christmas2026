"""Optional regeneration: python3 tools/sky.py /path/to/qwantani_night_puresky_2k.hdr"""
import math
from pathlib import Path
import random
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw


out = Path("public/sky")
out.mkdir(exist_ok=True, parents=True)
hdr = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED)
# Retain the unobstructed upper hemisphere. Most of the dynamic range is in
# individual stars, hence the logarithm *before* conversion to 8-bit.
upper = hdr[:hdr.shape[0] // 2, :, ::-1]
log = (np.log2(np.maximum(0.25, upper)) + 2) / 10
Image.fromarray(np.uint8(np.clip(log * 255 + 0.5, 0, 255))).save(out / "night.webp", lossless=True)

# Continuous ring of fir silhouettes for the far ridge, not the 3D walkable trees.
r = random.Random(2412)
w, h = 4096, 640
forest = Image.new("RGBA", (w, h))
draw = ImageDraw.Draw(forest)
for i in range(105):
    x = (i + r.random()) * w / 105
    height = r.uniform(200, 405) * (1 + .32 * math.sin(4 * math.tau * x / w))
    radius = height * r.uniform(.105, .19)
    tone = r.randint(48, 120)
    draw.line((x, h, x, h - height), (tone, tone, tone), 3)
    for j in range(80):
        t = j / 80
        y = h - height * (1 - t * .96)
        reach = radius * (t ** .72) * r.uniform(.55, 1.1)
        grey = int((tone + r.randint(0, 35)) * (1.25 - t * .65))
        for side in (-1, 1):
            tip = x + side * reach * r.uniform(.67, 1.18)
            dy = reach * r.uniform(.4, .98)
            for xx in (x, x + (w if x < w / 2 else -w)):
                end = tip + xx - x
                draw.polygon([(xx, y), (end, y + dy), (xx, y + dy * .94 + 4)], (grey, grey, grey))
                for k in range(3, 8):
                    fx = xx + (end - xx) * k / 7
                    fy = y + dy * k / 7
                    draw.line((fx, fy, fx - 2 * side, fy + 3 + reach * .12), (tone, tone, tone), 2)
forest.resize((2048, 320), Image.Resampling.LANCZOS).save(out / "treeline.webp", quality=80)
