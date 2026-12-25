// Verifies that a desktop backup receives a usable phone presentation without
// rewriting its shortcuts, page capacity, layout settings or desktop rendering.
import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = join(root, 'tests', 'artifacts');
mkdirSync(artifacts, { recursive: true });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-mobile-layout-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run', '--no-default-browser-check'],
});

try {
  const workerTarget = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(workerTarget.url()).host;
  const worker = await workerTarget.worker();
  await pause(500);
  await worker.evaluate(async () => {
    await chrome.storage.local.clear();
    const site = (index) => ({
      id: `siteId-${index}`, uuid: `site-${index}`, name: `Shortcut ${String(index).padStart(2, '0')}`,
      target: `https://site${index}.example/`, type: 'web', bgType: 'color', bgColor: '#4a90e2', bgText: 'S', updatetime: 1,
    });
    await chrome.storage.local.set({
      'store-site': { sites: [Array.from({ length: 60 }, (_, index) => site(index + 1))] },
      'store-setting': { setting: { layout: { custom: true, row: 6, col: 10, colGap: 160, rowGap: -160 }, search: { scale: 4 }, font: { size: 30 }, view: { scaleMain: 1.4, pagin: true } } },
      'store-search': { searchEngine: { current: 'google', custom: [], addList: [] }, version: 1 },
      'store-wallpaper': { mode: 'color', color: '#171c2b', library: [] },
      'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() },
    });
  });

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  assert.equal(await page.$$eval('#site-items .page[data-page="0"] .icon', (icons) => icons.length), 60);
  assert.equal(await page.$eval('html', (element) => element.style.getPropertyValue('--icon-col')), '10');

  const storedSetting = () => worker.evaluate(async () => (await chrome.storage.local.get('store-setting'))['store-setting'].setting);
  const original = await storedSetting();
  assert.equal(original.layout.row, 6);
  assert.equal(original.layout.col, 10);
  assert.equal(original.layout.colGap, 160);
  assert.equal(original.layout.rowGap, -160);

  await page.setViewport({ width: 390, height: 844 });
  await pause(400);
  const mobile = await page.evaluate(() => {
    const active = document.querySelector('.page[data-active="true"]');
    const icons = [...active.querySelectorAll('.icon')];
    const bounds = active.getBoundingClientRect();
    const tiles = icons.map((icon) => {
      const rect = icon.querySelector('.icon-content').getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width };
    });
    const tabs = document.getElementById('type-tabs');
    return {
      compact: document.body.classList.contains('compact-grid'),
      columns: document.documentElement.style.getPropertyValue('--icon-col'),
      rows: document.documentElement.style.getPropertyValue('--icon-row'),
      zoom: document.documentElement.style.getPropertyValue('--scale-main'),
      searchScale: document.documentElement.style.getPropertyValue('--search-scale'),
      tiles,
      activeLeft: bounds.left,
      activeRight: bounds.right,
      scrollHeight: active.scrollHeight,
      clientHeight: active.clientHeight,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      tabsOverflow: getComputedStyle(tabs).overflowX,
    };
  });
  assert.equal(mobile.compact, true);
  assert.equal(mobile.columns, '4');
  assert.equal(mobile.rows, '15');
  assert.equal(mobile.zoom, '1');
  assert.equal(mobile.searchScale, '1.2');
  assert.equal(mobile.tiles.length, 60);
  assert.ok(mobile.tiles.every((tile) => tile.width >= 47.5 && tile.width <= 88.5), 'phone tiles must remain readable');
  assert.ok(mobile.tiles.every((tile) => tile.left >= mobile.activeLeft - 1 && tile.right <= mobile.activeRight + 1), 'phone tiles overflow horizontally');
  assert.ok(mobile.scrollHeight > mobile.clientHeight, 'the large imported page should scroll vertically');
  assert.ok(mobile.documentWidth <= mobile.viewportWidth, 'the mobile document overflows horizontally');
  assert.equal(mobile.tabsOverflow, 'auto');
  await page.screenshot({ path: join(artifacts, 'mobile-import-phone.png') });

  const finalVisible = await page.evaluate(() => {
    const active = document.querySelector('.page[data-active="true"]');
    active.scrollTop = active.scrollHeight;
    const bounds = active.getBoundingClientRect();
    const last = active.querySelector('.icon:last-of-type').getBoundingClientRect();
    return last.top >= bounds.top && last.bottom <= bounds.bottom + 1;
  });
  assert.equal(finalVisible, true, 'the final imported shortcut is not reachable by vertical scrolling');
  await page.screenshot({ path: join(artifacts, 'mobile-import-phone-scrolled.png') });

  const afterMobile = await storedSetting();
  assert.deepEqual(afterMobile.layout, original.layout);
  assert.equal(afterMobile.view.scaleMain, 1.4);
  assert.equal(afterMobile.search.scale, 4);
  assert.equal(afterMobile.font.size, 30);
  const storedSites = await worker.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site'].sites);
  assert.equal(storedSites.length, 1);
  assert.equal(storedSites[0].length, 60);

  await page.setViewport({ width: 1440, height: 900 });
  await pause(400);
  assert.equal(await page.$eval('html', (element) => element.style.getPropertyValue('--icon-col')), '10');
  assert.equal(await page.$eval('html', (element) => element.style.getPropertyValue('--icon-row')), '6');
  assert.equal(await page.$eval('body', (element) => element.classList.contains('compact-grid')), false);
  assert.deepEqual((await storedSetting()).layout, original.layout);
  assert.deepEqual(errors.filter((message) => !message.includes('Failed to load resource') && !message.includes('net::ERR')), []);
  console.log('ok   60 imported shortcuts remain on one stored page');
  console.log('ok   phone tiles are readable, contained and vertically reachable');
  console.log('ok   search categories and phone scaling do not overflow the page');
  console.log('ok   desktop layout and backup values remain byte-equivalent after resizing');
  console.log('mobile import layout e2e passed with no runtime errors');
} finally {
  await browser.close();
}
