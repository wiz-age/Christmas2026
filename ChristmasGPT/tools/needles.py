"""Build a 2×2 cutout atlas of spruce shoots, growing from bottom to top.

Run with `python3 tools/needles.py`. The tree mesh supplies the green tint,
occlusion and lantern spill; the atlas supplies bark, needles and pale new tips.
"""

from math import cos, hypot, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw


W, H, AA = 384, 512, 3


def shoot(seed):
    rng = Random(seed)
    uniform = rng.uniform
    image = Image.new("RGBA", (AA * W, AA * H))
    draw = ImageDraw.Draw(image)

    def pixel(x, y):
        return AA * (W / 2 + x), AA * (H - 14 - y)

    def sprig(x, y, dx, dy, bend, size, light):
        length = hypot(dx, dy)
        nx, ny = dy / length, -dx / length

        def at(t):
            offset = t * (1 - t) * 4 * bend
            return x + dx * t + nx * offset, y + dy * t + ny * offset

        taper = size * 0.11
        for part in range(10):
            a, b = part / 10, (part + 1) / 10
            draw.line([pixel(*at(a)), pixel(*at(b))], (117, 82, 53),
                      round(AA * taper * (2 - a)))

        count = int(1.72 * length)
        for i in range(count):
            t = i / count
            px, py = at(t)
            vx, vy = at(t + 0.01)
            tilt = uniform(0.12, 1.37) * (1 - t**8 * 0.7) * rng.choice((-1, 1))
            scale = size * uniform(0.48, 1.33) / hypot(vx - px, vy - py)
            rx, ry = (vx - px) * scale, (vy - py) * scale
            ex = px + rx * cos(tilt) - ry * sin(tilt)
            ey = py + rx * sin(tilt) + ry * cos(tilt)
            width = uniform(0.048, 0.097)
            shade = light * (0.7 + 0.42 * t) * uniform(0.65, 1.35)
            green = min(250, int(shade))
            color = (int(green * uniform(0.77, 0.97)), green, int(green * uniform(0.71, 0.94)))
            draw.line([pixel(px, py), pixel(ex, ey)], color, round(AA * width * size))
            # A thinner stripe catches a little more light on the outer bevel.
            if rng.random() < 0.48:
                draw.line([pixel(px * 0.45 + ex * 0.55, py * 0.45 + ey * 0.55), pixel(ex, ey)],
                          tuple(min(255, c + 35) for c in color), AA)
        return at

    stem = sprig(0, 0, uniform(-20, 20), 453, uniform(-20, 20), 25, 128)
    for side in [-1, 1]:
        for i in range(7):
            t = 0.065 + i * 0.122 + uniform(-0.028, 0.033)
            x, y = stem(t)
            length = uniform(0.68, 1.05) * (1 - t**1.8 * 0.98)
            dx, dy = side * (124 * length + 10), uniform(52, 114) * length + 26
            light = uniform(116, 159)
            twig = sprig(x, y, dx, dy, side * uniform(0, 14), 22, light)
            for j in range(3):
                a, b = twig(0.18 + j * 0.192 + uniform(-0.04, 0.06))
                angle = (-1) ** j * side * uniform(0.33, 0.78)
                k = uniform(0.2, 0.39)
                sprig(a, b, k * (dx * cos(angle) - dy * sin(angle)),
                      k * (dx * sin(angle) + dy * cos(angle)), uniform(-4, 4),
                      17, light + uniform(-20, 24))

    image = image.resize((W, H), Image.Resampling.LANCZOS)
    # Keep a little colour even in the cut-out pixels. Otherwise dark fringes
    # appear when the distant forest samples the mip chain.
    backing = Image.new("RGBA", (W, H), (95, 115, 94, 1))
    backing.alpha_composite(image)
    return backing


if __name__ == "__main__":
    atlas = Image.new("RGBA", (2 * W, 2 * H))
    for index in range(4):
        atlas.paste(shoot(937 + index), (index % 2 * W, index // 2 * H))
    path = Path(__file__).resolve().parents[1] / "public/surfaces/needles.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(path, quality=87, method=6)
