import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = join(root, 'tests', 'artifacts');
mkdirSync(artifacts, { recursive: true });
const downloads = mkdtempSync(join(tmpdir(), 'newgrid-expansion-downloads-'));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true, userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-expansion-')), args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run', '--no-default-browser-check'] });
let failures = 0;
let errorsRef = [];
let activePage = null;
const step = async (name, fn) => { try { await fn(); console.log(`ok   ${name}`); } catch (error) { failures++; console.log(`FAIL ${name}\n     ${error.stack || error.message}`); if (activePage) console.log('Current page:', activePage.url()); if (errorsRef.length) console.log('Browser errors:', errorsRef); if (failures >= 3) throw error; } };
async function acceptDialog(page) { await page.waitForSelector('#overlay-confirm:not(.hide)'); await page.click('#overlay-confirm .confirm-ok'); await pause(120); }
async function openSettings(page) { if (!await page.$eval('#drawer', (element) => element.classList.contains('open'))) await page.click('#btn-settings'); await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open')); await pause(450); }
async function closeSettings(page) { if (await page.$eval('#drawer', (element) => element.classList.contains('open'))) { await pause(450); await page.click('#drawer .close'); } await pause(450); }
async function waitForFile(prefix) { for (let index = 0; index < 80; index++) { const name = readdirSync(downloads).find((file) => file.startsWith(prefix) && file.endsWith('.json')); if (name) return join(downloads, name); await pause(100); } throw new Error(`Download ${prefix} did not finish`); }

try {
  const workerTarget = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(workerTarget.url()).host;
  const worker = await workerTarget.worker();
  await pause(600);
  await worker.evaluate(async () => {
    await chrome.storage.local.clear();
    const site = (index) => ({ id: `siteId-${index}`, uuid: `site-${index}`, name: `Site ${String(index).padStart(2, '0')}`, target: `https://site${index}.example/`, type: 'web', bgType: 'color', bgColor: '#4a90e2', bgText: 'S', updatetime: 1 });
    const folder = { id: 'folderId-tools', uuid: 'folder-tools', name: 'Tools', children: [site(90), site(91)], updatetime: 1 };
    await chrome.storage.local.set({
      'store-site': { sites: [[...Array.from({ length: 18 }, (_, index) => site(index + 1)), folder, site(92), site(93)]], redirectVersion: 'legacy', updatedIconVersion: '11.0.41' },
      'store-setting': { setting: { view: { pagin: true } } },
      'store-search': { searchEngine: { current: 'google', custom: [], addList: [] }, version: 1 },
      'store-wallpaper': { mode: 'color', color: '#123456', library: [] },
      'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() },
    });
  });
  const stored = (key) => worker.evaluate(async (name) => (await chrome.storage.local.get(name))[name], key);
  const page = await browser.newPage();
  activePage = page;
  const errors = [];
  errorsRef = errors;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });

  await step('legacy data gains every new model without losing shortcuts or folders', async () => {
    const site = await stored('store-site');
    assert.equal(site.sites.flat().length, 21);
    assert.equal(site.sites[0].find((item) => item.id === 'folderId-tools').children.length, 2);
    const search = await stored('store-search');
    assert.ok(search.bangs.length >= 4);
    const setting = (await stored('store-setting')).setting;
    assert.equal(setting.motion.speed, 1);
    assert.deepEqual(setting.commands.custom, []);
  });

  await step('Motion Lab saves speed, intensity, low power and runs a preview', async () => {
    await openSettings(page);
    await page.select('#set-layout-easing', 'portal_warp');
    await page.$eval('#set-motion-speed', (element) => { element.value = '1.5'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.$eval('#set-motion-intensity', (element) => { element.value = '0.75'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.click('#motion-preview');
    await page.waitForSelector('#site-items[data-animation="portal_warp"]');
    await page.click('#set-motion-lowPower');
    await page.click('#motion-preview');
    assert.equal(await page.$eval('body', (element) => element.classList.contains('low-power')), true);
    await page.click('#set-motion-lowPower');
    const setting = (await stored('store-setting')).setting;
    assert.equal(setting.motion.speed, 1.5);
    assert.equal(setting.motion.intensity, 0.75);
  });

  await step('page identity appears in pager and command navigation', async () => {
    await page.$eval('#page-name-setting', (element) => { element.value = 'Daily tools'; });
    await page.click('#page-identity-save');
    await page.waitForFunction(() => document.getElementById('page-label').textContent === 'Daily tools');
    const site = await stored('store-site');
    assert.equal(site.pageMeta[0].name, 'Daily tools');
    await closeSettings(page);
    await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control');
    await page.type('#command-input', 'Daily tools');
    await page.waitForFunction(() => [...document.querySelectorAll('.command-main strong')].some((element) => element.textContent === 'Daily tools'));
    await page.keyboard.press('Escape');
  });

  await step('multi-select, duplicate and Undo preserve exact grid content', async () => {
    const before = (await stored('store-site')).sites.flat().length;
    await page.click('#btn-select');
    await page.click('#site-items .page[data-active="true"] .icon[data-index="0"]');
    await page.click('#site-items .page[data-active="true"] .icon[data-index="1"]');
    await page.click('[data-selection-action="duplicate"]');
    await page.waitForFunction(async (count) => (await chrome.storage.local.get('store-site'))['store-site'].sites.flat().length === count + 2, {}, before);
    await page.click('#undo-button');
    await page.waitForFunction(async (count) => (await chrome.storage.local.get('store-site'))['store-site'].sites.flat().length === count, {}, before);
  });

  await step('keyboard editing supports movement, editing and opening focus', async () => {
    const first = await page.$eval('#site-items .page[data-active="true"] .icon[data-index="0"]', (element) => element.dataset.id);
    await page.focus('#site-items .page[data-active="true"] .icon[data-index="0"]');
    await page.keyboard.down('Alt'); await page.keyboard.press('ArrowRight'); await page.keyboard.up('Alt');
    await page.waitForFunction(async (id) => (await chrome.storage.local.get('store-site'))['store-site'].sites[0][1].id === id, {}, first);
    await page.keyboard.press('e');
    await page.waitForSelector('#overlay-editor:not(.hide)');
    await page.click('#overlay-editor .cancel');
  });

  await step('paste and URL drop add directly to the grid and folders', async () => {
    const before = (await stored('store-site')).sites.flat().length;
    await page.evaluate(() => {
      const transfer = new DataTransfer(); transfer.setData('text/plain', 'https://pasted.example/path');
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(async (count) => (await chrome.storage.local.get('store-site'))['store-site'].sites.flat().length === count + 1, {}, before);
    await page.evaluate(() => {
      const transfer = new DataTransfer(); transfer.setData('text/uri-list', 'https://dropped.example/');
      document.querySelector('.icon[data-id="folderId-tools"]').dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-site'))['store-site'].sites.flat().find((item) => item.id === 'folderId-tools').children.length === 3);
  });

  await step('custom theme editor saves font, grid text, contrast and safe CSS', async () => {
    await openSettings(page);
    await page.click('#theme-builder summary');
    await page.type('[name="themeName"]', 'Expansion Theme');
    await page.select('[name="font"]', 'Georgia');
    await page.$eval('[name="customCss"]', (element) => { element.value = '.icon-name { letter-spacing: 0.04em; }'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.match(await page.$eval('#theme-contrast', (element) => element.textContent), /Grid text:/);
    await page.click('#theme-save');
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-theme'))['store-theme'].custom.some((theme) => theme.name === 'Expansion Theme'));
    const theme = (await stored('store-theme')).custom.find((item) => item.name === 'Expansion Theme');
    assert.equal(theme.font, 'Georgia');
    assert.match(theme.customCss, /letter-spacing/);
  });

  await step('wallpaper focal crop and day/night schedule persist', async () => {
    const upload = await page.$('#wp-file');
    await upload.uploadFile(join(root, 'icons', 'icon128.png'));
    await page.waitForSelector('#sec-wallpaper figure');
    await page.$eval('#wp-fx', (element) => { element.value = '72'; element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-wallpaper'))['store-wallpaper'].library[0].fx === 72);
    await page.waitForSelector('#wp-schedule-enabled');
    await page.click('#sec-wallpaper .schedule-panel summary');
    await page.click('#wp-schedule-enabled');
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-wallpaper'))['store-wallpaper'].schedule.enabled === true);
    assert.equal((await stored('store-wallpaper')).schedule.dayId, (await stored('store-wallpaper')).library[0].id);
  });

  await step('search bangs, recents and shortcut suggestions work together', async () => {
    await page.type('#bang-form [name="trigger"]', 'docs');
    await page.type('#bang-form [name="template"]', 'https://docs.example/search?q=%s');
    await page.click('#bang-form button[type="submit"]');
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-search'))['store-search'].bangs.some((bang) => bang.trigger === 'docs'));
    await closeSettings(page);
    await page.click('#search-input');
    await page.type('#search-input', 'Site 01');
    await page.waitForSelector('.search-suggestion[data-kind="shortcut"]');
    await page.keyboard.down('Control');
    await page.click('.search-suggestion[data-kind="shortcut"]');
    await page.keyboard.up('Control');
    await pause(250);
    await page.bringToFront();
    await page.click('#search-input');
    await page.evaluate(() => { document.getElementById('search-input').value = ''; });
    await page.type('#search-input', '!docs local');
    await page.waitForFunction(() => document.querySelector('.search-suggestion strong')?.textContent.includes('!docs'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-search'))['store-search'].recent.includes('!docs local'));
    await page.bringToFront();
  });

  await step('smart page and weekly insights use actual local launch counts', async () => {
    await openSettings(page);
    await page.click('#set-insightsView-smartPage');
    await page.waitForSelector('#site-items [data-smart="true"]');
    assert.ok((await stored('store-insights')).bySite['site-1'].count >= 1);
    await page.click('#set-insightsView-smartPage');
    await closeSettings(page);
    await page.click('#btn-insights');
    await page.waitForSelector('#overlay-insights:not(.hide)');
    assert.match(await page.$eval('#insight-metrics', (element) => element.textContent), /Versus previous week/);
    await page.click('#overlay-insights .close');
  });

  await step('Later Shelf supports notes, tags, search, pinning and snooze', async () => {
    await page.click('#btn-later');
    await page.click('.later-add summary');
    await page.type('#later-page-title', 'Design research');
    await page.type('#later-url', 'https://research.example/');
    await page.type('#later-tags', 'design, reading');
    await page.type('#later-note', 'Review the interaction details.');
    await page.click('#later-form button[type="submit"]');
    await page.waitForSelector('.later-row');
    await page.click('[data-pin-later]');
    await page.waitForSelector('.later-row.pinned');
    await page.type('#later-search', 'design');
    assert.equal(await page.$$eval('.later-row', (rows) => rows.length), 1);
    await page.$eval('#later-search', (element) => { element.value = 'no-match'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.match(await page.$eval('#later-list', (element) => element.textContent), /No matching pages/);
    await page.$eval('#later-search', (element) => { element.value = ''; element.dispatchEvent(new Event('input', { bubbles: true })); });
    const id = (await stored('store-later')).items[0].id;
    await worker.evaluate(async (key) => { const value = (await chrome.storage.local.get('store-later'))['store-later']; value.items.find((item) => item.id === key).remindAt = Date.now() - 1000; await chrome.storage.local.set({ 'store-later': value }); }, id);
    await page.waitForSelector('[data-snooze-later]');
    await page.click('[data-snooze-later]');
    await page.waitForFunction(async (key) => (await chrome.storage.local.get('store-later'))['store-later'].items.find((item) => item.id === key).remindAt > Date.now(), {}, id);
    await page.click('#overlay-later .close');
  });

  await step('custom command chains execute page navigation followed by settings', async () => {
    await openSettings(page);
    await page.type('#custom-command-name', 'Second page and settings');
    await page.select('#custom-step-type', 'page');
    await page.type('#custom-step-value', '2');
    await page.click('#custom-step-add');
    await pause(500);
    await page.select('#custom-step-type', 'settings');
    await page.click('#custom-step-add');
    await pause(500);
    await page.click('#custom-command-form button[type="submit"]');
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-setting'))['store-setting'].setting.commands.custom.length === 1);
    await closeSettings(page);
    await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control');
    await page.type('#command-input', 'Second page and settings');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
    assert.equal(await page.$eval('#site-dots .dot.active', (element) => element.dataset.goto), '1');
    await closeSettings(page);
  });

  await step('tab sessions save, restore and delete locally with tab access', async () => {
    // Headless Chromium leaves native optional-permission bubbles unresolved.
    // Stub only that browser prompt and its protected query response; session
    // normalization, storage, window creation and deletion use the real code.
    await page.evaluate(() => {
      window.__sessionTestQuery = chrome.tabs.query;
      window.__sessionTestPermission = chrome.permissions.request;
      chrome.permissions.request = async () => true;
      chrome.tabs.query = async () => [
        { title: 'Research', url: 'https://session-one.example/' },
        { title: 'Documentation', url: 'https://session-two.example/' },
        { title: 'Internal', url: 'chrome://extensions/' },
      ];
    });
    await page.click('#btn-sessions');
    await pause(250);
    await page.type('#session-name', 'Expansion session');
    await page.click('#session-form button');
    await page.waitForSelector('.session-row', { timeout: 15000 });
    assert.equal((await stored('store-tab-sessions')).items.length, 1);
    assert.equal((await stored('store-tab-sessions')).items[0].tabs.length, 2);
    await page.evaluate(() => {
      chrome.tabs.query = window.__sessionTestQuery;
      chrome.permissions.request = window.__sessionTestPermission;
      delete window.__sessionTestQuery;
      delete window.__sessionTestPermission;
    });
    await page.click('[data-open-session]');
    await pause(500);
    await page.click('[data-delete-session]');
    await acceptDialog(page);
    await page.waitForFunction(async () => (await chrome.storage.local.get('store-tab-sessions'))['store-tab-sessions'].items.length === 0);
    await page.click('#overlay-sessions .close');
  });

  await step('restore points and full backup include the new stores', async () => {
    await openSettings(page);
    await page.click('#btn-restore-point');
    await page.waitForSelector('.restore-point');
    await page.click('#btn-export');
    const path = await waitForFile('newgrid-backup-');
    const backup = JSON.parse(readFileSync(path, 'utf8'));
    for (const key of ['store-site', 'store-workspaces', 'store-theme', 'store-wallpaper', 'store-later', 'store-insights', 'store-tab-sessions']) assert.ok(backup.data[key], key);
    assert.ok(backup.data['store-setting'].setting.commands.custom.length === 1);
  });

  await step('selective import preview applies only chosen categories', async () => {
    const files = readdirSync(downloads).filter((file) => file.startsWith('newgrid-backup-'));
    const path = join(downloads, files[0]);
    const input = await page.$('#import-file');
    await input.uploadFile(path);
    await page.waitForSelector('#import-preview:not(.hide)');
    await page.$$eval('#import-preview input[type="checkbox"]', (inputs) => { for (const input of inputs) input.checked = input.value === 'later'; });
    await page.click('#import-apply');
    await acceptDialog(page);
    await acceptDialog(page);
    await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
    await page.waitForSelector('#site-items .icon');
    assert.equal((await stored('store-later')).items[0].title, 'Design research');
    assert.equal((await stored('store-setting')).setting.commands.custom.length, 1);
  });

  await step('discovery center is searchable and release highlights remain replayable', async () => {
    await page.click('#btn-help');
    await page.waitForSelector('#overlay-discovery:not(.hide)');
    await page.type('#discovery-search', 'session');
    assert.equal(await page.$$eval('.discovery-card', (cards) => cards.length), 1);
    await page.click('#replay-release');
    await page.waitForSelector('#overlay-release.is-open');
    await page.click('#release-done');
    await pause(250);
  });

  await step('popup targets another workspace and updates a duplicate with a custom icon', async () => {
    await page.click('#btn-workspaces');
    await page.type('#workspace-name-input', 'Secondary');
    await page.click('#workspace-submit');
    await page.waitForFunction(() => document.getElementById('workspace-name').textContent === 'Secondary');
    await page.click('#btn-workspaces');
    await page.click('[data-switch-workspace="main"]');
    await page.waitForFunction(() => document.getElementById('workspace-name').textContent === 'Main');
    const secondaryCount = (await stored('store-workspaces')).workspaces.find((workspace) => workspace.name === 'Secondary').snapshot.site.sites.flat().length;
    const popup = await browser.newPage();
    popup.on('pageerror', (error) => errors.push(error.message));
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
    await popup.waitForSelector('#target-workspace option');
    await popup.select('#target-workspace', (await stored('store-workspaces')).workspaces.find((workspace) => workspace.name === 'Secondary').id);
    await popup.$eval('#name', (element) => { element.value = 'Popup shortcut'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    await popup.$eval('#url', (element) => { element.value = 'https://popup.example/'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    const upload = await popup.$('#icon-file');
    await upload.uploadFile(join(root, 'icons', 'icon128.png'));
    await popup.waitForFunction(() => !document.getElementById('icon-zoom-label').classList.contains('hide'));
    await popup.$eval('#icon-zoom', (element) => { element.value = '1.5'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    await popup.click('#add-button');
    await popup.waitForFunction(() => document.getElementById('status').textContent.includes('added'));
    let secondary = (await stored('store-workspaces')).workspaces.find((workspace) => workspace.name === 'Secondary');
    assert.equal(secondary.snapshot.site.sites.flat().length, secondaryCount + 1);
    assert.ok(secondary.snapshot.site.sites.flat().find((item) => item.name === 'Popup shortcut')?.iconEdit.zoom === 1.5);
    await popup.reload({ waitUntil: 'domcontentloaded' });
    await popup.select('#target-workspace', secondary.id);
    await popup.$eval('#name', (element) => { element.value = 'Popup updated'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    await popup.$eval('#url', (element) => { element.value = 'https://popup.example/'; element.dispatchEvent(new Event('input', { bubbles: true })); });
    await popup.waitForSelector('#duplicate-note:not(.hide)');
    await popup.click('#add-button');
    await popup.waitForFunction(() => document.getElementById('status').textContent.includes('updated'));
    secondary = (await stored('store-workspaces')).workspaces.find((workspace) => workspace.name === 'Secondary');
    assert.equal(secondary.snapshot.site.sites.flat().length, secondaryCount + 1);
    assert.equal(secondary.snapshot.site.sites.flat().find((item) => item.target === 'https://popup.example/')?.name, 'Popup updated');
    await popup.close();
  });

  await step('desktop and mobile layouts render without runtime errors', async () => {
    await page.bringToFront();
    await closeSettings(page);
    await page.screenshot({ path: join(artifacts, 'expansion-desktop.png') });
    await page.setViewport({ width: 390, height: 844 });
    await pause(300);
    await page.screenshot({ path: join(artifacts, 'expansion-mobile.png') });
    assert.deepEqual(errors.filter((message) => !message.includes('Failed to load resource') && !message.includes('net::ERR')), []);
  });
} finally {
  await browser.close();
}
if (failures) { console.log(`${failures} expansion step(s) failed`); process.exit(1); }
console.log('All expansion workflows passed');
