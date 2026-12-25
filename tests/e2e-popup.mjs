// End-to-end current-site popup workflow: detection, editing, icons and grid persistence.
import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const reviewDir = join(root, '.impeccable', 'review');
mkdirSync(reviewDir, { recursive: true });
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const favicon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZrXcAAAAASUVORK5CYII=';
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-popup-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run', '--no-default-browser-check'],
});

async function setInput(page, selector, value) {
  await page.$eval(selector, (input) => { input.value = ''; });
  await page.type(selector, value);
}

try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(worker.url()).host;
  const serviceWorker = await worker.worker();
  await new Promise((resolve) => setTimeout(resolve, 600));
  await serviceWorker.evaluate(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({
      'newgrid-defaults-imported': true,
      'store-theme': { active: 'ocean', custom: [] },
    });
  });

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 420, height: 720, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((detectedFavicon) => {
    chrome.tabs.query = async () => [{
      title: 'Example Site',
      url: 'https://example.com/docs',
      favIconUrl: detectedFavicon,
    }];
  }, favicon);
  const popupUrl = `chrome-extension://${extensionId}/popup/popup.html`;
  await page.goto(popupUrl, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.querySelector('#name').value === 'Example Site' && !document.querySelector('#preview-image').classList.contains('hide'));

  assert.equal(await page.$eval('#url', (input) => input.value), 'https://example.com/docs');
  assert.equal(await page.$eval('#icon-url', (input) => input.value), favicon);
  assert.equal(await page.$eval('#icon-letter', (input) => input.value), 'E');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--theme-accent').trim()), '#6bd9e8');
  assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
  await page.screenshot({ path: join(reviewDir, 'popup-current-site.png') });
  console.log('ok   active tab name, URL and favicon are auto-filled; active theme applies');

  await setInput(page, '#name', 'Edited Example');
  assert.equal(await page.$eval('#icon-letter', (input) => input.value), 'E');
  await page.click('#add-button');
  await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'success');
  let stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site']);
  let item = stored.sites.flat().find((site) => site.name === 'Edited Example');
  assert.ok(item, 'edited shortcut was saved');
  assert.equal(item.target, 'https://example.com/docs');
  assert.equal(item.bgType, 'image');
  assert.equal(item.iconEdit.src, favicon);
  assert.equal(item.iconEdit.linked, true);
  assert.equal(item.bgText, 'E');
  console.log('ok   edited shortcut saves to the existing grid with its detected icon');

  const grid = await browser.newPage();
  grid.on('pageerror', (error) => errors.push(error.message));
  await grid.setViewport({ width: 1280, height: 800 });
  await grid.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'networkidle0' });
  await grid.waitForSelector('#site-items .icon');
  assert.equal(await grid.$eval('#site-items .icon-name', (element) => element.textContent), 'Edited Example');
  assert.equal(await grid.$eval('#site-items .pic', (image) => image.src), favicon);
  await grid.close();
  console.log('ok   saved shortcut and image render on the new-tab grid');

  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#duplicate-note:not(.hide)');
  assert.equal(await page.$eval('#add-button span', (element) => element.textContent), 'Update existing shortcut');
  await page.click('#duplicate-copy');
  assert.equal(await page.$eval('#add-button span', (element) => element.textContent), 'Add to NewGrid');
  console.log('ok   duplicate URL offers both in-place update and explicit copy');

  await setInput(page, '#name', 'Uploaded Icon');
  await setInput(page, '#url', 'https://upload.example/');
  const upload = await page.$('#icon-file');
  await upload.uploadFile(join(root, 'icons', 'icon128.png'));
  await page.waitForFunction(() => document.querySelector('#preview-image').src.startsWith('data:image/png'));
  await page.click('#add-button');
  await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'success');
  stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site']);
  item = stored.sites.flat().find((site) => site.name === 'Uploaded Icon');
  assert.ok(item.iconEdit.src.startsWith('data:image/png'));
  assert.ok(item.iconEdit.natW <= 512 && item.iconEdit.natH <= 512);
  assert.ok(item.iconEdit.natW > 0 && item.iconEdit.natH > 0);
  console.log('ok   local image upload is resized, stored locally and saved');

  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.querySelector('#name').value === 'Example Site');
  await setInput(page, '#name', 'Letter Shortcut');
  await setInput(page, '#url', 'https://letters.example/');
  await page.click('#use-letter');
  await setInput(page, '#icon-letter', 'LS');
  await page.$eval('#bg-color', (input) => {
    input.value = '#356fc4';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.$eval('#preview-letter', (element) => element.textContent), 'LS');
  assert.ok(await page.$eval('#preview-image', (element) => element.classList.contains('hide')));
  await page.click('#add-button');
  await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'success');
  stored = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site']);
  item = stored.sites.flat().find((site) => site.name === 'Letter Shortcut');
  assert.equal(item.bgType, 'color');
  assert.equal(item.bgColor, '#356fc4');
  assert.equal(item.bgText, 'LS');
  assert.equal(item.iconEdit, undefined);
  assert.equal(stored.sites.flat().length, 3);
  console.log('ok   custom letters and tile colour save without an image payload');

  await setInput(page, '#name', 'Later from popup');
  await setInput(page, '#url', 'https://later-popup.example/');
  await page.select('#popup-later-reminder', 'next-week');
  await page.click('#later-button');
  await page.waitForFunction(() => document.querySelector('#later-button').textContent === 'Saved for later');
  const later = await serviceWorker.evaluate(async () => (await chrome.storage.local.get('store-later'))['store-later']);
  assert.equal(later.items.length, 1);
  assert.equal(later.items[0].title, 'Later from popup');
  assert.equal(later.items[0].url, 'https://later-popup.example/');
  assert.ok(later.items[0].remindAt > Date.now());
  assert.equal(later.items[0].archived, false);
  console.log('ok   popup saves the current page to Later Shelf with a reminder');

  assert.deepEqual(errors.filter((error) => !error.includes('Failed to load resource')), []);
  console.log('ok   no uncaught popup or grid errors');
  console.log('e2e popup passed');
} finally {
  await browser.close();
}
