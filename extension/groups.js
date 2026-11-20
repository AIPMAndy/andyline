/**
 * groups.js — AndyLine · native Chrome tab groups dashboard
 *
 * Reads every native tab group across every window, renders one card per group,
 * and lets you focus, collapse, or close a group — one explicit action at a time.
 *
 * No network, no server. Everything comes from chrome.tabs / chrome.tabGroups.
 */

(() => {
  'use strict';

  // Surface runtime failures in the tab title so an agent can read them from
  // Chrome's tab list even when page automation is blocked.
  window.addEventListener('error', event => {
    document.title = `ALERR:${String(event.message || 'script error').slice(0, 220)}`;
  });
  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason && event.reason.message ? event.reason.message : event.reason;
    document.title = `ALERR:${String(reason || 'unhandled rejection').slice(0, 220)}`;
  });

  // ── State ──────────────────────────────────────────────────────────────────
  const state = {
    groups: [],
    tabs: [],
    looseTabs: [],
    windows: [],
    currentTabId: null,
    filter: 'all',
    query: '',
    expanded: new Set(),
    pendingClose: null,
    demo: false,
    apiReady: false,
    loading: false,
    reloadTimer: null
  };

  // ── Chrome group colour tokens ─────────────────────────────────────────────
  const GROUP_COLORS = {
    grey: '#8A8780',
    blue: '#2563EB',
    red: '#B0463A',
    yellow: '#C0892E',
    green: '#3E7C4F',
    pink: '#C25B7C',
    purple: '#7C5CB0',
    cyan: '#2C8C99',
    orange: '#C46A2E'
  };

  // A heuristic, not a verdict. It only decides whether to show a small "agent-like" badge.
  const AGENT_TITLE_RE = /(豆包|doubao|kimi|webbridge|agent|自动|批量|抓取|调研|研究|预览|临时|测试|任务|workflow|脚本|采集|生成|看板|小游戏|推广|流量|后台|数据|招聘|比价|旅行|课程|视频|文章|营销|获客|私域|面试|简历|nas|极空间|codex|claude|gemini|chatgpt|antigravity)/i;

  const DEMO_GROUPS = [
    {
      id: 101,
      title: '安迪夜市推广',
      color: 'blue',
      collapsed: false,
      windowId: 1,
      tabs: [
        { id: 1, title: '微信小游戏 · 概况', url: 'https://mp.weixin.qq.com/wxamp/subApp/game/pc_xyc/gailan?token=demo', active: true, pinned: false },
        { id: 2, title: '微信小游戏 · 数据', url: 'https://mp.weixin.qq.com/wxamp/subApp/game/pc_xyc/visit?token=demo', active: false, pinned: false },
        { id: 3, title: '微信小游戏 · 设置', url: 'https://mp.weixin.qq.com/wxamp/subApp/game/pc_xyc/settingpage?token=demo', active: false, pinned: false },
        { id: 4, title: '微信小游戏 · 首页', url: 'https://mp.weixin.qq.com/wxamp/subApp/game/pc_xyc/home?token=demo', active: false, pinned: false },
        { id: 5, title: '微信小游戏 · 代码', url: 'https://mp.weixin.qq.com/wxamp/subApp/game/pc_xyc/weappcode?token=demo', active: false, pinned: false },
        { id: 6, title: '微信小游戏 · 基础资料', url: 'https://mp.weixin.qq.com/wxamp/subApp/game/pc_xyc/basicprofile?token=demo', active: false, pinned: false }
      ]
    },
    {
      id: 102,
      title: '豆包 · 浏览器清理',
      color: 'purple',
      collapsed: false,
      windowId: 1,
      tabs: [
        { id: 11, title: 'GAMES-7 · 三款小游戏攻坚', url: 'http://192.168.1.11:47823/runtime/?project=games&issue=GAMES-7', active: false, pinned: false },
        { id: 12, title: 'AndyLine · GitHub', url: 'https://github.com/AIPMAndy/andyline', active: false, pinned: false }
      ]
    },
    {
      id: 103,
      title: 'AndyLine',
      color: 'cyan',
      collapsed: false,
      windowId: 1,
      tabs: [
        { id: 21, title: 'andyline / extension / groups.html', url: 'chrome-extension://demo/groups.html', active: true, pinned: true },
        { id: 22, title: 'andyline / extension / index.html', url: 'chrome-extension://demo/index.html', active: false, pinned: false },
        { id: 23, title: 'AGENTS.md · setup notes', url: 'https://github.com/AIPMAndy/andyline/blob/main/AGENTS.md', active: false, pinned: false }
      ]
    },
    {
      id: 104,
      title: '课程内容',
      color: 'yellow',
      collapsed: false,
      windowId: 1,
      tabs: [
        { id: 31, title: '课时介绍 · 腾讯文档', url: 'https://docs.qq.com/doc/demo', active: false, pinned: false },
        { id: 32, title: '公众号草稿 · 私域转化', url: 'https://mp.weixin.qq.com/cgi-bin/appmsg?demo', active: false, pinned: false },
        { id: 33, title: 'AI 产品求职课 · 大纲', url: 'https://example.com/course/ai-pm', active: false, pinned: false },
        { id: 34, title: 'MBTI 人生进化 · 案例', url: 'https://example.com/course/mbti', active: false, pinned: false }
      ]
    },
    {
      id: 105,
      title: 'NAS 归档',
      color: 'green',
      collapsed: false,
      windowId: 2,
      tabs: [
        { id: 41, title: '极空间 · 07 Mac 文件', url: 'https://zspace.example.com/files', active: false, pinned: false },
        { id: 42, title: '四条视频 · manifest', url: 'https://example.com/video-manifest', active: false, pinned: false }
      ]
    },
    {
      id: 106,
      title: '临时预览',
      color: 'grey',
      collapsed: true,
      windowId: 2,
      tabs: [
        { id: 51, title: 'AndyLine 分组看板 · 预览', url: 'http://localhost:8767/preview.html', active: false, pinned: false }
      ]
    },
    {
      id: 107,
      title: 'ChatGPT 项目总控',
      color: 'red',
      collapsed: false,
      windowId: 2,
      tabs: [
        { id: 61, title: 'ChatGPT · 项目总控台', url: 'https://chatgpt.com/', active: false, pinned: true },
        { id: 62, title: 'Codex · 任务日志', url: 'https://chatgpt.com/codex', active: false, pinned: false },
        { id: 63, title: 'GitHub · ai-team-memory', url: 'https://github.com/AIPMAndy/ai-team-memory', active: false, pinned: false }
      ]
    }
  ];

  const DEMO_LOOSE = [
    { id: 71, title: '豆包工作 · 当前会话', url: 'https://doubao.com/chat/demo', active: false, pinned: false },
    { id: 72, title: '邮箱 · 今日结算', url: 'https://mail.qq.com/', active: false, pinned: false },
    { id: 73, title: '微信公众平台 · 登录', url: 'https://mp.weixin.qq.com/', active: false, pinned: false }
  ];

  // ── DOM ────────────────────────────────────────────────────────────────────
  const el = {};

  function cacheDom() {
    el.date = document.getElementById('groupsDate');
    el.statGroups = document.getElementById('statGroups');
    el.statGroupedTabs = document.getElementById('statGroupedTabs');
    el.statLooseTabs = document.getElementById('statLooseTabs');
    el.statWindows = document.getElementById('statWindows');
    el.banner = document.getElementById('groupsBanner');
    el.grid = document.getElementById('groupsGrid');
    el.empty = document.getElementById('groupsEmpty');
    el.meta = document.getElementById('groupsMeta');
    el.looseMeta = document.getElementById('looseMeta');
    el.looseList = document.getElementById('looseList');
    el.looseSection = document.getElementById('looseSection');
    el.search = document.getElementById('groupsSearch');
    el.refresh = document.getElementById('refreshGroups');
    el.modal = document.getElementById('closeModal');
    el.closeTitle = document.getElementById('closeTitle');
    el.closeBody = document.getElementById('closeBody');
    el.closeTabList = document.getElementById('closeTabList');
    el.confirmClose = document.getElementById('confirmClose');
    el.cancelClose = document.getElementById('cancelClose');
    el.toast = document.getElementById('groupsToast');
    el.toastText = document.getElementById('groupsToastText');
  }

  // ── Utilities ──────────────────────────────────────────────────────────────
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function cleanTitle(value) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text || 'Untitled tab';
  }

  function hostOf(url) {
    try {
      const parsed = new URL(url);
      if (!parsed.hostname) return '';
      if (parsed.protocol === 'chrome:' || parsed.protocol === 'chrome-extension:') {
        return parsed.hostname === 'extensions' ? 'chrome' : parsed.hostname;
      }
      return parsed.hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function groupColor(group) {
    return GROUP_COLORS[group.color] || GROUP_COLORS.grey;
  }

  function isAgentLike(title) {
    return AGENT_TITLE_RE.test(String(title || ''));
  }

  function windowLabel(windowId) {
    const index = state.windows.findIndex(win => win.id === windowId);
    return index >= 0 ? `W${index + 1}` : `W?`;
  }

  function tabsForGroup(groupId) {
    return state.tabs.filter(tab => tab.groupId === groupId);
  }

  function formatDate() {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric'
    }).format(new Date()).toUpperCase();
  }

  // ── Load ───────────────────────────────────────────────────────────────────
  async function loadData(options = {}) {
    if (state.loading) return;
    state.loading = true;

    try {
      const chromeApi = globalThis.chrome;
      const hasGroupsApi = !!(chromeApi && chromeApi.tabGroups && chromeApi.tabs);

      if (!hasGroupsApi) {
        enterPreviewMode();
        return;
      }

      const [tabs, groupsBase, windows, currentTab] = await Promise.all([
        chrome.tabs.query({}),
        chrome.tabGroups.query({}).catch(() => []),
        chrome.windows.getAll({ populate: false }),
        chrome.tabs.getCurrent().catch(() => null)
      ]);

      // tabGroups.query({}) can be scoped to the caller's window in some
      // Chrome builds. Query each window explicitly and merge by id so the
      // dashboard and maintenance mode see every group in every window.
      const perWindowGroups = await Promise.all(
        (windows || []).map(win =>
          chrome.tabGroups.query({ windowId: win.id }).catch(() => [])
        )
      );
      const groupMap = new Map();
      [...(groupsBase || []), ...perWindowGroups.flat()].forEach(group => {
        groupMap.set(group.id, group);
      });
      const groups = [...groupMap.values()];

      state.tabs = tabs || [];
      state.groups = groups || [];
      state.windows = windows || [];
      state.currentTabId = currentTab ? currentTab.id : null;
      state.looseTabs = state.tabs.filter(tab => !Number.isInteger(tab.groupId) || tab.groupId < 0);
      state.apiReady = true;
      state.demo = false;

      render();
    } catch (error) {
      const message = String(error && error.message ? error.message : error);
      if (/permission|tabGroups|undefined/i.test(message)) {
        enterPermissionMode(message);
      } else {
        showBanner(`Could not read tab groups. ${escapeHtml(message)}`);
      }
    } finally {
      state.loading = false;
    }
  }

  function enterPreviewMode() {
    state.demo = true;
    state.apiReady = false;
    state.groups = DEMO_GROUPS.map(group => ({ ...group, tabCount: group.tabs.length }));
    state.tabs = DEMO_GROUPS.flatMap(group => group.tabs.map(tab => ({
      ...tab,
      groupId: group.id,
      windowId: group.windowId
    })));
    state.looseTabs = DEMO_LOOSE.map(tab => ({ ...tab, groupId: -1, windowId: 1 }));
    state.windows = [{ id: 1 }, { id: 2 }];
    state.currentTabId = null;

    showBanner('<strong>Preview data.</strong> Open this page as the AndyLine extension to see your real Chrome groups. This preview is for layout only.');
    render();
  }

  function enterPermissionMode(detail) {
    state.demo = false;
    state.apiReady = false;
    state.groups = [];
    state.tabs = [];
    state.looseTabs = [];
    state.windows = [];

    showBanner(
      `<strong>Group access is off.</strong> Reload AndyLine in <code>chrome://extensions</code> after the manifest update, then reopen this page. ${detail ? `<span class="mono-dim">(${escapeHtml(detail)})</span>` : ''}`
    );
    render();
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  function render() {
    el.date.textContent = formatDate();
    renderStats();
    renderGroups();
    renderLoose();
  }

  function renderStats() {
    const groupedTabs = state.groups.reduce((sum, group) => sum + tabsForGroup(group.id).length, 0);
    el.statGroups.textContent = state.apiReady || state.demo ? String(state.groups.length) : '—';
    el.statGroupedTabs.textContent = state.apiReady || state.demo ? String(groupedTabs) : '—';
    el.statLooseTabs.textContent = state.apiReady || state.demo ? String(state.looseTabs.length) : '—';
    el.statWindows.textContent = state.apiReady || state.demo ? String(state.windows.length) : '—';
  }

  function visibleGroups() {
    const query = state.query.trim().toLowerCase();

    return state.groups
      .map(group => ({ ...group, tabs: tabsForGroup(group.id) }))
      .filter(group => {
        if (state.filter === 'agent' && !isAgentLike(group.title)) return false;
        if (state.filter === 'single' && group.tabs.length !== 1) return false;
        if (state.filter === 'collapsed' && !group.collapsed) return false;
        if (!query) return true;

        const haystack = [
          group.title,
          ...group.tabs.map(tab => `${tab.title} ${tab.url}`)
        ].join(' ').toLowerCase();
        return haystack.includes(query);
      })
      .sort((a, b) => {
        if (b.tabs.length !== a.tabs.length) return b.tabs.length - a.tabs.length;
        if (a.windowId !== b.windowId) return a.windowId - b.windowId;
        return String(a.title).localeCompare(String(b.title));
      });
  }

  function renderGroups() {
    const groups = visibleGroups();
    const totalGrouped = groups.reduce((sum, group) => sum + group.tabs.length, 0);

    el.meta.textContent = `${groups.length} of ${state.groups.length} groups · ${totalGrouped} tabs`;
    el.grid.innerHTML = groups.map(renderGroupCard).join('');
    el.empty.classList.toggle('visible', groups.length === 0 && !state.demo);

    // Deep link: #group-<id> from the new-tab strip.
    const hash = location.hash || '';
    const match = hash.match(/^#group-(\d+)$/);
    if (match) {
      const target = document.getElementById(`group-${match[1]}`);
      if (target) target.classList.add('is-target');
    }
  }

  function renderGroupCard(group) {
    const color = groupColor(group);
    const tabs = group.tabs;
    const expanded = state.expanded.has(group.id);
    const visibleTabs = expanded ? tabs : tabs.slice(0, 6);
    const hosts = [...new Set(tabs.map(tab => hostOf(tab.url)).filter(Boolean))];
    const hostLine = hosts.slice(0, 3).join(' · ') + (hosts.length > 3 ? ` · +${hosts.length - 3}` : '');
    const activeCount = tabs.filter(tab => tab.active).length;
    const pinnedCount = tabs.filter(tab => tab.pinned).length;
    const badges = [
      `<span class="group-badge">${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}</span>`,
      isAgentLike(group.title) ? '<span class="group-badge is-agent">agent-like</span>' : '',
      tabs.length === 1 ? '<span class="group-badge is-single">single</span>' : '',
      group.collapsed ? '<span class="group-badge">collapsed</span>' : ''
    ].join('');

    return `
      <article class="group-card" id="group-${group.id}" data-group-id="${group.id}" style="--group-color:${color}">
        <div class="group-rail" aria-hidden="true"></div>
        <div class="group-body">
          <div class="group-topline">
            <div class="group-title-wrap">
              <span class="group-color-dot" aria-hidden="true"></span>
              <span class="group-title" title="${escapeHtml(group.title || 'Untitled group')}">${escapeHtml(group.title || 'Untitled group')}</span>
              ${badges}
            </div>
            <span class="group-window">${windowLabel(group.windowId)}</span>
          </div>
          <div class="group-subline">
            ${escapeHtml(hostLine || 'No host')}
            ${activeCount ? '<span class="dot">·</span>' + activeCount + ' active' : ''}
            ${pinnedCount ? '<span class="dot">·</span>' + pinnedCount + ' pinned' : ''}
          </div>
          <ul class="group-tab-list">
            ${visibleTabs.map(tab => renderTabRow(tab)).join('')}
          </ul>
          ${tabs.length > 6 ? `
            <button class="group-tab-more" data-action="toggle-expand" data-group-id="${group.id}">
              ${expanded ? 'Show fewer' : `Show all ${tabs.length} tabs`}
            </button>
          ` : ''}
          <div class="group-actions">
            <button class="btn btn-primary" data-action="focus-group" data-group-id="${group.id}">Focus</button>
            <button class="btn" data-action="toggle-collapse" data-group-id="${group.id}">
              ${group.collapsed ? 'Expand' : 'Collapse'}
            </button>
            <button class="btn btn-danger" data-action="close-group" data-group-id="${group.id}" aria-label="Close group ${escapeHtml(group.title || 'Untitled group')}">
              Close group
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderTabRow(tab) {
    return `
      <li>
        <button class="group-tab-row ${tab.active ? 'is-active' : ''}" data-action="focus-tab" data-tab-id="${tab.id}">
          <span class="group-tab-active" aria-hidden="true"></span>
          <span class="group-tab-title">${escapeHtml(cleanTitle(tab.title))}</span>
          <span class="group-tab-host">${escapeHtml(hostOf(tab.url))}</span>
          ${tab.pinned ? '<span class="group-tab-pin">PIN</span>' : ''}
        </button>
      </li>
    `;
  }

  function renderLoose() {
    const loose = state.looseTabs;
    el.looseMeta.textContent = `${loose.length} ${loose.length === 1 ? 'tab' : 'tabs'}`;

    if (!loose.length) {
      el.looseList.innerHTML = '<span class="loose-item">Nothing loose. A rare and beautiful state.</span>';
      return;
    }

    const visible = loose.slice(0, 8);
    el.looseList.innerHTML = visible.map(tab => `
      <span class="loose-item" title="${escapeHtml(cleanTitle(tab.title))}">${escapeHtml(cleanTitle(tab.title))}</span>
    `).join('') + (loose.length > visible.length ? `<span class="loose-item">+${loose.length - visible.length} more</span>` : '');
  }

  // ── Actions ────────────────────────────────────────────────────────────────
  function findGroup(groupId) {
    return state.groups.find(group => String(group.id) === String(groupId));
  }

  async function focusTab(tabId) {
    if (state.demo) return toast('Preview only — load the extension to act.');
    try {
      const tab = state.tabs.find(item => String(item.id) === String(tabId));
      if (!tab) return;
      await chrome.tabs.update(tab.id, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
    } catch (error) {
      toast(`Could not focus tab: ${error.message}`);
    }
  }

  async function focusGroup(groupId) {
    if (state.demo) return toast('Preview only — load the extension to act.');
    const group = findGroup(groupId);
    if (!group) return;
    const tabs = tabsForGroup(group.id);
    if (!tabs.length) return;

    try {
      await chrome.tabs.update(tabs[0].id, { active: true });
      await chrome.windows.update(group.windowId, { focused: true });
      toast(`Focused “${group.title || 'Untitled group'}”`);
    } catch (error) {
      toast(`Could not focus group: ${error.message}`);
    }
  }

  async function toggleCollapse(groupId) {
    if (state.demo) return toast('Preview only — load the extension to act.');
    const group = findGroup(groupId);
    if (!group) return;

    try {
      await chrome.tabGroups.update(group.id, { collapsed: !group.collapsed });
      await loadData();
      toast(`${group.collapsed ? 'Expanded' : 'Collapsed'} “${group.title || 'Untitled group'}”`);
    } catch (error) {
      toast(`Could not update group: ${error.message}`);
    }
  }

  function requestClose(groupId) {
    if (state.demo) return toast('Preview only — load the extension to act.');
    const group = findGroup(groupId);
    if (!group) return;

    const tabs = tabsForGroup(group.id);
    if (!tabs.length) return toast('This group has no tabs.');

    if (state.currentTabId && tabs.some(tab => tab.id === state.currentTabId)) {
      showBanner('This group contains the dashboard tab. Move the dashboard out of the group before closing it.');
      return;
    }

    state.pendingClose = { group, tabs };
    el.closeTitle.textContent = `Close “${group.title || 'Untitled group'}”?`;
    el.closeBody.textContent = `${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'} will close. Bookmarks and saved-for-later items stay.`;
    el.closeTabList.innerHTML = tabs.slice(0, 8).map(tab => `
      <div class="modal-tab-row">
        <span>${escapeHtml(cleanTitle(tab.title))}</span>
        <span class="host">${escapeHtml(hostOf(tab.url))}</span>
      </div>
    `).join('') + (tabs.length > 8 ? `<div class="modal-more">+${tabs.length - 8} more tabs</div>` : '');
    el.confirmClose.textContent = `Close ${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}`;
    el.modal.classList.add('visible');
  }

  async function confirmClose() {
    if (!state.pendingClose) return;
    const { group, tabs } = state.pendingClose;

    el.confirmClose.disabled = true;
    el.confirmClose.textContent = 'Closing…';

    try {
      await chrome.tabs.remove(tabs.map(tab => tab.id));
      const card = document.getElementById(`group-${group.id}`);
      if (card) card.classList.add('is-closing');

      hideCloseModal();
      toast(`Closed “${group.title || 'Untitled group'}” · ${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}`);
      await loadData();
    } catch (error) {
      el.confirmClose.disabled = false;
      el.confirmClose.textContent = `Close ${tabs.length} ${tabs.length === 1 ? 'tab' : 'tabs'}`;
      hideCloseModal();
      toast(`Could not close group: ${error.message}`);
    }
  }

  function hideCloseModal() {
    state.pendingClose = null;
    el.modal.classList.remove('visible');
    el.confirmClose.disabled = false;
    el.confirmClose.textContent = 'Close group';
  }

  // ── UI helpers ─────────────────────────────────────────────────────────────
  function showBanner(html) {
    el.banner.innerHTML = html;
    el.banner.classList.add('visible');
  }

  function toast(message) {
    el.toastText.textContent = message;
    el.toast.classList.add('visible');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.toast.classList.remove('visible'), 2600);
  }

  function scheduleReload() {
    clearTimeout(state.reloadTimer);
    state.reloadTimer = setTimeout(() => loadData(), 800);
  }

  // ── Events ─────────────────────────────────────────────────────────────────
  function bindEvents() {
    el.refresh.addEventListener('click', async () => {
      await loadData();
      toast('Groups refreshed');
    });

    el.search.addEventListener('input', () => {
      state.query = el.search.value;
      renderGroups();
    });

    document.querySelectorAll('.filter-pill').forEach(button => {
      button.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach(item => item.classList.remove('is-active'));
        button.classList.add('is-active');
        state.filter = button.dataset.filter || 'all';
        renderGroups();
      });
    });

    el.grid.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button) return;

      const action = button.dataset.action;
      const groupId = button.dataset.groupId;
      const tabId = button.dataset.tabId;

      if (action === 'focus-group') focusGroup(groupId);
      if (action === 'focus-tab') focusTab(tabId);
      if (action === 'toggle-collapse') toggleCollapse(groupId);
      if (action === 'close-group') requestClose(groupId);
      if (action === 'toggle-expand') {
        const id = Number(groupId);
        if (state.expanded.has(id)) state.expanded.delete(id);
        else state.expanded.add(id);
        renderGroups();
      }
    });

    el.confirmClose.addEventListener('click', confirmClose);
    el.cancelClose.addEventListener('click', hideCloseModal);
    el.modal.addEventListener('click', event => {
      if (event.target === el.modal) hideCloseModal();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && state.pendingClose) hideCloseModal();
    });

    // Direct navigation to an extension page is blocked by Chrome when it
    // originates outside the extension. chrome.tabs.create keeps it internal.
    document.addEventListener('click', event => {
      const link = event.target.closest('[data-action="open-tabs"]');
      if (!link) return;
      event.preventDefault();
      if (state.demo) {
        window.open('index.html', '_blank', 'noopener');
        return;
      }
      chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
    });

    bindChromeEvents();
  }

  function bindChromeEvents() {
    if (!globalThis.chrome || !chrome.tabs) return;

    const tabEvents = ['onCreated', 'onRemoved', 'onMoved', 'onAttached', 'onDetached'];
    tabEvents.forEach(name => {
      if (chrome.tabs[name]) chrome.tabs[name].addListener(scheduleReload);
    });

    if (chrome.tabGroups) {
      ['onCreated', 'onUpdated', 'onRemoved'].forEach(name => {
        if (chrome.tabGroups[name]) chrome.tabGroups[name].addListener(scheduleReload);
      });
    }

    if (chrome.windows) {
      ['onCreated', 'onRemoved'].forEach(name => {
        if (chrome.windows[name]) chrome.windows[name].addListener(scheduleReload);
      });
    }
  }

  // ── Init ───────────────────────────────────────────────────────────────────
  async function init() {
    cacheDom();
    bindEvents();

    const params = new URLSearchParams(location.search);
    if (params.get('demo') === '1') enterPreviewMode();
    else await loadData();

    await runMaintenanceMode(params);
  }

  /**
   * Maintenance hooks. They exist so an agent can inspect or clean groups
   * without fighting Chrome's native UI. They are opt-in URL parameters:
   *   ?inspect=1        → title becomes ALGROUPS:<compact JSON>
   *   ?detail=<id>      → title becomes ALDETAIL:<compact JSON for that group>
   *   ?close=<id,id>    → closes those groups only, title becomes ALCLEAN:<result>
   *
   * No group is ever closed unless its numeric id is passed explicitly.
   */
  async function runMaintenanceMode(params) {
    if (state.demo) return;

    const inspect = params.get('inspect');
    const detail = params.get('detail');
    const close = params.get('close');
    const open = params.get('open');
    const includeTabs = params.get('tabs') === '1';

    if (params.get('cleanup') === '1') {
      const baseUrl = chrome.runtime.getURL('groups.html');
      const allTabs = await chrome.tabs.query({});
      const temporaryTabs = allTabs.filter(tab =>
        tab.url && tab.url.startsWith(baseUrl) && tab.url.includes('?')
      );
      const ids = temporaryTabs.map(tab => tab.id);
      document.title = `ALCLEANUP:${JSON.stringify({ found: ids.length, ids })}`;
      await chrome.tabs.remove(ids);
      return;
    }

    if (open === '1' || open === 'tabs') {
      const targetPage = open === 'tabs' ? 'index.html' : 'groups.html';
      const tab = await chrome.tabs.create({
        url: chrome.runtime.getURL(targetPage),
        active: true
      });
      document.title = `ALOPENED:${tab.id}`;
      return;
    }

    if (inspect === '1') {
      const summary = state.groups
        .map(group => ({
          i: group.id,
          t: group.title || 'Untitled group',
          c: group.color,
          w: group.windowId,
          n: tabsForGroup(group.id).length,
          x: group.collapsed ? 1 : 0,
          a: isAgentLike(group.title) ? 1 : 0,
          b: includeTabs
            ? tabsForGroup(group.id).map(tab => cleanTitle(tab.title)).slice(0, 30)
            : undefined
        }))
        .sort((a, b) => b.n - a.n);
      document.title = `ALGROUPS:${JSON.stringify(summary)}`;
      return;
    }

    if (detail) {
      const id = Number(detail);
      const group = findGroup(id);
      if (!group) {
        document.title = `ALDETAIL:{"error":"group not found"}`;
        return;
      }
      const tabs = tabsForGroup(id);
      document.title = `ALDETAIL:${JSON.stringify({
        i: group.id,
        t: group.title || 'Untitled group',
        w: group.windowId,
        tabs: tabs.map(tab => ({ i: tab.id, t: cleanTitle(tab.title), h: hostOf(tab.url), p: tab.pinned ? 1 : 0 }))
      })}`;
      return;
    }

    if (!close) return;

    const ids = close.split(',')
      .map(value => Number(value.trim()))
      .filter(value => Number.isInteger(value) && value >= 0);
    const targets = state.groups.filter(group => ids.includes(group.id));
    const tabIds = targets.flatMap(group => tabsForGroup(group.id).map(tab => tab.id));
    const currentId = state.currentTabId;
    const safeTabIds = tabIds.filter(id => id !== currentId);

    if (!safeTabIds.length) {
      document.title = 'ALCLEAN:{"closed":0,"reason":"no safe tabs"}';
      return;
    }

    try {
      await chrome.tabs.remove(safeTabIds);
      document.title = `ALCLEAN:${JSON.stringify({
        closed: safeTabIds.length,
        groups: targets.map(group => group.id),
        skipped: currentId && tabIds.includes(currentId) ? 1 : 0
      })}`;
    } catch (error) {
      document.title = `ALCLEAN:${JSON.stringify({ error: String(error.message || error) })}`;
    }
  }

  init().catch(error => {
    document.title = `ALINITERR:${String(error && error.message ? error.message : error).slice(0, 220)}`;
  });

})();
