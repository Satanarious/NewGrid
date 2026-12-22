import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const origin = 'http://127.0.0.1:7100';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = spawn(process.execPath, ['scripts/dev-server.mjs', '--port', '7100'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
const errors = [];
const badResponses = [];

function watch(page, name) {
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${name}: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) {
      badResponses.push(`${response.status()} ${response.url()}`);
    }
  });
}

try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview server did not start')), 10000);
    server.once('error', reject);
    server.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('NewGrid preview:')) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.stderr.on('data', (chunk) => errors.push(`server: ${chunk.toString().trim()}`));
  });

  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });

  const page = await browser.newPage();
  watch(page, 'newtab');
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(`${origin}/newtab/index.html`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#site-items .icon');
  await page.click('#btn-settings');
  await page.waitForSelector('[data-theme="porcelain"]');
  await pause(750);
  await page.click('[data-theme="porcelain"]');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'porcelain'
    && document.documentElement.style.getPropertyValue('--font-color').trim() === '#1d2735');
  await page.keyboard.press('Escape');
  await pause(3200);
  await page.screenshot({ path: join(root, '.impeccable', 'review', 'final', 'light-main-verified.png') });
  const labelColor = await page.$eval('#site-items .icon-name', (element) => getComputedStyle(element).color);
  assert.equal(labelColor, 'rgb(29, 39, 53)');
  console.log('ok   light theme labels use the selected dark text colour');

  const popup = await browser.newPage();
  watch(popup, 'popup');
  await popup.setViewport({ width: 420, height: 720, deviceScaleFactor: 1 });
  await popup.goto(`${origin}/popup/popup.html`, { waitUntil: 'networkidle0' });
  await popup.waitForFunction(() => document.querySelector('#name').value === 'MDN Web Docs'
    && document.querySelector('#preview-image').naturalWidth > 0);
  assert.equal(await popup.$eval('#url', (input) => input.value), 'https://developer.mozilla.org/');
  assert.match(await popup.$eval('#icon-url', (input) => input.value), /\/icons\/icon128\.png$/);
  await popup.screenshot({ path: join(root, '.impeccable', 'review', 'popup-local-preview.png') });
  console.log('ok   local popup preview auto-fills the sample site and icon');

  assert.deepEqual(errors, []);
  assert.deepEqual(badResponses, []);
  console.log('ok   local new-tab and popup previews have no console errors or 404s');
} finally {
  if (browser) await browser.close();
  server.kill();
  await Promise.race([new Promise((resolve) => server.once('exit', resolve)), pause(2000)]);
}
