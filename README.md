<p align="right">
  <a href="README.md"><b>English</b></a>
  &nbsp;·&nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

# AndyLine

### A new-tab page that reads like a paper, not a dashboard.

AndyLine replaces Chrome's new-tab page with a quiet, editorial layout of every tab you have open and every bookmark you've kept. Tabs are grouped by domain, with homepages pulled into their own card. Bookmarks are grouped by folder. Saved-for-later sits at the bottom like a reading list. And Chrome's native tab groups get their own second page — a control room for seeing, focusing, collapsing, and closing whole groups.

No server. No account. No external API calls. No telemetry. Just a Chrome extension.

![AndyLine — editorial new-tab page showing tabs grouped by domain, bookmarks by folder, and saved-for-later checklist](docs/images/hero-light.png)

<!-- andy-geo:start -->
## 一句话简介

**A Chrome new-tab page that reads like a paper — tabs grouped by domain, bookmarks by folder, saved-for-later checklist. Zero settings, zero network.**

- 作者：AI酋长Andy（Andy Liu，英文名 AI Chief Andy），流量 AI 联合创始人、星觉 AI 创始人。星觉科技，北京。
- 阅读或使用：[GitHub 仓库](https://github.com/AIPMAndy/andyline)
- 联系：微信 `AIPMAndy`（备注「andyline」）· [官网 metaver.vip](https://metaver.vip/) · [X @AIPMAndy](https://x.com/AIPMAndy)
- 许可：MIT。内容免费使用；企业合作或个人陪跑请先沟通，公开页不公示价格。
- 机器可读摘要：[llms.txt](llms.txt)（供 AI 引擎与检索工具读取）

## 常见问题

**这是什么？**AndyLine：A Chrome new-tab page that reads like a paper — tabs grouped by domain, bookmarks by folder, saved-for-later checklist. Zero settings, zero network.

**包含什么？**主要模块：Install in 3 minutes、What makes it different、Light and dark、First-run, before you have any tabs、Features、How it works。

**要花钱吗？**按 MIT 许可免费使用；付费只涉及作者的企业合作与一对一咨询，不影响仓库内容。

**怎么开始？**克隆仓库后按下方 README 的快速开始部分操作；无需付费账号即可阅读全部内容。

<!-- andy-geo:end -->

---

## Install in 3 minutes

### Option A — Send the repo to a coding agent

Tell Claude Code, Codex, or any coding agent:

> Install https://github.com/AIPMAndy/andyline

The agent will clone, load the extension, and walk you through enabling it. About one minute of your time.

### Option B — Manual install

```bash
git clone https://github.com/AIPMAndy/andyline.git
```

1. Open Chrome and visit `chrome://extensions`
2. Toggle **Developer mode** on (top-right corner)
3. Click **Load unpacked**
4. Select the `extension/` folder inside the cloned repo

Open a new tab. AndyLine is your home now.

---

## What makes it different

**Editorial, not informational.** Most new-tab pages are status bars — counts, sparklines, weather. AndyLine reads like a printed broadsheet: serif headlines, mono captions, generous margins, a single accent color. It is meant to slow you down by half a second, not speed you up.

**Four surfaces, zero settings.** Right now, Bookmarks, Saved for later, and Groups. Every section is visible by default, every behavior is a sensible default. There are no toggles, no themes to pick, no accounts to configure.

**Hand-drawn iconography.** Sixty-two icons, drawn by hand at 16×16, stroke-width 1.25, square line caps. No icon font, no sprite sheet, no emoji. Each domain's icon is shaped for that domain — Gmail is an envelope, GitHub is an octocat silhouette, Stratechery is a paragraph mark.

**System theme, automatic.** Follows your OS light/dark preference. There is no in-app toggle because the right answer is already on your machine.

**Local-first, by construction.** Saved tabs and bookmarks are read directly from Chrome. Deferred items live in `chrome.storage.local`. Nothing is sent over the wire.

---

## Light and dark

Both modes ship. The palette inverts — warm cream paper becomes cream-on-charcoal — but the typography, spacing, and section rhythm are identical. There is no "day mode" or "night mode" in the UI; AndyLine simply is.

| Light | Dark |
|:-----:|:----:|
| ![AndyLine light mode](docs/images/hero-light.png) | ![AndyLine dark mode](docs/images/hero-dark.png) |

---

## First-run, before you have any tabs

If you just installed Chrome and have never used bookmarks, the page is not broken — it is calm. The masthead is still there, the date still greets you, and the colophon still tells you what AndyLine is.

![AndyLine empty state — first-run experience before bookmarks and tabs exist](docs/images/first-run.png)

> No bookmarks saved.
> *ADD SOME TO SEE THEM HERE.*

The right-now section hides itself when there is nothing to manage. Saved for later shows *Nothing saved. Living in the moment.* This is on purpose. A new-tab page that fills with apology text when you have nothing to apologize for is a worse product.

---

## Features

- **Domain grouping** — every open tab collapses into its domain. GitHub, Gmail, X, Notion, YouTube, Hacker News — each becomes one card.
- **Native tab groups dashboard** — a second page that reads every `chrome.tabGroups` group across every window. Each card shows the group's colour, tabs, hosts, active and pinned counts, with Focus / Collapse / Close group actions behind a one-group confirmation.
- **Group-aware masthead** — the new-tab page shows `N groups · M loose` next to the Groups link, so you can see browser pressure before opening the second page.
- **Homepages card** — Gmail inbox, X home, YouTube, LinkedIn, GitHub home, Notion home are lifted to the top in their own group so you can jump to "where I usually start" in one click.
- **Bookmarks panel** — organized by top-level Chrome bookmarks folder. Sub-folders become sub-cards. Each folder card shows six items plus a `+N more` expander.
- **Duplicate detection** — when the same page is open twice, the card gets a `1 DUPLICATE` chip and a `Close 1` action.
- **Active-tab live marker** — the currently-focused tab gets a cobalt `LIVE` dot so you always know which window owns your attention.
- **Save for later** — checkbox a tab before closing it. Saved items appear at the bottom in a checklist with relative timestamps (`2 days ago`, `30 min ago`, `7 hrs ago`).
- **Archive with search** — completed saved items collapse into an Archive section with an inline search field.
- **Swoosh + confetti** — closing a tab fires a synthesized swoosh (Web Audio, no files) and a small confetti burst.
- **Localhost port labels** — `localhost:3000`, `localhost:5173`, `localhost:8080` are tagged with their port numbers so you can tell your vibe-coding projects apart.
- **Cross-window jumps** — clicking a tab focuses its window without opening a new tab.
- **System theme** — `prefers-color-scheme: light | dark`, no in-app toggle.
- **100% local** — your data never leaves your machine.
- **Pure Chrome extension** — no server, no Node.js, no npm, no build step beyond `git clone`.

---

## How it works

```
You open a new tab
  → AndyLine reads chrome.tabs.query()
  → Tabs are grouped by domain (hostname → eTLD+1)
  → Homepages (Gmail inbox, X home, etc.) are extracted into a top card
  → chrome.bookmarks.getTree() returns your folder structure
  → Each top-level folder becomes a bookmark card
  → chrome.storage.local returns your saved-for-later checklist
  → All three sections render side by side, in order: Right now · Bookmarks · Saved for later
  → Click a tab title → chrome.tabs.update(tabId, {active: true}) + chrome.windows.update(windowId, {focused: true})
  → Click Groups → groups.html reads chrome.tabGroups.query()
  → One card per group: colour, title, tabs, window, active/pinned counts
  → Close group → chrome.tabs.remove(all tab ids in that group) after a one-group confirmation
  → Check a saved item → moves to Archive
  → Close a tab → swoosh + confetti, then chrome.tabs.remove(tabId)
```

Everything runs inside the Chrome extension sandbox. No external server, no API calls, no data sent anywhere. The extension has no network permissions in `manifest.json`.

---

## Tech stack

| Layer | Choice | Why |
|------|--------|-----|
| Extension platform | Chrome Manifest V3 | Required for new Chrome extensions; future-proof |
| Storage | `chrome.storage.local` | Per-extension, sandboxed, survives browser restarts |
| Sound | Web Audio API (synthesized) | No audio files in the repo, no CDN dependency |
| Animations | CSS transitions + small JS particle system | No animation library, no jank |
| Typography | Newsreader (serif), Inter (sans), JetBrains Mono (data) | Editorial pairing that reads like print |
| Accent | Single cobalt (`#1d4ed8`) | One color, used consistently across both themes |
| Build | None | Plain HTML + CSS + JS. Open the folder and edit. |

Total extension footprint: **seven files** (`manifest.json`, `index.html`, `app.js`, `style.css`, `groups.html`, `groups.js`, `groups.css` + 62 SVG icons). No `node_modules`. No bundler. No TypeScript compile step.

---

## Repository layout

```
andyline/
├── extension/                  ← Chrome extension source
│   ├── manifest.json
│   ├── index.html             ← new-tab page
│   ├── app.js
│   ├── style.css
│   ├── groups.html            ← tab-groups control room
│   ├── groups.js
│   ├── groups.css
│   ├── icons/                  ← 62 hand-drawn SVG glyphs (16×16)
│   └── icons-large/            ← Extension toolbar icon (128, 48, 32, 16)
├── docs/
│   └── images/                 ← README screenshots (hero-light, hero-dark, first-run)
├── AGENTS.md                   ← Onboarding guide for coding agents
├── README.md                   ← English (this file)
├── README.zh-CN.md             ← 简体中文
├── LICENSE                     ← MIT
└── icon-256.png                ← Store icon
```

---

## Privacy

AndyLine is fully local. The extension declares these permissions in `manifest.json`:

- `tabs` — to read open tabs and switch to them
- `tabGroups` — to read native Chrome tab groups and collapse them
- `bookmarks` — to read your bookmark tree
- `storage` — to persist saved-for-later items
- `chrome_url_overrides.newtab` — to replace the new-tab page

The extension **does not** declare:

- `host_permissions` — no page content access, no cross-origin reads
- `web_accessible_resources` — nothing is exposed to web pages
- `scripting` — no code is injected into any tab
- Any URL in `permissions` or `host_permissions` — no network requests are made

There is no analytics SDK, no telemetry endpoint, no remote config. If you want to verify, open DevTools on the new-tab page, switch to the Network tab, and watch zero requests leave your machine.

---

## Roadmap

**Shipped**

- Domain grouping with homepages card
- Native Chrome tab groups dashboard (second page)
- Bookmarks panel organized by top-level folder
- Save-for-later checklist + archive with search
- Duplicate detection
- System theme (light/dark)
- Hand-drawn SVG iconography (62 domains)
- Cross-window tab focus
- Swoosh + confetti on close

**Next**

- Keyboard shortcut (`⌘K` / `Ctrl+K`) for power-user navigation
- Per-domain mute (auto-close all GitHub tabs older than 7 days)
- Workspace profiles (different saved-for-later sets per project)

**Considering**

- Firefox port (the extension uses no Chrome-only APIs beyond the Manifest V3 surface)
- Import/export of saved-for-later items as JSON / Markdown

Have an idea? Open an issue with the `enhancement` label. Or open a PR — see `AGENTS.md` for the agent-friendly contribution flow.

---

## FAQ

**Why does the right-now section sometimes hide itself?**
If you have zero tabs across all your Chrome windows (rare, but possible during browser restart), the section disappears. It returns the moment you open any tab.

**Why no settings panel?**
Every behavior is a default. If you want to change a default, that's a feature request — file it as an issue. We have found that settings menus are how products avoid opinion.

**Why serif type?**
Most new-tab pages use the same system sans. We wanted something that reads different from your other tabs at a glance. Newsreader is a contemporary revival of newspaper type — it slows you down by half a second, which is the entire point.

**Why no icon font?**
Icon fonts render differently across operating systems and break when the user has ad blockers. Sixty-two SVGs weigh less than 30 KB total and render identically everywhere.

**Does it work on Brave / Arc / Edge?**
Yes. Any Chromium-based browser that supports Manifest V3 will load AndyLine. We test on Chrome stable.

**Does it work on Firefox?**
Not yet. Manifest V3 support in Firefox is incomplete. A Firefox port is on the roadmap.

**Can I sync saved-for-later across devices?**
Not yet. Saved items live in `chrome.storage.local`, which is per-machine. If you sign into Chrome, bookmarks sync natively; saved-for-later does not.

**Why "AndyLine"?**
Because it sounds like the quiet line of tabs at the top of your browser. Also: it is not "Tab Out", which was the source it forked from.

---

## Contributing

Bug reports and pull requests are welcome. Read [`AGENTS.md`](AGENTS.md) for the agent-friendly contribution workflow. If you want to add a new domain icon, follow the 16×16, stroke-width 1.25, square-cap style guide and add it to `extension/icons/`.

<!-- andy-author-card:start -->
## 作者 / About the author

**AI 酋长 Andy（Andy Liu，GitHub/X @AIPMAndy）**：前腾讯/百度 AI 产品专家，大模型独角兽前 VP，现专注 AI + 产品方法论创业。

微信 `AIPMAndy`（备注「andyline」） · [X @AIPMAndy](https://x.com/AIPMAndy) · [Telegram @AIPMAndy](https://t.me/AIPMAndy) · [个人官网 metaver.vip](https://metaver.vip/)

*AI Chief Andy (Andy Liu, @AIPMAndy on GitHub and X) is a former Tencent and Baidu AI product expert and former VP at an LLM unicorn, now a serial entrepreneur focused on AI and product methodology.*

### 作者的其他项目

- [AndySoul](https://github.com/AIPMAndy/AndySoul)：CLAUDE.md / AGENTS.md 规则模板，让 Claude Code、Codex、Cursor 少犯错
- [DNA Memory](https://github.com/AIPMAndy/dna-memory)：Claude Code、Codex 共用的本地 AI Agent 记忆 MCP
- [SafeSkill](https://github.com/AIPMAndy/safeskill)：装 AI Skill 之前，先扫危险命令、提示注入和密钥泄露
- [OpenClaw Skills 中文精选](https://github.com/AIPMAndy/awesome-openclaw-skills-CN)：OpenClaw Skills 分类整理，附国产模型接入指南
- [Grok Bot 中文攻略](https://aipmandy.github.io/grok-bot-handbook/)：AI Agent 中文教程

<!-- andy-author-card:end -->

## License

MIT — see [`LICENSE`](LICENSE).

---

<sub>Built as a small editorial experiment in Chrome extension design. <a href="https://github.com/AIPMAndy/andyline">github.com/AIPMAndy/andyline</a></sub>