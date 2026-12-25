import { allSites } from './sites.js';

export const INSIGHTS_VERSION = 1;
export const DEFAULT_INSIGHTS_STATE = { version: INSIGHTS_VERSION, totalLaunches: 0, bySite: {}, byWorkspace: {}, daily: {} };

const cleanCount = (value) => Number.isFinite(value) ? Math.max(0, Math.min(1_000_000_000, Math.floor(value))) : 0;
const dayKey = (now) => new Date(now).toISOString().slice(0, 10);

export function normalizeInsights(value = {}) {
  const bySite = {};
  if (value?.bySite && typeof value.bySite === 'object') {
    for (const [id, entry] of Object.entries(value.bySite).slice(0, 2000)) {
      if (!entry || typeof entry !== 'object') continue;
      bySite[id] = {
        name: String(entry.name || 'Shortcut').slice(0, 160),
        target: String(entry.target || '').slice(0, 4000),
        count: cleanCount(entry.count),
        lastLaunchedAt: Number.isFinite(entry.lastLaunchedAt) ? entry.lastLaunchedAt : 0,
        workspaceId: String(entry.workspaceId || 'main'),
      };
    }
  }
  const byWorkspace = {};
  if (value?.byWorkspace && typeof value.byWorkspace === 'object') {
    for (const [id, entry] of Object.entries(value.byWorkspace).slice(0, 100)) {
      byWorkspace[id] = { name: String(entry?.name || 'Workspace').slice(0, 40), count: cleanCount(entry?.count) };
    }
  }
  const daily = {};
  if (value?.daily && typeof value.daily === 'object') {
    for (const [day, count] of Object.entries(value.daily).slice(-400)) if (/^\d{4}-\d{2}-\d{2}$/.test(day)) daily[day] = cleanCount(count);
  }
  return { version: INSIGHTS_VERSION, totalLaunches: cleanCount(value?.totalLaunches), bySite, byWorkspace, daily };
}

export function recordLaunch(value, item, workspace, now = Date.now()) {
  const state = normalizeInsights(value);
  if (!item?.uuid || !item.target || !/^https?:\/\//i.test(item.target)) return state;
  const previous = state.bySite[item.uuid] || {};
  state.bySite[item.uuid] = {
    name: String(item.name || 'Shortcut').slice(0, 160), target: item.target,
    count: cleanCount(previous.count) + 1, lastLaunchedAt: now,
    workspaceId: workspace?.id || 'main',
  };
  const workspaceId = workspace?.id || 'main';
  const oldWorkspace = state.byWorkspace[workspaceId] || {};
  state.byWorkspace[workspaceId] = { name: workspace?.name || 'Main', count: cleanCount(oldWorkspace.count) + 1 };
  state.totalLaunches += 1;
  const day = dayKey(now);
  state.daily[day] = cleanCount(state.daily[day]) + 1;
  const days = Object.keys(state.daily).sort();
  for (const oldDay of days.slice(0, -90)) delete state.daily[oldDay];
  return state;
}

export function summarizeInsights(value, pages, workspaceId = null) {
  const state = normalizeInsights(value);
  const shortcuts = allSites(pages);
  const usage = shortcuts.map((item) => ({ ...item, count: state.bySite[item.uuid]?.count || 0, lastLaunchedAt: state.bySite[item.uuid]?.lastLaunchedAt || 0 }));
  const mostUsed = usage.filter((item) => item.count > 0).sort((a, b) => b.count - a.count || b.lastLaunchedAt - a.lastLaunchedAt).slice(0, 6);
  const neglected = usage.filter((item) => item.count === 0).slice(0, 6);
  const workspaces = Object.entries(state.byWorkspace).map(([id, entry]) => ({ id, ...entry })).sort((a, b) => b.count - a.count);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = dayKey(date.getTime());
    return { day: key, count: state.daily[key] || 0 };
  });
  const previousDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (13 - index));
    return state.daily[dayKey(date.getTime())] || 0;
  });
  const week = days.reduce((sum, day) => sum + day.count, 0);
  const previousWeek = previousDays.reduce((sum, count) => sum + count, 0);
  const trend = previousWeek ? Math.round((week - previousWeek) / previousWeek * 100) : (week ? 100 : 0);
  const current = workspaceId ? state.byWorkspace[workspaceId]?.count || 0 : state.totalLaunches;
  return { total: state.totalLaunches, current, mostUsed, neglected, workspaces, days, week, previousWeek, trend };
}

export function smartShortcuts(value, pages, limit = 18) {
  const usage = summarizeInsights(value, pages);
  return allSites(pages)
    .filter((item) => (value?.bySite?.[item.uuid]?.count || 0) > 0)
    .sort((a, b) => (value.bySite[b.uuid]?.count || 0) - (value.bySite[a.uuid]?.count || 0)
      || (value.bySite[b.uuid]?.lastLaunchedAt || 0) - (value.bySite[a.uuid]?.lastLaunchedAt || 0))
    .slice(0, limit)
    .map((item) => ({ ...item, smartSource: true, usageCount: usage.mostUsed.find((entry) => entry.uuid === item.uuid)?.count || value.bySite[item.uuid].count }));
}

export function mergeInsights(current, incoming) {
  const a = normalizeInsights(current);
  const b = normalizeInsights(incoming);
  const merged = normalizeInsights({
    totalLaunches: a.totalLaunches + b.totalLaunches,
    bySite: { ...a.bySite },
    byWorkspace: { ...a.byWorkspace },
    daily: { ...a.daily },
  });
  for (const [id, entry] of Object.entries(b.bySite)) {
    const old = merged.bySite[id] || {};
    merged.bySite[id] = { ...entry, count: cleanCount(old.count) + entry.count, lastLaunchedAt: Math.max(old.lastLaunchedAt || 0, entry.lastLaunchedAt) };
  }
  for (const [id, entry] of Object.entries(b.byWorkspace)) merged.byWorkspace[id] = { name: entry.name, count: cleanCount(merged.byWorkspace[id]?.count) + entry.count };
  for (const [day, count] of Object.entries(b.daily)) merged.daily[day] = cleanCount(merged.daily[day]) + count;
  return merged;
}
