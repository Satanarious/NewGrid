import { STORE_KEYS } from '../../shared/defaults.js';
import { read } from '../../shared/storage.js';
import { recordLaunch, DEFAULT_INSIGHTS_STATE } from '../../shared/insights.js';
import { currentWorkspace, saveInsights } from './context.js';

let queue = Promise.resolve();

export function trackLaunch(item) {
  if (!item?.target || !/^https?:\/\//i.test(item.target)) return Promise.resolve();
  const workspace = currentWorkspace();
  const snapshot = { id: workspace.id, name: workspace.name };
  queue = queue.then(async () => {
    const latest = await read(STORE_KEYS.insights, DEFAULT_INSIGHTS_STATE);
    await saveInsights(recordLaunch(latest, item, snapshot));
  }).catch((error) => console.error('Could not record launch', error));
  return queue;
}
