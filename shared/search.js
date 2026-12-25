import { BUILTIN_ENGINES, DEFAULT_SEARCH } from './defaults.js';

// The engine that ships as the default selection. While it is selected on the Web tab,
// Chromium builds send Enter through chrome.search (the browser's default provider).
export const DEFAULT_ENGINE_UUID = DEFAULT_SEARCH.searchEngine.current;

export const SEARCH_TYPES = ['html', 'photos', 'news', 'videos', 'maps'];

export const SEARCH_TYPE_LABELS = {
  html: 'Web',
  photos: 'Images',
  news: 'News',
  videos: 'Videos',
  maps: 'Maps',
};

export function allEngines(searchState) {
  return [...BUILTIN_ENGINES, ...(searchState.searchEngine.custom || []), ...(searchState.searchEngine.addList || [])];
}

export function findEngine(searchState, uuid) {
  return allEngines(searchState).find((e) => e.uuid === uuid) || BUILTIN_ENGINES[0];
}

// Templates use %s as the placeholder for the query, as the original "Add search engine" help text describes.
export function buildSearchUrl(template, query) {
  return template.replace(/%s/g, encodeURIComponent(query.trim()));
}

export function engineTemplate(engine, type) {
  const types = engine.types || {};
  return types[type] || types.html;
}

export function availableTypes(engine) {
  return SEARCH_TYPES.filter((t) => engine.types && engine.types[t]);
}

export function normalizeBangs(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.map((bang) => {
    const rawTrigger = String(bang?.trigger || '').trim().toLowerCase().replace(/^!+/, '');
    const trigger = rawTrigger.replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    if (trigger !== rawTrigger) return null;
    const template = String(bang?.template || '').trim().slice(0, 2000);
    if (!trigger || seen.has(trigger) || !isValidTemplate(template)) return null;
    seen.add(trigger);
    return { trigger, template };
  }).filter(Boolean).slice(0, 50);
}

export function resolveBang(searchState, query) {
  const match = String(query || '').trim().match(/^!([a-z0-9_-]+)(?:\s+(.*))?$/i);
  if (!match) return null;
  const bang = normalizeBangs(searchState?.bangs).find((item) => item.trigger === match[1].toLowerCase());
  return bang ? { trigger: bang.trigger, query: match[2] || '', url: buildSearchUrl(bang.template, match[2] || '') } : null;
}

export function rememberSearch(searchState, query) {
  const clean = String(query || '').trim().slice(0, 200);
  const recent = [clean, ...(Array.isArray(searchState?.recent) ? searchState.recent : []).filter((item) => item !== clean)].filter(Boolean).slice(0, 10);
  return { ...searchState, recent };
}

export function isValidTemplate(tpl) {
  if (!tpl || !tpl.includes('%s')) return false;
  try {
    new URL(tpl.replace(/%s/g, 'x'));
    return true;
  } catch {
    return false;
  }
}
