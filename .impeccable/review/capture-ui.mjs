import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, '.impeccable', 'review', process.argv[2] || 'capture');
mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-ui-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run'],
});
try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(worker.url()).host;
  const serviceWorker = await worker.worker();
  await new Promise((resolve) => setTimeout(resolve, 600));
  await serviceWorker.evaluate(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ 'newgrid-defaults-imported': true });
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#site-items .icon');
  await page.screenshot({ path: join(outDir, 'main.png') });
  await page.click('#btn-settings');
  await new Promise((resolve) => setTimeout(resolve, 450));
  await page.screenshot({ path: join(outDir, 'settings.png') });
  await page.evaluate(() => document.querySelector('#sec-themes').scrollIntoView());
  await new Promise((resolve) => setTimeout(resolve, 250));
  await page.screenshot({ path: join(outDir, 'themes.png') });
  await page.click('#theme-builder > summary');
  await new Promise((resolve) => setTimeout(resolve, 200));
  await page.screenshot({ path: join(outDir, 'custom-theme.png') });
  await page.click('#theme-builder > summary');
  await page.click('[data-theme="porcelain"]');
  await new Promise((resolve) => setTimeout(resolve, 250));
  await page.screenshot({ path: join(outDir, 'light-theme.png') });
  await page.click('#drawer .close');
  await new Promise((resolve) => setTimeout(resolve, 350));
  await page.screenshot({ path: join(outDir, 'light-main.png') });
  await page.setViewport({ width: 375, height: 800 });
  await page.click('#btn-settings');
  await new Promise((resolve) => setTimeout(resolve, 350));
  await page.evaluate(() => document.querySelector('#sec-themes').scrollIntoView());
  await new Promise((resolve) => setTimeout(resolve, 200));
  await page.screenshot({ path: join(outDir, 'mobile-themes.png') });
  console.log(JSON.stringify({ outDir, errors }));
} finally {
  await browser.close();
}
