import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSite, mergeIntoFolder } from '../shared/sites.js';
import { BUILTIN_THEMES, normalizeCustomTheme } from '../shared/themes.js';
import { migrateWorkspaceStore, mergeWorkspaceStores, replaceWorkspaceSnapshot, activeWorkspace } from '../shared/workspaces.js';
import { normalizeWallpaper } from '../shared/wallpaper.js';
import { reminderFor, upsertLaterItem, laterCounts, mergeLaterStates } from '../shared/later.js';
import { recordLaunch, summarizeInsights, mergeInsights, DEFAULT_INSIGHTS_STATE } from '../shared/insights.js';
import { createBoard, parseBoard, mergeBoardPages } from '../shared/boards.js';
import { themesFromPixels, contrast } from '../shared/palette.js';
import { calculate, convertUnits, fuzzyScore, normalizeCustomCommands } from '../shared/commands.js';
import { normalizeBangs, resolveBang, rememberSearch } from '../shared/search.js';
import { makeSession, mergeSessions, normalizeSessions } from '../shared/sessions.js';
import { summarizeBackup, selectBackupData } from '../shared/backup.js';
import { normalizePageMeta } from '../shared/sites.js';
import { getActiveTheme } from '../shared/themes.js';
import { scheduledWallpaperId } from '../shared/wallpaper.js';

const legacySite = defaultSite({ name: 'Keep me', target: 'https://keep.example/' });

test('legacy migration creates Main without changing shortcuts, folders, theme, wallpaper or site metadata', () => {
  const folder = { id: 'folderId-old', uuid: 'folder-old', name: 'Old folder', children: [legacySite] };
  const custom = normalizeCustomTheme({ id: 'custom-old', name: 'Old theme', colors: BUILTIN_THEMES[0].colors });
  const legacy = {
    site: { sites: [[folder]], redirectVersion: 'keep-meta', customFlag: 42 },
    setting: { setting: { view: { pagin: true } } },
    search: { searchEngine: { current: 'brave', custom: [] } },
    wallpaper: { mode: 'color', color: '#123456', library: [] },
    theme: { active: custom.id, custom: [custom] },
  };
  const { store, migrated } = migrateWorkspaceStore(null, legacy);
  assert.equal(migrated, true);
  assert.equal(store.activeId, 'main');
  assert.equal(activeWorkspace(store).snapshot.site.sites[0][0].children[0].uuid, legacySite.uuid);
  assert.equal(activeWorkspace(store).snapshot.site.redirectVersion, 'keep-meta');
  assert.equal(activeWorkspace(store).snapshot.site.customFlag, 42);
  assert.equal(activeWorkspace(store).snapshot.theme.active, custom.id);
  assert.equal(activeWorkspace(store).snapshot.wallpaper.color, '#123456');
});

test('workspace snapshots update additively and merge never replaces the current active workspace', () => {
  const { store } = migrateWorkspaceStore(null, { site: { sites: [[legacySite]] } });
  const snapshot = { ...activeWorkspace(store).snapshot };
  const updated = replaceWorkspaceSnapshot(store, 'main', snapshot);
  const incoming = structuredClone(updated);
  const merged = mergeWorkspaceStores(updated, incoming);
  assert.equal(merged.activeId, 'main');
  assert.equal(merged.workspaces.length, 2);
  assert.equal(new Set(merged.workspaces.map((item) => item.id)).size, 2);
  assert.equal(merged.workspaces[1].name, 'Main 2');
});

test('wallpaper normalization adds living preferences without discarding existing library data', () => {
  const wallpaper = normalizeWallpaper({ mode: 'library', library: [{ id: 'one', name: 'One', kind: 'image', source: 'url', url: 'https://example.com/a.jpg' }], index: 0 });
  assert.equal(wallpaper.library.length, 1);
  assert.deepEqual(wallpaper.living, { enabled: false, intensity: 0.35, ambience: 'drift' });
  assert.equal(normalizeWallpaper({ ...wallpaper, living: { enabled: true, intensity: 4, ambience: 'invalid' } }).living.intensity, 1);
});

test('Later Shelf validates entries, supports reminders and archive counts, and merges safely', () => {
  const now = new Date('2026-12-23T12:00:00').getTime();
  const result = upsertLaterItem(null, { title: 'Read this', url: 'example.com' }, 'tomorrow', now);
  assert.equal(result.item.remindAt, reminderFor('tomorrow', now));
  result.state.items[0].archived = true;
  assert.deepEqual(laterCounts(result.state, now), { pending: 0, due: 0, archived: 1 });
  const other = upsertLaterItem(null, { title: 'Second', url: 'https://second.example' }, 'none', now);
  assert.equal(mergeLaterStates(result.state, other.state).items.length, 2);
  assert.throws(() => upsertLaterItem(null, { title: 'Bad', url: 'javascript:alert(1)' }), /valid/);
});

test('insights count only shortcut launches and summarize most used and neglected sites', () => {
  const other = defaultSite({ name: 'Other', target: 'https://other.example/' });
  let state = recordLaunch(DEFAULT_INSIGHTS_STATE, legacySite, { id: 'main', name: 'Main' }, Date.now());
  state = recordLaunch(state, legacySite, { id: 'main', name: 'Main' });
  state = recordLaunch(state, { target: 'newgrid://settings' }, { id: 'main', name: 'Main' });
  const summary = summarizeInsights(state, [[legacySite, other]], 'main');
  assert.equal(summary.total, 2);
  assert.equal(summary.current, 2);
  assert.equal(summary.mostUsed[0].uuid, legacySite.uuid);
  assert.equal(summary.neglected[0].uuid, other.uuid);
  assert.equal(mergeInsights(state, state).totalLaunches, 4);
});

test('shareable board round trip preserves content and import regenerates every colliding ID', () => {
  const second = defaultSite({ name: 'Second', target: 'https://second.example/' });
  const pages = [[structuredClone(legacySite), structuredClone(second)]];
  mergeIntoFolder(pages, legacySite.id, second.id, 'Folder');
  const board = createBoard({ name: 'Test', pages, theme: BUILTIN_THEMES[0], wallpaper: normalizeWallpaper({}) });
  const parsed = parseBoard(JSON.parse(JSON.stringify(board)));
  const merged = mergeBoardPages(pages, parsed.pages, 6);
  assert.equal(merged.flat().length, 2);
  assert.notEqual(merged[0][0].id, merged[0][1].id);
  assert.notEqual(merged[0][0].children[0].uuid, merged[0][1].children[0].uuid);
});

test('wallpaper palettes produce complete readable themes', () => {
  const pixels = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([20 + (i % 100), 110, 170, 255], i);
  const themes = themesFromPixels(pixels);
  assert.equal(themes.length, 4);
  for (const theme of themes) {
    assert.ok(normalizeCustomTheme(theme));
    assert.ok(contrast(theme.colors.text, theme.colors.canvas) >= 4.5);
    assert.ok(contrast(theme.colors.searchText, theme.colors.search) >= 4.5);
  }
});

test('command helpers score fuzzy matches and calculate without eval', () => {
  assert.ok(fuzzyScore('wrk', 'Work workspace') > 0);
  assert.equal(fuzzyScore('xyz', 'Google'), 0);
  assert.equal(calculate('(12 + 8) * 3'), '60');
  assert.equal(calculate('10 / 0'), null);
  assert.equal(convertUnits('10 km in mi'), '6.21371192 mi');
  assert.equal(convertUnits('32 f to c'), '0 °C');
});


test('search bangs are validated, resolved, and recents stay bounded without duplicates', () => {
  const bangs = normalizeBangs([{ trigger: '!Docs', template: 'https://docs.example/?q=%s' }, { trigger: 'bad space', template: 'https://bad.example/%s' }, { trigger: 'docs', template: 'https://duplicate.example/%s' }]);
  assert.deepEqual(bangs, [{ trigger: 'docs', template: 'https://docs.example/?q=%s' }]);
  assert.equal(resolveBang({ bangs }, '!docs local first').url, 'https://docs.example/?q=local%20first');
  let search = { recent: [] };
  for (let index = 0; index < 12; index++) search = rememberSearch(search, `query ${index % 10}`);
  assert.equal(search.recent.length, 10);
  assert.equal(new Set(search.recent).size, 10);
});

test('custom command chains normalize every step and reject unsupported actions', () => {
  const commands = normalizeCustomCommands([{ id: 'command-one', name: 'Morning', steps: [{ type: 'page', value: '2' }, { type: 'url', value: 'https://example.com' }, { type: 'eval', value: 'alert(1)' }] }]);
  assert.equal(commands.length, 1);
  assert.equal(commands[0].steps.length, 2);
  assert.equal(commands[0].steps[0].value, '2');
  assert.deepEqual(normalizeCustomCommands([{ id: 'empty', name: 'Empty', steps: [{ type: 'eval', value: 'x' }] }]), []);
});

test('tab sessions discard restricted URLs, deduplicate tabs, and merge without losing current sessions', () => {
  const session = makeSession('Research', [{ title: 'One', url: 'https://one.example' }, { title: 'Duplicate', url: 'https://one.example' }, { title: 'Internal', url: 'chrome://extensions' }]);
  assert.equal(session.tabs.length, 1);
  const other = makeSession('Second', [{ title: 'Two', url: 'https://two.example' }]);
  assert.equal(mergeSessions({ items: [session] }, { items: [other] }).items.length, 2);
  assert.deepEqual(normalizeSessions({ items: [{ id: 'invalid', tabs: [] }] }), { version: 1, items: [] });
});

test('selective backups expose a useful preview and only return selected stores', () => {
  const data = { 'store-site': { sites: [[legacySite]] }, 'store-workspaces': { workspaces: [{ id: 'main' }] }, 'store-later': { items: [{}] }, 'store-theme': { custom: [{}] }, 'store-tab-sessions': { items: [{}] } };
  assert.deepEqual(summarizeBackup(data), { workspaces: 1, shortcuts: 1, pages: 1, themes: 1, later: 1, sessions: 1 });
  assert.deepEqual(Object.keys(selectBackupData(data, ['later', 'sessions'])), ['store-later', 'store-tab-sessions']);
});

test('page metadata and scheduled appearance survive old values with safe fallbacks', () => {
  assert.deepEqual(normalizePageMeta([{ name: ' Work ', accent: '#AABBCC' }, { name: 'x'.repeat(50), accent: 'red' }], 3).map((item) => item.name), ['Work', 'x'.repeat(40), '']);
  const wallpaper = { mode: 'library', library: [{ id: 'day', kind: 'image', source: 'url', url: 'https://example.com/day.jpg' }, { id: 'night', kind: 'image', source: 'url', url: 'https://example.com/night.jpg' }], schedule: { enabled: true, dayId: 'day', nightId: 'night', dayStart: 6, nightStart: 18 } };
  assert.equal(scheduledWallpaperId(wallpaper, new Date('2026-12-25T12:00:00').getTime()), 'day');
  assert.equal(scheduledWallpaperId(wallpaper, new Date('2026-12-25T22:00:00').getTime()), 'night');
});

test('theme scheduling, independent text color and custom CSS remain migration-safe', () => {
  const theme = normalizeCustomTheme({ id: 'custom-safe', name: 'Safe', colors: { ...BUILTIN_THEMES[0].colors, gridText: '#abcdef' }, font: 'Georgia', customCss: '.icon-name { color: red; background-image: url(https://evil.example/x); }' });
  assert.equal(theme.colors.gridText, '#abcdef');
  assert.equal(theme.font, 'Georgia');
  assert.equal(theme.customCss, '');
  const old = normalizeCustomTheme({ id: 'custom-old', name: 'Old', colors: BUILTIN_THEMES[0].colors });
  assert.equal(old.colors.gridText, old.colors.text);
  const scheduled = { active: 'midnight', custom: [], schedule: { enabled: true, day: 'porcelain', night: 'midnight', dayStart: 6, nightStart: 18 } };
  assert.equal(getActiveTheme(scheduled, new Date('2026-12-25T12:00:00').getTime()).id, 'porcelain');
});
