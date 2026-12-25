import { state, hooks, loadAll, listenForChanges, saveSearch, saveSetting, undoLastPages } from './context.js';
import { renderGrid, bindGrid, goToPage, turnPage, openEditor, closeFolder, openFolder } from './grid.js';
import { closeIconEditor } from './icon-editor.js';
import { bindDrawerShell, closeDrawer, isDrawerOpen, refreshWallpaperCard, refreshThemesCard } from './drawer.js';
import { $, esc, html, hasChromeSearch, toast } from '../../shared/util.js';
import { allEngines, findEngine, availableTypes, engineTemplate, buildSearchUrl, SEARCH_TYPE_LABELS, DEFAULT_ENGINE_UUID, resolveBang, rememberSearch, normalizeBangs } from '../../shared/search.js';
import { displayLayout } from '../../shared/settings.js';
import { allSites } from '../../shared/sites.js';
import { openTarget } from './launcher.js';
import { initWallpaper, renderWallpaper, autoSwitchIfDue } from './wallpaper.js';
import { getActiveTheme, isDarkTheme } from '../../shared/themes.js';
import { bindPaletteStudio } from './palette-studio.js';
import { initLivingWallpaper, syncLivingWallpaper } from './living.js';
import { bindWorkspaces, renderWorkspaces } from './workspaces-ui.js';
import { bindLaterShelf, renderLaterShelf } from './later-ui.js';
import { bindCommandPalette } from './command.js';
import { bindInsights, renderInsights } from './insights-ui.js';
import { showReleaseNotes } from './release-notes.js';
import { bindSessions, renderSessions } from './sessions-ui.js';
import { bindQuickAdd } from './quick-add.js';
import { bindDiscovery } from './discovery.js';

const DRAFT_KEY = 'search-input-draft';
let searchType = 'html';

function paintTheme(theme, preview = false) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.colors)) root.style.setProperty(`--theme-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`, value);
  root.style.colorScheme = isDarkTheme(theme) ? 'dark' : 'light';
  root.dataset.theme = theme.id;
  document.body.classList.toggle('light-theme', !isDarkTheme(theme));
  root.style.setProperty('--font-head', `'${theme.font || 'Outfit'}', system-ui, sans-serif`);
  root.style.setProperty('--font-body', theme.font === 'Georgia' ? 'Georgia, serif' : theme.font === 'monospace' ? 'monospace' : `'${theme.font || 'Inter'}', system-ui, sans-serif`);
  let customStyle = $('#custom-theme-style');
  if (!customStyle) { customStyle = document.createElement('style'); customStyle.id = 'custom-theme-style'; document.head.append(customStyle); }
  customStyle.textContent = theme.customCss || '';
  if (preview) {
    root.style.setProperty('--font-color', theme.colors.text);
    if (state.wallpaper?.mode === 'color') $('#wallpaper').style.backgroundColor = theme.colors.canvas;
  }
}

function renderStyle() {
  paintTheme(getActiveTheme(state.theme));
  const s = state.setting;
  const layout = displayLayout(s, window.innerWidth);
  const root = document.documentElement;
  const searchScale = Number(s.search.scale) || 1;
  const fontSize = Number(s.font.size) || 13;
  const vars = {
    '--icon-col': layout.col,
    '--icon-row': layout.row,
    '--col-gap': layout.colGap,
    '--row-gap': layout.rowGap,
    '--bg-scale': s.icon.bgScale,
    '--icon-scale': s.icon.scale,
    '--icon-opacity': s.icon.opacity,
    '--icon-radius': s.icon.radius,
    '--search-scale': layout.compact ? Math.max(0.85, Math.min(1.2, searchScale)) : s.search.scale,
    '--search-opacity': s.search.opacity,
    '--search-radius': s.search.radius,
    '--scale-main': layout.compact ? 1 : s.view.scaleMain,
    '--font-size': layout.compact ? Math.max(11, Math.min(13, fontSize)) : s.font.size,
    '--font-color': s.font.color,
    '--font-shadow': s.font.shadow ? '0 1px 2px rgba(0, 0, 0, 0.5)' : 'none',
    '--mask': s.wallpaper.mask,
    '--wp-blur': `${s.wallpaper.blur}px`,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  document.body.classList.toggle('show-pager', !!s.view.pagin);
  document.body.classList.toggle('hide-names', !!s.icon.isHideIconName);
  document.body.classList.toggle('hide-icons', !!s.icon.miniMode);
  document.body.classList.toggle('icon-shadow', !!s.icon.shadow);
  document.body.dataset.easing = s.layout.easing || 'linear';
  document.body.classList.toggle('low-power', !!s.motion.lowPower);
  document.body.classList.toggle('compact-grid', !!layout.compact);
  document.dispatchEvent(new CustomEvent('newgrid-video-playback'));
}

function renderSearch() {
  const s = state.setting.search;
  const wrap = $('.search-wrap');
  const form = $('#search-form');
  wrap.classList.toggle('hide', !!s.hide);
  form.classList.toggle('shadow', !!s.shadow);
  form.classList.toggle('hide-button', !!s.hideButton);
  wrap.classList.toggle('hide-category', !!s.hideCategory);
  // The label always shows the selected engine; on Chromium Enter goes through
  // chrome.search only while that engine is the built-in default (see submit below).
  const engine = findEngine(state.search, state.search.searchEngine.current);
  $('#engine-btn').textContent = `${engine.name} ▾`;
  const types = availableTypes(engine);
  if (!types.includes(searchType)) searchType = 'html';
  $('#type-tabs').replaceChildren(html(types
    .map((t) => `<button type="button" data-type="${t}" class="${t === searchType ? 'active' : ''}">${SEARCH_TYPE_LABELS[t]}</button>`)
    .join('')));
  alignTabs();
  const input = $('#search-input');
  if (s.keepSearchInput && document.activeElement !== input) input.value = localStorage.getItem(DRAFT_KEY) || '';
}

// Lines the category tabs up with the text in the search input (just after the engine button).
function alignTabs() {
  const engine = document.querySelector('.search-engine');
  const input = $('#search-input');
  const tabs = $('#type-tabs');
  if (!engine || !input) return;
  const inputPad = parseFloat(getComputedStyle(input).paddingLeft) || 0;
  tabs.style.paddingLeft = `${engine.offsetWidth + inputPad}px`;
}

function renderEngineMenu() {
  const current = state.search.searchEngine.current;
  $('#engine-menu').replaceChildren(html(allEngines(state.search)
    .map((e) => `<button type="button" data-engine="${esc(e.uuid)}" class="${e.uuid === current ? 'active' : ''}">${esc(e.name)}</button>`)
    .join('')));
}

function renderAll() {
  renderStyle();
  renderWallpaper();
  renderSearch();
  renderGrid();
  goToPage(state.currentPage);
}

function hideSearchSuggestions() {
  $('#search-suggestions').classList.add('hide');
}

function renderSearchSuggestions() {
  const input = $('#search-input');
  const panel = $('#search-suggestions');
  const query = input.value.trim();
  const lower = query.toLowerCase();
  const rows = [];
  if (!query) {
    for (const recent of (state.search.recent || []).slice(0, 5)) rows.push({ kind: 'recent', title: recent, subtitle: 'Recent search · stored locally', query: recent });
  } else {
    const bang = resolveBang(state.search, query);
    if (bang) rows.push({ kind: 'search', title: `!${bang.trigger} ${bang.query}`.trim(), subtitle: 'Custom bang · press Enter to search', query });
    for (const item of normalizeBangs(state.search.bangs)) {
      if (`!${item.trigger}`.startsWith(lower) && !bang) rows.push({ kind: 'search', title: `!${item.trigger} search`, subtitle: new URL(item.template.replace(/%s/g, 'x')).hostname, query: `!${item.trigger} ` });
    }
    const seen = new Set();
    for (const item of allSites(state.pages)) {
      if (seen.has(item.id) || !(item.name.toLowerCase().includes(lower) || item.target.toLowerCase().includes(lower))) continue;
      seen.add(item.id);
      rows.push({ kind: item.children ? 'folder' : 'shortcut', id: item.id, title: item.name, subtitle: item.children ? `${item.children.length} shortcuts · Folder` : item.target.replace(/^https?:\/\//, ''), glyph: item.children ? '▦' : item.name.charAt(0).toUpperCase() });
      if (rows.length >= 8) break;
    }
    for (const recent of (state.search.recent || []).filter((item) => item.toLowerCase().includes(lower) && item !== query)) rows.push({ kind: 'recent', title: recent, subtitle: 'Recent search', query: recent });
  }
  panel.replaceChildren(html(rows.length ? rows.slice(0, 8).map((row, index) => `<button type="button" role="option" class="search-suggestion" data-suggestion-index="${index}" data-kind="${row.kind}" ${row.id ? `data-id="${esc(row.id)}"` : ''} ${row.query !== undefined ? `data-query="${esc(row.query)}"` : ''}><span class="suggestion-glyph">${esc(row.glyph || (row.kind === 'recent' ? '↺' : '⌕'))}</span><span><strong>${esc(row.title)}</strong><small>${esc(row.subtitle)}</small></span><em>${row.kind === 'shortcut' ? 'Open' : row.kind === 'folder' ? 'Folder' : 'Search'}</em></button>`).join('') : ''));
  panel._rows = rows.slice(0, 8);
  panel.classList.toggle('hide', !rows.length || document.activeElement !== input);
}

async function submitSearch() {
  const q = $('#search-input').value.trim();
  if (!q) return;
  hideSearchSuggestions();
  await saveSearch(rememberSearch(state.search, q));
  const bang = resolveBang(state.search, q);
  const engine = findEngine(state.search, state.search.searchEngine.current);
  const url = bang?.url || buildSearchUrl(engineTemplate(engine, searchType), q);
  if (!bang && hasChromeSearch() && searchType === 'html' && engine.uuid === DEFAULT_ENGINE_UUID) {
    chrome.search.query({ text: q, disposition: state.setting.link.search ? 'NEW_TAB' : 'CURRENT_TAB' });
    return;
  }
  if (state.setting.link.search) chrome.tabs.create({ url });
  else window.location.href = url;
}

function bindSearch() {
  $('#search-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await submitSearch();
  });

  $('#engine-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    renderEngineMenu();
    $('#engine-menu').classList.toggle('hide');
  });
  $('#engine-menu').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-engine]');
    if (!btn) return;
    const search = structuredClone(state.search);
    search.searchEngine.current = btn.dataset.engine;
    $('#engine-menu').classList.add('hide');
    searchType = 'html';
    await saveSearch(search);
  });
  $('#type-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-type]');
    if (!btn) return;
    searchType = btn.dataset.type;
    renderSearch();
  });
  document.addEventListener('click', (event) => {
    $('#engine-menu').classList.add('hide');
    if (!event.target.closest('.search-wrap')) hideSearchSuggestions();
  });
  $('#search-input').addEventListener('focus', renderSearchSuggestions);
  $('#search-input').addEventListener('input', (e) => {
    if (state.setting.search.keepSearchInput) localStorage.setItem(DRAFT_KEY, e.target.value);
    renderSearchSuggestions();
  });
  $('#search-input').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && !$('#search-suggestions').classList.contains('hide')) {
      event.preventDefault();
      $('#search-suggestions button')?.focus();
    } else if (event.key === 'Escape') hideSearchSuggestions();
  });
  $('#search-suggestions').addEventListener('mousedown', (event) => event.preventDefault());
  $('#search-suggestions').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-suggestion-index]');
    if (!button) return;
    const row = $('#search-suggestions')._rows?.[Number(button.dataset.suggestionIndex)];
    if (!row) return;
    if (row.kind === 'folder') { hideSearchSuggestions(); openFolder(row.id); return; }
    if (row.kind === 'shortcut') {
      hideSearchSuggestions();
      const item = allSites(state.pages).find((entry) => entry.id === row.id);
      if (item) openTarget(item, event);
      return;
    }
    $('#search-input').value = row.query;
    $('#search-input').focus();
    if (row.kind === 'recent' || resolveBang(state.search, row.query)) await submitSearch();
    else renderSearchSuggestions();
  });
  new ResizeObserver(() => alignTabs()).observe($('.search-card'));
}

function bindChrome() {
  $('#btn-add').addEventListener('click', () => openEditor(null));
  $('#undo-button').addEventListener('click', () => undoLastPages());
  document.addEventListener('newgrid-undo-change', (event) => $('#undo-button').classList.toggle('hide', !event.detail.available));
  $('#prev').addEventListener('click', () => turnPage(-1));
  $('#next').addEventListener('click', () => turnPage(1));

  let resizeFrame = 0;
  let previousWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === previousWidth) return;
    previousWidth = window.innerWidth;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      renderStyle();
      renderGrid();
      goToPage(state.currentPage);
      alignTabs();
    });
  });

  let last = 0;
  $('#main').addEventListener('wheel', (e) => {
    if (document.querySelector('.overlay:not(.hide)') || isDrawerOpen()) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 20) return;
    const now = Date.now();
    if (now - last < 450) return;
    last = now;
    turnPage(delta > 0 ? 1 : -1);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches('input, textarea, [contenteditable="true"]') && !document.querySelector('.overlay:not(.hide)')) {
      e.preventDefault();
      undoLastPages().then((done) => { if (!done) toast('Nothing to undo'); });
      return;
    }
    if (e.key === 'Escape') {
      if (!$('#overlay-editor').classList.contains('hide')) return closeIconEditor();
      if (!$('#overlay-folder').classList.contains('hide')) return closeFolder();
      if (isDrawerOpen()) return closeDrawer();
    }
    if (e.target.matches('input, textarea, select') || document.querySelector('.overlay:not(.hide)')) return;
    if (e.key === 'ArrowRight') turnPage(1);
    if (e.key === 'ArrowLeft') turnPage(-1);
  });

  document.querySelectorAll('.overlay').forEach((ov) => ov.addEventListener('click', (e) => {
    if (e.target !== ov) return;
    if (ov.id === 'overlay-folder') closeFolder();
  }));
  document.addEventListener('newgrid-theme-preview', (event) => {
    if (event.detail) paintTheme(event.detail, true);
    else {
      renderStyle();
      renderWallpaper();
    }
  });
}

function startAnimation() {
  if (!state.setting.icon.startAnimation) return;
  const box = $('#site-box');
  const items = $('#site-items');
  box.classList.add('start-animate');
  // Icons cascade in with a small stagger on top of the box zoom.
  items.classList.add('icon-stagger');
  items.querySelectorAll('.icon').forEach((el, i) => el.style.setProperty('--stagger', Math.min(i, 40)));
  box.addEventListener('animationend', () => box.classList.remove('start-animate'), { once: true });
  setTimeout(() => items.classList.remove('icon-stagger'), 1400);
}

async function boot() {
  await loadAll();

  hooks.renderAll = renderAll;
  hooks.renderGrid = renderGrid;
  hooks.renderBadges = () => {};
  hooks.renderWallpaper = () => {
    renderWallpaper();
    refreshWallpaperCard();
  };
  hooks.renderSearch = renderSearch;
  hooks.refreshThemes = refreshThemesCard;
  hooks.renderLiving = syncLivingWallpaper;
  hooks.renderWorkspaces = renderWorkspaces;
  hooks.renderLater = renderLaterShelf;
  hooks.renderBadges = renderLaterShelf;
  hooks.renderInsights = renderInsights;
  hooks.renderSessions = renderSessions;

  initWallpaper();
  initLivingWallpaper();
  bindPaletteStudio();
  bindWorkspaces();
  bindLaterShelf();
  bindCommandPalette();
  bindInsights();
  bindSessions();
  bindDiscovery();
  bindQuickAdd();
  bindGrid();
  bindDrawerShell();
  bindSearch();
  bindChrome();
  listenForChanges();
  renderAll();
  startAnimation();
  autoSwitchIfDue();
  showReleaseNotes().catch((error) => console.error('Could not show release highlights', error));
}

boot().catch((err) => {
  console.error(err);
  document.body.append(html(`<p style="position:fixed;bottom:8px;left:8px">Failed to load: ${esc(err.message)}</p>`));
});
