# 今年平安夜，三家最强 AI 各建了一座能踩雪的 3D 极光小镇

同一道 Three.js 圣诞雪夜实景 + URL 电子贺卡命题，三家旗舰模型（**ChatGPT 6.3 Astra**、**Claude Opus 5.6**、**Gemini Carbon**）的完整独立源码与实测对比合集。

## 目录结构

| 目录 | 对应模型 | 作品名 | 部署路径（三合一 GitHub Pages） |
| :--- | :--- | :--- | :--- |
| `ChristmasGPT/` | ChatGPT 6.3 Astra | 《雪夜来信 Snowfall Post》 | `/Christmas2026/gpt/` |
| `ChristmasClaude/` | Claude Opus 5.6 | 《雪夜小镇 SnowTown》 | `/Christmas2026/claude/` |
| `ChristmasGemini/` | Gemini Carbon | 《极光雪夜 · 圣诞木屋》 | `/Christmas2026/gemini/` |
| `docs/` | 评测文稿与对比图 | 公众号长文 `wechat-article.md` 与 `comparison/` | — |
| `index.html` | 统一入口页 | 三座雪夜小镇导航与祝福参数联动页 | `/Christmas2026/` |

## 一键部署到 GitHub Pages

三套工程均已配置 `base: './'` 纯相对静态路径且无任何后端依赖，支持两种部署方式：

### 方式一：单仓库三合一部署（推荐）
直接将本仓库推送至 GitHub `main` 分支，仓库内 `.github/workflows/deploy.yml` 会自动使用 Node 22 依次构建三套工程并合并发布：
1. 在 GitHub 新建仓库并推送本目录到 `main` 分支；
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**；
3. 等待工作流运行完成，即可同时访问：
   - 统一入口：`https://freeman5860.github.io/Christmas2026/`
   - Astra：`https://freeman5860.github.io/Christmas2026/gpt/?to=小林&msg=圣诞快乐`
   - Opus 5.6：`https://freeman5860.github.io/Christmas2026/claude/?to=小林&from=老金&msg=圣诞快乐`
   - Gemini Carbon：`https://freeman5860.github.io/Christmas2026/gemini/?to=小林&from=老金&msg=圣诞快乐`

### 方式二：拆分为三个独立仓库部署
`ChristmasGPT/`、`ChristmasClaude/`、`ChristmasGemini/` 各自均自带完整的 `package.json`、`vite.config.*` 与 `.github/workflows/pages.yml`，可单独推送至各自仓库独立发布 GitHub Pages。
