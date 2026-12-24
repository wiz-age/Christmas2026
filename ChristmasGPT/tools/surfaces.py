"""离线烘焙：python3 tools/surfaces.py。底色为 sRGB；-n、-r 均为线性数据。"""

from math import cos, pi, radians, sin
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import fft
from scipy.spatial import cKDTree


OUT = Path(__file__).resolve().parents[1] / "public" / "surfaces"
N = 1024
# 表外的雪底色和木纹横向梯度很小，采用 VP8L 保留等间距量化后的精确像素。
QUALITY = {"snow-n": 91, "snow-r": 81, "stone": 82, "stone-n": 88, "stone-r": 77}


class Tile:
    """坐标、滤波半径、位移、表面高度均用毫米。"""

    def __init__(self, metres, seed):
        self.width = metres * 1000
        self.pitch = self.width / N
        self.rng = np.random.default_rng(seed)
        self.y, self.x = np.indices((N, N), dtype=np.float32) * self.pitch
        self.kx = (2 * pi * fft.rfftfreq(N, self.pitch)).astype(np.float32)[None, :]
        self.ky = (2 * pi * fft.fftfreq(N, self.pitch)).astype(np.float32)[:, None]

    def noise(self, sx, sy=None, angle=0):
        # 仅保留整数周期。旋转的是频率椭圆而非图像，任意风向都能平铺。
        a = radians(angle)
        u = cos(a) * self.kx + sin(a) * self.ky
        v = cos(a) * self.ky - sin(a) * self.kx
        spectrum = fft.rfft2(self.rng.standard_normal((N, N), dtype=np.float32))
        spectrum *= np.exp(-0.5 * ((sx * u) ** 2 + ((sy or sx) * v) ** 2))
        field = fft.irfft2(spectrum)
        return (field - field.mean()) / field.std()

    def warp(self, field, dx=0, dy=0):
        return cv2.remap(field, (self.x + dx) / self.pitch, (self.y + dy) / self.pitch,
                         cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)

    def normals(self, h):
        # 图像行号向下，Three.js 默认 flipY 后纹理 +V 向上，故绿色与行差同号。
        nx = np.roll(h, 1, axis=1) - np.roll(h, -1, axis=1)
        ny = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
        nz = np.full_like(nx, 2 * self.pitch)
        return np.stack((nx, ny, nz), axis=-1) / np.sqrt(nx**2 + ny**2 + nz**2)[..., None]


def snow(t):
    n = t.noise
    # 轻微风蚀的脊与松散粉雪团；大尺度雪坡交给几何，不在底色里烘阴影。
    drift = n(215, 83, -17)
    pack = 0.5 + 0.5 * np.tanh(n(128) + 0.52 * n(36) - 0.5)
    wind = t.warp(n(105, 24, -17), 18 * n(90), 24 * n(105) + 4.5 * n(24))
    ridge = np.tanh(1.1 * wind - 0.42)
    tuft = n(24, 11, -22)
    powder = n(5, 4, -15)
    grain = n(1.7)
    crystal = np.clip(1.7 * (grain - 1.16), 0, 1)
    h = (4.2 * drift - 1.7 * pack + (1 - 0.55 * pack) *
         (2.95 * ridge + 0.94 * tuft + 0.46 * powder) + 0.19 * grain)
    value = 1.15 * n(68) + 0.6 * tuft + 1.2 * powder + 1.7 * grain - 4.1 * (pack - 0.36)
    value = cv2.resize(value, (N // 2, N // 2), interpolation=cv2.INTER_AREA)
    value = np.rint(value / 1.5) * 1.5
    rgb = np.stack((243 + value, 245 + 0.94 * value, 247 + 0.82 * value), axis=-1)
    rough = 0.88 - 0.145 * pack + 0.024 * powder - (0.13 + 0.12 * pack) * crystal
    return rgb, h, rough


def knots(t, bend):
    """绕节疤偏移整束纤维；局部椭圆及其尾迹以取模下标穿过边界。"""
    rng = t.rng
    knot = np.zeros_like(bend)
    irregular = t.noise(5)
    for _ in range(25):
        cx, cy = rng.integers(N, size=2)
        rx = rng.uniform(6, 33)
        ry = rx * rng.uniform(0.36, 0.98)
        wx, wy = round(12 * rx / t.pitch), round((7 * ry + 2.5 * rx) / t.pitch)
        rows, cols = np.ogrid[-wy:wy + 1, -wx:wx + 1]
        area = ((rows + cy) % N, (cols + cx) % N)
        x = cols * t.pitch
        y = rows * t.pitch + rng.uniform(-0.18, 0.18) * x
        influence = np.exp(-((x / (3.6 * rx)) ** 2 + (y / (2.1 * ry)) ** 2))
        bend[area] -= (1.1 * y + ry * rng.uniform(-0.83, 0.83)) * influence
        r = np.hypot(x / rx, y / ry) + 0.085 * irregular[area]
        slit = np.exp(-((1.4 * x / rx) ** 2 + (7 * y / ry + irregular[area]) ** 2))
        rings = np.cos(rng.uniform(9, 19) * r) * np.exp(-0.82 * r**2)
        knot[area] += rng.uniform(0.66, 1.17) * (
            0.77 * np.exp(-1.46 * r**2) + 0.24 * np.exp(-((r - 0.88) / 0.17) ** 2)
            + 0.16 * rings + 0.49 * slit)
    return knot


def timber(t):
    n = t.noise
    bend = 18 * n(300, 110) + 6 * n(132, 43) + 1.65 * n(64, 19) + 0.5 * n(23, 6)
    knot = knots(t, bend)
    # 早晚材间距随切面改变；整张宽度为整数圈，不画板边或横缝。
    cut = t.warp(n(188, 24), dy=bend)
    phase = (2 * pi * 137 / t.width) * (t.y + bend + 12 * cut)
    late = (0.5 + 0.5 * np.cos(phase)) ** 3
    late *= 0.86 + 0.31 * t.warp(n(144, 9), dy=bend)
    fibre = t.warp(n(51, 2.35), dy=bend)
    pore = np.maximum(-fibre - 1.03, 0)
    sliver = t.warp(n(15, 1.4), dy=bend)
    wash = t.warp(n(232, 62), dy=bend)
    h = (0.8 * wash + 0.37 * late + 0.18 * fibre - 0.38 * pore
         + 0.08 * sliver - 1.35 * knot)
    value = (6.5 * wash + 4.1 * cut - 24 * (late - 0.27) + 3.8 * fibre
             - 18 * pore + 2.5 * sliver - 84 * knot)
    warmth = 2.5 * cut + 1.5 * wash + 13 * knot
    # 分开量化明暗与色温，避免低占比的深色木节被自适应调色板压成色块。
    value = np.rint(value / 3) * 3
    warmth = np.rint(warmth / 3) * 3
    rgb = np.stack((226 + 0.86 * value, 205 + value - 0.35 * warmth,
                    181 + 1.09 * value - warmth), axis=-1)
    rough = 0.78 + 0.028 * wash - 0.09 * late + 0.095 * pore - 0.12 * knot + 0.032 * sliver
    # 将平铺起点移到缓变的木纹中段，三个通道同步平移 0.6 米。
    return tuple(np.roll(field, N // 4, axis=0) for field in (rgb, h, rough))


def minerals(t):
    # 环面上不规则矿物晶粒：扭曲采样坐标，晶体交界处仅混合约一像素。
    seeds = t.rng.uniform(0, t.width, (40_000, 2))
    tree = cKDTree(seeds, boxsize=t.width)
    xy = np.stack((t.x + 1.45 * t.noise(2.5), t.y + 1.45 * t.noise(2.5)), axis=-1)
    dist, idx = tree.query(xy, k=2)
    weight = np.clip((dist[..., 1] - dist[..., 0]) / t.pitch, 0, 1).astype(np.float32)
    a, b = t.rng.standard_normal(len(seeds), dtype=np.float32)[idx].transpose(2, 0, 1)
    return (a + b + weight * (a - b)) * 0.5


def stone(t):
    n = t.noise
    grain = minerals(t)
    bed = n(110) + 0.8 * n(35)
    mix = grain + 0.34 * n(19) + 0.25 * n(3.2)
    mica = np.clip((-mix - 1.04) * 1.5, 0, 1)
    quartz = np.clip((mix - 0.77) * 1.35, 0, 1)
    # 浅劈裂面、细小崩口和晶粒起伏。砌块与灰缝由壁炉几何表现。
    split = t.warp(n(66, 34, 29), 14 * n(29), 15 * n(32)) + 0.21 * n(12)
    face = np.tanh(2.3 * split)
    chip = n(3.1)
    h = (2.3 * n(63) + 1.05 * face + 0.64 * n(12) + 0.32 * chip
         + 0.15 * grain - 0.38 * mica)
    value = (6.9 * bed + 4 * n(9) + 4 * chip + 11 * grain + 18 * quartz
             - 49 * mica + 8 * np.exp(-19 * split**2))
    feldspar = 3.1 * n(20) + 2.3 * grain
    rgb = np.stack((173 + value + feldspar, 170 + value, 165 + value - feldspar), axis=-1)
    rough = 0.835 + 0.025 * bed + 0.036 * chip + 0.067 * mica - 0.15 * quartz
    return rgb, h, rough


def seam(data, axis):
    # 与内部相邻像素的平均绝对差比较，并非强行复制首尾像素。
    edge = np.abs(data.take(0, axis=axis) - data.take(-1, axis=axis)).mean()
    return edge / max(1e-6, np.abs(np.diff(data, axis=axis)).mean())


def prepare_chroma(data, strength):
    # 有损 VP8 的 4:2:0 色度上采样在外边界会钳位。用对边的双像素均值
    # 补偿缺失的邻居，第二行/列减半。切线法线比近灰色花岗岩更依赖色度。
    for rows in (data, data.swapaxes(0, 1)):
        delta = (rows[0] + rows[1] - rows[-2] - rows[-1]) * (0.5 * strength)
        rows[0] -= delta
        rows[-1] += delta
        rows[1] -= 0.5 * delta
        rows[-2] += 0.5 * delta


def save(name, data):
    path = OUT / (name + ".webp")
    if name in QUALITY and data.ndim == 3:
        prepare_chroma(data, 0.30 if name.endswith("-n") else 0.06)
    if name in ("timber-n", "timber-r"):
        data = np.rint(data / 3) * 3
    pixels = np.rint(np.clip(data, 0, 255)).astype(np.uint8)
    image = Image.fromarray(pixels)
    image.save(path, lossless=name not in QUALITY, quality=QUALITY.get(name, 92), method=6)
    with Image.open(path) as image:
        decoded = np.array(image.convert("RGB"), dtype=np.float32)
        if data.ndim == 2:
            decoded = decoded[..., 1]  # MeshStandardMaterial.roughnessMap 读取 G
    size = path.stat().st_size
    u, v = seam(decoded, 1), seam(decoded, 0)
    print(f"  {path.name:15} {decoded.shape[0]:4}px  {size:7,} B  "
          f"seam U/V {u:.2f}/{v:.2f}")
    if max(u, v) > 1.4:
        raise ValueError(f"{name} 拼接差异异常")
    return decoded, size


def generate(name, make, metres, seed, scale):
    t = Tile(metres, seed)
    rgb, height, rough = make(t)
    normal = t.normals(height)
    # 在较低分辨率上平均 GGX 的 alpha (roughness²)，保留较大的粗糙度变化。
    rough = cv2.resize(np.clip(rough, 0.35, 0.98)**2, (N // 2, N // 2), interpolation=cv2.INTER_AREA)
    print(f"{name}: tile={metres} m, normalScale={scale}")
    color, a = save(name, rgb)
    encoded, b = save(name + "-n", (normal + 1) * 127.5)
    roughness, c = save(name + "-r", np.sqrt(rough) * 255)
    mean = color.mean((0, 1), dtype=np.float64)
    code = "#" + "".join(f"{round(v):02x}" for v in mean)
    vec = encoded / 127.5 - 1
    vec /= np.linalg.norm(vec, axis=2, keepdims=True)
    error = np.degrees(np.arccos(np.clip((normal * vec).sum(axis=2), -1, 1)))
    print(f"  sRGB {code}  mean {mean.round(1)}  std {color.std((0, 1), dtype=np.float64).round(1)}"
          f"  roughness {roughness.mean()/255:.3f} ± {roughness.std()/255:.3f}"
          f"  normal error p95 {np.percentile(error, 95):.2f}°  total {a+b+c:,} B")
    return a + b + c


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    total = generate("snow", snow, 3.6, 2712, 1.0)
    total += generate("timber", timber, 2.4, 1624, 1.0)
    total += generate("stone", stone, 1.6, 1944, 0.9)
    print(f"WebP total: {total:,} B")
    if total > 1_400_000:
        raise SystemExit("WebP 超出 1.4 MB 预算")
