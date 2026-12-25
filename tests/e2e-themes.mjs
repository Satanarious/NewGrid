// End-to-end theme workflow: presets, custom themes, editing and JSON recovery.
import puppeteer from 'puppeteer-core';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-themes-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run'],
});

try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(worker.url()).host;
  const serviceWorker = await worker.worker();
  await pause(600);
  await serviceWorker.evaluate(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ 'newgrid-defaults-imported': true, 'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() } });
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#site-items .icon');
  await page.click('#btn-settings');
  await page.waitForSelector('#sec-themes [data-theme]');

  const presetCount = await page.$$eval('#sec-themes [data-theme]', (elements) => elements.length);
  assert.ok(presetCount >= 10, 'at least ten presets are rendered');
  console.log(`ok   ${presetCount} theme presets rendered`);

  await page.click('[data-theme="ocean"]');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'ocean');
  let stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-theme'))['store-theme']);
  assert.equal(stored.active, 'ocean');
  const oceanWallpaper = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-wallpaper'))['store-wallpaper']);
  assert.equal(oceanWallpaper.color, '#0e2230');
  console.log('ok   preset applies and persists with solid wallpaper');

  await page.click('#theme-builder > summary');
  await page.type('#theme-form [name="themeName"]', 'Browser Test Theme');
  await page.$eval('#theme-form [name="canvas"]', (input) => {
    input.value = '#102030';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'custom-preview');
  await page.click('#theme-save');
  await page.waitForFunction(() => document.documentElement.dataset.theme.startsWith('custom-') && document.documentElement.dataset.theme !== 'custom-preview');
  stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-theme'))['store-theme']);
  assert.equal(stored.custom.length, 1);
  assert.equal(stored.custom[0].name, 'Browser Test Theme');
  const customId = stored.custom[0].id;
  console.log('ok   custom theme previews, saves and applies');

  await page.click(`[data-edit-theme="${customId}"]`);
  await page.$eval('#theme-form [name="themeName"]', (input) => { input.value = ''; });
  await page.type('#theme-form [name="themeName"]', 'Edited Test Theme');
  await page.click('#theme-save');
  await page.waitForFunction(() => document.querySelector('#sec-themes [data-theme].active .theme-name')?.textContent === 'Edited Test Theme');
  stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-theme'))['store-theme']);
  assert.equal(stored.custom[0].name, 'Edited Test Theme');
  console.log('ok   custom theme can be edited');

  await page.evaluate(() => {
    window.__exportedThemes = [];
    const original = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      if (blob.type === 'application/json') blob.text().then((text) => window.__exportedThemes.push(text));
      return original(blob);
    };
  });
  await page.click('#theme-export');
  await page.waitForFunction(() => window.__exportedThemes.length === 1);
  const themeExport = await page.evaluate(() => window.__exportedThemes[0]);
  const themePayload = JSON.parse(themeExport);
  assert.equal(themePayload.type, 'newgrid-themes');
  assert.equal(themePayload.data.custom[0].id, customId);
  console.log('ok   standalone theme export contains the custom palette');

  await page.click(`[data-delete-theme="${customId}"]`);
  await page.click('#overlay-confirm .confirm-ok');
  await page.waitForFunction((id) => !document.querySelector(`[data-theme="${id}"]`), {}, customId);
  await page.$eval('#theme-import-file', (input, text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'themes.json', { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, themeExport);
  await page.waitForFunction((id) => document.documentElement.dataset.theme === id, {}, customId);
  stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-theme'))['store-theme']);
  assert.equal(stored.custom.length, 1);
  console.log('ok   standalone theme import restores and applies the palette');

  await page.evaluate(() => { window.__fullBackups = window.__exportedThemes; window.__exportedThemes = []; });
  await page.evaluate(() => document.querySelector('#sec-backup').scrollIntoView());
  await page.click('#btn-export');
  await page.waitForFunction(() => window.__exportedThemes.length === 1);
  const fullBackup = await page.evaluate(() => window.__exportedThemes[0]);
  assert.equal(JSON.parse(fullBackup).data['store-theme'].custom[0].id, customId);
  console.log('ok   full backup contains themes');

  await page.evaluate(() => document.querySelector('#sec-themes').scrollIntoView());
  await page.click(`[data-delete-theme="${customId}"]`);
  await page.click('#overlay-confirm .confirm-ok');
  await page.waitForFunction((id) => !document.querySelector(`[data-theme="${id}"]`), {}, customId);
  await page.click('input[name="import-mode"][value="merge"]');
  await page.$eval('#import-file', (input, text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'backup.json', { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, fullBackup);
  await page.waitForSelector('#import-preview:not(.hide)');
  await page.click('#import-apply');
  await page.waitForSelector('#overlay-confirm:not(.hide) .confirm-ok');
  const navigation = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await page.click('#overlay-confirm .confirm-ok');
  await navigation;
  await page.waitForSelector('#site-items .icon');
  stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-theme'))['store-theme']);
  assert.equal(stored.custom.length, 1);
  assert.equal(stored.custom[0].id, customId);
  console.log('ok   full-backup merge restores deleted custom themes');

  assert.deepEqual(errors.filter((error) => !error.includes('Failed to load resource')), []);
  console.log('ok   no uncaught page errors');
  console.log('e2e themes passed');
} finally {
  await browser.close();
}
