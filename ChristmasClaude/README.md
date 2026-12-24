# 雪夜小镇 SnowTown

一张能走进去的圣诞贺卡：Three.js 第一人称雪夜小镇，踩雪、听壁炉、点亮圣诞树，祝福语写在链接里。

![雪街](docs/images/01_street.jpg)

## 贺卡参数

`?to=名字&msg=祝福&from=落款`，上限分别为 14 / 60 / 14 个字。内容只存在于链接中，没有后端；用户输入只作为纯文本或 canvas 绘制。

## 运行

Node.js 22.12+，浏览器需支持 WebGL 2 与浮点渲染目标。

```sh
npm ci
npm run dev
npm test          # 布局、碰撞、贺卡参数、动捕数据
npm run smoke     # 生产包：桌面、手机、恶意输入（需本机 Chrome）
TAKE=r01 node tools/lookdev.mjs street tree   # 固定时钟截图
node tools/measure.mjs fps                    # 前台窗口实测帧率
SITE=https://你的域名/ node tools/stills.mjs   # 换域名后重出二维码与配图（需 ffmpeg）
```

## 操作

`WASD` 行走，`Shift` 加快，拖动环顾，`1`–`4` 切换地点，`E` 点灯，`M` 声音，`P` 拍照，`H` 隐藏界面。触屏左下角拖动行走，其余区域环顾。

## 实现

- `src/layout.js` 空间契约；`src/glow.js` 开场烘焙 69 处灯光的俯视光照图；`src/snow.js`、`src/snowmat.js` 脚印与雪面；`src/sky.js` 极光；`src/sound.js` 全部声音现场合成。
- 豆豆由 `tools/doudou.py` 从 Blender 工程导出，动作由 `tools/mocap.py` 从单目动捕结果提取。
- 光照为开场预计算，不是实时全局光照。
