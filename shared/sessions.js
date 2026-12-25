export const SESSIONS_VERSION = 1;
export const DEFAULT_SESSIONS_STATE = { version: SESSIONS_VERSION, items: [] };

export function normalizeSession(value) {
  if (!value || typeof value !== 'object' || typeof value.id !== 'string' || !value.id) return null;
  const seen = new Set();
  const tabs = (Array.isArray(value.tabs) ? value.tabs : []).map((tab) => {
    const url = String(tab?.url || '');
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return null;
    seen.add(url);
    return { title: String(tab.title || url).trim().slice(0, 200) || url, url: url.slice(0, 8000) };
  }).filter(Boolean).slice(0, 100);
  if (!tabs.length) return null;
  return {
    id: value.id,
    name: String(value.name || 'Saved session').trim().slice(0, 80) || 'Saved session',
    tabs,
    createdAt: Number.isFinite(value.createdAt) ? value.createdAt : Date.now(),
    workspaceId: String(value.workspaceId || 'main'),
  };
}

export function normalizeSessions(value = {}) {
  const seen = new Set();
  const items = (Array.isArray(value?.items) ? value.items : []).map(normalizeSession).filter((item) => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).slice(0, 100);
  return { version: SESSIONS_VERSION, items };
}

export function makeSession(name, tabs, workspaceId = 'main', now = Date.now()) {
  const session = normalizeSession({ id: crypto.randomUUID(), name, tabs, workspaceId, createdAt: now });
  if (!session) throw new Error('No restorable HTTP(S) tabs were found in this window.');
  return session;
}

export function mergeSessions(current, incoming) {
  const a = normalizeSessions(current);
  const b = normalizeSessions(incoming);
  const ids = new Set(a.items.map((item) => item.id));
  return normalizeSessions({ items: [...a.items, ...b.items.filter((item) => !ids.has(item.id)).map((item) => ({ ...item, id: crypto.randomUUID() }))] });
}
