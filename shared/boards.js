import { addSite, newFolderId, newSiteId, newUuid, normalize } from './sites.js';
import { normalizeCustomTheme, normalizeThemeState } from './themes.js';

export const BOARD_FORMAT = 'newgrid-board';
export const BOARD_VERSION = 1;
export const BOARD_MAX_FILE_BYTES = 30 * 1024 * 1024;

function normalizeBoardItem(item) {
  if (!item || typeof item !== 'object') return null;
  const name = String(item.name || '').trim().slice(0, 160);
  if (!name) return null;
  if (Array.isArray(item.children)) {
    const children = item.children.map(normalizeBoardItem).filter(Boolean).slice(0, 500);
    if (!children.length) return null;
    return { ...structuredClone(item), name, id: String(item.id || newFolderId()), uuid: String(item.uuid || newUuid('folder-')), children };
  }
  const target = String(item.target || '');
  if (!/^(https?:\/\/|newgrid:\/\/|chrome-app:\/\/)/i.test(target)) return null;
  return { ...structuredClone(item), name, target, id: String(item.id || newSiteId()), uuid: String(item.uuid || newUuid('site-')) };
}

function normalizeBoardPages(pages) {
  if (!Array.isArray(pages) || !pages.length || pages.length > 200) return null;
  const output = pages.slice(0, 200).map((page) => Array.isArray(page) ? page.map(normalizeBoardItem).filter(Boolean).slice(0, 500) : []);
  return output.some((page) => page.length) ? output : null;
}

function normalizeBoardTheme(theme) {
  if (!theme || typeof theme !== 'object') return null;
  if (theme.builtIn && /^[a-z0-9-]+$/i.test(theme.id || '')) return normalizeThemeState({ active: theme.id, custom: [] }).active === theme.id ? structuredClone(theme) : null;
  return normalizeCustomTheme(theme);
}

function normalizeBoardWallpaper(wallpaper) {
  if (!wallpaper || typeof wallpaper !== 'object') return null;
  const library = Array.isArray(wallpaper.library) ? wallpaper.library.map((item) => {
    if (!item || typeof item.id !== 'string' || !['image', 'video'].includes(item.kind)) return null;
    const base = { id: item.id, name: String(item.name || 'Wallpaper').slice(0, 160), kind: item.kind };
    if (item.source === 'url' && /^(https?:\/\/|data:(?:image|video)\/)/i.test(item.url || '')) return { ...base, source: 'url', url: item.url };
    if (item.source === 'embedded' && item.kind === 'image' && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(item.dataUrl || '') && item.dataUrl.length < 20_000_000) return { ...base, source: 'embedded', dataUrl: item.dataUrl };
    return null;
  }).filter(Boolean).slice(0, 30) : [];
  return {
    mode: wallpaper.mode === 'library' && library.length ? 'library' : 'color',
    color: /^#[0-9a-f]{6}$/i.test(wallpaper.color) ? wallpaper.color : '#2d3142', library,
    index: Number.isInteger(wallpaper.index) ? Math.max(0, Math.min(wallpaper.index, Math.max(0, library.length - 1))) : 0,
    switchType: 'none', lastSwitch: 0,
    living: { enabled: wallpaper.living?.enabled === true, intensity: Number.isFinite(wallpaper.living?.intensity) ? wallpaper.living.intensity : 0.35, ambience: wallpaper.living?.ambience || 'drift' },
  };
}

export function createBoard({ name, kind = 'workspace', pages, theme, wallpaper, folderId = null }) {
  const normalizedPages = normalizeBoardPages(pages);
  if (!normalizedPages) throw new Error('There are no shortcuts to share.');
  return {
    type: BOARD_FORMAT, version: BOARD_VERSION, exportedAt: Date.now(),
    data: {
      name: String(name || 'NewGrid board').trim().slice(0, 80) || 'NewGrid board',
      kind: kind === 'folder' ? 'folder' : 'workspace', folderId,
      pages: normalizedPages, theme: normalizeBoardTheme(theme), wallpaper: normalizeBoardWallpaper(wallpaper),
    },
  };
}

export function parseBoard(payload) {
  if (!payload || payload.type !== BOARD_FORMAT || payload.version !== BOARD_VERSION || !payload.data) throw new Error('Choose a NewGrid board file.');
  const pages = normalizeBoardPages(payload.data.pages);
  if (!pages) throw new Error('This board does not contain valid shortcuts.');
  return {
    name: String(payload.data.name || 'Shared board').trim().slice(0, 80) || 'Shared board',
    kind: payload.data.kind === 'folder' ? 'folder' : 'workspace',
    pages, theme: normalizeBoardTheme(payload.data.theme), wallpaper: normalizeBoardWallpaper(payload.data.wallpaper),
  };
}

export function regenerateBoardIds(pages) {
  return pages.map((page) => page.map((item) => {
    if (item.children) return { ...item, id: newFolderId(), uuid: newUuid('folder-'), children: item.children.map((child) => ({ ...child, id: newSiteId(), uuid: newUuid('site-') })) };
    return { ...item, id: newSiteId(), uuid: newUuid('site-') };
  }));
}

export function mergeBoardPages(current, imported, capacity) {
  const pages = structuredClone(current);
  const incoming = regenerateBoardIds(imported);
  for (const item of incoming.flat()) addSite(pages, item, capacity, 0);
  return normalize(pages, capacity);
}
