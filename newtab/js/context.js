import { STORE_KEYS, LOCAL_PAGES } from '../../shared/defaults.js';
import { read, write, onKeyChange } from '../../shared/storage.js';
import { mergeSetting, effectiveLayout } from '../../shared/settings.js';
import { normalize, defaultSite, normalizePageMeta } from '../../shared/sites.js';
import { isNewGridTarget } from '../../shared/util.js';
import { DEFAULT_THEME_STATE, normalizeThemeState } from '../../shared/themes.js';
import { normalizeWallpaper } from '../../shared/wallpaper.js';
import {
  activeWorkspace, migrateWorkspaceStore, newWorkspaceId, replaceWorkspaceSnapshot,
  snapshotFromStores, workspaceById, normalizeWorkspaceStore,
} from '../../shared/workspaces.js';
import { DEFAULT_LATER_STATE, normalizeLaterState } from '../../shared/later.js';
import { DEFAULT_INSIGHTS_STATE, normalizeInsights } from '../../shared/insights.js';
import { DEFAULT_SESSIONS_STATE, normalizeSessions } from '../../shared/sessions.js';

export const state = {
  pages: [[]],
  setting: null,
  search: null,
  wallpaper: null,
  theme: structuredClone(DEFAULT_THEME_STATE),
  siteStore: { sites: [[]] },
  settingStore: { setting: {} },
  workspaceStore: null,
  later: structuredClone(DEFAULT_LATER_STATE),
  insights: structuredClone(DEFAULT_INSIGHTS_STATE),
  sessions: structuredClone(DEFAULT_SESSIONS_STATE),
  currentPage: 0,
  perms: { favicon: false },
};

export const hooks = {
  renderAll: () => {},
  renderGrid: () => {},
  renderBadges: () => {},
  renderWallpaper: () => {},
  renderSearch: () => {},
  refreshThemes: () => {},
  renderWorkspaces: () => {},
  renderLater: () => {},
  renderInsights: () => {},
  renderSessions: () => {},
  renderLiving: () => {},
};

export function defaultPages() {
  const items = LOCAL_PAGES.map((p) =>
    defaultSite({
      name: p.name,
      target: p.target,
      type: isNewGridTarget(p.target) ? 'app' : 'web',
      bgType: 'color',
      bgColor: p.bgColor,
      bgText: p.bgText,
    }),
  );
  return normalize([items], items.length);
}

function applySnapshot(snapshot) {
  state.siteStore = structuredClone(snapshot.site);
  state.settingStore = structuredClone(snapshot.setting);
  state.pages = normalize(structuredClone(snapshot.site.sites), effectiveLayout(mergeSetting(snapshot.setting.setting)).capacity);
  state.setting = mergeSetting(snapshot.setting.setting);
  state.search = structuredClone(snapshot.search);
  state.wallpaper = normalizeWallpaper(snapshot.wallpaper);
  state.theme = normalizeThemeState(snapshot.theme);
  state.currentPage = Math.min(state.currentPage, state.pages.length - 1);
}

function currentSnapshot() {
  return {
    site: { ...structuredClone(state.siteStore), sites: structuredClone(state.pages) },
    setting: { ...structuredClone(state.settingStore), setting: structuredClone(state.setting), updatetime: state.setting.updatetime },
    search: structuredClone(state.search),
    wallpaper: normalizeWallpaper(state.wallpaper),
    theme: normalizeThemeState(state.theme),
  };
}

function storesForSnapshot(snapshot) {
  return {
    [STORE_KEYS.site]: snapshot.site,
    [STORE_KEYS.setting]: snapshot.setting,
    [STORE_KEYS.search]: snapshot.search,
    [STORE_KEYS.wallpaper]: snapshot.wallpaper,
    [STORE_KEYS.theme]: snapshot.theme,
  };
}

const expectedWrites = new Map();
let switching = false;
let externalQueue = Promise.resolve();

function expectWrite(key, value) {
  const values = expectedWrites.get(key) || [];
  values.push(JSON.stringify(value));
  expectedWrites.set(key, values.slice(-12));
}

function consumeExpected(key, value) {
  const values = expectedWrites.get(key) || [];
  const index = values.indexOf(JSON.stringify(value));
  if (index < 0) return false;
  values.splice(index, 1);
  return true;
}

async function persistActiveWorkspace(activeKeys = []) {
  if (!state.workspaceStore) return;
  const latest = normalizeWorkspaceStore(await read(STORE_KEYS.workspaces, state.workspaceStore));
  if (latest && workspaceById(latest, state.workspaceStore.activeId)) state.workspaceStore = { ...latest, activeId: state.workspaceStore.activeId };
  const snapshot = currentSnapshot();
  state.workspaceStore = replaceWorkspaceSnapshot(state.workspaceStore, state.workspaceStore.activeId, snapshot);
  const rawStores = storesForSnapshot(snapshot);
  const payload = { [STORE_KEYS.workspaces]: state.workspaceStore };
  for (const key of activeKeys) {
    payload[key] = rawStores[key];
    expectWrite(key, rawStores[key]);
  }
  await chrome.storage.local.set(payload);
}

function queueExternalSnapshot() {
  externalQueue = externalQueue.then(() => persistActiveWorkspace()).catch((error) => console.error('Could not snapshot workspace', error));
  return externalQueue;
}

export async function loadAll() {
  const stored = await chrome.storage.local.get(Object.values(STORE_KEYS));
  const legacy = {
    site: stored[STORE_KEYS.site], setting: stored[STORE_KEYS.setting], search: stored[STORE_KEYS.search],
    wallpaper: stored[STORE_KEYS.wallpaper], theme: stored[STORE_KEYS.theme],
  };
  const migration = migrateWorkspaceStore(stored[STORE_KEYS.workspaces], legacy, defaultPages());
  state.workspaceStore = migration.store;
  applySnapshot(activeWorkspace(state.workspaceStore).snapshot);
  state.later = normalizeLaterState(stored[STORE_KEYS.later] || DEFAULT_LATER_STATE);
  state.insights = normalizeInsights(stored[STORE_KEYS.insights] || DEFAULT_INSIGHTS_STATE);
  state.sessions = normalizeSessions(stored[STORE_KEYS.sessions] || DEFAULT_SESSIONS_STATE);
  state.currentPage = 0;
  // Materialize the active workspace in the legacy keys. This keeps the extension popup
  // and older versions compatible without moving or deleting the user's original shortcuts.
  await chrome.storage.local.set({
    ...storesForSnapshot(activeWorkspace(state.workspaceStore).snapshot),
    [STORE_KEYS.workspaces]: state.workspaceStore,
    [STORE_KEYS.later]: state.later,
    [STORE_KEYS.insights]: state.insights,
    [STORE_KEYS.sessions]: state.sessions,
  });
}

export function listenForChanges() {
  onKeyChange(STORE_KEYS.site, (v) => {
    if (!v?.sites || switching || consumeExpected(STORE_KEYS.site, v)) return;
    state.siteStore = structuredClone(v);
    state.pages = normalize(structuredClone(v.sites), effectiveLayout(state.setting).capacity);
    hooks.renderGrid();
    queueExternalSnapshot();
  });
  onKeyChange(STORE_KEYS.setting, (v) => {
    if (!v || switching || consumeExpected(STORE_KEYS.setting, v)) return;
    state.settingStore = structuredClone(v);
    state.setting = mergeSetting(v.setting);
    hooks.renderAll();
    queueExternalSnapshot();
  });
  onKeyChange(STORE_KEYS.search, (v) => {
    if (!v || switching || consumeExpected(STORE_KEYS.search, v)) return;
    state.search = snapshotFromStores({ search: v }).search;
    hooks.renderSearch();
    queueExternalSnapshot();
  });
  onKeyChange(STORE_KEYS.wallpaper, (v) => {
    if (!v || switching || consumeExpected(STORE_KEYS.wallpaper, v)) return;
    state.wallpaper = normalizeWallpaper(v);
    hooks.renderWallpaper();
    hooks.renderLiving();
    queueExternalSnapshot();
  });
  onKeyChange(STORE_KEYS.theme, (v) => {
    if (!v || switching || consumeExpected(STORE_KEYS.theme, v)) return;
    state.theme = normalizeThemeState(v);
    hooks.renderAll();
    hooks.refreshThemes();
    queueExternalSnapshot();
  });
  onKeyChange(STORE_KEYS.workspaces, (v) => {
    if (!v || switching) return;
    const normalized = normalizeWorkspaceStore(v);
    if (!normalized) return;
    state.workspaceStore = normalized;
    hooks.renderWorkspaces();
  });
  onKeyChange(STORE_KEYS.later, (v) => {
    if (!v) return;
    state.later = normalizeLaterState(v);
    hooks.renderLater();
    hooks.renderBadges();
  });
  onKeyChange(STORE_KEYS.insights, (v) => {
    if (!v) return;
    state.insights = normalizeInsights(v);
    hooks.renderInsights();
    if (state.setting?.insightsView?.smartPage) hooks.renderGrid();
  });
  onKeyChange(STORE_KEYS.sessions, (v) => {
    if (!v) return;
    state.sessions = normalizeSessions(v);
    hooks.renderSessions();
  });
}

const pageHistory = [];

function announceUndo() {
  document.dispatchEvent(new CustomEvent('newgrid-undo-change', { detail: { available: pageHistory.length > 0 } }));
}

export async function savePages(mutate) {
  const cap = effectiveLayout(state.setting).capacity;
  const before = structuredClone(state.pages);
  const beforePage = state.currentPage;
  const pages = structuredClone(state.pages);
  const result = await mutate(pages);
  state.pages = normalize(pages, cap);
  if (JSON.stringify(before) !== JSON.stringify(state.pages)) {
    pageHistory.push({ pages: before, currentPage: beforePage });
    if (pageHistory.length > 20) pageHistory.shift();
    announceUndo();
  }
  state.siteStore = { ...state.siteStore, sites: structuredClone(state.pages), pageMeta: normalizePageMeta(state.siteStore.pageMeta, state.pages.length), redirectVersion: state.siteStore.redirectVersion || '', updatedIconVersion: state.siteStore.updatedIconVersion || '11.0.41' };
  state.currentPage = Math.min(state.currentPage, state.pages.length - 1);
  await persistActiveWorkspace([STORE_KEYS.site]);
  hooks.renderGrid();
  return result;
}

export async function undoLastPages() {
  const previous = pageHistory.pop();
  if (!previous) return false;
  state.pages = normalize(structuredClone(previous.pages), effectiveLayout(state.setting).capacity);
  state.currentPage = Math.min(previous.currentPage, state.pages.length - 1);
  state.siteStore = { ...state.siteStore, sites: structuredClone(state.pages), pageMeta: normalizePageMeta(state.siteStore.pageMeta, state.pages.length) };
  await persistActiveWorkspace([STORE_KEYS.site]);
  hooks.renderGrid();
  announceUndo();
  return true;
}

export async function savePageMeta(index, patch) {
  const pageMeta = normalizePageMeta(state.siteStore.pageMeta, state.pages.length);
  pageMeta[index] = { ...pageMeta[index], ...patch };
  state.siteStore = { ...state.siteStore, pageMeta };
  await persistActiveWorkspace([STORE_KEYS.site]);
  hooks.renderGrid();
}

export async function saveSetting(setting) {
  state.setting = mergeSetting(setting);
  state.settingStore = { ...state.settingStore, setting: structuredClone(state.setting), updatetime: state.setting.updatetime };
  hooks.renderAll();
  await persistActiveWorkspace([STORE_KEYS.setting]);
}

export async function saveSearch(search) {
  state.search = snapshotFromStores({ search }).search;
  await persistActiveWorkspace([STORE_KEYS.search]);
  hooks.renderSearch();
}

export async function saveWallpaper(wallpaper) {
  state.wallpaper = normalizeWallpaper(wallpaper);
  await persistActiveWorkspace([STORE_KEYS.wallpaper]);
  hooks.renderWallpaper();
  hooks.renderLiving();
}

export async function saveTheme(theme) {
  state.theme = normalizeThemeState(theme);
  await persistActiveWorkspace([STORE_KEYS.theme]);
  hooks.renderAll();
  hooks.refreshThemes();
}

export async function saveLater(later) {
  state.later = normalizeLaterState(later);
  await write(STORE_KEYS.later, state.later);
  hooks.renderLater();
  hooks.renderBadges();
}

export async function saveInsights(insights) {
  state.insights = normalizeInsights(insights);
  await write(STORE_KEYS.insights, state.insights);
  hooks.renderInsights();
  if (state.setting?.insightsView?.smartPage) hooks.renderGrid();
}

export async function saveSessions(sessions) {
  state.sessions = normalizeSessions(sessions);
  await write(STORE_KEYS.sessions, state.sessions);
  hooks.renderSessions();
}

export function currentWorkspace() {
  return activeWorkspace(state.workspaceStore);
}

export async function switchWorkspace(id) {
  if (switching || id === state.workspaceStore.activeId || !workspaceById(state.workspaceStore, id)) return;
  switching = true;
  try {
    await externalQueue;
    await persistActiveWorkspace();
    const latest = normalizeWorkspaceStore(await read(STORE_KEYS.workspaces, state.workspaceStore)) || state.workspaceStore;
    const target = workspaceById(latest, id);
    if (!target) return;
    state.workspaceStore = { ...latest, activeId: id };
    state.currentPage = 0;
    applySnapshot(target.snapshot);
    const raw = storesForSnapshot(target.snapshot);
    for (const [key, value] of Object.entries(raw)) expectWrite(key, value);
    await chrome.storage.local.set({ ...raw, [STORE_KEYS.workspaces]: state.workspaceStore });
    hooks.renderAll();
    hooks.refreshThemes();
    hooks.renderWorkspaces();
    hooks.renderLiving();
  } finally {
    switching = false;
  }
}

export async function createWorkspace(name, color, copyCurrent = true, activate = true) {
  const cleanName = String(name || '').trim().slice(0, 40);
  if (!cleanName) throw new Error('Enter a workspace name.');
  await externalQueue;
  await persistActiveWorkspace();
  const id = newWorkspaceId();
  const now = Date.now();
  const snapshot = copyCurrent ? currentSnapshot() : snapshotFromStores({}, defaultPages());
  const workspace = { id, name: cleanName, color, createdAt: now, updatedAt: now, snapshot };
  state.workspaceStore = { ...state.workspaceStore, workspaces: [...state.workspaceStore.workspaces, workspace] };
  await write(STORE_KEYS.workspaces, state.workspaceStore);
  if (activate) await switchWorkspace(id);
  hooks.renderWorkspaces();
  return id;
}

export async function duplicateWorkspace(id) {
  if (id === state.workspaceStore.activeId) await persistActiveWorkspace();
  const source = workspaceById(state.workspaceStore, id);
  if (!source) return null;
  const newId = newWorkspaceId();
  const now = Date.now();
  const copy = { ...structuredClone(source), id: newId, name: `${source.name} copy`.slice(0, 40), createdAt: now, updatedAt: now };
  state.workspaceStore = { ...state.workspaceStore, workspaces: [...state.workspaceStore.workspaces, copy] };
  await write(STORE_KEYS.workspaces, state.workspaceStore);
  await switchWorkspace(newId);
  return newId;
}

export async function renameWorkspace(id, name, color) {
  const cleanName = String(name || '').trim().slice(0, 40);
  if (!workspaceById(state.workspaceStore, id) || !cleanName) throw new Error('Enter a workspace name.');
  state.workspaceStore = {
    ...state.workspaceStore,
    workspaces: state.workspaceStore.workspaces.map((workspace) => workspace.id === id ? { ...workspace, name: cleanName, color: color || workspace.color, updatedAt: Date.now() } : workspace),
  };
  await write(STORE_KEYS.workspaces, state.workspaceStore);
  hooks.renderWorkspaces();
}

export async function deleteWorkspace(id) {
  if (state.workspaceStore.workspaces.length <= 1) throw new Error('Keep at least one workspace.');
  if (state.workspaceStore.activeId === id) {
    const next = state.workspaceStore.workspaces.find((workspace) => workspace.id !== id);
    await switchWorkspace(next.id);
  }
  state.workspaceStore = { ...state.workspaceStore, workspaces: state.workspaceStore.workspaces.filter((workspace) => workspace.id !== id) };
  await write(STORE_KEYS.workspaces, state.workspaceStore);
  hooks.renderWorkspaces();
}

export async function saveWorkspaceStore(store) {
  state.workspaceStore = normalizeWorkspaceStore(store) || state.workspaceStore;
  await write(STORE_KEYS.workspaces, state.workspaceStore);
  hooks.renderWorkspaces();
}
