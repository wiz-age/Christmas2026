# 雪夜来信

一座可以走进去的圣诞雪夜小镇。打开链接，树下的灯牌会写上收信人的名字和祝福。

```bash
npm ci
npm test
npm run dev
```

本地预览地址不能发给朋友。要公开分享，把仓库推到 GitHub，在 Settings → Pages 里把来源设为 GitHub Actions，等 `pages` 工作流跑完。

贺卡链接形如：

```text
https://<user>.github.io/<repo>/?to=小鹿&msg=愿今夜，有人为你留一盏灯。
```

`to` 最多 12 个字，`msg` 最多 36 个字。名字和祝福写在网址里，拿到链接的人都能看到。

操作：WASD 或左侧滑动行走，拖动或右侧滑动环视，点树听铃，点灯牌读信，点邮筒写信。声音要自己打开。

```bash
npm run bake    # 改了静态几何或主光之后重做
npm run look
npm run build
npm run smoke
```

星空来自 Poly Haven 的 Qwantani Night (Pure Sky)，Greg Zaal 拍摄、Jarod Guest 处理，CC0。字体见 `public/fonts` 里的 OFL 文本。
