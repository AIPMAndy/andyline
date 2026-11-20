<p align="right">
  <a href="README.md">English</a>
  &nbsp;·&nbsp;
  <a href="README.zh-CN.md"><b>简体中文</b></a>
</p>

# AndyLine

### 把新标签页做成一份安静的报纸,而不是仪表盘。

AndyLine 用一个克制的版面取代 Chrome 默认的新标签页:你打开的所有标签、收藏的所有书签、想回头读的所有页面 — 全部平铺在一屏。标签按域名分组,首页被单独拎出来;书签按文件夹分组;「稍后读」放在最底部,像一份阅读清单。Chrome 原生标签组则有第二个页面 — 一个可以看见、定位、折叠、整组关闭的控制室。

没有服务器。没有账号。没有外网请求。没有埋点。只是一个 Chrome 扩展。

![AndyLine — 编辑风格的新标签页,标签按域名分组,书签按文件夹分组,最底部是稍后读清单](docs/images/hero-light.png)

---

## 三分钟装好

### 方案 A — 把仓库丢给编程助手

对 Claude Code、Codex 或任何 coding agent 说:

> 帮我装一下 https://github.com/AIPMAndy/andyline

它会自己 clone、加载、打开 `chrome://extensions` 让你确认。一分钟左右。

### 方案 B — 手动安装

```bash
git clone https://github.com/AIPMAndy/andyline.git
```

1. 打开 Chrome,访问 `chrome://extensions`
2. 打开右上角的 **开发者模式**
3. 点 **加载已解压的扩展程序**
4. 选刚 clone 下来的 `extension/` 文件夹

打开一个新标签页,AndyLine 就是你的主页了。

---

## 它和别的新标签页有什么不同

**编辑感,不是信息感。** 多数新标签页是状态栏 — 数字、迷你图表、天气。AndyLine 的灵感来自一份实体报纸:衬线大标题、等宽小字说明、克制的留白、唯一的钴蓝点缀。它想让你慢半秒,而不是更快。

**四个版面,零设置项。** 01 当前 · 02 书签 · 03 稍后读 · 04 分组。每一栏都默认显示,每一个行为都是合理默认。没有开关、没有主题选择、没有账号配置。

**手绘图标库。** 62 个图标,全部手画,16×16,1.25 描边宽度,方形端点。不是图标字体,不是 sprite sheet,不是 emoji。每个域名有自己的形状 — Gmail 是信封,GitHub 是 octocat 剪影,Stratechery 是段落符号。

**跟随系统主题,自动切换。** 读你操作系统的浅色/深色设置。应用里没有切换按钮 — 正确答案已经在你电脑上了。

**本地优先,这是设计选择。** 标签和书签直接从 Chrome 读,稍后读存在 `chrome.storage.local`。没有任何数据上网。

---

## 浅色与深色

两种模式都内置。色板会翻转 — 暖米白纸变成深炭上的米白 — 但字体、间距、栏位节奏完全一致。界面上没有"日间模式"或"夜间模式"按钮;AndyLine 就是它本来的样子。

| 浅色 | 深色 |
|:----:|:----:|
| ![AndyLine 浅色模式](docs/images/hero-light.png) | ![AndyLine 深色模式](docs/images/hero-dark.png) |

---

## 第一次打开 — 你还没积累任何标签

如果你刚装好 Chrome,从没收藏过书签,页面不会崩 — 它会安静。刊头还在,日期还在跟你打招呼,版权区还在告诉你 AndyLine 是什么。

![AndyLine 空状态 — 首次安装、没有任何书签和标签时的样子](docs/images/first-run.png)

> 暂无书签。
> *收藏几个就能在这里看到了。*

当前栏目在没有标签时自动隐藏。稍后读会显示「什么都没存。活在当下。」这是刻意的。一个在空状态下还要写一大段道歉文案的新标签页,是更糟的产品。

---

## 功能清单

- **按域名分组** — 每个打开的标签归到自己的域名卡片。GitHub、Gmail、X、Notion、YouTube、Hacker News,每个一张卡。
- **原生标签组看板** — 第二个页面读取所有窗口的 `chrome.tabGroups` 分组。每张卡显示分组颜色、标签、域名、活动/固定数量,并提供定位、折叠、整组关闭;关闭前只确认这一组。
- **刊头分组计数** — 新标签页的 Groups 链接旁显示 `N 组 · M 个散落`,不用打开第二个页面就能看到浏览器压力。
- **首页卡片** — Gmail 收件箱、X 首页、YouTube、LinkedIn、GitHub 首页、Notion 首页被拎到最上面,组成一个独立的组,一键跳到「我通常开始的地方」。
- **书签面板** — 按 Chrome 书签的顶级文件夹组织。子文件夹变成子卡片。每张卡片显示六项 + 一个「+N 更多」展开器。
- **重复检测** — 同一个页面开两次时,卡片会出现「1 重复」标签,带「关闭 1 个」按钮。
- **活动标签 LIVE 标记** — 当前聚焦的标签有一个钴蓝色 LIVE 点,一眼知道哪个窗口拥有你的注意力。
- **稍后读** — 关掉之前打个勾。已存的项目出现在底部清单,带相对时间戳(「2 天前」「30 分钟前」「7 小时前」)。
- **归档 + 搜索** — 已完成的稍后读项目折叠到归档区,带内联搜索框。
- **嗖的一声 + 彩屑** — 关掉标签会触发合成的嗖声(Web Audio,无文件)和小彩屑爆破。
- **Localhost 端口标签** — `localhost:3000`、`localhost:5173`、`localhost:8080` 自动标注端口号,能一眼区分 vibe coding 项目。
- **跨窗口跳转** — 点击标签直接切到它所在的窗口,不会开新标签。
- **系统主题** — `prefers-color-scheme: light | dark`,应用内无切换按钮。
- **100% 本地** — 数据永不离开你的电脑。
- **纯 Chrome 扩展** — 无服务器,无 Node.js,无 npm,除了 `git clone` 没有构建步骤。

---

## 它是怎么工作的

```
你打开一个新标签页
  → AndyLine 调 chrome.tabs.query()
  → 标签按域名分组(hostname → eTLD+1)
  → 首页(Gmail 收件箱、X 首页等)被抽出来,放在顶部卡片
  → chrome.bookmarks.getTree() 返回你的书签树
  → 每个顶级文件夹变成一张书签卡片
  → chrome.storage.local 返回你的稍后读清单
  → 三个栏目按顺序渲染:01 当前 · 02 书签 · 03 稍后读
  → 点击标签标题 → chrome.tabs.update(tabId, {active: true}) + chrome.windows.update(windowId, {focused: true})
  → 点击 Groups → groups.html 调 chrome.tabGroups.query()
  → 每个分组一张卡:颜色、标题、标签、窗口、活动/固定数量
  → 关闭分组 → 确认后 chrome.tabs.remove(该组全部 tab id)
  → 勾选稍后读项 → 自动归档
  → 关闭标签 → 嗖声 + 彩屑,然后 chrome.tabs.remove(tabId)
```

全部在 Chrome 扩展沙箱里跑。无外部服务器,无 API 调用,无数据外传。`manifest.json` 里扩展的 network 权限为零。

---

## 技术栈

| 层 | 选择 | 理由 |
|----|------|------|
| 扩展平台 | Chrome Manifest V3 | 新 Chrome 扩展必须,面向未来 |
| 存储 | `chrome.storage.local` | 沙箱内,重启不丢 |
| 音效 | Web Audio API(合成) | 仓库里无音频文件,无 CDN 依赖 |
| 动画 | CSS transitions + 小型 JS 粒子系统 | 不引动画库,不掉帧 |
| 字体 | Newsreader(衬线)、Inter(无衬线)、JetBrains Mono(数据) | 像印刷品的编辑型配对 |
| 点缀色 | 单一钴蓝(`#1d4ed8`) | 一种颜色,在两种主题里都一致 |
| 构建 | 无 | 原生 HTML + CSS + JS。打开文件夹就能改。 |

扩展体积:**七个核心文件**(`manifest.json`、`index.html`、`app.js`、`style.css`、`groups.html`、`groups.js`、`groups.css` + 62 个 SVG 图标)。没有 `node_modules`。没有打包器。没有 TypeScript 编译步骤。

---

## 仓库结构

```
andyline/
├── extension/                  ← Chrome 扩展源码
│   ├── manifest.json
│   ├── index.html             ← 新标签页
│   ├── app.js
│   ├── style.css
│   ├── groups.html            ← 标签组控制室
│   ├── groups.js
│   ├── groups.css
│   ├── icons/                  ← 62 个手绘 SVG 字形(16×16)
│   └── icons-large/            ← 扩展工具栏图标(128, 48, 32, 16)
├── docs/
│   └── images/                 ← README 截图(hero-light、hero-dark、first-run)
├── AGENTS.md                   ← 给编程助手的安装引导
├── README.md                   ← English
├── README.zh-CN.md             ← 简体中文(本文件)
├── LICENSE                     ← MIT
└── icon-256.png                ← 商店图标
```

---

## 隐私

AndyLine 完全本地。扩展在 `manifest.json` 中声明的权限:

- `tabs` — 读取打开的标签、切换到它们
- `tabGroups` — 读取 Chrome 原生标签组、折叠分组
- `bookmarks` — 读取书签树
- `storage` — 持久化稍后读项目
- `chrome_url_overrides.newtab` — 替换新标签页

扩展**没有**声明:

- `host_permissions` — 不读任何页面内容,无跨域读
- `web_accessible_resources` — 不向任何网页暴露内容
- `scripting` — 不向任何标签注入代码
- `permissions` 或 `host_permissions` 里**任何一个** URL — 不发起任何网络请求

没有分析 SDK,没有埋点端点,没有远程配置。想验证的话,在新标签页打开 DevTools,切到 Network 面板,你会看到零请求离开你的电脑。

---

## 路线图

**已上线**

- 按域名分组 + 首页卡片
- Chrome 原生标签组看板(第二个页面)
- 按顶级文件夹组织的书签面板
- 稍后读清单 + 带搜索的归档
- 重复检测
- 系统主题(浅/深)
- 62 个手绘 SVG 图标
- 跨窗口标签聚焦
- 关闭时的嗖声 + 彩屑

**下一步**

- 键盘快捷键(`⌘K` / `Ctrl+K`),给重度用户
- 按域名静默(自动关掉超过 7 天的 GitHub 标签)
- 工作区配置(不同项目用不同的稍后读集合)

**考虑中**

- Firefox 移植(扩展只用 Manifest V3 表面,没用任何 Chrome-only API)
- 稍后读项目以 JSON / Markdown 形式导入导出

有新想法?开个 issue,打 `enhancement` 标签。或直接发 PR — 看 `AGENTS.md` 了解编程助手友好的贡献流程。

---

## 常见问题

**为什么「当前」栏有时候会自己消失?**
如果你所有 Chrome 窗口加起来一个标签都没有(很少见,浏览器重启时可能),那一栏会消失。你一开新标签它就回来。

**为什么没有设置面板?**
所有行为都是默认。想要改默认?那是个 feature request — 开个 issue。我们发现设置菜单是产品逃避立场的方式。

**为什么用衬线字体?**
多数新标签页都用同一套系统无衬线。我们想让 AndyLine 一眼就和别的标签页不一样。Newsreader 是当代复刻的报纸字体 — 它会让你慢半秒,这正是整个产品的目的。

**为什么不用图标字体?**
图标字体在不同操作系统下渲染不一样,装了广告拦截器还会断。62 个 SVG 加起来不到 30 KB,哪里渲染都一样。

**Brave / Arc / Edge 上能用吗?**
能。任何支持 Manifest V3 的 Chromium 内核浏览器都能加载 AndyLine。我们在 Chrome stable 上测。

**Firefox 上能用吗?**
暂时不行。Firefox 对 Manifest V3 的支持还不完整。Firefox 移植在路线图上。

**稍后读能跨设备同步吗?**
暂时不能。已存项目在 `chrome.storage.local` 里,每台机器独立。如果登录了 Chrome 账号,书签会原生同步,稍后读不会。

**为什么叫 AndyLine?**
因为听起来像浏览器顶部那一行安静的标签。也因为它不叫 Tab Out — 那是从哪里 fork 来的项目名。

---

## 贡献

欢迎提 bug 和发 PR。读 [`AGENTS.md`](AGENTS.md) 了解编程助手友好的贡献流程。想加新域名图标,按 16×16、1.25 描边宽度、方形端点的规范画,然后加到 `extension/icons/`。

## 许可证

MIT — 见 [`LICENSE`](LICENSE)。

---

<sub>作为 Chrome 扩展设计的一次小型编辑实验而做。 <a href="https://github.com/AIPMAndy/andyline">github.com/AIPMAndy/andyline</a></sub>