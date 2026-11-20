/**
 * background.js — Service Worker for AndyLine
 *
 * Chrome's "always-on" background script.
 * Its only job: keep the toolbar badge showing the current open tab count.
 *
 * Color coding gives a quick at-a-glance health signal:
 *   Blue    (#2563EB) → 1–10 tabs  (focused, manageable)
 *   Amber   (#C0892E) → 11–20 tabs (getting busy)
 *   Vermilion (#B0463A) → 21+ tabs (time to cull!)
 */

// ─── Badge updater ────────────────────────────────────────────────────────────

/**
 * updateBadge()
 *
 * Counts open real-web tabs and updates the extension's toolbar badge.
 * "Real" tabs = not chrome://, not extension pages, not about:blank.
 */
async function updateBadge() {
  try {
    const tabs = await chrome.tabs.query({});

    // Only count actual web pages — skip browser internals and extension pages
    const count = tabs.filter(t => {
      const url = t.url || '';
      return (
        !url.startsWith('chrome://') &&
        !url.startsWith('chrome-extension://') &&
        !url.startsWith('about:') &&
        !url.startsWith('edge://') &&
        !url.startsWith('brave://')
      );
    }).length;

    // Don't show "0" — an empty badge is cleaner
    await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });

    if (count === 0) return;

    // Pick badge color based on workload level
    let color;
    if (count <= 10) {
      color = '#2563EB'; // Cobalt blue — focused
    } else if (count <= 20) {
      color = '#C0892E'; // Amber — getting busy
    } else {
      color = '#B0463A'; // Vermilion — time to cull
    }

    await chrome.action.setBadgeBackgroundColor({ color });

  } catch {
    // If something goes wrong, clear the badge rather than show stale data
    chrome.action.setBadgeText({ text: '' });
  }
}

// ─── Event listeners ──────────────────────────────────────────────────────────

// Update badge when the extension is first installed
chrome.runtime.onInstalled.addListener(() => {
  updateBadge();
});

// Update badge when Chrome starts up
chrome.runtime.onStartup.addListener(() => {
  updateBadge();
});

// Update badge whenever a tab is opened
chrome.tabs.onCreated.addListener(() => {
  updateBadge();
});

// Update badge whenever a tab is closed
chrome.tabs.onRemoved.addListener(() => {
  updateBadge();
});

// Update badge when a tab's URL changes (e.g. navigating to/from chrome://)
chrome.tabs.onUpdated.addListener(() => {
  updateBadge();
});

// ─── Toolbar action ───────────────────────────────────────────────────────────

// The badge shows tab pressure; clicking the icon opens the groups dashboard.
// Reuse an existing dashboard tab instead of creating a second copy.
chrome.action.onClicked.addListener(async () => {
  const groupsUrl = chrome.runtime.getURL('groups.html');
  const existing = await chrome.tabs.query({ url: groupsUrl });

  if (existing.length > 0) {
    await chrome.tabs.update(existing[0].id, { active: true });
    await chrome.windows.update(existing[0].windowId, { focused: true });
    return;
  }

  await chrome.tabs.create({ url: groupsUrl });
});

// ─── Initial run ─────────────────────────────────────────────────────────────

// Run once immediately when the service worker first loads
updateBadge();
