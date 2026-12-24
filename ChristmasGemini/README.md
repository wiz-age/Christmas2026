# 极光雪夜 · Three.js 圣诞 3D 实景电子贺卡

一个可直接部署到 GitHub Pages 的可玩 3D 圣诞雪夜网页：支持第一人称踩雪留脚印、纯 Web Audio API 合成壁炉噼啪声与雪地咯吱声、自定义 GLSL 北欧极光与飘雪，并内置 **URL 参数电子贺卡彩蛋** 与 **带二维码圣诞明信片海报导出**。

## 快速体验参数彩蛋

在访问地址后拼接 URL 参数，祝福语会自动挂到圣诞树发光灯牌与壁炉烫金贺卡上：

```text
?to=小明&from=老金&msg=圣诞快乐，愿今年所有代码一次过
```

也支持直接通过页面右上角「写贺卡送朋友」实时编辑并一键复制链接或导出明信片 PNG。

## 本地开发与构建

```bash
npm install
npm run dev
npm run build
```

## 部署到 GitHub Pages

项目已内置 `.github/workflows/deploy.yml` 与 `base: './'` 配置：
1. 将仓库推送至 GitHub `main` 分支；
2. 在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**；
3. 推送后自动构建并发布静态站点。
