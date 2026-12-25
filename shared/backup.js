import { STORE_KEYS } from './defaults.js';

export const BACKUP_GROUPS = [
  { id: 'workspaces', label: 'Shortcuts, pages and workspaces', keys: [STORE_KEYS.workspaces, STORE_KEYS.site] },
  { id: 'appearance', label: 'Layout, themes and wallpapers', keys: [STORE_KEYS.setting, STORE_KEYS.theme, STORE_KEYS.wallpaper] },
  { id: 'search', label: 'Search engines, bangs and recents', keys: [STORE_KEYS.search] },
  { id: 'later', label: 'Later Shelf', keys: [STORE_KEYS.later] },
  { id: 'insights', label: 'Private launch insights', keys: [STORE_KEYS.insights] },
  { id: 'sessions', label: 'Saved tab sessions', keys: [STORE_KEYS.sessions] },
];

export function summarizeBackup(data = {}) {
  const workspaces = data[STORE_KEYS.workspaces]?.workspaces || [];
  const site = data[STORE_KEYS.site]?.sites || [];
  const shortcuts = site.flat().reduce((count, item) => count + (item.children?.length || 1), 0);
  return {
    workspaces: workspaces.length || (site.length ? 1 : 0),
    shortcuts,
    pages: site.length,
    themes: data[STORE_KEYS.theme]?.custom?.length || 0,
    later: data[STORE_KEYS.later]?.items?.length || 0,
    sessions: data[STORE_KEYS.sessions]?.items?.length || 0,
  };
}

export function selectBackupData(data, selectedGroups) {
  const selected = new Set(selectedGroups);
  const output = {};
  for (const group of BACKUP_GROUPS) {
    if (!selected.has(group.id)) continue;
    for (const key of group.keys) if (data[key] !== undefined) output[key] = data[key];
  }
  return output;
}
