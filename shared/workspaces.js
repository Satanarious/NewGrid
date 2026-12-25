import { DEFAULT_SEARCH } from './defaults.js';
import { mergeSetting } from './settings.js';
import { DEFAULT_THEME_STATE, normalizeThemeState } from './themes.js';
import { DEFAULT_WALLPAPER, normalizeWallpaper } from './wallpaper.js';
import { normalizeBangs } from './search.js';

export const WORKSPACE_VERSION = 1;
export const WORKSPACE_COLORS = ['#93baff', '#7dd3c0', '#f7b87c', '#e7a6d7', '#b7a3f7', '#a8c686'];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/i;
const HEX = /^#[0-9a-f]{6}$/i;

function rawSite(value, fallbackPages) {
  if (value && Array.isArray(value.sites)) return structuredClone(value);
  return { sites: structuredClone(fallbackPages), redirectVersion: '', updatedIconVersion: '11.0.41' };
}

function rawSetting(value) {
  const setting = mergeSetting(value?.setting || {});
  return { ...(value && typeof value === 'object' ? structuredClone(value) : {}), setting };
}

function rawSearch(value) {
  const input = value && typeof value === 'object' ? structuredClone(value) : {};
  return {
    ...structuredClone(DEFAULT_SEARCH),
    ...input,
    recent: Array.isArray(input.recent) ? input.recent.map((query) => String(query).trim().slice(0, 200)).filter(Boolean).slice(0, 10) : [],
    bangs: normalizeBangs(input.bangs === undefined ? DEFAULT_SEARCH.bangs : input.bangs),
    searchEngine: { ...structuredClone(DEFAULT_SEARCH.searchEngine), ...(input.searchEngine || {}) },
  };
}

export function snapshotFromStores(stores = {}, fallbackPages = [[]]) {
  return {
    site: rawSite(stores.site, fallbackPages),
    setting: rawSetting(stores.setting),
    search: rawSearch(stores.search),
    wallpaper: normalizeWallpaper(stores.wallpaper || DEFAULT_WALLPAPER),
    theme: normalizeThemeState(stores.theme || DEFAULT_THEME_STATE),
  };
}

export function newWorkspaceId() {
  return `ws-${crypto.randomUUID()}`;
}

export function normalizeWorkspace(value) {
  if (!value || typeof value !== 'object' || !ID.test(value.id || '') || !value.snapshot) return null;
  const name = String(value.name || '').trim().slice(0, 40);
  if (!name) return null;
  const now = Date.now();
  return {
    id: value.id,
    name,
    color: HEX.test(value.color) ? value.color : WORKSPACE_COLORS[0],
    createdAt: Number.isFinite(value.createdAt) ? value.createdAt : now,
    updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : now,
    snapshot: snapshotFromStores({
      site: value.snapshot.site,
      setting: value.snapshot.setting,
      search: value.snapshot.search,
      wallpaper: value.snapshot.wallpaper,
      theme: value.snapshot.theme,
    }),
  };
}

export function normalizeWorkspaceStore(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.workspaces) || !value.workspaces.length) return null;
  const seen = new Set();
  const workspaces = value.workspaces.map(normalizeWorkspace).filter((workspace) => {
    if (!workspace || seen.has(workspace.id)) return false;
    seen.add(workspace.id);
    return true;
  }).slice(0, 50);
  if (!workspaces.length) return null;
  const activeId = workspaces.some((workspace) => workspace.id === value.activeId) ? value.activeId : workspaces[0].id;
  return { version: WORKSPACE_VERSION, activeId, workspaces };
}

export function migrateWorkspaceStore(existing, legacyStores, fallbackPages = [[]]) {
  const normalized = normalizeWorkspaceStore(existing);
  if (normalized) return { store: normalized, migrated: false };
  const now = Date.now();
  const main = {
    id: 'main', name: 'Main', color: WORKSPACE_COLORS[0], createdAt: now, updatedAt: now,
    snapshot: snapshotFromStores(legacyStores, fallbackPages),
  };
  return { store: { version: WORKSPACE_VERSION, activeId: 'main', workspaces: [main] }, migrated: true };
}

export function activeWorkspace(store) {
  return store.workspaces.find((workspace) => workspace.id === store.activeId) || store.workspaces[0];
}

export function workspaceById(store, id) {
  return store.workspaces.find((workspace) => workspace.id === id) || null;
}

export function replaceWorkspaceSnapshot(store, id, snapshot, now = Date.now()) {
  return {
    ...store,
    workspaces: store.workspaces.map((workspace) => workspace.id === id
      ? { ...workspace, snapshot: structuredClone(snapshot), updatedAt: now }
      : workspace),
  };
}

export function mergeWorkspaceStores(currentValue, incomingValue) {
  const current = normalizeWorkspaceStore(currentValue);
  const incoming = normalizeWorkspaceStore(incomingValue);
  if (!current) return incoming;
  if (!incoming) return current;
  const ids = new Set(current.workspaces.map((workspace) => workspace.id));
  const names = new Set(current.workspaces.map((workspace) => workspace.name.toLowerCase()));
  const additions = incoming.workspaces.map((workspace) => {
    const copy = structuredClone(workspace);
    if (ids.has(copy.id)) copy.id = newWorkspaceId();
    ids.add(copy.id);
    const base = copy.name;
    let suffix = 2;
    while (names.has(copy.name.toLowerCase())) copy.name = `${base} ${suffix++}`.slice(0, 40);
    names.add(copy.name.toLowerCase());
    return copy;
  });
  return { ...current, workspaces: [...current.workspaces, ...additions].slice(0, 50) };
}
