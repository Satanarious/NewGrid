import { STORE_KEYS } from '../../shared/defaults.js';
import { read } from '../../shared/storage.js';
import { normalizeLaterState, reminderFor, upsertLaterItem } from '../../shared/later.js';
import { state, saveLater, currentWorkspace } from './context.js';

export async function addToLater(input, reminder = 'none') {
  const latest = normalizeLaterState(await read(STORE_KEYS.later, state.later));
  const result = upsertLaterItem(latest, input, reminder, Date.now(), currentWorkspace().id);
  await saveLater(result.state);
  return result;
}

export async function updateLaterItem(id, patch) {
  const latest = normalizeLaterState(await read(STORE_KEYS.later, state.later));
  const items = latest.items.map((item) => item.id === id ? { ...item, ...patch } : item);
  await saveLater({ ...latest, items });
}

export async function removeLaterItem(id) {
  const latest = normalizeLaterState(await read(STORE_KEYS.later, state.later));
  await saveLater({ ...latest, items: latest.items.filter((item) => item.id !== id) });
}

export async function openLaterItem(item, event = {}) {
  if (!item.archived) await updateLaterItem(item.id, { archived: true });
  const newTab = event.ctrlKey || event.metaKey || event.button === 1 || !state.setting.link.icon;
  if (newTab) chrome.tabs.create({ url: item.url, active: !event.shiftKey });
  else window.location.href = item.url;
}

export function changeReminder(item, preset) {
  return updateLaterItem(item.id, { remindAt: reminderFor(preset) });
}
