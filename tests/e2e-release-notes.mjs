// Verifies the combined 1.2.0 + 1.1.0 release tour in a real Chromium extension profile.
// Run: node tests/e2e-release-notes.mjs
import puppeteer from 'puppeteer-core';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { RELEASE_VERSION, PREVIOUS_RELEASE_VERSION, RELEASE_SEEN_KEY } from '../newtab/js/release-notes.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const screenshots = join(root, 'screenshots');
mkdirSync(screenshots, { recursive: true });
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-release-notes-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run', '--no-default-browser-check'],
});

try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(worker.url()).host;
  const serviceWorker = await worker.worker();
  await pause(700);
  await serviceWorker.evaluate(async ({ key, previousVersion }) => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({
      'newgrid-defaults-imported': true,
      'store-site': { sites: [[{ id: 'siteId-existing', uuid: 'site-existing', name: 'Existing shortcut', target: 'https://example.com/', type: 'web', bgType: 'color', bgColor: '#4a90e2', bgText: 'E', updatetime: 1 }]] },
      [key]: { version: previousVersion, seenAt: 1 },
    });
  }, { key: RELEASE_SEEN_KEY, previousVersion: PREVIOUS_RELEASE_VERSION });

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#overlay-release.is-open', { visible: true, timeout: 10000 });

  const titles = await page.$$eval('.release-feature h4', (elements) => elements.map((element) => element.textContent));
  assert.deepEqual(titles, [
    'Fluid grid rearranging', '19 cinematic page turns', 'Motion Lab', 'Power editing and Undo', 'Smarter search and commands', 'Recovery and tab sessions',
    'Workspaces', 'Command palette', 'Later Shelf', 'Living wallpapers', 'Themes from your wallpaper', 'Private launch insights', 'Shareable boards',
  ]);
  assert.deepEqual(await page.$$eval('.release-group-head > span', (elements) => elements.map((element) => element.textContent)), [`New in ${RELEASE_VERSION}`, `Also in ${PREVIOUS_RELEASE_VERSION}`]);
  assert.equal(await page.$eval('#release-title', (element) => element.textContent.includes('new rhythm.')), true);
  const seen = await serviceWorker.evaluate(async (key) => (await chrome.storage.local.get(key))[key], RELEASE_SEEN_KEY);
  assert.equal(seen.version, RELEASE_VERSION);
  assert.ok(seen.seenAt > 1);
  assert.equal(await page.$eval('#site-items .icon-name', (element) => element.textContent), 'Existing shortcut');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'release-close');
  console.log('ok   update opens the combined 13-highlight tour and records the release once');

  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'release-done');
  await page.keyboard.down('Shift');
  await page.keyboard.press('Tab');
  await page.keyboard.up('Shift');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'release-close');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('overlay-release').classList.contains('hide'));
  console.log('ok   focus stays inside and Escape dismisses the dialog');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  await pause(400);
  assert.equal(await page.$eval('#overlay-release', (element) => element.classList.contains('hide')), true);
  console.log('ok   subsequent tabs do not replay a seen release');

  await serviceWorker.evaluate(async (key) => chrome.storage.local.remove(key), RELEASE_SEEN_KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#overlay-release.is-open', { visible: true });
  assert.equal(await page.$$eval('.release-feature', (features) => features.length), 13, 'first install receives both releases');
  await pause(800);
  const desktopScroll = await page.$eval('.release-features', (list) => ({ scrollHeight: list.scrollHeight, clientHeight: list.clientHeight }));
  assert.ok(desktopScroll.scrollHeight > desktopScroll.clientHeight, 'combined tour should have a scrollable feature canvas');
  await page.$eval('.release-features', (list) => { list.scrollTop = list.scrollHeight; });
  await pause(150);
  const previousReachable = await page.$eval('.release-features', (list) => {
    const last = list.querySelector('.release-group.previous .release-feature:last-child').getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    return last.bottom <= bounds.bottom + 1;
  });
  assert.equal(previousReachable, true, 'the final 1.1.0 feature is reachable on desktop');
  await page.$eval('.release-features', (list) => { list.scrollTop = 0; });
  await pause(100);
  await page.screenshot({ path: join(screenshots, `release-${RELEASE_VERSION}-desktop.png`) });

  await page.setViewport({ width: 390, height: 780 });
  await pause(250);
  const bounds = await page.$eval('.release-box', (element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: innerWidth };
  });
  assert.ok(bounds.left >= 0 && bounds.right <= bounds.width, 'mobile dialog exceeds the viewport');
  await page.$eval('.release-features', (element) => { element.scrollTop = element.scrollHeight; });
  await pause(150);
  assert.ok(await page.$eval('.release-features', (element) => element.scrollTop) > 0, 'mobile feature list should scroll');
  await page.$eval('.release-features', (element) => { element.scrollTop = 0; });
  await page.screenshot({ path: join(screenshots, `release-${RELEASE_VERSION}-mobile.png`) });
  await page.click('#release-done');
  await page.waitForFunction(() => document.getElementById('overlay-release').classList.contains('hide'));
  console.log('ok   desktop and mobile layouts fit, scroll, and dismiss through the CTA');

  await serviceWorker.evaluate(async (key) => chrome.storage.local.remove(key), RELEASE_SEEN_KEY);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#overlay-release.is-open', { visible: true });
  assert.equal(await page.$eval('.release-tile', (element) => getComputedStyle(element).animationName), 'none');
  await page.click('#overlay-release', { offset: { x: 4, y: 4 } });
  await page.waitForFunction(() => document.getElementById('overlay-release').classList.contains('hide'));
  console.log('ok   reduced motion is respected and backdrop dismissal works');

  assert.deepEqual(errors, []);
  console.log('release notes e2e passed with no runtime errors');
} finally {
  await browser.close();
}
