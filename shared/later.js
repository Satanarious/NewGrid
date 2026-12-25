import { normalizeUrl } from './util.js';

export const LATER_VERSION = 1;
export const DEFAULT_LATER_STATE = { version: LATER_VERSION, items: [] };

export function reminderFor(preset, now = Date.now()) {
  if (!preset || preset === 'none') return 0;
  const date = new Date(now);
  date.setHours(9, 0, 0, 0);
  if (preset === 'tomorrow') date.setDate(date.getDate() + 1);
  else if (preset === 'weekend') {
    const days = (6 - date.getDay() + 7) % 7 || 7;
    date.setDate(date.getDate() + days);
  } else if (preset === 'next-week') {
    const days = (8 - date.getDay()) % 7 || 7;
    date.setDate(date.getDate() + days);
  } else return 0;
  return date.getTime();
}

export function normalizeLaterItem(value) {
  if (!value || typeof value !== 'object') return null;
  const url = normalizeUrl(value.url);
  const title = String(value.title || '').trim().slice(0, 160);
  if (!url || !/^https?:\/\//i.test(url) || !title || typeof value.id !== 'string' || !value.id) return null;
  return {
    id: value.id,
    title,
    url,
    icon: typeof value.icon === 'string' && value.icon.length <= 2_000_000 ? value.icon : '',
    createdAt: Number.isFinite(value.createdAt) ? value.createdAt : Date.now(),
    remindAt: Number.isFinite(value.remindAt) ? Math.max(0, value.remindAt) : 0,
    archived: value.archived === true,
    pinned: value.pinned === true,
    note: String(value.note || '').trim().slice(0, 1000),
    tags: Array.isArray(value.tags) ? [...new Set(value.tags.map((tag) => String(tag).trim().toLowerCase().slice(0, 24)).filter(Boolean))].slice(0, 12) : [],
    workspaceId: typeof value.workspaceId === 'string' ? value.workspaceId : 'main',
  };
}

export function normalizeLaterState(value = {}) {
  const seen = new Set();
  const items = Array.isArray(value?.items) ? value.items.map(normalizeLaterItem).filter((item) => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).slice(0, 500) : [];
  return { version: LATER_VERSION, items };
}

export function upsertLaterItem(value, input, reminder = 'none', now = Date.now(), workspaceId = 'main') {
  const state = normalizeLaterState(value);
  const candidate = normalizeLaterItem({
    id: crypto.randomUUID(), title: input.title, url: input.url, icon: input.icon || '',
    createdAt: now, remindAt: Number.isFinite(input.remindAt) ? input.remindAt : reminderFor(reminder, now),
    archived: false, workspaceId, pinned: input.pinned === true,
    note: input.note || '', tags: Array.isArray(input.tags) ? input.tags : String(input.tags || '').split(','),
  });
  if (!candidate) throw new Error('Enter a name and a valid website URL.');
  const index = state.items.findIndex((item) => !item.archived && item.url === candidate.url);
  if (index >= 0) {
    const previous = state.items[index];
    const item = {
      ...candidate, id: previous.id, createdAt: previous.createdAt,
      pinned: previous.pinned || candidate.pinned,
      note: candidate.note || previous.note,
      tags: candidate.tags.length ? candidate.tags : previous.tags,
    };
    state.items[index] = item;
    return { state, item, duplicate: true };
  }
  state.items.unshift(candidate);
  return { state, item: candidate, duplicate: false };
}

export function mergeLaterStates(current, incoming) {
  const a = normalizeLaterState(current);
  const b = normalizeLaterState(incoming);
  const ids = new Set(a.items.map((item) => item.id));
  const additions = b.items.filter((item) => !ids.has(item.id)).map((item) => ({ ...item, id: crypto.randomUUID() }));
  return normalizeLaterState({ items: [...a.items, ...additions] });
}

export function laterCounts(value, now = Date.now()) {
  const items = normalizeLaterState(value).items;
  const pending = items.filter((item) => !item.archived);
  return { pending: pending.length, due: pending.filter((item) => item.remindAt > 0 && item.remindAt <= now).length, archived: items.length - pending.length };
}
