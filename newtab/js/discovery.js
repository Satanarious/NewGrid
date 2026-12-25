import { $, esc, html } from '../../shared/util.js';
import { openDrawer } from './drawer.js';
import { openLaterShelf } from './later-ui.js';
import { openInsights } from './insights-ui.js';
import { openSessions } from './sessions-ui.js';
import { openWorkspaceManager } from './workspaces-ui.js';
import { showReleaseNotes } from './release-notes.js';

const FEATURES = [
  ['Workspaces', 'Separate grids, themes, wallpapers and search preferences for every part of your life.', 'workspaces', 'Manage workspaces'],
  ['Motion Lab', 'Preview 19 page effects, tune speed and intensity, randomize turns, or choose low-power motion.', 'motion', 'Open Motion Lab'],
  ['Grid power editing', 'Select and multi-drag shortcuts, duplicate them, move pages, and undo up to 20 changes.', 'select', 'Start selecting'],
  ['Smarter search', 'Use local recents, shortcut and folder suggestions, plus custom bangs such as !g and !yt.', 'search', 'Try search'],
  ['Living wallpapers', 'Schedule day and night backgrounds, adjust focal crops, and add subtle ambient motion.', 'wallpaper', 'Personalize wallpaper'],
  ['Theme studio', 'Choose palettes, fonts and independent text colors with live contrast checks and safe custom CSS.', 'themes', 'Open theme studio'],
  ['Later Shelf', 'Organize saved pages with notes, tags, search, pinning, reminders and snooze.', 'later', 'Open Later Shelf'],
  ['Private insights', 'Compare weekly activity and workspaces, or enable a virtual frequently-used page.', 'insights', 'View insights'],
  ['Backup and recovery', 'Preview selective imports, export everything, and keep five local restore points.', 'backup', 'Open recovery'],
  ['Tab sessions', 'Save and restore the current window with tab access requested only when you choose to use it.', 'sessions', 'Open tab sessions'],
  ['Custom command chains', 'Create named sequences that open links, switch workspaces, search, or navigate pages.', 'commands', 'Build a command'],
  ['Keyboard and quick add', 'Navigate, edit and move shortcuts by keyboard. Paste or drag URLs directly into grids and folders.', 'keyboard', 'View keyboard guide'],
];

function renderDiscovery() {
  const query = $('#discovery-search').value.trim().toLowerCase();
  const features = FEATURES.filter(([title, description]) => `${title} ${description}`.toLowerCase().includes(query));
  $('#discovery-grid').replaceChildren(html(features.length ? features.map(([title, description, action, label]) => `<article class="discovery-card"><span aria-hidden="true">✦</span><h3>${esc(title)}</h3><p>${esc(description)}</p><button type="button" data-discovery-action="${action}">${esc(label)} →</button></article>`).join('') : '<p class="empty">No features match that search.</p>'));
}

export function openDiscovery() {
  $('#overlay-discovery').classList.remove('hide');
  renderDiscovery();
  $('#discovery-search').focus();
}

export function bindDiscovery() {
  $('#btn-help').addEventListener('click', openDiscovery);
  document.addEventListener('newgrid-open-discovery', openDiscovery);
  $('#overlay-discovery .close').addEventListener('click', () => $('#overlay-discovery').classList.add('hide'));
  $('#overlay-discovery').addEventListener('click', (event) => { if (event.target.id === 'overlay-discovery') $('#overlay-discovery').classList.add('hide'); });
  $('#discovery-search').addEventListener('input', renderDiscovery);
  $('#overlay-discovery').addEventListener('click', (event) => {
    const action = event.target.closest('[data-discovery-action]')?.dataset.discoveryAction;
    if (!action) return;
    $('#overlay-discovery').classList.add('hide');
    if (action === 'workspaces') openWorkspaceManager();
    else if (action === 'select') $('#btn-select').click();
    else if (action === 'search') $('#search-input').focus();
    else if (action === 'later') openLaterShelf();
    else if (action === 'insights') openInsights();
    else if (action === 'sessions') openSessions();
    else if (action === 'keyboard') { openDiscovery(); $('.keyboard-guide').open = true; $('.keyboard-guide').scrollIntoView({ block: 'nearest' }); }
    else openDrawer({ motion: 'sec-motion', wallpaper: 'sec-wallpaper', themes: 'sec-themes', backup: 'sec-backup', commands: 'sec-command-builder' }[action]);
  });
  $('#replay-release').addEventListener('click', () => { $('#overlay-discovery').classList.add('hide'); showReleaseNotes(true); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-discovery').classList.contains('hide')) $('#overlay-discovery').classList.add('hide');
  });
  renderDiscovery();
}
