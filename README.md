# haoqianpro.github.io

李梧歌的个人静态网页集，在线地址：<https://haoqianpro.github.io/>。

这个仓库用于存放个人制作的独立 HTML 页面。每一篇内容各自成篇，拥有自己的版式、样式与交互；根目录的首页作为统一入口，方便浏览和进入各个页面。

## 当前页面

| 页面 | 文件 | 内容 |
| --- | --- | --- |
| 首页 · 字里行间 | `index.html` | 站点入口，汇集并导航所有独立页面。 |
| 2026 年度总结 | `2026年终总结.html` | 一份写给 2026 的年终总结，围绕战争与和平、AI 与体温，以及普通人的生活展开。 |
| 四时甜味 · 中式甜点图鉴 | `四时甜味-中式甜点图鉴.html` | 春夏秋冬各三味的中式甜点图鉴，包含像素画、口味、吃法、由来、家庭做法，以及一百余种甜点名录。 |
| 楚河汉界 | `楚河汉界.html` | 2.5D 立体中国象棋人机对弈小游戏：四档电脑棋力，立体棋子起落与吃子飞旋动效，支持执红/执黑、悔棋、支招、音效与移动端。 |

## 项目特点

- 使用 HTML5、CSS3 和原生 JavaScript 编写，不依赖前端框架。
- 纯静态站点，不需要安装依赖、构建或打包。
- 各页面相互独立，样式与交互分别维护，单个文件即可打开。
- 页面采用响应式布局，适配桌面端与移动端。
- 图形、图标多为内置 SVG、CSS 或 canvas 绘制；部分页面会加载 Google Fonts。

## 目录结构

```text
haoqianpro.github.io/
├── index.html                      # 首页 / 页面导航
├── 2026年终总结.html               # 2026 年度总结
├── 四时甜味-中式甜点图鉴.html       # 中式甜点图鉴
├── 楚河汉界.html                   # 2.5D 中国象棋人机对弈
├── assets/
│   ├── favicon.svg                 # 站点图标
│   └── previews/                   # 首页作品卡片使用的页面预览图
│       ├── annual-2026.webp
│       ├── chuhe-hanji.webp
│       └── sishi-tianwei.webp
├── tests/
│   └── engine.test.js              # 象棋棋规与引擎回归测试（Node，无第三方依赖）
└── README.md
```

## 本地预览

直接打开 `index.html` 即可浏览，也可以在项目根目录启动一个静态文件服务器：

```powershell
python -m http.server 8000
```

然后访问 <http://localhost:8000/>。如果系统没有 `python` 命令，可以改用 `py -m http.server 8000`。

## 测试

`楚河汉界.html` 的棋规与电脑棋手逻辑可以通过 Node 直接回归测试（在项目根目录运行）：

```powershell
node tests/engine.test.js
```

测试覆盖初始局面的逐层着法计数（perft）、记谱、马腿/象眼/炮架/将帅照面等规则，以及四档棋力的合法着法与耗时。

## 内容维护

- 新的独立页面放在仓库中，并保持文件可单独打开。
- 新页面完成后，在首页添加对应入口，方便统一访问。
- 页面之间使用相对路径链接，确保在本地和 GitHub Pages 上都能正常跳转。
- 仓库通过 GitHub Pages 发布，线上站点对应 `master` 分支。

## 仓库

- GitHub：<https://github.com/haoqianpro/haoqianpro.github.io>
- 默认分支：`master`
