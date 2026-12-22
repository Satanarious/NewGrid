import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, '.impeccable', 'review', 'glass-motion');
mkdirSync(out, { recursive: true });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900">
  <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#162c68"/><stop offset=".38" stop-color="#07a6a6"/><stop offset=".7" stop-color="#e15b9a"/><stop offset="1" stop-color="#ffbd62"/></linearGradient></defs>
  <rect width="1440" height="900" fill="url(#g)"/>
  <g fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="18">
    <circle cx="1150" cy="170" r="260"/><circle cx="1150" cy="170" r="170"/><circle cx="220" cy="760" r="300"/>
  </g>
  <g fill="#fff" fill-opacity=".22"><rect x="80" y="80" width="380" height="260" rx="50"/><rect x="910" y="500" width="430" height="280" rx="60"/></g>
</svg>`;
const wallpaper = {
  mode: 'library', color: '#171c2b', index: 0, switchType: 'none', lastSwitch: Date.now(),
  library: [{ id: 'glass-proof', name: 'Glass proof', kind: 'image', source: 'url', url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` }],
};
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-glass-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run', '--no-default-browser-check'],
});
const errors = [];
const watch = (page) => {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
};

try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(worker.url()).host;
  const serviceWorker = await worker.worker();
  await pause(500);
  await serviceWorker.evaluate(async (wp) => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({
      'newgrid-defaults-imported': true,
      'store-setting': { icon: { startAnimation: true } },
      'store-wallpaper': wp,
    });
  }, wallpaper);

  const page = await browser.newPage();
  watch(page);
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  const entranceNames = await page.evaluate(() => document.getAnimations().map((animation) => animation.animationName));
  assert.ok(entranceNames.includes('searchIn') && entranceNames.includes('iconPop'));
  await page.screenshot({ path: join(out, 'startup-00.png') });
  await pause(170);
  await page.screenshot({ path: join(out, 'startup-01.png') });
  await pause(520);
  await page.waitForFunction(() => document.querySelector('#wp-img').complete && document.querySelector('#wp-img').naturalWidth > 0);
  await page.screenshot({ path: join(out, 'wallpaper-main.png') });
  console.log('ok   image wallpaper and staggered startup animations render');

  await page.click('#btn-settings');
  await page.waitForFunction(() => document.getAnimations().some((animation) => animation.animationName === 'settingsCardIn'));
  await page.screenshot({ path: join(out, 'drawer-00.png') });
  await pause(160);
  await page.screenshot({ path: join(out, 'drawer-01.png') });
  await pause(520);
  const glass = await page.evaluate(() => {
    const drawer = getComputedStyle(document.querySelector('#drawer'));
    const button = getComputedStyle(document.querySelector('#btn-settings'));
    return { drawerFilter: drawer.backdropFilter, drawerColor: drawer.backgroundColor, buttonFilter: button.backdropFilter };
  });
  assert.ok(glass.drawerFilter.includes('blur(36px)'));
  assert.ok(glass.buttonFilter.includes('blur(32px)'));
  assert.ok(glass.drawerColor.includes('/ 0.64'), glass.drawerColor);
  await page.screenshot({ path: join(out, 'wallpaper-settings-midnight.png') });
  console.log('ok   settings drawer uses translucent 36px glass over the image wallpaper');

  const themeIds = await page.$$eval('#sec-themes [data-theme]', (buttons) => buttons.map((button) => button.dataset.theme));
  assert.equal(themeIds.length, 12);
  const lightThemes = new Set(['porcelain', 'glacier', 'sage', 'lilac', 'citrus']);
  const originalWallpaper = await page.$eval('#wp-img', (image) => image.src);
  for (const id of themeIds) {
    await page.click(`[data-theme="${id}"]`);
    await page.waitForFunction((themeId) => document.documentElement.dataset.theme === themeId, {}, id);
    const state = await page.evaluate(() => {
      const drawer = getComputedStyle(document.querySelector('#drawer'));
      return {
        filter: drawer.backdropFilter,
        color: drawer.backgroundColor,
        light: document.body.classList.contains('light-theme'),
        wallpaperVisible: document.querySelector('#wallpaper').classList.contains('show-img'),
      };
    });
    assert.ok(state.filter.includes('blur(36px)'));
    assert.ok(state.color.includes('/ 0.'), `${id}: ${state.color}`);
    assert.equal(state.light, lightThemes.has(id));
    assert.ok(state.wallpaperVisible);
    if (id === 'porcelain') await page.screenshot({ path: join(out, 'wallpaper-settings-porcelain.png') });
  }
  assert.equal(await page.$eval('#wp-img', (image) => image.src), originalWallpaper);
  console.log('ok   all 12 themes retain translucent blur and the active image wallpaper');

  await page.click('[data-theme="midnight"]');
  await page.select('#set-layout-easing', 'cubic_bezier');
  const transition = await page.$eval('#site-items .page', (element) => element.style.transition);
  assert.ok(transition.includes('0.5s') && transition.includes('0.68, -0.55, 0.27, 1.55'));
  console.log('ok   expressive kick-back page-turn transition is restored');

  const reduced = await browser.newPage();
  watch(reduced);
  await reduced.setViewport({ width: 1000, height: 760, deviceScaleFactor: 1 });
  await reduced.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await reduced.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'networkidle0' });
  assert.equal(await reduced.$eval('#topbar', (element) => getComputedStyle(element).animationName), 'none');
  assert.ok((await reduced.$eval('#site-items .page', (element) => element.style.transition)).includes('opacity 0.15s'));
  await reduced.click('#btn-settings');
  await reduced.waitForFunction(() => document.querySelector('#drawer').classList.contains('open'));
  await pause(200);
  const reducedTransform = await reduced.$eval('#drawer', (element) => getComputedStyle(element).transform);
  assert.ok(reducedTransform === 'none' || reducedTransform === 'matrix(1, 0, 0, 1, 0, 0)');
  assert.equal(await reduced.$eval('#drawer .card', (element) => getComputedStyle(element).animationName), 'none');
  console.log('ok   reduced-motion mode keeps opacity-only transitions without entrance animations');

  assert.deepEqual(errors.filter((error) => !error.includes('Failed to load resource')), []);
  console.log('glass and motion verification passed');
} finally {
  await browser.close();
}
