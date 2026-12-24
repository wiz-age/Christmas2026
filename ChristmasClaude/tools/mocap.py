"""把 12/21 流水线解算出的 120 帧骨架（motion/fit.npz）压成豆豆能用的几条曲线。

坐标换到“身体系”：y 向上，z 朝身体正前方。人有膝盖、豆豆没有，
所以腿部屈伸只保留骨盆高度，交给网页端映射成身体下沉。

用法：python tools/mocap.py <fit.npz> <输出.json>
"""
import json
import sys

import numpy as np

d = np.load(sys.argv[1])
up = np.array([0., 0., 1.])
left = d["BodyLeft"] / np.linalg.norm(d["BodyLeft"], axis=1, keepdims=True)
front = np.cross(left, up)


def dot(a, b):
    return (a * b).sum(1)


spine = d["Collar"] - d["Pelvis"]
ball = d["Ball"] - d["Collar"]
nose = d["Nose"] - (d["Ear.L"] + d["Ear.R"]) / 2
curves = {
    "pelvis": d["Pelvis"][:, 2] / d["Pelvis"][:, 2].max(),
    "lean": np.arctan2(dot(spine, front), spine[:, 2]),
    "side": np.arctan2(dot(spine, left), spine[:, 2]),
    "ballUp": ball[:, 2],
    "ballFront": dot(ball, front),
    "head": np.arctan2(nose[:, 2], dot(nose, front)),
}
out = {
    "fps": float(d["fps"]), "frames": len(ball),
    "curves": {k: np.round(v, 4).tolist() for k, v in curves.items()},
}
with open(sys.argv[2], "w") as f:
    json.dump(out, f, separators=(",", ":"))
for k, v in curves.items():
    print(f"{k:10s} min {v.min():+.3f} max {v.max():+.3f} 首尾差 {v[-1] - v[0]:+.3f}")
