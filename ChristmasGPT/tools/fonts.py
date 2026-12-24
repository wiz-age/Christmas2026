"""Optional: uv run --with 'fonttools[woff]' python tools/fonts.py (after npm ci)."""
from pathlib import Path
from shutil import copyfile

from fontTools import subset
from fontTools.ttLib import TTFont

fonts = Path("node_modules/@fontsource")
out = Path("public/fonts")
out.mkdir(exist_ok=True, parents=True)

headings = ("雪夜来信北极邮局圣诞快乐平安广场星光树下灯火炉边暖冬小镇木屋"
            "致亲爱的朋友你我好小鹿见字如晤愿今有人为留一盏明年起看第场"
            "送给新向远方写张贺卡封收件祝福回到中来自份礼物拆开存片"
            "把寄出藏在这棵一点满天繁都亮了遇风也想和走过每个再相见，。！：、")


def cut(package, weight, filename, title):
    path = fonts / package
    src = path / "files" / f"{package}-chinese-simplified-{weight}-normal.woff2"
    font = TTFont(src)
    options = subset.Options()
    options.recalc_timestamp = False
    sub = subset.Subsetter(options=options)
    sub.populate(text=headings)
    sub.subset(font)
    for key, name in [(1, title), (2, "Regular"), (3, title), (4, title), (6, title)]:
        font["name"].setName(name, key, 3, 1, 0x409)
    font.save(out / filename)
    copyfile(path / "LICENSE", out / f"{package}-OFL.txt")


cut("noto-serif-sc", 600, "post.woff2", "SnowfallSerif")
cut("ma-shan-zheng", 400, "letter.woff2", "SnowfallBrush")
script = fonts / "pinyon-script"
copyfile(script / "files/pinyon-script-latin-400-normal.woff2", out / "pinyon.woff2")
copyfile(script / "LICENSE", out / "pinyon-script-OFL.txt")
