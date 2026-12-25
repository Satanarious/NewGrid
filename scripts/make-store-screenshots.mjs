import puppeteer from 'puppeteer-core';
import { mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'store-assets', 'chrome', 'source');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync(output, { recursive: true });

const starter = JSON.parse(readFileSync(join(root, 'default.json'), 'utf8'));
const wallpaper = `data:image/gif;base64,${readFileSync(join(output, 'pixel-room.gif')).toString('base64')}`;
// Two legacy artwork hosts now reject hotlinks. Use NewGrid's native text tiles
// for those entries so the promotional captures remain complete and offline.
for (const item of starter.data['store-site'].sites.flat()) {
  if (item.name === 'IMDb' || item.name === 'Etsy') {
    delete item.iconEdit;
    delete item.bgImage;
    item.bgType = 'text';
    item.bgText = item.name === 'IMDb' ? 'IMDb' : 'E';
    item.bgColor = item.name === 'IMDb' ? '#f5c518' : '#f1641e';
  }
}
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-store-shots-')),
  args: [
    `--disable-extensions-except=${root}`,
    `--load-extension=${root}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-crash-restore-bubble',
  ],
});

const errors = [];
try {
  const workerTarget = await browser.waitForTarget(
    (target) => target.type() === 'service_worker' && target.url().includes('background.js'),
    { timeout: 20000 },
  );
  const extensionId = new URL(workerTarget.url()).host;
  const worker = await workerTarget.worker();
  await pause(500);
  await worker.evaluate(async (data, localWallpaper) => {
    await chrome.storage.local.clear();
    const setting = structuredClone(data['store-setting']);
    setting.setting = {
      ...setting.setting,
      view: { ...setting.setting.view, pagin: false, scaleMain: 1.05 },
      layout: { ...setting.setting.layout, custom: true, row: 3, col: 6, colGap: 42, rowGap: 22, easing: 'cubic_bezier' },
      search: { ...setting.setting.search, scale: 1.35 },
      wallpaper: { mask: 0.08, blur: 0 },
    };
    await chrome.storage.local.set({
      ...data,
      'store-setting': setting,
      'store-wallpaper': {
        ...data['store-wallpaper'],
        mode: 'library',
        index: 0,
        lastSwitch: Date.now(),
        living: { enabled: false, intensity: 0.35, ambience: 'drift' },
        library: [{ id: 'store-pixel-room', name: 'Pixel room', kind: 'image', source: 'url', url: localWallpaper }],
      },
      'store-theme': { active: 'midnight', custom: [] },
      'store-search': { searchEngine: { custom: [], addList: [], current: 'google' }, version: 1 },
      'newgrid-defaults-imported': true,
      'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() },
    });
  }, starter.data, wallpaper);

  const page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  await page.waitForFunction(() => document.getElementById('overlay-release').classList.contains('hide'));
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(async (image) => {
      if (!image.complete) await new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 5000);
      });
      if (image.complete && image.naturalWidth) await image.decode().catch(() => {});
    }));
    const context = await import('./js/context.js');
    await context.renameWorkspace('main', 'Personal', '#93baff');
    await context.createWorkspace('Work', '#6bd9e8', true, false);
    await context.createWorkspace('Creative', '#ffb17c', true, false);
  });
  await pause(1800);
  await page.mouse.move(1590, 890);

  async function capture(name) {
    await pause(650);
    await page.screenshot({ path: join(output, name), type: 'png' });
    console.log(`Captured ${name}`);
  }

  await capture('01-personalised-grid.png');

  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await page.waitForSelector('#overlay-command:not(.hide)');
  await page.mouse.move(1590, 890);
  await capture('02-command-palette.png');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('overlay-command').classList.contains('hide'));

  await page.click('#btn-settings');
  await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
  await page.waitForSelector('#sec-themes');
  await page.evaluate(() => document.getElementById('sec-themes').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.mouse.move(700, 450);
  await capture('03-themes-and-wallpapers.png');
  await page.click('#drawer .close');
  await page.waitForFunction(() => !document.getElementById('drawer').classList.contains('open'));

  await page.click('#btn-workspaces');
  await page.waitForSelector('#overlay-workspaces:not(.hide)');
  await page.mouse.move(1450, 850);
  await capture('04-workspaces.png');

  if (errors.length) throw new Error(`Browser errors:\n${[...new Set(errors)].join('\n')}`);
  console.log('All four extension states captured without runtime errors.');
} finally {
  await browser.close();
}
