// Exercises every page effect in the real extension, including infinite and one-page turns.
// Run with: node tests/e2e-animations.mjs
import puppeteer from 'puppeteer-core';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const screenshots = join(root, 'screenshots', 'animations');
mkdirSync(screenshots, { recursive: true });
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const effects = [
  'linear', 'ease_in', 'cubic_bezier', 'fade', 'zoom', 'flip', 'carousel', 'drop', 'blur',
  'snake_crawl', 'cylinder_x', 'cylinder_y', 'wheel_roll', 'accordion', 'page_turn',
  'helix_twist', 'origami_fold', 'liquid_wave', 'portal_warp',
];

const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-animations-')),
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--no-first-run'],
});

try {
  const worker = await browser.waitForTarget((target) => target.type() === 'service_worker' && target.url().includes('background.js'), { timeout: 20000 });
  const extensionId = new URL(worker.url()).host;
  const serviceWorker = await worker.worker();
  await pause(700);
  await serviceWorker.evaluate(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ 'newgrid-defaults-imported': true, 'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() } });
  });

  const setPages = async (count) => serviceWorker.evaluate(async (pageCount) => {
    const colors = ['#72ddf7', '#8093f1', '#b388eb', '#f7aef8', '#ff8fa3', '#ffb703', '#8ac926', '#42e2b8', '#4cc9f0'];
    const pages = Array.from({ length: pageCount }, (_, page) => Array.from({ length: 3 }, (_, cell) => {
      const index = page * 3 + cell;
      return {
        id: `siteId-motion-${index}`, uuid: `site-motion-${index}`, name: `Motion ${index + 1}`,
        target: `https://example.com/${index + 1}`, type: 'web', bgType: 'color',
        bgColor: colors[index % colors.length], bgText: String(index + 1), updatetime: 1,
      };
    }));
    await chrome.storage.local.set({ 'store-site': { sites: pages, redirectVersion: '', updatedIconVersion: '' } });
  }, count);

  const setEffect = async (effect) => {
    await serviceWorker.evaluate(async (value) => {
      const stored = (await chrome.storage.local.get('store-setting'))['store-setting'] || { setting: {} };
      await chrome.storage.local.set({ 'store-setting': {
        ...stored,
        setting: {
          ...stored.setting,
          view: { ...(stored.setting.view || {}), pagin: true },
          icon: { ...(stored.setting.icon || {}), startAnimation: false },
          layout: { ...(stored.setting.layout || {}), easing: value },
        },
        updatetime: Date.now(),
      } });
    }, effect);
    await page.waitForFunction((value) => document.getElementById('site-items').dataset.animation === value, { timeout: 5000 }, effect);
    await pause(60);
  };

  const turn = (direction) => page.evaluate((value) => document.getElementById(value > 0 ? 'next' : 'prev').click(), direction);
  const assertMidTurn = async (effect, direction, selfLoop = false) => {
    await page.waitForSelector('#site-items .turn-active', { timeout: 3000 });
    const middle = await page.evaluate(() => ({
      layers: document.querySelectorAll('#site-items .page.turn-active').length,
      clones: document.querySelectorAll('#site-items .page-clone').length,
      direction: document.querySelector('#site-items .turn-outgoing')?.dataset.turnDirection,
      inert: [...document.querySelectorAll('#site-items .page.turn-active')].every((element) => element.inert),
    }));
    assert.equal(middle.layers, 2, `${effect}: two animation layers`);
    assert.equal(middle.direction, String(direction), `${effect}: direction ${direction}`);
    assert.equal(middle.inert, true, `${effect}: layers cannot be clicked during motion`);
    assert.equal(middle.clones, selfLoop ? 1 : 0, `${effect}: clone count`);
  };
  const settled = async (expectedPage) => {
    await page.waitForFunction((expected) => {
      const active = document.querySelector('#site-items .page[data-active="true"]');
      return !document.querySelector('#site-items .turn-active') && active?.dataset.page === String(expected);
    }, { timeout: 5000 }, expectedPage);
    const clean = await page.evaluate(() => ({
      pages: document.querySelectorAll('#site-items > .page').length,
      clones: document.querySelectorAll('#site-items .page-clone').length,
      decorations: document.querySelectorAll('.page-curl-shade,.effect-sheen,.portal-warp-ring').length,
      interactive: !document.querySelector('#site-items .page[data-active="true"]').inert,
    }));
    assert.equal(clean.clones, 0, 'temporary page copy removed');
    assert.equal(clean.decorations, 0, 'temporary effect decoration removed');
    assert.equal(clean.interactive, true, 'settled page is interactive');
  };

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`chrome-extension://${extensionId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#site-items .page[data-active="true"]');
  await setPages(3);
  await setEffect('linear');
  await pause(500);

  const optionValues = await page.$$eval('#set-layout-easing option', (options) => options.map((option) => option.value));
  assert.deepEqual(optionValues, effects, 'all nineteen effects are selectable in their saved slots');
  assert.equal(await page.$eval('#site-dots .dot.active .dot-label', (element) => element.textContent), '1 / 3');
  assert.equal(await page.$eval('#prev', (element) => element.disabled), false);
  assert.equal(await page.$eval('#next', (element) => element.disabled), false);
  console.log('ok   all 19 options, numbered active pill, and enabled infinite pagers');

  for (const effect of effects) {
    await setEffect(effect);
    await turn(1);
    await assertMidTurn(effect, 1);
    await pause(230);
    await page.screenshot({ path: join(screenshots, `${effect}.png`) });
    await settled(1);
    assert.equal(await page.$eval('#site-dots .dot.active .dot-label', (element) => element.textContent), '2 / 3');
    await turn(-1);
    await assertMidTurn(effect, -1);
    await settled(0);
    console.log(`ok   ${effect}: forward and reverse with clean settlement`);
  }

  await turn(-1);
  await assertMidTurn('wrap backward', -1);
  await settled(2);
  assert.equal(await page.$eval('#site-dots .dot.active .dot-label', (element) => element.textContent), '3 / 3');
  await turn(1);
  await assertMidTurn('wrap forward', 1);
  await settled(0);
  assert.equal(await page.$eval('#site-dots .dot.active .dot-label', (element) => element.textContent), '1 / 3');
  const pillPosition = await page.evaluate(() => {
    const dots = [...document.querySelectorAll('#site-dots .dot')];
    return { active: dots.findIndex((dot) => dot.classList.contains('active')), text: dots[0].textContent };
  });
  assert.deepEqual(pillPosition, { active: 0, text: '1 / 3' });
  console.log('ok   first/last pages wrap and the numbered pill remains at the active dot');

  await setPages(1);
  await page.waitForFunction(() => document.querySelectorAll('#site-items > .page').length === 1 && document.querySelectorAll('#site-dots .dot').length === 1);
  for (const effect of effects) {
    await setEffect(effect);
    await turn(1);
    await assertMidTurn(effect, 1, true);
    await settled(0);
    assert.equal(await page.$eval('#site-dots .dot.active .dot-label', (element) => element.textContent), '1 / 1');
  }
  await turn(-1);
  await assertMidTurn('single-page reverse', -1, true);
  await settled(0);
  console.log('ok   all 19 effects self-loop on one page, including reverse motion');

  await setPages(3);
  await page.waitForFunction(() => document.querySelectorAll('#site-items > .page').length === 3);
  await setEffect('snake_crawl');
  await turn(1);
  await pause(35);
  await turn(1);
  await pause(35);
  await turn(-1);
  await settled(1);
  assert.equal(await page.$$eval('#site-items > .page', (pages) => pages.length), 3);
  console.log('ok   rapid interrupted turns commit cleanly without orphan layers');

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await setEffect('portal_warp');
  await turn(1);
  await settled(2);
  assert.equal(await page.$('#site-items .turn-active'), null);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('site-items').dataset.animation === 'portal_warp');
  assert.equal(await page.$eval('#site-dots .dot.active .dot-label', (element) => element.textContent), '1 / 3');
  assert.deepEqual(errors, []);
  console.log('ok   reduced motion, saved effect reload, and zero runtime errors');
  console.log(`animation screenshots: ${screenshots}`);
} finally {
  await browser.close();
}
