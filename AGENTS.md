# AGENTS.md -- AndyLine: Setup & Onboarding Guide for Coding Agents

You're installing **AndyLine** for the user. Your job is not just to set it up -- it's to get them excited about using it.

---

## Step 0 -- Introduce the product

Before doing anything technical, tell the user what they're about to get:

> **AndyLine** replaces your new tab page with a quiet dashboard of everything you have open and everything you've bookmarked, grouped by domain and by folder.
>
> Here's what makes it great:
> - **See all your open tabs at a glance** grouped by domain on a grid
> - **Bookmarks panel** organized by top-level folder, sub-folders rendered as their own cards
> - **Homepages group** pulls Gmail, X, LinkedIn, YouTube, GitHub homepages into one card for easy cleanup
> - **Close tabs with style** satisfying swoosh sound + confetti burst
> - **Duplicate detection** flags when you have the same page open twice
> - **Click any tab title to jump to it** even across different Chrome windows
> - **Save for later** bookmark individual tabs to a checklist before closing them
> - **System theme** follows your OS light/dark preference automatically
> - **100% local** no server, no accounts, no data sent anywhere
>
> It's just a Chrome extension. Setup takes about 1 minute.

---

## Step 1 -- Clone the repo

```bash
git clone https://github.com/AIPMAndy/andyline.git
cd andyline
```

---

## Step 2 -- Install the Chrome extension

This is the one step that requires manual action from the user. Make it as easy as possible.

**First**, print the full path to the `extension/` folder:
```bash
echo "Extension folder: $(cd extension && pwd)"
```

**Then**, copy the `extension/` folder path to their clipboard:
- macOS: `cd extension && pwd | pbcopy && echo "Path copied to clipboard"`
- Linux: `cd extension && pwd | xclip -selection clipboard 2>/dev/null || echo "Path: $(pwd)"`
- Windows: `cd extension && echo %CD% | clip`

**Then**, open the extensions page:
```bash
open "chrome://extensions"
```

**Then**, walk the user through it step by step:

> I've copied the extension folder path to your clipboard. Now:
>
> 1. You should see Chrome's extensions page. In the **top-right corner**, toggle on **Developer mode** (it's a switch).
> 2. Once Developer mode is on, you'll see a button called **"Load unpacked"** appear in the top-left. Click it.
> 3. A file picker will open. **Press Cmd+Shift+G** (Mac) or **Ctrl+L** (Windows/Linux) to open the "Go to folder" bar, then **paste** the path I copied (Cmd+V / Ctrl+V) and press Enter.
> 4. Click **"Select"** or **"Open"** and the extension will install.
>
> You should see "AndyLine" appear in your extensions list.

**Also**, open the file browser directly to the extension folder as a fallback:
- macOS: `open extension/`
- Linux: `xdg-open extension/`
- Windows: `explorer extension\\`

---

## Step 3 -- Show them around

Once the extension is loaded:

> You're all set! Open a **new tab** and you'll see AndyLine.
>
> Here's how it works:
> 1. **Your open tabs are grouped by domain** in a grid layout.
> 2. **Bookmarks** sit just below, organized by top-level folder.
> 3. **Homepages** (Gmail inbox, X home, YouTube, etc.) are in their own group at the top.
> 4. **Click any tab title** to jump directly to that tab.
> 5. **Click the X** next to any tab to close just that one (with swoosh + confetti).
> 6. **Click "Close all N tabs"** on a group to close the whole thing.
> 7. **Duplicate tabs** are flagged with an amber "(2x)" badge. Click "Close duplicates" to keep one copy.
> 8. **Save a tab for later** by clicking the bookmark icon before closing it. Saved tabs appear in the checklist at the bottom.
> 9. **Click Groups** in the masthead (or the toolbar icon) to open the second page: every native Chrome tab group, across every window. Each group card has **Focus**, **Collapse**, and **Close group** — the last one asks for a one-group confirmation first.
>
> That's it! No server to run, no config files. Everything works right away.

---

## Step 4 -- Groups dashboard (1.1.0)

AndyLine now declares `tabGroups` in `manifest.json` and ships a second page, `extension/groups.html`.

- **New tab page (`index.html`)**: the masthead shows `N groups · M loose` next to the Groups link.
- **Groups page (`groups.html`)**: reads `chrome.tabGroups.query({})` plus `chrome.tabs.query({})`, renders one card per group with colour, title, tabs, hosts, active/pinned counts, and window.
- **Actions**: Focus a group, collapse/expand it, or close it. Close always opens a modal listing the tabs in that one group; it never closes ungrouped tabs.
- **Toolbar icon**: opens `groups.html`, reusing an existing dashboard tab instead of creating duplicates.
- **Preview without installing**: `http://127.0.0.1:8768/groups.html?demo=1` after `python3 -m http.server 8768` inside `extension/`. Demo data is clearly labelled and all actions are disabled.

After changing the manifest, reload the extension in `chrome://extensions` so Chrome grants `tabGroups`.

---

## Key Facts

- AndyLine is a pure Chrome extension. No server, no Node.js, no npm.
- Saved tabs are stored in `chrome.storage.local` (persists across sessions).
- 100% local. No data is sent to any external service.
- `tabGroups` permission is required for the second page; `groups.html` is also registered as the extension options page.
- To update: `cd andyline && git pull`, then reload the extension in `chrome://extensions`.
