/* ================================================================
   AndyLine — Dashboard App (Pure Extension Edition)

   What this file does:
   1. Reads open browser tabs directly via chrome.tabs.query()
   2. Groups tabs by domain with a landing pages category
   3. Reads the bookmarks tree via chrome.bookmarks.getTree() and groups
      by top-level folder, recursing into sub-folders
   4. Renders domain cards, bookmark groups, and the saved-for-later list
   5. Handles all user actions (close tabs, open bookmark, save for later)
   6. Stores "Saved for Later" tabs in chrome.storage.local (no server)
   ================================================================ */

'use strict';


/* ----------------------------------------------------------------
   CHROME TABS — Direct API Access

   Since this page IS the extension's new tab page, it has full
   access to chrome.tabs and chrome.storage. No middleman needed.
   ---------------------------------------------------------------- */

// All open tabs — populated by fetchOpenTabs()
let openTabs = [];

/**
 * fetchOpenTabs()
 *
 * Reads all currently open browser tabs directly from Chrome.
 * Sets the extensionId flag so we can identify AndyLine's own pages.
 */
async function fetchOpenTabs() {
  try {
    const extensionId = chrome.runtime.id;
    // The new URL for this page is now index.html (not newtab.html)
    const newtabUrl = `chrome-extension://${extensionId}/index.html`;

    const tabs = await chrome.tabs.query({});
    openTabs = tabs.map(t => ({
      id:       t.id,
      url:      t.url,
      title:    t.title,
      windowId: t.windowId,
      active:   t.active,
      // Flag AndyLine's own pages so we can detect duplicate new tabs
      isTabOut: t.url === newtabUrl || t.url === 'chrome://newtab/',
    }));
  } catch {
    // chrome.tabs API unavailable (shouldn't happen in an extension page)
    openTabs = [];
  }
}

/**
 * closeTabsByUrls(urls)
 *
 * Closes all open tabs whose hostname matches any of the given URLs.
 * After closing, re-fetches the tab list to keep our state accurate.
 *
 * Special case: file:// URLs are matched exactly (they have no hostname).
 */
async function closeTabsByUrls(urls) {
  if (!urls || urls.length === 0) return;

  // Separate file:// URLs (exact match) from regular URLs (hostname match)
  const targetHostnames = [];
  const exactUrls = new Set();

  for (const u of urls) {
    if (u.startsWith('file://')) {
      exactUrls.add(u);
    } else {
      try { targetHostnames.push(new URL(u).hostname); }
      catch { /* skip unparseable */ }
    }
  }

  const allTabs = await chrome.tabs.query({});
  const toClose = allTabs
    .filter(tab => {
      const tabUrl = tab.url || '';
      if (tabUrl.startsWith('file://') && exactUrls.has(tabUrl)) return true;
      try {
        const tabHostname = new URL(tabUrl).hostname;
        return tabHostname && targetHostnames.includes(tabHostname);
      } catch { return false; }
    })
    .map(tab => tab.id);

  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

/**
 * closeTabsExact(urls)
 *
 * Closes tabs by exact URL match (not hostname). Used for landing pages
 * so closing "Gmail inbox" doesn't also close individual email threads.
 */
async function closeTabsExact(urls) {
  if (!urls || urls.length === 0) return;
  const urlSet = new Set(urls);
  const allTabs = await chrome.tabs.query({});
  const toClose = allTabs.filter(t => urlSet.has(t.url)).map(t => t.id);
  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

/**
 * focusTab(url)
 *
 * Switches Chrome to the tab with the given URL (exact match first,
 * then hostname fallback). Also brings the window to the front.
 */
async function focusTab(url) {
  if (!url) return;
  const allTabs = await chrome.tabs.query({});
  const currentWindow = await chrome.windows.getCurrent();

  // Try exact URL match first
  let matches = allTabs.filter(t => t.url === url);

  // Fall back to hostname match
  if (matches.length === 0) {
    try {
      const targetHost = new URL(url).hostname;
      matches = allTabs.filter(t => {
        try { return new URL(t.url).hostname === targetHost; }
        catch { return false; }
      });
    } catch {}
  }

  if (matches.length === 0) return;

  // Prefer a match in a different window so it actually switches windows
  const match = matches.find(t => t.windowId !== currentWindow.id) || matches[0];
  await chrome.tabs.update(match.id, { active: true });
  await chrome.windows.update(match.windowId, { focused: true });
}

/**
 * closeDuplicateTabs(urls, keepOne)
 *
 * Closes duplicate tabs for the given list of URLs.
 * keepOne=true → keep one copy of each, close the rest.
 * keepOne=false → close all copies.
 */
async function closeDuplicateTabs(urls, keepOne = true) {
  const allTabs = await chrome.tabs.query({});
  const toClose = [];

  for (const url of urls) {
    const matching = allTabs.filter(t => t.url === url);
    if (keepOne) {
      const keep = matching.find(t => t.active) || matching[0];
      for (const tab of matching) {
        if (tab.id !== keep.id) toClose.push(tab.id);
      }
    } else {
      for (const tab of matching) toClose.push(tab.id);
    }
  }

  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}

/**
 * closeTabOutDupes()
 *
 * Closes all duplicate AndyLine new-tab pages except the current one.
 */
async function closeTabOutDupes() {
  const extensionId = chrome.runtime.id;
  const newtabUrl = `chrome-extension://${extensionId}/index.html`;

  const allTabs = await chrome.tabs.query({});
  const currentWindow = await chrome.windows.getCurrent();
  const tabOutTabs = allTabs.filter(t =>
    t.url === newtabUrl || t.url === 'chrome://newtab/'
  );

  if (tabOutTabs.length <= 1) return;

  // Keep the active AndyLine tab in the CURRENT window — that's the one the
  // user is looking at right now. Falls back to any active one, then the first.
  const keep =
    tabOutTabs.find(t => t.active && t.windowId === currentWindow.id) ||
    tabOutTabs.find(t => t.active) ||
    tabOutTabs[0];
  const toClose = tabOutTabs.filter(t => t.id !== keep.id).map(t => t.id);
  if (toClose.length > 0) await chrome.tabs.remove(toClose);
  await fetchOpenTabs();
}


/* ----------------------------------------------------------------
   SAVED FOR LATER — chrome.storage.local

   Replaces the old server-side SQLite + REST API with Chrome's
   built-in key-value storage. Data persists across browser sessions
   and doesn't require a running server.

   Data shape stored under the "deferred" key:
   [
     {
       id: "1712345678901",          // timestamp-based unique ID
       url: "https://example.com",
       title: "Example Page",
       savedAt: "2026-04-04T10:00:00.000Z",  // ISO date string
       completed: false,             // true = checked off (archived)
       dismissed: false              // true = dismissed without reading
     },
     ...
   ]
   ---------------------------------------------------------------- */

/**
 * saveTabForLater(tab)
 *
 * Saves a single tab to the "Saved for Later" list in chrome.storage.local.
 * @param {{ url: string, title: string }} tab
 */
async function saveTabForLater(tab) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  deferred.push({
    id:        Date.now().toString(),
    url:       tab.url,
    title:     tab.title,
    savedAt:   new Date().toISOString(),
    completed: false,
    dismissed: false,
  });
  await chrome.storage.local.set({ deferred });
}

/**
 * getSavedTabs()
 *
 * Returns all saved tabs from chrome.storage.local.
 * Filters out dismissed items (those are gone for good).
 * Splits into active (not completed) and archived (completed).
 */
async function getSavedTabs() {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const visible = deferred.filter(t => !t.dismissed);
  return {
    active:   visible.filter(t => !t.completed),
    archived: visible.filter(t => t.completed),
  };
}

/**
 * checkOffSavedTab(id)
 *
 * Marks a saved tab as completed (checked off). It moves to the archive.
 */
async function checkOffSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.completed = true;
    tab.completedAt = new Date().toISOString();
    await chrome.storage.local.set({ deferred });
  }
}

/**
 * dismissSavedTab(id)
 *
 * Marks a saved tab as dismissed (removed from all lists).
 */
async function dismissSavedTab(id) {
  const { deferred = [] } = await chrome.storage.local.get('deferred');
  const tab = deferred.find(t => t.id === id);
  if (tab) {
    tab.dismissed = true;
    await chrome.storage.local.set({ deferred });
  }
}


/* ----------------------------------------------------------------
   UI HELPERS
   ---------------------------------------------------------------- */

/**
 * playCloseSound()
 *
 * Plays a clean "swoosh" sound when tabs are closed.
 * Built entirely with the Web Audio API — no sound files needed.
 * A filtered noise sweep that descends in pitch, like air moving.
 */
function playCloseSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;

    // Swoosh: shaped white noise through a sweeping bandpass filter
    const duration = 0.25;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Generate noise with a natural envelope (quick attack, smooth decay)
    for (let i = 0; i < data.length; i++) {
      const pos = i / data.length;
      // Envelope: ramps up fast in first 10%, then fades out smoothly
      const env = pos < 0.1 ? pos / 0.1 : Math.pow(1 - (pos - 0.1) / 0.9, 1.5);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    // Bandpass filter sweeps from high to low — creates the "swoosh" character
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(4000, t);
    filter.frequency.exponentialRampToValueAtTime(400, t + duration);

    // Volume
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t);

    setTimeout(() => ctx.close(), 500);
  } catch {
    // Audio not supported — fail silently
  }
}

/**
 * shootConfetti(x, y)
 *
 * Shoots a burst of colorful confetti particles from the given screen
 * coordinates (typically the center of a card being closed).
 * Pure CSS + JS, no libraries.
 */
function shootConfetti(x, y) {
  // Editorial palette: single cobalt accent + cream ink. No rainbow.
  // The dark design demands restraint — color signals completion, not party.
  const colors = [
    '#2563EB', // cobalt accent
    '#2563EB', // weighted toward cobalt
    '#2563EB',
    '#E8E6E0', // cream ink
    '#E8E6E0',
  ];

  const particleCount = 17;

  for (let i = 0; i < particleCount; i++) {
    const el = document.createElement('div');

    const isCircle = Math.random() > 0.5;
    const size = 5 + Math.random() * 6; // 5–11px
    const color = colors[Math.floor(Math.random() * colors.length)];

    el.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      width: ${size}px;
      height: ${size}px;
      background: ${color};
      border-radius: ${isCircle ? '50%' : '2px'};
      pointer-events: none;
      z-index: 9999;
      transform: translate(-50%, -50%);
      opacity: 1;
    `;
    document.body.appendChild(el);

    // Physics: random angle and speed for the outward burst
    const angle   = Math.random() * Math.PI * 2;
    const speed   = 60 + Math.random() * 120;
    const vx      = Math.cos(angle) * speed;
    const vy      = Math.sin(angle) * speed - 80; // bias upward
    const gravity = 200;

    const startTime = performance.now();
    const duration  = 700 + Math.random() * 200; // 700–900ms

    function frame(now) {
      const elapsed  = (now - startTime) / 1000;
      const progress = elapsed / (duration / 1000);

      if (progress >= 1) { el.remove(); return; }

      const px = vx * elapsed;
      const py = vy * elapsed + 0.5 * gravity * elapsed * elapsed;
      const opacity = progress < 0.5 ? 1 : 1 - (progress - 0.5) * 2;
      const rotate  = elapsed * 200 * (isCircle ? 0 : 1);

      el.style.transform = `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotate(${rotate}deg)`;
      el.style.opacity = opacity;

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }
}

/**
 * animateCardOut(card)
 *
 * Smoothly removes a mission card: fade + scale down, then confetti.
 * After the animation, checks if the grid is now empty.
 */
function animateCardOut(card) {
  if (!card) return;

  const rect = card.getBoundingClientRect();
  shootConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);

  card.classList.add('closing');
  setTimeout(() => {
    card.remove();
    checkAndShowEmptyState();
  }, 300);
}

/**
 * showToast(message)
 *
 * Brief pop-up notification at the bottom of the screen.
 */
function showToast(message) {
  const toast = document.getElementById('toast');
  document.getElementById('toastText').textContent = message;
  const checkSvg = document.getElementById('toastCheck');
  if (checkSvg) checkSvg.innerHTML = ICONS.check;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 2500);
}

/**
 * checkAndShowEmptyState()
 *
 * Shows a cheerful "Inbox zero" message when all domain cards are gone.
 */
function checkAndShowEmptyState() {
  const missionsEl = document.getElementById('openTabsMissions');
  if (!missionsEl) return;

  const remaining = missionsEl.querySelectorAll('.mission-card:not(.closing)').length;
  if (remaining > 0) return;

  missionsEl.innerHTML = `
    <div class="missions-empty-state">
      <div class="empty-checkmark">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
        </svg>
      </div>
      <div class="empty-title">Inbox zero, but for tabs.</div>
      <div class="empty-subtitle">You're free.</div>
    </div>
  `;

  const countEl = document.getElementById('openTabsSectionCount');
  if (countEl) countEl.textContent = '0 domains';
}

/**
 * timeAgo(dateStr)
 *
 * Converts an ISO date string into a human-friendly relative time.
 * "2026-04-04T10:00:00Z" → "2 hrs ago" or "yesterday"
 */
function timeAgo(dateStr) {
  if (!dateStr) return '';
  const then = new Date(dateStr);
  const now  = new Date();
  const diffMins  = Math.floor((now - then) / 60000);
  const diffHours = Math.floor((now - then) / 3600000);
  const diffDays  = Math.floor((now - then) / 86400000);

  if (diffMins < 1)   return 'just now';
  if (diffMins < 60)  return diffMins + ' min ago';
  if (diffHours < 24) return diffHours + ' hr' + (diffHours !== 1 ? 's' : '') + ' ago';
  if (diffDays === 1) return 'yesterday';
  return diffDays + ' days ago';
}

/**
 * getGreeting() — "Good morning / afternoon / evening"
 */
function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * getDateDisplay() — "Friday, April 4, 2026"
 */
function getDateDisplay() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year:    'numeric',
    month:   'long',
    day:     'numeric',
  });
}

/**
 * updateGroupsLink()
 *
 * Adds a quiet, always-visible count next to the Groups link in the masthead.
 * This is the bridge between the new-tab page and the full groups dashboard:
 * you can see whether the browser is group-heavy before opening a second page.
 */
async function updateGroupsLink() {
  const countEl = document.getElementById('groupsLinkCount');
  const linkEl  = document.getElementById('groupsLink');
  if (!countEl || !linkEl) return;

  if (!chrome.tabGroups) {
    countEl.textContent = '';
    return;
  }

  try {
    const [tabs, groupsBase, windows] = await Promise.all([
      chrome.tabs.query({}),
      chrome.tabGroups.query({}).catch(() => []),
      chrome.windows.getAll({ populate: false }),
    ]);
    const perWindow = await Promise.all(
      windows.map(win => chrome.tabGroups.query({ windowId: win.id }).catch(() => []))
    );
    const groupMap = new Map();
    [...groupsBase, ...perWindow.flat()].forEach(group => groupMap.set(group.id, group));
    const groups = [...groupMap.values()];
    const loose = tabs.filter(t => !Number.isInteger(t.groupId) || t.groupId < 0).length;
    countEl.textContent = `${groups.length}G · ${loose} loose`;
    linkEl.title = `${groups.length} groups · ${loose} tabs outside groups`;
  } catch {
    countEl.textContent = '';
  }
}

/**
 * maybeOpenGroupsPage()
 *
 * Opens the second page once, in the background, after the first new tab
 * load. It is the "two pages" part of the AndyLine setup: mission control
 * for tabs stays in front, the groups control room waits one tab over.
 *
 * A storage flag keeps it from happening on every new tab.
 */
async function maybeOpenGroupsPage() {
  if (!chrome.tabGroups || !chrome.storage) return;

  const flag = 'andylineGroupsPageOpened';
  try {
    const stored = await chrome.storage.local.get(flag);
    if (stored[flag]) return;

    const groupsUrl = chrome.runtime.getURL('groups.html');
    const existing = await chrome.tabs.query({ url: groupsUrl });
    if (existing.length === 0) {
      await chrome.tabs.create({ url: groupsUrl, active: false });
    }
    await chrome.storage.local.set({ [flag]: true });
  } catch {
    // Storage or tabs unavailable — the Groups link still works.
  }
}


/* ----------------------------------------------------------------
   DOMAIN & TITLE CLEANUP HELPERS
   ---------------------------------------------------------------- */

// Map of known hostnames → friendly display names.
const FRIENDLY_DOMAINS = {
  'github.com':           'GitHub',
  'www.github.com':       'GitHub',
  'gist.github.com':      'GitHub Gist',
  'youtube.com':          'YouTube',
  'www.youtube.com':      'YouTube',
  'music.youtube.com':    'YouTube Music',
  'x.com':                'X',
  'www.x.com':            'X',
  'twitter.com':          'X',
  'www.twitter.com':      'X',
  'reddit.com':           'Reddit',
  'www.reddit.com':       'Reddit',
  'old.reddit.com':       'Reddit',
  'substack.com':         'Substack',
  'www.substack.com':     'Substack',
  'medium.com':           'Medium',
  'www.medium.com':       'Medium',
  'linkedin.com':         'LinkedIn',
  'www.linkedin.com':     'LinkedIn',
  'stackoverflow.com':    'Stack Overflow',
  'www.stackoverflow.com':'Stack Overflow',
  'news.ycombinator.com': 'Hacker News',
  'google.com':           'Google',
  'www.google.com':       'Google',
  'mail.google.com':      'Gmail',
  'docs.google.com':      'Google Docs',
  'drive.google.com':     'Google Drive',
  'calendar.google.com':  'Google Calendar',
  'meet.google.com':      'Google Meet',
  'gemini.google.com':    'Gemini',
  'chatgpt.com':          'ChatGPT',
  'www.chatgpt.com':      'ChatGPT',
  'chat.openai.com':      'ChatGPT',
  'claude.ai':            'Claude',
  'www.claude.ai':        'Claude',
  'code.claude.com':      'Claude Code',
  'notion.so':            'Notion',
  'www.notion.so':        'Notion',
  'figma.com':            'Figma',
  'www.figma.com':        'Figma',
  'slack.com':            'Slack',
  'app.slack.com':        'Slack',
  'discord.com':          'Discord',
  'www.discord.com':      'Discord',
  'wikipedia.org':        'Wikipedia',
  'en.wikipedia.org':     'Wikipedia',
  'amazon.com':           'Amazon',
  'www.amazon.com':       'Amazon',
  'netflix.com':          'Netflix',
  'www.netflix.com':      'Netflix',
  'spotify.com':          'Spotify',
  'open.spotify.com':     'Spotify',
  'vercel.com':           'Vercel',
  'www.vercel.com':       'Vercel',
  'npmjs.com':            'npm',
  'www.npmjs.com':        'npm',
  'developer.mozilla.org':'MDN',
  'arxiv.org':            'arXiv',
  'www.arxiv.org':        'arXiv',
  'huggingface.co':       'Hugging Face',
  'www.huggingface.co':   'Hugging Face',
  'producthunt.com':      'Product Hunt',
  'www.producthunt.com':  'Product Hunt',
  'xiaohongshu.com':      'RedNote',
  'www.xiaohongshu.com':  'RedNote',
  'local-files':          'Local Files',
};

function friendlyDomain(hostname) {
  if (!hostname) return '';
  if (FRIENDLY_DOMAINS[hostname]) return FRIENDLY_DOMAINS[hostname];

  if (hostname.endsWith('.substack.com') && hostname !== 'substack.com') {
    return capitalize(hostname.replace('.substack.com', '')) + "'s Substack";
  }
  if (hostname.endsWith('.github.io')) {
    return capitalize(hostname.replace('.github.io', '')) + ' (GitHub Pages)';
  }

  let clean = hostname
    .replace(/^www\./, '')
    .replace(/\.(com|org|net|io|co|ai|dev|app|so|me|xyz|info|us|uk|co\.uk|co\.jp)$/, '');

  return clean.split('.').map(part => capitalize(part)).join(' ');
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function stripTitleNoise(title) {
  if (!title) return '';
  // Strip leading notification count: "(2) Title"
  title = title.replace(/^\(\d+\+?\)\s*/, '');
  // Strip inline counts like "Inbox (16,359)"
  title = title.replace(/\s*\([\d,]+\+?\)\s*/g, ' ');
  // Strip email addresses (privacy + cleaner display)
  title = title.replace(/\s*[\-\u2010-\u2015]\s*[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g, '');
  title = title.replace(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g, '');
  // Clean X/Twitter format
  title = title.replace(/\s+on X:\s*/, ': ');
  title = title.replace(/\s*\/\s*X\s*$/, '');
  return title.trim();
}

function cleanTitle(title, hostname) {
  if (!title || !hostname) return title || '';

  const friendly = friendlyDomain(hostname);
  const domain   = hostname.replace(/^www\./, '');
  const seps     = [' - ', ' | ', ' — ', ' · ', ' – '];

  for (const sep of seps) {
    const idx = title.lastIndexOf(sep);
    if (idx === -1) continue;
    const suffix     = title.slice(idx + sep.length).trim();
    const suffixLow  = suffix.toLowerCase();
    if (
      suffixLow === domain.toLowerCase() ||
      suffixLow === friendly.toLowerCase() ||
      suffixLow === domain.replace(/\.\w+$/, '').toLowerCase() ||
      domain.toLowerCase().includes(suffixLow) ||
      friendly.toLowerCase().includes(suffixLow)
    ) {
      const cleaned = title.slice(0, idx).trim();
      if (cleaned.length >= 5) return cleaned;
    }
  }
  return title;
}

function smartTitle(title, url) {
  if (!url) return title || '';
  let pathname = '', hostname = '';
  try { const u = new URL(url); pathname = u.pathname; hostname = u.hostname; }
  catch { return title || ''; }

  const titleIsUrl = !title || title === url || title.startsWith(hostname) || title.startsWith('http');

  if ((hostname === 'x.com' || hostname === 'twitter.com' || hostname === 'www.x.com') && pathname.includes('/status/')) {
    const username = pathname.split('/')[1];
    if (username) return titleIsUrl ? `Post by @${username}` : title;
  }

  if (hostname === 'github.com' || hostname === 'www.github.com') {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const [owner, repo, ...rest] = parts;
      if (rest[0] === 'issues' && rest[1]) return `${owner}/${repo} Issue #${rest[1]}`;
      if (rest[0] === 'pull'   && rest[1]) return `${owner}/${repo} PR #${rest[1]}`;
      if (rest[0] === 'blob' || rest[0] === 'tree') return `${owner}/${repo} — ${rest.slice(2).join('/')}`;
      if (titleIsUrl) return `${owner}/${repo}`;
    }
  }

  if ((hostname === 'www.youtube.com' || hostname === 'youtube.com') && pathname === '/watch') {
    if (titleIsUrl) return 'YouTube Video';
  }

  if ((hostname === 'www.reddit.com' || hostname === 'reddit.com' || hostname === 'old.reddit.com') && pathname.includes('/comments/')) {
    const parts  = pathname.split('/').filter(Boolean);
    const subIdx = parts.indexOf('r');
    if (subIdx !== -1 && parts[subIdx + 1]) {
      if (titleIsUrl) return `r/${parts[subIdx + 1]} post`;
    }
  }

  return title || url;
}


/* ----------------------------------------------------------------
   SVG ICON STRINGS — custom editorial set

   Designed for the AndyLine visual language:
   - viewBox 0 0 16 16 (smaller grid; lets icons sit at 11–14px and
     still feel precise rather than chunky)
   - stroke-width 1.25 (thin enough to feel letterpress / editorial,
     thick enough to remain legible at 10–11px)
   - stroke-linecap="square" for the press-mark feel; round only where
     a glyph has true curves
   - currentColor everywhere so themes drive the color
   ---------------------------------------------------------------- */
const ICONS = {
  // Tab mark — open bookplate: rectangle with a small corner fold.
  tabs: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square" stroke-linejoin="miter"><path d="M2.5 3h7.5l3.5 3.5v6.5a.5.5 0 0 1-.5.5H2.5a.5.5 0 0 1-.5-.5v-9.5a.5.5 0 0 1 .5-.5Z"/><path d="M10 3v3h3.5"/></svg>`,

  // Close — refined × with square caps
  close: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>`,

  // Archive — slim drawer / tray
  archive: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square"><rect x="2" y="4" width="12" height="2"/><path d="M3 6.5l.8 6.5a.5.5 0 0 0 .5.5h7.4a.5.5 0 0 0 .5-.5l.8-6.5"/><path d="M6.5 9.5h3"/></svg>`,

  // Focus — diagonal arrow (open in new tab)
  focus: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square" stroke-linejoin="miter"><path d="M4 12L12 4"/><path d="M6 4h6v6"/></svg>`,

  // Bookmark ribbon — slim pentagon (for save-for-later action)
  bookmark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square" stroke-linejoin="miter"><path d="M3.5 2.5h9v11l-4.5-3-4.5 3v-11Z"/></svg>`,

  // Live indicator — filled diamond, press-mark feel
  live: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" stroke="none"><path d="M8 2.5L13.5 8 8 13.5 2.5 8Z"/></svg>`,

  // Audio — three vertical bars (waveform feel)
  audio: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" stroke="none"><rect x="3" y="6" width="1.5" height="4"/><rect x="7" y="3" width="1.5" height="10"/><rect x="11" y="7" width="1.5" height="2"/></svg>`,

  // Check — thin angled stroke (toast)
  check: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter"><path d="M3 8.5L6.5 12 13 4.5"/></svg>`,

  // Error — triangle with bar, mono-typographic
  error: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square" stroke-linejoin="miter"><path d="M8 2L14.5 13.5H1.5L8 2Z"/><path d="M8 6.5v3.5M8 11.5v.5"/></svg>`,

  // Chevron down — for expandable sections
  chevronDown: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="square" stroke-linejoin="miter"><path d="M3 6l5 5 5-5"/></svg>`,
};


/* ----------------------------------------------------------------
   IN-MEMORY STORE FOR OPEN-TAB GROUPS
   ---------------------------------------------------------------- */
let domainGroups = [];

/* ----------------------------------------------------------------
   IN-MEMORY STORE FOR BOOKMARK GROUPS
   ---------------------------------------------------------------- */
let bookmarkGroups = [];
let bookmarkLoadError = null;  // stores the last error from chrome.bookmarks so the UI can show the real reason instead of a misleading "no bookmarks"


/* ----------------------------------------------------------------
   HELPER: filter out browser-internal pages
   ---------------------------------------------------------------- */

/**
 * getRealTabs()
 *
 * Returns tabs that are real web pages — no chrome://, extension
 * pages, about:blank, etc.
 */
function getRealTabs() {
  return openTabs.filter(t => {
    const url = t.url || '';
    return (
      !url.startsWith('chrome://') &&
      !url.startsWith('chrome-extension://') &&
      !url.startsWith('about:') &&
      !url.startsWith('edge://') &&
      !url.startsWith('brave://')
    );
  });
}


/* ----------------------------------------------------------------
   OVERFLOW CHIPS ("+N more" expand button in domain cards)
   ---------------------------------------------------------------- */

function buildOverflowChips(hiddenTabs, urlCounts = {}, focusedTabId = null) {
  const hiddenChips = hiddenTabs.map(tab => {
    const label    = cleanTitle(smartTitle(stripTitleNoise(tab.title || ''), tab.url), '');
    const count    = urlCounts[tab.url] || 1;
    const dupeTag  = count > 1 ? ` <span class="chip-dupe-badge">(${count}x)</span>` : '';
    const chipClass = [count > 1 ? 'chip-has-dupes' : '', tab.id === focusedTabId ? 'is-active' : ''].filter(Boolean).join(' ');
    const safeUrl   = (tab.url || '').replace(/"/g, '&quot;');
    const safeTitle = label.replace(/"/g, '&quot;');
    let domain = '';
    try { domain = new URL(tab.url).hostname; } catch {}
    const faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=16` : '';
    return `<div class="page-chip clickable${chipClass ? ' ' + chipClass : ''}" data-action="focus-tab" data-tab-url="${safeUrl}" title="${safeTitle}">
      ${faviconUrl ? `<img class="chip-favicon" src="${faviconUrl}" alt="">` : ''}
      <span class="chip-text">${label}</span>${dupeTag}
      <div class="chip-actions">
        <button class="chip-action chip-save" data-action="defer-single-tab" data-tab-url="${safeUrl}" data-tab-title="${safeTitle}" title="Save for later">
          ${ICONS.bookmark}
        </button>
        <button class="chip-action chip-close" data-action="close-single-tab" data-tab-url="${safeUrl}" title="Close this tab">
          ${ICONS.close}
        </button>
      </div>
    </div>`;
  }).join('');

  return `
    <div class="page-chips-overflow" style="display:none">${hiddenChips}</div>
    <div class="page-chip page-chip-overflow clickable" data-action="expand-chips">
      <span class="chip-text">+${hiddenTabs.length} more</span>
    </div>`;
}


/* ----------------------------------------------------------------
   DOMAIN CARD RENDERER
   ---------------------------------------------------------------- */

/**
 * renderDomainCard(group, groupIndex)
 *
 * Builds the HTML for one domain group card.
 * group = { domain: string, tabs: [{ url, title, id, windowId, active }] }
 */
function renderDomainCard(group, focusedTabId = null) {
  const tabs      = group.tabs || [];
  const tabCount  = tabs.length;
  const isLanding = group.domain === '__landing-pages__';
  const stableId  = 'domain-' + group.domain.replace(/[^a-z0-9]/g, '-');

  // Count duplicates (exact URL match)
  const urlCounts = {};
  for (const tab of tabs) urlCounts[tab.url] = (urlCounts[tab.url] || 0) + 1;
  const dupeUrls   = Object.entries(urlCounts).filter(([, c]) => c > 1);
  const hasDupes   = dupeUrls.length > 0;
  const totalExtras = dupeUrls.reduce((s, [, c]) => s + c - 1, 0);

  const tabBadge = `<span class="open-tabs-badge">
    ${ICONS.tabs}
    ${tabCount} tab${tabCount !== 1 ? 's' : ''} open
  </span>`;

  const dupeBadge = hasDupes
    ? `<span class="open-tabs-badge has-dupes">
        ${totalExtras} duplicate${totalExtras !== 1 ? 's' : ''}
      </span>`
    : '';

  // Deduplicate for display: show each URL once, with (Nx) badge if duped
  const seen = new Set();
  const uniqueTabs = [];
  for (const tab of tabs) {
    if (!seen.has(tab.url)) { seen.add(tab.url); uniqueTabs.push(tab); }
  }

  // Cap visible pages at 4. Domain cards are visual summaries — showing all
  // open pages crowds the card and creates uneven row heights. Overflow shows
  // as a "+N more" affordance to keep cards visually balanced.
  const visibleTabs = uniqueTabs.slice(0, 4);
  const extraCount  = uniqueTabs.length - visibleTabs.length;

  const pageChips = visibleTabs.map(tab => {
    let label = cleanTitle(smartTitle(stripTitleNoise(tab.title || ''), tab.url), group.domain);
    // For localhost tabs, prepend port number so you can tell projects apart
    try {
      const parsed = new URL(tab.url);
      if (parsed.hostname === 'localhost' && parsed.port) label = `${parsed.port} ${label}`;
    } catch {}
    const isFocused    = tab.id === focusedTabId;
    const count        = urlCounts[tab.url];
    const dupeTag      = count > 1 ? ` <span class="chip-dupe-badge">(${count}x)</span>` : '';
    const chipClasses  = [
      'clickable',
      count > 1 ? 'chip-has-dupes' : '',
      isFocused ? 'is-active' : '',
    ].filter(Boolean).join(' ');
    const safeUrl   = (tab.url || '').replace(/"/g, '&quot;');
    const safeTitle = label.replace(/"/g, '&quot;');
    let domain = '';
    try { domain = new URL(tab.url).hostname; } catch {}
    const faviconUrl = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=16` : '';
    const youMarker = isFocused ? `<span class="chip-you-marker" aria-label="Current tab"><span class="footline-mark">${ICONS.live}</span><span class="footline-word">you</span></span>` : '';
    return `<div class="page-chip ${chipClasses}" data-action="focus-tab" data-tab-url="${safeUrl}" title="${safeTitle}">
      ${faviconUrl ? `<img class="chip-favicon" src="${faviconUrl}" alt="">` : ''}
      <span class="chip-text">${label}</span>${dupeTag}${youMarker}
      <div class="chip-actions">
        <button class="chip-action chip-save" data-action="defer-single-tab" data-tab-url="${safeUrl}" data-tab-title="${safeTitle}" title="Save for later">
          ${ICONS.bookmark}
        </button>
        <button class="chip-action chip-close" data-action="close-single-tab" data-tab-url="${safeUrl}" title="Close this tab">
          ${ICONS.close}
        </button>
      </div>
    </div>`;
  }).join('') + (extraCount > 0 ? buildOverflowChips(uniqueTabs.slice(visibleTabs.length), urlCounts, focusedTabId) : '');

  // "Close all" is a low-frequency bulk action — expose it via the card's
  // hover footer instead of always-on real estate. Saves vertical space and
  // lets the page-chips breathe.
  const dupeUrlsEncoded = dupeUrls.map(([url]) => encodeURIComponent(url)).join(',');
  const dedupAction = hasDupes
    ? `<button class="mission-foot-action" data-action="dedup-keep-one" data-dupe-urls="${dupeUrlsEncoded}">Close ${totalExtras} duplicate${totalExtras !== 1 ? 's' : ''}</button>`
    : '';
  const closeAllAction = tabCount > 1
    ? `<button class="mission-foot-action" data-action="close-domain-tabs" data-domain-id="${stableId}">Close all ${tabCount} tabs</button>`
    : '';

  // Quiet footline — anchors the card bottom, fills short cards gracefully.
// Left side: live/audio status (rare but meaningful).
// Right side: only shown when there's something extra to communicate
// (duplicates, or just a quiet "pinned" mark). For normal cards this
// stays empty — the bottom border-top alone is enough anchor.
  const activeCount = tabs.filter(t => t.active).length;
  const audiblyCount = tabs.filter(t => t.audible).length;
  const liveMark = activeCount > 0
    ? `<span class="footline-live"><span class="footline-mark">${ICONS.live}</span><span class="footline-word">live</span></span>`
    : '';
  const audibleMark = audiblyCount > 0
    ? `<span class="footline-audible"><span class="footline-mark">${ICONS.audio}</span><span class="footline-word">audio</span></span>`
    : '';
  const footlineLeft = [liveMark, audibleMark].filter(Boolean).join(' ');

  const uniqueCount = new Set(tabs.map(t => t.url)).size;
  const footlineRight = uniqueCount !== tabCount
    ? `<span class="footline-meta">${uniqueCount} unique · ${tabCount} total</span>`
    : '';

  const footlineHasContent = footlineLeft || footlineRight;

  return `
    <div class="mission-card domain-card ${hasDupes ? 'has-amber-bar' : 'has-neutral-bar'}" data-domain-id="${stableId}">
      <div class="status-bar"></div>
      <div class="mission-content">
        <div class="mission-top">
          <span class="mission-name">${isLanding ? 'Homepages' : (group.label || friendlyDomain(group.domain))}</span>
          ${tabBadge}
          ${dupeBadge}
        </div>
        <div class="mission-pages">${pageChips}</div>
      </div>
      ${footlineHasContent ? `
      <div class="mission-card-footline">
        <span class="footline-left">${footlineLeft}</span>
        <span class="footline-right">${footlineRight}</span>
      </div>
      ` : `
      <div class="mission-card-footline mission-card-footline-empty"></div>
      `}
      <div class="mission-foot">
        ${dedupAction}${closeAllAction}
      </div>
      <div class="mission-meta">
        <div class="mission-page-count">${tabCount}</div>
        <div class="mission-page-label">tabs</div>
      </div>
    </div>`;
}


/* ----------------------------------------------------------------
   SAVED FOR LATER — Render Checklist Column
   ---------------------------------------------------------------- */

/**
 * renderDeferredColumn()
 *
 * Reads saved tabs from chrome.storage.local and renders the right-side
 * "Saved for Later" checklist column. Shows active items as a checklist
 * and completed items in a collapsible archive.
 */
async function renderDeferredColumn() {
  const column         = document.getElementById('deferredColumn');
  const list           = document.getElementById('deferredList');
  const empty          = document.getElementById('deferredEmpty');
  const countEl        = document.getElementById('deferredCount');
  const archiveEl      = document.getElementById('deferredArchive');
  const archiveCountEl = document.getElementById('archiveCount');
  const archiveList    = document.getElementById('archiveList');

  if (!column) return;

  try {
    const { active, archived } = await getSavedTabs();

    // Hide the entire column if there's nothing to show
    if (active.length === 0 && archived.length === 0) {
      column.style.display = 'none';
      return;
    }

    column.style.display = 'block';

    // Render active checklist items
    if (active.length > 0) {
      countEl.textContent = `${active.length} item${active.length !== 1 ? 's' : ''}`;
      list.innerHTML = active.map(item => renderDeferredItem(item)).join('');
      list.style.display = 'block';
      empty.style.display = 'none';
    } else {
      list.style.display = 'none';
      countEl.textContent = '';
      empty.style.display = 'block';
    }

    // Render archive section
    if (archived.length > 0) {
      archiveCountEl.textContent = `(${archived.length})`;
      archiveList.innerHTML = archived.map(item => renderArchiveItem(item)).join('');
      archiveEl.style.display = 'block';
    } else {
      archiveEl.style.display = 'none';
    }

  } catch (err) {
    console.warn('[andyline] Could not load saved tabs:', err);
    column.style.display = 'none';
  }
}

/**
 * renderDeferredItem(item)
 *
 * Builds HTML for one active checklist item: checkbox, title link,
 * domain, time ago, dismiss button.
 */
function renderDeferredItem(item) {
  let domain = '';
  try { domain = new URL(item.url).hostname.replace(/^www\./, ''); } catch {}
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;
  const ago = timeAgo(item.savedAt);

  return `
    <div class="deferred-item" data-deferred-id="${item.id}">
      <input type="checkbox" class="deferred-checkbox" data-action="check-deferred" data-deferred-id="${item.id}">
      <div class="deferred-info">
        <a href="${item.url}" target="_blank" rel="noopener" class="deferred-title" title="${(item.title || '').replace(/"/g, '&quot;')}">
          <img class="deferred-favicon" src="${faviconUrl}" alt="" style="width:14px;height:14px;vertical-align:-2px;margin-right:4px">${item.title || item.url}
        </a>
        <div class="deferred-meta">
          <span>${domain}</span>
          <span>${ago}</span>
        </div>
      </div>
      <button class="deferred-dismiss" data-action="dismiss-deferred" data-deferred-id="${item.id}" title="Dismiss">
        ${ICONS.close}
      </button>
    </div>`;
}

/**
 * renderArchiveItem(item)
 *
 * Builds HTML for one completed/archived item (simpler: just title + date).
 */
function renderArchiveItem(item) {
  const ago = item.completedAt ? timeAgo(item.completedAt) : timeAgo(item.savedAt);
  return `
    <div class="archive-item">
      <a href="${item.url}" target="_blank" rel="noopener" class="archive-item-title" title="${(item.title || '').replace(/"/g, '&quot;')}">
        ${item.title || item.url}
      </a>
      <span class="archive-item-date">${ago}</span>
    </div>`;
}


/* ----------------------------------------------------------------
   BOOKMARKS — fetch + render structured by folder
   ---------------------------------------------------------------- */

/**
 * fetchBookmarks()
 *
 * Reads the entire bookmarks tree (chrome.bookmarks.getTree()) and groups
 * the bookmarks by their top-level parent folder.
 *
 * Skips the synthetic root folders that Chrome creates by default
 * ("Bookmarks bar", "Other bookmarks", "Mobile bookmarks") when they
 * contain no real user folders — we surface their direct children instead
 * as a single group named after the synthetic folder.
 *
 * Each returned group: { folderName, folderId, items: [...] }
 *   where each item is { id, title, url, parentFolder, depth }
 */
async function fetchBookmarks() {
  const tree = await chrome.bookmarks.getTree();
  const groups = [];

  // Constants for Chrome's auto-generated root folders
  const ROOT_BAR_ID      = '1';
  const ROOT_OTHER_ID    = '2';
  const ROOT_MOBILE_ID   = '3';

  // Recursive flattener — walks into a single bookmark tree node and
  // returns all bookmark (leaf) items, preserving depth and parent name.
  function flatten(node, depth, parentFolder) {
    const items = [];
    if (!node.children) return items;
    for (const child of node.children) {
      if (child.url) {
        // It's a bookmark (leaf)
        let domain = '';
        try { domain = new URL(child.url).hostname.replace(/^www\./, ''); } catch {}
        items.push({
          id:           child.id,
          title:        child.title || child.url,
          url:          child.url,
          domain,
          parentFolder: parentFolder || 'Unsorted',
          depth,
        });
      } else {
        // It's a folder — recurse, carrying its title as the parent label
        items.push(...flatten(child, depth + 1, child.title || parentFolder || 'Unsorted'));
      }
    }
    return items;
  }

  // Walk the root children
  for (const rootChild of (tree[0]?.children || [])) {
    const folderName = rootChild.title || 'Bookmarks';
    const isSyntheticRoot = (rootChild.id === ROOT_BAR_ID || rootChild.id === ROOT_OTHER_ID || rootChild.id === ROOT_MOBILE_ID);

    if (isSyntheticRoot) {
      const items = flatten(rootChild, 0, folderName);
      if (items.length === 0) continue;

      // Split items into sub-clusters keyed by parentFolder. When all items
      // share the same parent folder (e.g. Bookmarks bar > Daily, Work —
      // both live inside Bookmarks bar), collapse into one group. When they
      // belong to multiple distinct sub-folders, expose each as its own
      // sub-cluster under the synthetic root.
      const byParent = new Map();
      for (const item of items) {
        const key = item.parentFolder || folderName;
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key).push(item);
      }

      if (byParent.size === 1) {
        const [onlyKey, onlyItems] = [...byParent.entries()][0];
        groups.push({
          folderName: folderName,
          folderId:   rootChild.id,
          items:      onlyItems,
          // Sub-cluster label is the parent folder when it differs from root
          subLabel:   onlyKey !== folderName ? onlyKey : null,
        });
      } else {
        // Multiple distinct sub-folders → one group per sub-folder, but keep
        // the synthetic root as a shared section header by attaching it to each.
        for (const [subName, subItems] of byParent) {
          groups.push({
            folderName: folderName,
            folderId:   rootChild.id,
            items:      subItems,
            subLabel:   subName,
          });
        }
      }
    } else {
      const items = flatten(rootChild, 0, folderName);
      if (items.length > 0) {
        groups.push({
          folderName: folderName,
          folderId:   rootChild.id,
          items,
          subLabel: null,
        });
      }
    }
  }

  return groups;
}

/**
 * renderBookmarksSection()
 *
 * Renders the "Bookmarks" section. Each top-level folder becomes a
 * bookmark-group card. Inside each card, items are listed with title,
 * domain, and a click handler that opens the bookmark (focuses existing
 * tab if open, otherwise opens a new tab).
 */
async function renderBookmarksSection() {
  const section      = document.getElementById('bookmarksSection');
  const grid         = document.getElementById('bookmarksGrid');
  const countEl      = document.getElementById('bookmarksSectionCount');
  if (!section || !grid) return;

  try {
    // Probe whether the API surfaces a permission issue. Some Chrome
    // versions / enterprise installs deny chrome.bookmarks on new tab
    // pages even when the manifest declares the permission; surface that
    // as a clear error rather than pretending there are zero bookmarks.
    if (!chrome.bookmarks || !chrome.bookmarks.getTree) {
      throw new Error('chrome.bookmarks API not available');
    }
    bookmarkGroups = await fetchBookmarks();
    bookmarkLoadError = null;
  } catch (err) {
    console.warn('[andyline] Bookmarks unavailable:', err?.message || err);
    bookmarkGroups = [];
    bookmarkLoadError = (err && err.message) ? err.message : String(err || 'unknown');
  }

  if (bookmarkGroups.length === 0) {
    section.style.display = 'block';
    countEl.textContent = '';
    const statBookmarks = document.getElementById('statBookmarks');
    if (statBookmarks) statBookmarks.textContent = '0';

    if (bookmarkLoadError) {
      // Show real reason — often a permission revocation or a corporate
      // policy that blocks the bookmarks API on new-tab pages.
      grid.innerHTML = `
        <div class="bookmarks-empty-state bookmarks-empty-error">
          <div class="empty-checkmark empty-checkmark-error">
            ${ICONS.error}
          </div>
          <div class="empty-title">Bookmarks couldn't load.</div>
          <div class="empty-subtitle" data-error="1">${(bookmarkLoadError || '').replace(/[<>&]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]))}</div>
          <button class="empty-action" data-action="retry-bookmarks">Try again</button>
        </div>
      `;
    } else {
      grid.innerHTML = `
        <div class="bookmarks-empty-state">
          <div class="empty-checkmark">
            ${ICONS.bookmark}
          </div>
          <div class="empty-title">No bookmarks saved.</div>
          <div class="empty-subtitle">Add some to see them here.</div>
        </div>
      `;
    }
    return;
  }

  section.style.display = 'block';

  const totalItems = bookmarkGroups.reduce((s, g) => s + g.items.length, 0);
  const totalClusters = bookmarkGroups.length;
  countEl.innerHTML = `<span class="section-count-text">${totalClusters} folder${totalClusters !== 1 ? 's' : ''} &middot; ${totalItems} in library</span>`;

  grid.innerHTML = bookmarkGroups.map(g => renderBookmarkGroup(g)).join('');

  const statBookmarks = document.getElementById('statBookmarks');
  if (statBookmarks) statBookmarks.textContent = totalItems;
}

/**
 * renderBookmarkGroup(group)
 *
 * Builds one bookmark-group card: a folder name + first 6 items + "+N more".
 */
function renderBookmarkGroup(group) {
  const items = group.items || [];
  const visible = items.slice(0, 6);
  const overflow = items.length - visible.length;

  const itemsHtml = items.map((item, i) => renderBookmarkItem(item, group.folderName, i >= 6)).join('');

  const overflowHtml = overflow > 0 ? `
    <button class="bookmark-expand" data-action="expand-bookmarks" data-folder-name="${(group.folderName || '').replace(/"/g, '&quot;')}">
      <span class="expand-text">+${overflow} more</span>
      <svg class="bookmark-expand-chevron">${ICONS.chevronDown}</svg>
    </button>
  ` : '';

  // When the group is one of many siblings sharing the same synthetic root
  // (e.g. "Bookmarks bar" → Daily, Work), show the sub-folder label as the
  // card title, and demote the root to a hairline eyebrow above.
  const eyebrow = group.subLabel
    ? `<div class="bookmark-group-eyebrow">${group.folderName}</div>`
    : '';
  const title   = group.subLabel || group.folderName;

  return `
    <div class="bookmark-group" data-folder-name="${(group.folderName || '').replace(/"/g, '&quot;')}">
      <div class="bookmark-group-head">
        <div class="bookmark-group-title-block">
          ${eyebrow}
          <span class="bookmark-group-name">${title}</span>
        </div>
        <span class="bookmark-group-count">${items.length} <span class="bookmark-group-count-unit">saved</span></span>
      </div>
      <ul class="bookmark-items">
        ${itemsHtml}
      </ul>
      ${overflowHtml}
      <div class="bookmark-group-footline">
        ${overflow > 0
          ? `<span class="bookmark-foot-meta">${visible.length} of ${items.length} shown</span>`
          : `<span class="bookmark-foot-meta">${items.length} saved</span>`}
      </div>
    </div>
  `;
}

/**
 * renderBookmarkItem(item)
 *
 * One bookmark row: title + domain (mono, dim). Click focuses existing tab
 * or opens a new one. Hover reveals the open-in-new-tab action.
 */
function renderBookmarkItem(item, groupName, isOverflow = false) {
  const safeId    = (item.id || '').replace(/"/g, '&quot;');
  const safeUrl   = (item.url || '').replace(/"/g, '&quot;');
  const safeTitle = (item.title || item.url || '').replace(/"/g, '&quot;');
  const favicon   = item.domain ? `https://www.google.com/s2/favicons?domain=${item.domain}&sz=16` : '';

  return `
    <li class="bookmark-item ${isOverflow ? 'is-overflow' : ''}" ${isOverflow ? 'hidden' : ''} data-action="open-bookmark" data-bookmark-url="${safeUrl}" data-bookmark-id="${safeId}" title="${safeTitle}">
      ${favicon ? `<img class="bookmark-favicon" src="${favicon}" alt="">` : ''}
      <span class="bookmark-title">${item.title || item.url}</span>
      <span class="bookmark-domain">${item.domain || ''}</span>
    </li>
  `;
}


/* ----------------------------------------------------------------
   MAIN DASHBOARD RENDERER
   ---------------------------------------------------------------- */

/**
 * renderStaticDashboard()
 *
 * The main render function:
 * 1. Paints greeting + date
 * 2. Fetches open tabs via chrome.tabs.query()
 * 3. Groups tabs by domain (with landing pages pulled out to their own group)
 * 4. Renders domain cards
 * 5. Updates footer stats
 * 6. Renders the "Saved for Later" checklist
 */
async function renderStaticDashboard() {
  // --- Header ---
  const greetingEl = document.getElementById('greeting');
  const dateEl     = document.getElementById('dateDisplay');
  if (greetingEl) greetingEl.textContent = getGreeting();
  if (dateEl)     dateEl.textContent     = getDateDisplay();

  // --- Header bridge to the groups dashboard ---
  await updateGroupsLink();

  // --- Fetch tabs ---
  await fetchOpenTabs();
  const realTabs = getRealTabs();

  // Identify which tab the user is looking at RIGHT NOW — its chip gets a
  // visible "this is me" marker so the workspace feels like a mirror, not a list.
  let currentWindowId = null;
  try { currentWindowId = (await chrome.windows.getCurrent()).id; } catch {}
  const focusedTabId = openTabs.find(t => t.active && t.windowId === currentWindowId)?.id
    ?? openTabs.find(t => t.active)?.id
    ?? null;

  // --- Group tabs by domain ---
  // Landing pages (Gmail inbox, Twitter home, etc.) get their own special group
  // so they can be closed together without affecting content tabs on the same domain.
  const LANDING_PAGE_PATTERNS = [
    { hostname: 'mail.google.com', test: (p, h) =>
        !h.includes('#inbox/') && !h.includes('#sent/') && !h.includes('#search/') },
    { hostname: 'x.com',               pathExact: ['/home'] },
    { hostname: 'www.linkedin.com',    pathExact: ['/'] },
    { hostname: 'github.com',          pathExact: ['/'] },
    { hostname: 'www.youtube.com',     pathExact: ['/'] },
    // Merge personal patterns from config.local.js (if it exists)
    ...(typeof LOCAL_LANDING_PAGE_PATTERNS !== 'undefined' ? LOCAL_LANDING_PAGE_PATTERNS : []),
  ];

  function isLandingPage(url) {
    try {
      const parsed = new URL(url);
      return LANDING_PAGE_PATTERNS.some(p => {
        // Support both exact hostname and suffix matching (for wildcard subdomains)
        const hostnameMatch = p.hostname
          ? parsed.hostname === p.hostname
          : p.hostnameEndsWith
            ? parsed.hostname.endsWith(p.hostnameEndsWith)
            : false;
        if (!hostnameMatch) return false;
        if (p.test)       return p.test(parsed.pathname, url);
        if (p.pathPrefix) return parsed.pathname.startsWith(p.pathPrefix);
        if (p.pathExact)  return p.pathExact.includes(parsed.pathname);
        return parsed.pathname === '/';
      });
    } catch { return false; }
  }

  domainGroups = [];
  const groupMap    = {};
  const landingTabs = [];

  // Custom group rules from config.local.js (if any)
  const customGroups = typeof LOCAL_CUSTOM_GROUPS !== 'undefined' ? LOCAL_CUSTOM_GROUPS : [];

  // Check if a URL matches a custom group rule; returns the rule or null
  function matchCustomGroup(url) {
    try {
      const parsed = new URL(url);
      return customGroups.find(r => {
        const hostMatch = r.hostname
          ? parsed.hostname === r.hostname
          : r.hostnameEndsWith
            ? parsed.hostname.endsWith(r.hostnameEndsWith)
            : false;
        if (!hostMatch) return false;
        if (r.pathPrefix) return parsed.pathname.startsWith(r.pathPrefix);
        return true; // hostname matched, no path filter
      }) || null;
    } catch { return null; }
  }

  for (const tab of realTabs) {
    try {
      if (isLandingPage(tab.url)) {
        landingTabs.push(tab);
        continue;
      }

      // Check custom group rules first (e.g. merge subdomains, split by path)
      const customRule = matchCustomGroup(tab.url);
      if (customRule) {
        const key = customRule.groupKey;
        if (!groupMap[key]) groupMap[key] = { domain: key, label: customRule.groupLabel, tabs: [] };
        groupMap[key].tabs.push(tab);
        continue;
      }

      let hostname;
      if (tab.url && tab.url.startsWith('file://')) {
        hostname = 'local-files';
      } else {
        hostname = new URL(tab.url).hostname;
      }
      if (!hostname) continue;

      if (!groupMap[hostname]) groupMap[hostname] = { domain: hostname, tabs: [] };
      groupMap[hostname].tabs.push(tab);
    } catch {
      // Skip malformed URLs
    }
  }

  if (landingTabs.length > 0) {
    groupMap['__landing-pages__'] = { domain: '__landing-pages__', tabs: landingTabs };
  }

  // Sort: landing pages first, then domains from landing page sites, then by tab count
  // Collect exact hostnames and suffix patterns for priority sorting
  const landingHostnames = new Set(LANDING_PAGE_PATTERNS.map(p => p.hostname).filter(Boolean));
  const landingSuffixes = LANDING_PAGE_PATTERNS.map(p => p.hostnameEndsWith).filter(Boolean);
  function isLandingDomain(domain) {
    if (landingHostnames.has(domain)) return true;
    return landingSuffixes.some(s => domain.endsWith(s));
  }
  domainGroups = Object.values(groupMap).sort((a, b) => {
    const aIsLanding = a.domain === '__landing-pages__';
    const bIsLanding = b.domain === '__landing-pages__';
    if (aIsLanding !== bIsLanding) return aIsLanding ? -1 : 1;

    const aIsPriority = isLandingDomain(a.domain);
    const bIsPriority = isLandingDomain(b.domain);
    if (aIsPriority !== bIsPriority) return aIsPriority ? -1 : 1;

    return b.tabs.length - a.tabs.length;
  });

  // --- Render domain cards ---
  const openTabsSection      = document.getElementById('openTabsSection');
  const openTabsMissionsEl   = document.getElementById('openTabsMissions');
  const openTabsSectionCount = document.getElementById('openTabsSectionCount');

  if (domainGroups.length > 0 && openTabsSection) {
    openTabsSectionCount.innerHTML = `<span class="section-count-text">${domainGroups.length} domain${domainGroups.length !== 1 ? 's' : ''} &middot; ${realTabs.length} open</span> &nbsp;&middot;&nbsp; <button class="link-btn" data-action="close-all-open-tabs">${ICONS.close} Close all</button>`;
    openTabsMissionsEl.innerHTML = domainGroups.map(g => renderDomainCard(g, focusedTabId)).join('');
    openTabsSection.style.display = 'block';
  } else if (openTabsSection) {
    openTabsSection.style.display = 'none';
  }

  // --- Footer stats ---
  const statTabs = document.getElementById('statTabs');
  if (statTabs) statTabs.textContent = realTabs.length;

  // --- Render Bookmarks section ---
  await renderBookmarksSection();

  // --- Render "Saved for Later" column ---
  await renderDeferredColumn();

  // --- Inject static-icon SVGs (archive chevron, toast check) ---
  const archiveChev = document.getElementById('archiveChevron');
  if (archiveChev) archiveChev.innerHTML = ICONS.chevronDown;

  // --- First-run bridge: open the groups control room once ---
  await maybeOpenGroupsPage();
}

async function renderDashboard() {
  await renderStaticDashboard();
}


/* ----------------------------------------------------------------
   EVENT HANDLERS — using event delegation

   One listener on document handles ALL button clicks.
   Think of it as one security guard watching the whole building
   instead of one per door.
   ---------------------------------------------------------------- */

document.addEventListener('click', async (e) => {
  // Walk up the DOM to find the nearest element with data-action
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  // ---- Open the groups dashboard from the masthead ----
  // chrome.tabs.create() is required here: direct navigation to an
  // extension page is blocked by Chrome when it comes from outside.
  if (action === 'open-groups') {
    e.preventDefault();
    const groupsUrl = chrome.runtime.getURL('groups.html');
    const existing = await chrome.tabs.query({ url: groupsUrl });
    if (existing.length > 0) {
      await chrome.tabs.update(existing[0].id, { active: true });
      await chrome.windows.update(existing[0].windowId, { focused: true });
    } else {
      await chrome.tabs.create({ url: groupsUrl });
    }
    return;
  }

  const card = actionEl.closest('.mission-card');

  // ---- Expand overflow chips ("+N more") ----
  if (action === 'expand-chips') {
    const overflowContainer = actionEl.parentElement.querySelector('.page-chips-overflow');
    if (overflowContainer) {
      overflowContainer.style.display = 'contents';
      actionEl.remove();
    }
    return;
  }

  // ---- Expand bookmark group overflow ("+N more") ----
  if (action === 'expand-bookmarks') {
    const group = actionEl.closest('.bookmark-group');
    if (!group) return;
    const hidden = group.querySelectorAll('.bookmark-item.is-overflow');
    const isOpening = !actionEl.classList.contains('open');
    actionEl.classList.toggle('open', isOpening);
    hidden.forEach(el => { el.hidden = !isOpening; });
    const label = actionEl.querySelector('.expand-text');
    if (label) label.textContent = isOpening ? 'Show less' : `+${hidden.length} more`;
    return;
  }

  // ---- Retry bookmarks load after a permission/API error ----
  if (action === 'retry-bookmarks') {
    await renderBookmarksSection();
    return;
  }

  // ---- Focus a specific tab ----
  if (action === 'focus-tab') {
    const tabUrl = actionEl.dataset.tabUrl;
    if (tabUrl) await focusTab(tabUrl);
    return;
  }

  // ---- Open a bookmark — focus existing tab if open, else create new tab ----
  if (action === 'open-bookmark') {
    e.preventDefault();
    const url = actionEl.dataset.bookmarkUrl;
    if (!url) return;

    // First check if already open
    const allTabs = await chrome.tabs.query({});
    const existing = allTabs.find(t => t.url === url);
    if (existing) {
      await focusTab(url);
      showToast('Switched to open tab');
    } else {
      await chrome.tabs.create({ url });
      showToast('Opened in new tab');
    }
    return;
  }

  // ---- Close a single tab ----
  if (action === 'close-single-tab') {
    e.stopPropagation(); // don't trigger parent chip's focus-tab
    const tabUrl = actionEl.dataset.tabUrl;
    if (!tabUrl) return;

    // Close the tab in Chrome directly
    const allTabs = await chrome.tabs.query({});
    const match   = allTabs.find(t => t.url === tabUrl);
    if (match) await chrome.tabs.remove(match.id);
    await fetchOpenTabs();

    playCloseSound();

    // Animate the chip row out
    const chip = actionEl.closest('.page-chip');
    if (chip) {
      const rect = chip.getBoundingClientRect();
      shootConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
      chip.style.transition = 'opacity 0.2s, transform 0.2s';
      chip.style.opacity    = '0';
      chip.style.transform  = 'scale(0.8)';
      setTimeout(() => {
        chip.remove();
        // If the card now has no tabs, remove it too
        const parentCard = document.querySelector('.mission-card:has(.mission-pages:empty)');
        if (parentCard) animateCardOut(parentCard);
        document.querySelectorAll('.mission-card').forEach(c => {
          if (c.querySelectorAll('.page-chip[data-action="focus-tab"]').length === 0) {
            animateCardOut(c);
          }
        });
      }, 200);
    }

    // Update footer
    const statTabs = document.getElementById('statTabs');
    if (statTabs) statTabs.textContent = getRealTabs().length;

    showToast('Tab closed');
    return;
  }

  // ---- Save a single tab for later (then close it) ----
  if (action === 'defer-single-tab') {
    e.stopPropagation();
    const tabUrl   = actionEl.dataset.tabUrl;
    const tabTitle = actionEl.dataset.tabTitle || tabUrl;
    if (!tabUrl) return;

    // Save to chrome.storage.local
    try {
      await saveTabForLater({ url: tabUrl, title: tabTitle });
    } catch (err) {
      console.error('[andyline] Failed to save tab:', err);
      showToast('Failed to save tab');
      return;
    }

    // Close the tab in Chrome
    const allTabs = await chrome.tabs.query({});
    const match   = allTabs.find(t => t.url === tabUrl);
    if (match) await chrome.tabs.remove(match.id);
    await fetchOpenTabs();

    // Animate chip out
    const chip = actionEl.closest('.page-chip');
    if (chip) {
      chip.style.transition = 'opacity 0.2s, transform 0.2s';
      chip.style.opacity    = '0';
      chip.style.transform  = 'scale(0.8)';
      setTimeout(() => chip.remove(), 200);
    }

    showToast('Saved for later');
    await renderDeferredColumn();
    return;
  }

  // ---- Check off a saved tab (moves it to archive) ----
  if (action === 'check-deferred') {
    const id = actionEl.dataset.deferredId;
    if (!id) return;

    await checkOffSavedTab(id);

    // Animate: strikethrough first, then slide out
    const item = actionEl.closest('.deferred-item');
    if (item) {
      item.classList.add('checked');
      setTimeout(() => {
        item.classList.add('removing');
        setTimeout(() => {
          item.remove();
          renderDeferredColumn(); // refresh counts and archive
        }, 300);
      }, 800);
    }
    return;
  }

  // ---- Dismiss a saved tab (removes it entirely) ----
  if (action === 'dismiss-deferred') {
    const id = actionEl.dataset.deferredId;
    if (!id) return;

    await dismissSavedTab(id);

    const item = actionEl.closest('.deferred-item');
    if (item) {
      item.classList.add('removing');
      setTimeout(() => {
        item.remove();
        renderDeferredColumn();
      }, 300);
    }
    return;
  }

  // ---- Close all tabs in a domain group ----
  if (action === 'close-domain-tabs') {
    const domainId = actionEl.dataset.domainId;
    const group    = domainGroups.find(g => {
      return 'domain-' + g.domain.replace(/[^a-z0-9]/g, '-') === domainId;
    });
    if (!group) return;

    const urls      = group.tabs.map(t => t.url);
    // Landing pages and custom groups (whose domain key isn't a real hostname)
    // must use exact URL matching to avoid closing unrelated tabs
    const useExact  = group.domain === '__landing-pages__' || !!group.label;

    if (useExact) {
      await closeTabsExact(urls);
    } else {
      await closeTabsByUrls(urls);
    }

    if (card) {
      playCloseSound();
      animateCardOut(card);
    }

    // Remove from in-memory groups
    const idx = domainGroups.indexOf(group);
    if (idx !== -1) domainGroups.splice(idx, 1);

    const groupLabel = group.domain === '__landing-pages__' ? 'Homepages' : (group.label || friendlyDomain(group.domain));
    showToast(`Closed ${urls.length} tab${urls.length !== 1 ? 's' : ''} from ${groupLabel}`);

    const statTabs = document.getElementById('statTabs');
    if (statTabs) statTabs.textContent = getRealTabs().length;
    return;
  }

  // ---- Close duplicates, keep one copy ----
  if (action === 'dedup-keep-one') {
    const urlsEncoded = actionEl.dataset.dupeUrls || '';
    const urls = urlsEncoded.split(',').map(u => decodeURIComponent(u)).filter(Boolean);
    if (urls.length === 0) return;

    await closeDuplicateTabs(urls, true);
    playCloseSound();

    // Hide the dedup button
    actionEl.style.transition = 'opacity 0.2s';
    actionEl.style.opacity    = '0';
    setTimeout(() => actionEl.remove(), 200);

    // Remove dupe badges from the card
    if (card) {
      card.querySelectorAll('.chip-dupe-badge').forEach(b => {
        b.style.transition = 'opacity 0.2s';
        b.style.opacity    = '0';
        setTimeout(() => b.remove(), 200);
      });
      card.querySelectorAll('.open-tabs-badge').forEach(badge => {
        if (badge.textContent.includes('duplicate')) {
          badge.style.transition = 'opacity 0.2s';
          badge.style.opacity    = '0';
          setTimeout(() => badge.remove(), 200);
        }
      });
      card.classList.remove('has-amber-bar');
      card.classList.add('has-neutral-bar');
    }

    showToast('Closed duplicates, kept one copy each');
    return;
  }

  // ---- Close ALL open tabs ----
  if (action === 'close-all-open-tabs') {
    const allUrls = openTabs
      .filter(t => t.url && !t.url.startsWith('chrome') && !t.url.startsWith('about:'))
      .map(t => t.url);
    await closeTabsByUrls(allUrls);
    playCloseSound();

    document.querySelectorAll('#openTabsMissions .mission-card').forEach(c => {
      shootConfetti(
        c.getBoundingClientRect().left + c.offsetWidth / 2,
        c.getBoundingClientRect().top  + c.offsetHeight / 2
      );
      animateCardOut(c);
    });

    showToast('All tabs closed. Fresh start.');
    return;
  }
});

// ---- Archive toggle — expand/collapse the archive section ----
document.addEventListener('click', (e) => {
  const toggle = e.target.closest('#archiveToggle');
  if (!toggle) return;

  const isOpening = !toggle.classList.contains('open');
  toggle.classList.toggle('open', isOpening);
  const body = document.getElementById('archiveBody');
  if (!body) return;
  body.style.display = isOpening ? 'block' : 'none';

  // First time opening — populate or show empty state
  if (isOpening && body.dataset.populated !== '1') {
    const list = document.getElementById('archiveList');
    const search = document.getElementById('archiveSearch');
    if (search) search.value = '';
    chrome.storage.local.get('deferred', ({ deferred = [] }) => {
      const archived = deferred.filter(d => d.completed && !d.dismissed);
      if (list) {
        list.innerHTML = archived.length > 0
          ? archived.map(item => renderArchiveItem(item)).join('')
          : '<div class="archive-empty">No archived tabs yet. Completed items will appear here.</div>';
      }
    });
    body.dataset.populated = '1';
  }
});

// ---- Archive search — filter archived items as user types ----
document.addEventListener('input', async (e) => {
  if (e.target.id !== 'archiveSearch') return;

  const q = e.target.value.trim().toLowerCase();
  const archiveList = document.getElementById('archiveList');
  if (!archiveList) return;

  try {
    const { archived } = await getSavedTabs();

    if (q.length < 2) {
      // Show all archived items
      archiveList.innerHTML = archived.map(item => renderArchiveItem(item)).join('');
      return;
    }

    // Filter by title or URL containing the query string
    const results = archived.filter(item =>
      (item.title || '').toLowerCase().includes(q) ||
      (item.url  || '').toLowerCase().includes(q)
    );

    archiveList.innerHTML = results.map(item => renderArchiveItem(item)).join('')
      || '<div class="archive-empty">No results</div>';
  } catch (err) {
    console.warn('[andyline] Archive search failed:', err);
  }
});

// Hide any favicon <img> that fails to load (Google S2 endpoint or 404).
// Done via delegated listener instead of inline onerror because Manifest V3
// new-tab CSP forbids inline event handlers.
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && (t.classList.contains('chip-favicon') || t.classList.contains('bookmark-favicon') || t.classList.contains('deferred-favicon'))) {
    t.style.display = 'none';
  }
}, true);


/* ----------------------------------------------------------------
   INITIALIZE
   ---------------------------------------------------------------- */
renderDashboard();
