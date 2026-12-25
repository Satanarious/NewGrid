import { state, switchWorkspace, currentWorkspace } from './context.js';
import { normalizeCustomCommands } from '../../shared/commands.js';
import { normalizeUrl } from '../../shared/util.js';
import { allSites } from '../../shared/sites.js';
import { calculate, convertUnits, fuzzyScore } from '../../shared/commands.js';
import { $, esc, html, toast } from '../../shared/util.js';
import { openTarget } from './launcher.js';
import { openDrawer } from './drawer.js';
import { openEditor, goToPage } from './grid.js';
import { openWorkspaceManager } from './workspaces-ui.js';
import { openLaterShelf } from './later-ui.js';
import { addToLater, openLaterItem } from './later-store.js';

let visible = false;
let entries = [];
let selected = 0;
let previousFocus = null;

const action = (id, title, subtitle, run, glyph = '↗', keywords = '') => ({ id, title, subtitle, run, glyph, keywords, group: 'Actions' });

function siteIcon(item) {
  if (item.iconEdit?.src && /^(data:image|https?:)/i.test(item.iconEdit.src)) return item.iconEdit.src;
  if (item.bgType === 'image' && item.bgImage && /^(data:image|https?:)/i.test(item.bgImage)) return item.bgImage;
  return '';
}

export async function runCustomCommand(command) {
  for (const step of command.steps) {
    if (step.type === 'url') {
      const url = normalizeUrl(step.value);
      if (url && /^https?:\/\//.test(url)) await chrome.tabs.create({ url, active: false });
    } else if (step.type === 'shortcut') {
      const item = allSites(state.pages).find((entry) => entry.id === step.value || entry.name.toLowerCase() === step.value.toLowerCase());
      if (item) openTarget(item, { ctrlKey: true });
    } else if (step.type === 'workspace') {
      const workspace = state.workspaceStore.workspaces.find((entry) => entry.id === step.value || entry.name.toLowerCase() === step.value.toLowerCase());
      if (workspace) await switchWorkspace(workspace.id);
    } else if (step.type === 'page') goToPage(Number(step.value));
    else if (step.type === 'search') await chrome.tabs.create({ url: `https://www.google.com/search?q=${encodeURIComponent(step.value)}`, active: false });
    else if (step.type === 'later') openLaterShelf();
    else if (step.type === 'settings') openDrawer();
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

function allEntries(query = '') {
  const output = [
    action('add', 'Add a shortcut', 'Create a new icon on the current grid', () => openEditor(null), '+', 'new site'),
    action('settings', 'Open settings', 'Layout, icons, themes, backup and more', () => openDrawer(), '⌘', 'preferences'),
    action('themes', 'Browse themes', 'Choose a palette or create your own', () => openDrawer('sec-themes'), '◐', 'colours appearance'),
    action('wallpaper', 'Change wallpaper', 'Images, videos and living motion', () => openDrawer('wallpaper'), '▧', 'background'),
    action('workspaces', 'Manage workspaces', 'Create, duplicate, rename or delete', openWorkspaceManager, '▦', 'spaces boards'),
    action('later', 'Open Later Shelf', `${state.later.items.filter((item) => !item.archived).length} saved pages`, openLaterShelf, '◇', 'reading reminders bookmarks'),
    action('insights', 'Open launch insights', 'Private usage patterns from this device only', () => document.dispatchEvent(new CustomEvent('newgrid-open-insights')), '↗', 'statistics analytics history'),
    action('sessions', 'Saved tab sessions', 'Save or restore this window', () => document.dispatchEvent(new CustomEvent('newgrid-open-sessions')), '▣', 'tabs restore session'),
    action('discover', 'Discover NewGrid', 'Feature tours, keyboard controls and tips', () => document.dispatchEvent(new CustomEvent('newgrid-open-discovery')), '?', 'help guide features'),
    action('custom-commands', 'Create a custom command', 'Build a reusable chain of actions', () => openDrawer('sec-command-builder'), '⌘', 'automation chain macro'),
  ];
  for (const command of normalizeCustomCommands(state.setting.commands.custom)) {
    output.push({ id: command.id, title: command.name, subtitle: `${command.steps.length} chained action${command.steps.length === 1 ? '' : 's'}`, group: 'My commands', glyph: '▶', keywords: 'custom chain macro automation', run: () => runCustomCommand(command) });
  }
  state.pages.forEach((page, index) => {
    const name = state.siteStore.pageMeta?.[index]?.name;
    output.push({ id: `page-${index}`, title: name || `Go to page ${index + 1}`, subtitle: `${page.length} shortcuts · Page ${index + 1}`, group: 'Pages', glyph: String(index + 1), keywords: `page ${index + 1} ${name || ''}`, run: () => goToPage(index) });
  });
  for (const workspace of state.workspaceStore.workspaces) {
    output.push({
      id: `workspace-${workspace.id}`, title: `Switch to ${workspace.name}`,
      subtitle: workspace.id === currentWorkspace().id ? 'Current workspace' : 'Workspace', group: 'Workspaces', glyph: '▦',
      run: async () => { await switchWorkspace(workspace.id); toast(`Switched to ${workspace.name}`); },
    });
  }
  for (const item of allSites(state.pages)) {
    if (!item.target) continue;
    output.push({
      id: `site-${item.id}`, title: item.name, subtitle: item.target.replace(/^https?:\/\//, ''), group: 'Shortcuts', glyph: item.name.charAt(0).toUpperCase(),
      run: () => openTarget(item, { ctrlKey: true }), site: item, later: { title: item.name, url: item.target, icon: siteIcon(item) },
    });
  }
  for (const item of state.later.items.filter((entry) => !entry.archived)) {
    output.push({ id: `later-${item.id}`, title: item.title, subtitle: 'Later Shelf', group: 'Saved for later', glyph: '◇', run: () => openLaterItem(item, { ctrlKey: true }) });
  }
  if (!query.trim()) return output.slice(0, 32);
  return output.map((entry) => ({ ...entry, score: Math.max(fuzzyScore(query, entry.title), fuzzyScore(query, entry.subtitle) * 0.75, fuzzyScore(query, entry.keywords) * 0.8) }))
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, 32);
}

function resultHtml(entry, index) {
  return `<div class="command-result${index === selected ? ' selected' : ''}" id="command-option-${index}" role="option" aria-selected="${index === selected}">
    <button type="button" class="command-main" data-command-index="${index}">
      <span class="command-glyph">${entry.site && siteIcon(entry.site) ? `<img src="${esc(siteIcon(entry.site))}" alt="">` : esc(entry.glyph)}</span>
      <span><strong>${esc(entry.title)}</strong><small>${esc(entry.subtitle)}</small></span>
      <em>${esc(entry.group)}</em>
    </button>
    ${entry.later ? `<button type="button" class="command-save" data-save-command="${index}" title="Save to Later Shelf" aria-label="Save ${esc(entry.title)} to Later Shelf">＋</button>` : ''}
  </div>`;
}

function render() {
  const query = $('#command-input').value;
  entries = allEntries(query);
  const calculation = calculate(query);
  const conversion = convertUnits(query);
  const answer = calculation || conversion;
  if (answer) entries.unshift(action('answer', answer, calculation ? 'Calculated locally · Enter to copy' : 'Converted locally · Enter to copy', async () => {
    try { await navigator.clipboard.writeText(answer); toast('Answer copied'); } catch { toast(answer); }
  }, '=', query));
  selected = Math.min(selected, Math.max(0, entries.length - 1));
  $('#command-results').replaceChildren(html(entries.length ? entries.map(resultHtml).join('') : `<div class="command-empty"><strong>No matches</strong><span>Try a shortcut, workspace, action, calculation, or unit conversion.</span></div>`));
  $('#command-input').setAttribute('aria-activedescendant', entries.length ? `command-option-${selected}` : '');
}

function updateSelection(next) {
  if (!entries.length) return;
  selected = (next + entries.length) % entries.length;
  document.querySelectorAll('.command-result').forEach((element, index) => {
    element.classList.toggle('selected', index === selected);
    element.setAttribute('aria-selected', index === selected ? 'true' : 'false');
  });
  $('#command-input').setAttribute('aria-activedescendant', `command-option-${selected}`);
  $(`#command-option-${selected}`)?.scrollIntoView({ block: 'nearest' });
}

export function closeCommandPalette() {
  if (!visible) return;
  visible = false;
  $('#overlay-command').classList.add('hide');
  previousFocus?.focus?.();
}

export function openCommandPalette(initial = '') {
  if (visible) return;
  previousFocus = document.activeElement;
  visible = true;
  selected = 0;
  $('#command-input').value = initial;
  $('#overlay-command').classList.remove('hide');
  render();
  $('#command-input').focus();
}

async function runEntry(entry) {
  if (!entry) return;
  closeCommandPalette();
  await entry.run();
}

export function bindCommandPalette() {
  $('#btn-command').addEventListener('click', () => openCommandPalette());
  $('#command-input').addEventListener('input', () => { selected = 0; render(); });
  $('#command-input').addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); updateSelection(selected + 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); updateSelection(selected - 1); }
    else if (event.key === 'Home') { event.preventDefault(); updateSelection(0); }
    else if (event.key === 'End') { event.preventDefault(); updateSelection(entries.length - 1); }
    else if (event.key === 'Enter') { event.preventDefault(); runEntry(entries[selected]); }
    else if (event.key === 'Escape') { event.preventDefault(); closeCommandPalette(); }
  });
  $('#command-results').addEventListener('click', async (event) => {
    const save = event.target.closest('[data-save-command]');
    if (save) {
      const entry = entries[Number(save.dataset.saveCommand)];
      if (!entry?.later) return;
      try {
        const result = await addToLater(entry.later);
        save.textContent = '✓';
        save.disabled = true;
        toast(result.duplicate ? 'Later Shelf reminder updated' : 'Saved to Later Shelf');
      } catch (error) { toast(error.message); }
      return;
    }
    const button = event.target.closest('[data-command-index]');
    if (button) runEntry(entries[Number(button.dataset.commandIndex)]);
  });
  $('#command-results').addEventListener('pointermove', (event) => {
    const button = event.target.closest('[data-command-index]');
    if (button) updateSelection(Number(button.dataset.commandIndex));
  });
  $('#overlay-command').addEventListener('click', (event) => { if (event.target.id === 'overlay-command') closeCommandPalette(); });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (visible) closeCommandPalette();
      else if (!document.querySelector('.overlay:not(.hide)')) openCommandPalette();
    }
  });
}
