# 雪夜来信 · 场景约定

送信人写下两行字，收信人直接站到灯牌前。读完信可走到炉边、听铃声、回头看脚印。所有视角都在同一座实景尺度的小镇里，沿路没有切换 360° 背景图。

## 参考与美术

没有随项目提供实拍底片。参考 [罗瓦涅米圣诞老人村冬景](https://santaclausvillage.info/wp-content/uploads/2023/06/hero-winter-scaled.jpg) 的人树比例、钟楼尖顶与挂雪杉枝，[度假村极光](https://santaclausvillage.info/wp-content/uploads/2026/09/Santa-Claus-Holiday-Village-and-Northern-Lights-Rovaniemi-Lapland-Finland-2-Copy-1536x855.jpg) 的山墙出挑、檐灯与极光褶皱，以及 [Apukka 木屋](https://santaclausvillage.info/wp-content/uploads/2023/06/restaurant-aitta-under-northern-lights-apukka-resort-rovaniemi-lapland-finland-640x360.jpg) 的雪地低照度冷暖关系。照片只作观察，不作为贴图或发布素材。虚构的北欧广场，月光从西北上方斜射，阴影偏蓝，窗户和树灯由烛黄过渡到琥珀色，前景雪保留层次；树和雪人要像带雪的实物。

视觉色板：蓝墨 `#0b1b34`、月下雪 `#afc9e3`、极光 `#6ce7c6`、松针 `#133732`、蜡封 `#b62b36`、信纸金 `#ffe3a6`。中文宋体与拉丁花体用于抬头/牌匾，操作用系统黑体。界面让出天际线，主要动作是寄出贺卡，信纸、信封与雪花邮戳是贯穿两个世界的图形。

## 米制空间

- `1 unit = 1 m`，+Y 向上，+X 向东，初始朝 -Z。以圣诞树干底为 (0,0,0)。雪面基准 y=0，平地起伏约 ±0.04 m，基座埋入至少 0.08 m。步行眼高 1.61 m，玩家半径 0.27 m，边界 x∈[-12,12]、z∈[-9,15]。通过小步分解、分轴滑动避开实体。木屋封闭不可穿过，壁炉在右后方的户外石砌休息区。
- 初始镜头在 (0,1.61,12.2)，向上约 8°，纵向 FOV 约 59°。保证 x∈[-2.5,2.5]、z∈[3.1,15] 视线通畅，星尖上方留出极光。广场灯在 (-3.95,6.6)、(4.45,5.2) 附近，栏杆、邮筒和雪人靠两侧。壁炉中心 (6.35,-6.5)，朝向 (-0.72,0.69)。
- 主树高 7.9 m（含金星），基部半径 2.35–2.55 m，第一圈树枝 ≥0.66 m，深色绿枝、蓬松覆雪、亮金灯串、少量深红/金属球。礼盒沿树根两侧放，不超过 2.48 m 半径。正面 x∈[-1.28,1.28]、z≥1.65、y≤1.94 留给独立的发光贺卡牌，牌面中心 (0,1.13,2.52)，正面 +Z。
- 木屋表面朝 +Z，绕 Y 旋转 yaw，屋身中心 (x,z)、净宽 w、进深 d 在 `src/plan.js`。地基、短台阶/栏杆等不要超出屋身前方 0.7 m。钟楼中心 (-5.45,-13.3)，尖顶高约 11 m。静态环境延伸至 100 m，远山林和空气透视遮挡地图边沿。

## 模块接口与预算

- 典型目标：含后处理 < 300 次绘制；树与礼物 ≤15 万三角，林地 ≤15 万，木屋群与钟楼 ≤13 万，其他近景与山地 ≤15 万。树枝、灯串、窗格、礼盒等按材质批处理或实例化，外观优先。固定随机种子。光照在半浮点线性空间计算，普通颜色传 sRGB，发光体用线性 HDR。
- `src/batch.js` 导出 `Batch`，`const b = new Batch()`。每次调用用数组传坐标/尺寸，旋转为 Euler XYZ 弧度数组或 THREE.Quaternion，默认零。`b.box(mat,color,center,size,rotation?)`、`b.ball(mat,color,center,[rx,ry,rz],segments=8,rings=6,rotation?)`、`b.rod(mat,color,start,end,radius,segments=8,endRadius=radius)`、`b.geometry(mat,color,geometry,center=[0,0,0],scale=[1,1,1],rotation?)`。`b.finish()` 返回按材质合批的 THREE.Group。color 是十六进制 sRGB、THREE.Color 或线性 RGB 三元数组。材质必须支持 vertexColors。每个材质可设 `userData.tile`（米，世界平面 UV；缺省保留原 UV）、`userData.noShadow`（不投影）。另导出 `random(seed)` 返回可调用的 [0,1) 随机函数。
- `m` 共用顶点染色材质：`snow` 近白，`timber` 浅褐木纹（以 tint 乘暗），`stone` 中浅灰，`paint` 白漆，`iron` 白铁，`brass` 浅金金属，`glass` 深反射玻璃，`light` 不受光的白色 MeshBasicMaterial。`glows` 是共享数组，增加光晕用 `glows.push([x,y,z,0xffb553,0.38,0.55])`，末两项是米制直径和线性峰值。光晕无实体，灯泡需另建亮点。灯光、天空、雾、屏幕泛光、反射和光照烘焙由主场景统一处理。
- `src/evergreen.js` 导出 `createTree(m,glows)` → `{root, update(t, pulse)}`（秒与 0..1 点击闪亮度），`createForest(m, trees)` → THREE.Group，trees 是 `[x,y,z,height,radius]` 数组。主程序给定近中景树的位置。`src/cabins.js` 导出 `createCabins(m,glows,sites)` → THREE.Group。`tools/surfaces.py` 生成 `public/surfaces/{snow,timber,stone}{,-n,-r}.webp`。避免运行时外部请求。

## 验收

固定时钟拍广场、灯牌、壁炉、背面和边界，探针开关对比同曝光暗部亮度与裁切。鼠标、键盘、双区触摸都能漫步，真实移动才留印。URL 中只保留公开的 `to` 与 `msg`，收信无需账号，音效必须由用户开启。所有发布素材只取自真实浏览器渲染或同一音频图的离线输出。
