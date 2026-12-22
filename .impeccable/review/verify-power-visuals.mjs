import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, '.impeccable', 'review', 'power-visuals');
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true, userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-visual-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run'],
});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'));
  const id = new URL(worker.url()).host;
  const sw = await worker.worker();
  await pause(800);
  await sw.evaluate(async () => { await chrome.storage.local.clear(); });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 900 });
  const url = `chrome-extension://${id}/newtab/index.html`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  await sw.evaluate(async () => {
    const make = (id, name, host, color) => ({ id: `siteId-${id}`, uuid: `site-${id}`, name, target: `https://${host}/`, type: 'web', bgType: 'color', bgColor: color, bgText: name[0], updatetime: 1 });
    const site = (await chrome.storage.local.get('store-site'))['store-site'];
    site.sites[0].push(make('linear', 'Linear', 'linear.app', '#5e6ad2'), make('github', 'GitHub', 'github.com', '#24292f'), make('figma', 'Figma', 'figma.com', '#f24e1e'), make('calendar', 'Calendar', 'calendar.google.com', '#4285f4'));
    await chrome.storage.local.set({
      'store-site': site,
      'store-later': { version: 1, items: [
        { id: 'one', title: 'Design systems worth reading', url: 'https://example.com/design', icon: '', createdAt: Date.now(), remindAt: Date.now() - 1000, archived: false, workspaceId: 'main' },
        { id: 'two', title: 'A calm guide to creative work', url: 'https://example.com/calm', icon: '', createdAt: Date.now(), remindAt: Date.now() + 86400000, archived: false, workspaceId: 'main' },
        { id: 'three', title: 'Weekend inspiration', url: 'https://example.com/inspiration', icon: '', createdAt: Date.now(), remindAt: 0, archived: false, workspaceId: 'main' },
      ] },
    });
    const workspaces = (await chrome.storage.local.get('store-workspaces'))['store-workspaces'];
    const focus = structuredClone(workspaces.workspaces[0]);
    focus.id = 'ws-focus'; focus.name = 'Focus'; focus.color = '#7dd3c0'; focus.snapshot.site = site;
    workspaces.workspaces.push(focus);
    await chrome.storage.local.set({ 'store-workspaces': workspaces });
    const google = site.sites[0].find((item) => item.name === 'Google');
    await chrome.storage.local.set({ 'store-insights': { version: 1, totalLaunches: 128, bySite: { [google.uuid]: { name: 'Google', target: google.target, count: 84, lastLaunchedAt: Date.now(), workspaceId: 'main' } }, byWorkspace: { main: { name: 'Main', count: 96 }, 'ws-focus': { name: 'Focus', count: 32 } }, daily: { '2026-12-17': 7, '2026-12-18': 12, '2026-12-19': 5, '2026-12-20': 18, '2026-12-21': 22, '2026-12-22': 14, '2026-12-23': 26 } } });
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .icon');
  const capture = async (name) => { await pause(650); await page.screenshot({ path: join(out, name) }); };
  await capture('01-home.png');
  await page.click('#btn-command');
  await capture('02-command.png');
  await page.keyboard.press('Escape');
  await page.click('#btn-later');
  await capture('03-later.png');
  await page.click('#overlay-later .close');
  await page.click('#btn-workspaces');
  await capture('04-workspaces.png');
  await page.click('#overlay-workspaces .close');
  await page.click('#btn-insights');
  await capture('05-insights.png');
  await page.click('#overlay-insights .close');
  await page.click('#btn-settings');
  await capture('06-settings.png');
  const upload = await page.$('#wp-file');
  await upload.uploadFile(join(root, 'icons', 'icon128.png'));
  await page.waitForSelector('#sec-wallpaper figure');
  await page.click('#wp-generate-theme');
  await page.waitForSelector('.generated-theme');
  await capture('07-palette-studio.png');
  await page.click('#overlay-palette .close');
  await page.click('#drawer .close');
  await page.setViewport({ width: 390, height: 844 });
  await capture('08-mobile.png');
  assert.deepEqual(errors, []);
  for (const file of ['01-home.png', '02-command.png', '03-later.png', '04-workspaces.png', '05-insights.png', '06-settings.png', '07-palette-studio.png', '08-mobile.png']) {
    const size = statSync(join(out, file)).size;
    console.log(`${file}: ${Math.round(size / 1024)} KB`);
  }
  console.log('visual review captures passed with no page errors');
} finally {
  await browser.close();
}
