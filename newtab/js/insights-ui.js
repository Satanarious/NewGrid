import { state, saveInsights, saveSetting, currentWorkspace } from './context.js';
import { DEFAULT_INSIGHTS_STATE, summarizeInsights } from '../../shared/insights.js';
import { $, esc, html } from '../../shared/util.js';
import { confirmDialog } from './confirm.js';
import { openTarget } from './launcher.js';

function metric(value, label) {
  return `<div class="insight-metric"><strong>${typeof value === 'number' ? value.toLocaleString() : esc(value)}</strong><span>${esc(label)}</span></div>`;
}

function usageRows(items, empty) {
  if (!items.length) return `<p class="insight-empty">${esc(empty)}</p>`;
  return items.map((item) => `<button type="button" class="usage-row" data-insight-launch="${esc(item.uuid)}"><span class="usage-letter">${esc(item.name.charAt(0).toUpperCase())}</span><span><strong>${esc(item.name)}</strong><small>${esc(item.target.replace(/^https?:\/\//, ''))}</small></span>${item.count ? `<b>${item.count.toLocaleString()} <small>launches</small></b>` : '<b>Not launched yet</b>'}</button>`).join('');
}

export function renderInsights() {
  const summary = summarizeInsights(state.insights, state.pages, currentWorkspace().id);
  const week = summary.days.reduce((sum, day) => sum + day.count, 0);
  const trend = summary.trend > 0 ? `+${summary.trend}%` : `${summary.trend}%`;
  $('#insights-smart-page').checked = !!state.setting.insightsView.smartPage;
  $('#insight-metrics').replaceChildren(html(`${metric(summary.total, 'All-time launches')}${metric(summary.current, `In ${currentWorkspace().name}`)}${metric(week, 'Last 7 days')}${metric(trend, 'Versus previous week')}`));
  const max = Math.max(1, ...summary.days.map((day) => day.count));
  $('#insight-chart').replaceChildren(html(summary.days.map((day) => `<div class="chart-day" title="${day.count} launches on ${day.day}"><span class="chart-value">${day.count || ''}</span><i style="--bar-height:${Math.max(day.count ? 12 : 2, day.count / max * 100)}%"></i><small>${new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(`${day.day}T12:00:00`))}</small></div>`).join('')));
  $('#insight-most-used').replaceChildren(html(usageRows(summary.mostUsed, 'Launch a shortcut from this workspace to begin your private insights.')));
  $('#insight-neglected').replaceChildren(html(usageRows(summary.neglected, 'Everything in this workspace has been launched.')));
  const workspaceMax = Math.max(1, ...summary.workspaces.map((workspace) => workspace.count));
  $('#insight-workspaces').replaceChildren(html(summary.workspaces.length ? summary.workspaces.map((workspace) => `<div class="workspace-usage"><span>${esc(workspace.name)}</span><i><b style="width:${workspace.count / workspaceMax * 100}%"></b></i><strong>${workspace.count}</strong></div>`).join('') : '<p class="insight-empty">Workspace activity will appear here.</p>'));
}

export function openInsights() {
  renderInsights();
  $('#overlay-insights').classList.remove('hide');
}

export function bindInsights() {
  $('#btn-insights').addEventListener('click', openInsights);
  document.addEventListener('newgrid-open-insights', openInsights);
  $('#overlay-insights .close').addEventListener('click', () => $('#overlay-insights').classList.add('hide'));
  $('#overlay-insights').addEventListener('click', (event) => { if (event.target.id === 'overlay-insights') $('#overlay-insights').classList.add('hide'); });
  $('#insights-smart-page').addEventListener('change', async (event) => {
    await saveSetting({ ...state.setting, insightsView: { smartPage: event.target.checked } });
  });
  $('#insights-reset').addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Clear launch insights', message: 'Reset all local launch counts and activity? Your shortcuts and workspaces are not changed.', okText: 'Clear insights', danger: true });
    if (ok) await saveInsights(structuredClone(DEFAULT_INSIGHTS_STATE));
  });
  $('.insights-content').addEventListener('click', (event) => {
    const button = event.target.closest('[data-insight-launch]');
    if (!button) return;
    const item = state.pages.flatMap((page) => page.flatMap((entry) => entry.children || entry)).find((entry) => entry.uuid === button.dataset.insightLaunch);
    if (item) openTarget(item, { ctrlKey: true });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-insights').classList.contains('hide')) $('#overlay-insights').classList.add('hide');
  });
  renderInsights();
}
