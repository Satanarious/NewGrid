import puppeteer from 'puppeteer-core';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const downloads = mkdtempSync(join(tmpdir(), 'newgrid-downloads-'));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = await puppeteer.launch({
  executablePath: chromePath, headless: true, userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-power-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run', '--no-default-browser-check'],
});
let failures = 0;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (error) { failures++; console.log(`FAIL ${name}\n     ${error.stack || error.message}`); }
};
async function waitForFile(prefix) {
  for (let i = 0; i < 80; i++) {
    const name = readdirSync(downloads).find((file) => file.startsWith(prefix) && file.endsWith('.json'));
    if (name) return join(downloads, name);
    await pause(100);
  }
  throw new Error(`Download ${prefix} did not finish`);
}
async function acceptDialog(page) {
  await page.waitForSelector('#overlay-confirm:not(.hide)');
  await page.click('#overlay-confirm .confirm-ok');
  await pause(150);
}
async function openSettings(page) {
  if (!await page.$eval('#drawer', (element) => element.classList.contains('open'))) await page.click('#btn-settings');
  await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
  await pause(500);
}

try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extId = new URL(worker.url()).host;
  const sw = await worker.worker();
  await pause(800);
  await sw.evaluate(async () => {
    await chrome.storage.local.clear();
    const site = (id, name) => ({ id: `siteId-${id}`, uuid: `site-${id}`, name, target: `https://${id}.example/`, type: 'web', bgType: 'color', bgColor: '#4a90e2', bgText: name[0], updatetime: 1 });
    const custom = { id: 'custom-legacy', name: 'Legacy custom', builtIn: false, colors: { canvas: '#171c2b', surface: '#252e42', text: '#f2f5fa', muted: '#adb7c9', accent: '#93baff', accentText: '#14213a', search: '#f4f7fb', searchText: '#1b2535' } };
    await chrome.storage.local.set({
      'store-site': { sites: [[site('alpha', 'Alpha'), { id: 'folderId-legacy', uuid: 'folder-legacy', name: 'Legacy folder', children: [site('beta', 'Beta'), site('gamma', 'Gamma')], updatetime: 1 }]], redirectVersion: 'legacy-meta', updatedIconVersion: '11.0.41' },
      'store-setting': { setting: { view: { pagin: false } } },
      'store-search': { searchEngine: { custom: [], addList: [], current: 'google' }, version: 1 },
      'store-wallpaper': { mode: 'color', color: '#123456', library: [], index: 0, switchType: 'none', lastSwitch: 0 },
      'store-theme': { active: 'custom-legacy', custom: [custom] },
      'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() },
    });
  });
  const stored = (key) => sw.evaluate(async (name) => (await chrome.storage.local.get(name))[name], key);
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');

  await step('real legacy update preserves every shortcut and migrates them into Main', async () => {
    const names = await page.$$eval('#site-items .icon .icon-name', (elements) => elements.map((element) => element.textContent));
    assert.deepEqual(names, ['Alpha', 'Legacy folder']);
    const workspaces = await stored('store-workspaces');
    assert.equal(workspaces.activeId, 'main');
    assert.equal(workspaces.workspaces.length, 1);
    const snapshot = workspaces.workspaces[0].snapshot;
    assert.equal(snapshot.site.redirectVersion, 'legacy-meta');
    assert.deepEqual(snapshot.site.sites[0][1].children.map((item) => item.name), ['Beta', 'Gamma']);
    assert.equal(snapshot.theme.active, 'custom-legacy');
    assert.equal(snapshot.wallpaper.color, '#123456');
    assert.equal(await page.$eval('#workspace-name', (element) => element.textContent), 'Main');
  });

  await step('workspace create, switch and return neither duplicates nor loses shortcuts', async () => {
    await page.click('#btn-workspaces');
    await page.type('#workspace-name-input', 'Focus');
    await page.click('#workspace-submit');
    await page.waitForFunction(() => document.getElementById('workspace-name').textContent === 'Focus');
    assert.equal((await stored('store-workspaces')).workspaces.length, 2);
    await page.click('#btn-workspaces');
    await page.click('[data-switch-workspace="main"]');
    await page.waitForFunction(() => document.getElementById('workspace-name').textContent === 'Main');
    const names = await page.$$eval('#site-items .icon .icon-name', (elements) => elements.map((element) => element.textContent));
    assert.deepEqual(names, ['Alpha', 'Legacy folder']);
    const main = (await stored('store-workspaces')).workspaces.find((workspace) => workspace.id === 'main');
    assert.equal(main.snapshot.site.sites.flat().length, 2);
  });

  await step('command palette keyboard flow launches a shortcut and records private insight', async () => {
    await page.bringToFront();
    await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control');
    await page.waitForSelector('#overlay-command:not(.hide)');
    await page.type('#command-input', 'Alpha');
    await page.waitForFunction(() => document.querySelector('.command-main strong')?.textContent === 'Alpha');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('overlay-command').classList.contains('hide'));
    await pause(500);
    const insights = await stored('store-insights');
    assert.equal(insights.bySite['site-alpha'].count, 1);
    await page.bringToFront();
  });

  await step('Later Shelf saves a reminder and archives on open', async () => {
    await page.click('#btn-later');
    await page.click('.later-add summary');
    await page.type('#later-page-title', 'Read later');
    await page.type('#later-url', 'https://read-later.example/');
    await page.select('#later-reminder', 'tomorrow');
    await page.click('#later-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelectorAll('.later-row').length === 1);
    let later = await stored('store-later');
    assert.equal(later.items.length, 1);
    assert.ok(later.items[0].remindAt > Date.now());
    await page.click('[data-open-later]');
    await pause(400);
    later = await stored('store-later');
    assert.equal(later.items[0].archived, true);
    await page.bringToFront();
    await page.click('#overlay-later .close');
  });

  await step('wallpaper generates a custom theme and living motion honors reduced motion', async () => {
    await openSettings(page);
    const upload = await page.$('#wp-file');
    await upload.uploadFile(join(root, 'icons', 'icon128.png'));
    await page.waitForSelector('#sec-wallpaper figure');
    await page.click('#wp-generate-theme');
    await page.waitForSelector('.generated-theme');
    assert.equal((await page.$$('.generated-theme')).length, 4);
    await page.click('[data-generated-theme="custom-wallpaper-dark"]');
    await page.waitForSelector('#theme-builder[open]');
    assert.equal(await page.$eval('[name="themeName"]', (element) => element.value), 'Wallpaper Dark');
    await page.click('#theme-save');
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-theme'))['store-theme'].custom.length === 2);
    assert.equal((await stored('store-theme')).custom.length, 2);
    await page.click('#wp-living');
    await page.waitForFunction(() => document.body.dataset.living === 'drift');
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.waitForFunction(() => document.body.dataset.living === 'off');
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.waitForFunction(() => document.body.dataset.living === 'drift');
    await page.click('#wp-living');
  });

  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  let boardPath;
  await step('shareable board exports portable content and merges imports with fresh IDs', async () => {
    await page.click('#board-export');
    boardPath = await waitForFile('newgrid-workspace-');
    const board = JSON.parse(readFileSync(boardPath, 'utf8'));
    assert.equal(board.type, 'newgrid-board');
    assert.equal(board.data.pages.flat().length, 2);
    assert.ok(board.data.wallpaper.library.some((item) => item.source === 'embedded'));
    const input = await page.$('#board-import');
    await input.uploadFile(boardPath);
    await acceptDialog(page);
    await page.waitForFunction(() => document.querySelectorAll('#site-items .page')[0].querySelectorAll(':scope > .items-card > .items-grid > .icon').length === 4);
    const siteStore = await stored('store-site');
    assert.equal(siteStore.sites.flat().length, 4);
    const ids = siteStore.sites.flat().flatMap((item) => [item.uuid, ...(item.children || []).map((child) => child.uuid)]);
    assert.equal(new Set(ids).size, ids.length);
  });

  let backupPath;
  await step('full backup contains every new store', async () => {
    await page.click('#btn-export');
    backupPath = await waitForFile('newgrid-backup-');
    const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
    for (const key of ['store-workspaces', 'store-later', 'store-insights', 'store-site', 'store-theme', 'store-wallpaper']) assert.ok(backup.data[key], key);
    assert.equal(backup.data['store-later'].items[0].archived, true);
    assert.equal(backup.data['store-insights'].bySite['site-alpha'].count, 1);
  });

  await step('full-backup overwrite restores all stores and removes later additions', async () => {
    await sw.evaluate(async () => {
      const current = (await chrome.storage.local.get('store-later'))['store-later'];
      current.items.push({ id: 'marker', title: 'Marker', url: 'https://marker.example/', icon: '', createdAt: 1, remindAt: 0, archived: false, workspaceId: 'main' });
      await chrome.storage.local.set({ 'store-later': current });
    });
    const input = await page.$('#import-file');
    await input.uploadFile(backupPath);
    await page.waitForSelector('#import-preview:not(.hide)');
    await page.click('#import-apply');
    await acceptDialog(page);
    await acceptDialog(page);
    await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
    await page.waitForSelector('#site-items .icon');
    const later = await stored('store-later');
    assert.equal(later.items.length, 1);
    assert.equal(later.items.some((item) => item.id === 'marker'), false);
    assert.equal((await stored('store-workspaces')).workspaces.length, 2);
  });

  await step('full-backup merge adds workspaces without replacing the current grid', async () => {
    await openSettings(page);
    await page.click('input[name="import-mode"][value="merge"]');
    const before = (await stored('store-site')).sites.flat().length;
    const input = await page.$('#import-file');
    await input.uploadFile(backupPath);
    await page.waitForSelector('#import-preview:not(.hide)');
    await page.click('#import-apply');
    await acceptDialog(page);
    await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
    await page.waitForSelector('#site-items .icon');
    assert.equal((await stored('store-workspaces')).workspaces.length, 4);
    assert.equal((await stored('store-site')).sites.flat().length, before);
    assert.equal((await stored('store-later')).items.length, 1);
    assert.equal((await stored('store-insights')).bySite['site-alpha'].count, 2);
  });

  await step('no uncaught runtime errors in the power-feature flows', async () => {
    assert.deepEqual(errors.filter((message) => !message.includes('Failed to load resource') && !message.includes('net::ERR')), []);
  });
} finally {
  await browser.close();
}
if (failures) { console.log(`${failures} step(s) failed`); process.exit(1); }
console.log('e2e power features and migration passed');
