// End-to-end smoke test: loads the unpacked extension in a real Chrome and exercises the new tab page.
// Run with: node tests/e2e-smoke.mjs   (set CHROME_PATH to a Chromium build that still supports --load-extension)
// Chrome 137+ branded builds removed --load-extension, so Edge or Chrome for Testing is needed.
import puppeteer from 'puppeteer-core';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  userDataDir: mkdtempSync(join(tmpdir(), 'newgrid-e2e-')),
  args: [
    `--disable-extensions-except=${root}`,
    `--load-extension=${root}`,
    '--no-first-run',
    '--no-default-browser-check',
  ],
});

let failures = 0;
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures++;
    console.log(`FAIL ${name}\n     ${err.message}`);
  }
};

try {
  const worker = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes('background.js'), { timeout: 20000 });
  const extId = new URL(worker.url()).host;
  const sw = await worker.worker();
  await new Promise((r) => setTimeout(r, 1000));
  await sw.evaluate(async () => { await chrome.storage.local.clear(); await chrome.storage.local.set({ 'newgrid-defaults-imported': true, 'newgrid-release-seen': { version: '1.2.0', seenAt: Date.now() } }); });

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(`chrome-extension://${extId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });

  await step('new tab renders default icons', async () => {
    await page.waitForSelector('#site-items .icon', { timeout: 10000 });
    const n = await page.$$eval('#site-items .icon', (els) => els.length);
    assert.equal(n, 3);
  });

  await step('search: engine menu lists all 13 built-ins', async () => {
    await page.click('#engine-btn');
    const n = await page.$$eval('#engine-menu [data-engine]', (els) => els.length);
    assert.equal(n, 13);
    await page.click('body');
  });

  await step('search: default label, menu persists, Enter uses chrome.search only for the default engine', async () => {
    // A separate page so the results navigation cannot disturb the later steps.
    await sw.evaluate(async () => {
      const { ['store-setting']: s = {} } = await chrome.storage.local.get('store-setting');
      s.setting = s.setting || {};
      s.setting.link = { ...(s.setting.link || {}), search: false }; // CURRENT_TAB keeps the assertion on this page
      await chrome.storage.local.set({ 'store-setting': s });
    });
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1280, height: 800 });
    await page2.goto(`chrome-extension://${extId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('#site-items .icon', { timeout: 10000 });
    try {
      // The label shows the selected engine (built-in default: Google) with its category tabs.
      assert.equal(await page2.$eval('#engine-btn', (el) => el.textContent.trim()), 'Google ▾');
      assert.equal((await page2.$$('#type-tabs button')).length, 5, 'category tabs for Google');

      // Picking an engine in the menu persists it as the current engine.
      await page2.click('#engine-btn');
      await page2.click('#engine-menu [data-engine="brave"]');
      await page2.waitForFunction(() => document.getElementById('engine-btn').textContent.trim() === 'Brave ▾', { timeout: 5000 });
      const stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-search'))['store-search']);
      assert.equal(stored.searchEngine.current, 'brave', 'menu selection persisted');

      // A non-default engine searches directly through its own URL.
      let nav = page2.waitForNavigation({ timeout: 20000 });
      await page2.focus('#search-input');
      await page2.type('#search-input', 'opencode test');
      await page2.keyboard.press('Enter');
      await nav;
      assert.ok(page2.url().startsWith('https://search.brave.com/search'), `expected Brave directly, got ${page2.url()}`);

      // Back on the built-in default engine, Enter goes through chrome.search, so the
      // results follow the browser's default provider (Bing on a fresh Edge profile).
      await page2.goto(`chrome-extension://${extId}/newtab/index.html`, { waitUntil: 'domcontentloaded' });
      await page2.waitForSelector('#site-items .icon', { timeout: 10000 });
      await page2.click('#engine-btn');
      await page2.click('#engine-menu [data-engine="google"]');
      await page2.waitForFunction(() => document.getElementById('engine-btn').textContent.trim() === 'Google ▾', { timeout: 5000 });
      nav = page2.waitForNavigation({ timeout: 20000 });
      await page2.focus('#search-input');
      await page2.type('#search-input', 'opencode test');
      await page2.keyboard.press('Enter');
      await nav;
      assert.ok(/bing\.com|google\.com/.test(page2.url()), `default engine should search via chrome.search, got ${page2.url()}`);
      assert.ok(page2.url().includes('opencode'), 'query carried to the provider');
    } finally {
      await page2.close();
      await sw.evaluate(async () => {
        const { ['store-setting']: s } = await chrome.storage.local.get('store-setting');
        s.setting.link.search = true;
        await chrome.storage.local.set({ 'store-setting': s });
      });
    }
  });

  await step('add site through the editor persists to storage', async () => {
    await page.click('#btn-add');
    await page.type('#editor-form [name="name"]', 'Example');
    await page.type('#editor-form [name="target"]', 'example.com');
    await page.click('#editor-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelectorAll('#site-items .icon').length === 4, { timeout: 5000 });
    const stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site']);
    const names = stored.sites.flat().map((i) => i.name);
    assert.ok(names.includes('Example'));
  });

  await step('dragging one site onto another creates a folder', async () => {
    await page.evaluate(() => {
      const icons = [...document.querySelectorAll('#site-items .icon')];
      const a = icons.find((i) => i.dataset.kind === 'site' && i.querySelector('.icon-name').textContent === 'Google');
      const b = icons.find((i) => i.dataset.kind === 'site' && i.querySelector('.icon-name').textContent === 'Wallpaper');
      const dt = new DataTransfer();
      const r = b.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      a.dispatchEvent(new DragEvent('dragstart', { ...opts, clientX: 0, clientY: 0 }));
      b.dispatchEvent(new DragEvent('dragover', opts));
      b.dispatchEvent(new DragEvent('drop', opts));
    });
    await page.waitForFunction(() => document.querySelectorAll('#site-items .icon.folder').length === 1, { timeout: 5000 });
    const stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site']);
    const folder = stored.sites.flat().find((i) => i.children);
    assert.ok(folder, 'folder saved');
    assert.deepEqual(folder.children.map((c) => c.name).sort(), ['Google', 'Wallpaper']);
  });

  await step('clicking a folder opens it and shows its children', async () => {
    await page.click('#site-items .icon.folder');
    await page.waitForSelector('#overlay-folder:not(.hide) .folder-items .icon');
    const n = await page.$$eval('#overlay-folder .folder-items .icon', (els) => els.length);
    assert.equal(n, 2);
    await page.click('#overlay-folder .close');
  });

  await step('dragging a folder child onto an empty grid cell moves it out', async () => {
    await page.click('#site-items .icon.folder');
    await page.waitForSelector('#overlay-folder:not(.hide) .folder-items .icon');
    await page.evaluate(() => {
      const source = [...document.querySelectorAll('#overlay-folder .folder-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Google');
      const dialog = document.querySelector('#overlay-folder .folder-box-modal').getBoundingClientRect();
      const target = [...document.querySelectorAll('#site-items .page[data-active="true"] .cell.empty')].find((cell) => {
        const rect = cell.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        return x < dialog.left || x > dialog.right || y < dialog.top || y > dialog.bottom;
      });
      if (!target) throw new Error('No visible empty grid cell outside the folder dialog');
      const transfer = new DataTransfer();
      source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      const rect = target.getBoundingClientRect();
      const clientX = rect.left + rect.width / 2;
      const clientY = rect.top + rect.height / 2;
      document.getElementById('overlay-folder').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer, clientX, clientY }));
      const hit = document.elementFromPoint(clientX, clientY);
      if (hit?.closest('.cell.empty') !== target) throw new Error('Folder overlay still blocks the grid');
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await page.waitForFunction(async () => {
      const sites = (await chrome.storage.local.get('store-site'))['store-site'].sites;
      return sites.flat().filter((item) => !item.children).length === 4 && !sites.flat().some((item) => item.children);
    }, { timeout: 5000 });
  });

  await step('a real pointer drag over a grid icon moves a folder child without merging', async () => {
    await page.setViewport({ width: 1280, height: 900 });
    const mergeSource = (await page.evaluateHandle(() => [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Example'))).asElement();
    const mergeTarget = (await page.evaluateHandle(() => [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Wallpaper'))).asElement();
    const mergeFrom = await mergeSource.boundingBox();
    const mergeTo = await mergeTarget.boundingBox();
    await page.mouse.move(mergeFrom.x + mergeFrom.width / 2, mergeFrom.y + 35);
    await page.mouse.down();
    await page.mouse.move(mergeFrom.x + mergeFrom.width / 2, mergeFrom.y + 65, { steps: 5 });
    await page.mouse.move(mergeTo.x + mergeTo.width / 2, mergeTo.y + mergeTo.height / 2, { steps: 20 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    await page.mouse.up();
    await page.waitForFunction(async () => {
      const items = (await chrome.storage.local.get('store-site'))['store-site'].sites.flat();
      return items.some((item) => item.children?.length === 2 && item.children.map((child) => child.name).join('|') === 'Wallpaper|Example');
    }, { timeout: 5000 });
    const folderId = await sw.evaluate(async () => {
      const items = (await chrome.storage.local.get('store-site'))['store-site'].sites.flat();
      return items.find((item) => item.children?.some((child) => child.name === 'Example'))?.id;
    });
    assert.ok(folderId, 'Example and Wallpaper folder saved before opening it');
    await page.click(`#site-items .icon.folder[data-id="${folderId}"]`);
    await page.waitForFunction(() => {
      const overlay = document.getElementById('overlay-folder');
      const names = [...overlay.querySelectorAll('.folder-items .icon .icon-name')].map((item) => item.textContent);
      return !overlay.classList.contains('hide') && names.join('|') === 'Wallpaper|Example';
    }, { timeout: 5000 });
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Reorder within the dialog first: the overlay must remain interactive until
    // the pointer actually leaves the folder, not merely when dragging starts.
    const childSource = (await page.evaluateHandle(() => [...document.querySelectorAll('#overlay-folder .folder-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Example'))).asElement();
    const childTarget = (await page.evaluateHandle(() => [...document.querySelectorAll('#overlay-folder .folder-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Wallpaper'))).asElement();
    const childFrom = await childSource.boundingBox();
    const childTo = await childTarget.boundingBox();
    await page.mouse.move(childFrom.x + childFrom.width / 2, childFrom.y + 35);
    await page.mouse.down();
    await page.mouse.move(childFrom.x + childFrom.width / 2, childFrom.y + 65, { steps: 5 });
    await page.mouse.move(childTo.x + childTo.width * .15, childTo.y + childTo.height / 2, { steps: 12 });
    await new Promise((resolve) => setTimeout(resolve, 100));
    await page.mouse.move(childTo.x + childTo.width * .15 + 2, childTo.y + childTo.height / 2);
    await page.mouse.move(childTo.x + childTo.width * .15, childTo.y + childTo.height / 2);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await page.mouse.up();
    await page.waitForFunction(async (id) => {
      const items = (await chrome.storage.local.get('store-site'))['store-site'].sites.flat();
      const folder = items.find((item) => item.id === id);
      return folder?.children?.map((child) => child.name).join('|') === 'Example|Wallpaper';
    }, { timeout: 5000 }, folderId);
    assert.ok(await page.$('#overlay-folder:not(.hide)'), 'Folder stays open after internal reorder');

    const source = (await page.evaluateHandle(() => [...document.querySelectorAll('#overlay-folder .folder-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Example'))).asElement();
    const target = (await page.evaluateHandle((id) => document.querySelector(`#site-items .page[data-active="true"] .icon[data-id="${id}"]`), folderId)).asElement();
    assert.ok(source, 'Example is visible in the intended folder');
    assert.ok(target, 'The source folder icon is visible on the active grid page');
    const from = await source.boundingBox();
    const to = await target.boundingBox();
    assert.ok(from && to, 'Both drag endpoints have pointer coordinates');
    await page.mouse.move(from.x + from.width / 2, from.y + 35);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y + 65, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
    await new Promise((resolve) => setTimeout(resolve, 150));
    // Ensure Chromium delivers dragover at the exact release coordinate.
    await page.mouse.move(to.x + to.width / 2 + 2, to.y + to.height / 2);
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
    await new Promise((resolve) => setTimeout(resolve, 150));
    await page.mouse.up();
    await page.waitForFunction(async () => {
      const items = (await chrome.storage.local.get('store-site'))['store-site'].sites.flat();
      const example = items.findIndex((item) => item.name === 'Example');
      const wallpaper = items.findIndex((item) => item.name === 'Wallpaper');
      return items.length === 4 && items.every((item) => !item.children) && example >= 0 && example < wallpaper;
    }, { timeout: 5000 });
  });

  await step('settings panel toggles a view option and stores it', async () => {
    await page.click('#btn-settings');
    await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
    await new Promise((r) => setTimeout(r, 450));
    await page.waitForSelector('#set-view-pagin');
    await page.click('#set-view-pagin');
    await page.waitForFunction(() => document.body.classList.contains('show-pager'), { timeout: 5000 });
    const stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-setting'))['store-setting']);
    assert.equal(stored.setting.view.pagin, true);
    await page.click('#drawer .close');
    await new Promise((r) => setTimeout(r, 450));
  });

  await step('changing the column count persists and repacks the layout', async () => {
    await page.click('#btn-settings');
    await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
    await new Promise((r) => setTimeout(r, 450));
    await page.waitForSelector('#set-layout-custom');
    await page.click('#set-layout-custom');
    await page.waitForSelector('#set-layout-col');
    await page.$eval('#set-layout-col', (el) => {
      el.value = '4';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => getComputedStyle(document.getElementById('site-items')).getPropertyValue('--icon-col').trim() === '4', { timeout: 5000 });
    const stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-setting'))['store-setting']);
    assert.equal(stored.setting.layout.col, 4);
    await page.click('#drawer .close');
  });

  await step('insertion previews shift right, wrap rows, cancel cleanly and commit on drop', async () => {
    await new Promise((resolve) => setTimeout(resolve, 450));
    await page.click('#btn-settings');
    await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'));
    await new Promise((resolve) => setTimeout(resolve, 450));
    await page.waitForSelector('#set-layout-col');
    await page.$eval('#set-layout-col', (el) => {
      el.value = '2';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => getComputedStyle(document.getElementById('site-items')).getPropertyValue('--icon-col').trim() === '2');
    await page.click('#drawer .close');
    await new Promise((resolve) => setTimeout(resolve, 450));

    const before = await page.evaluate(() => {
      const position = (name) => {
        const icon = [...document.querySelectorAll('#site-items .page[data-active="true"] .icon')].find((item) => item.querySelector('.icon-name').textContent === name);
        const style = getComputedStyle(icon);
        return { left: parseFloat(style.left), top: parseFloat(style.top) };
      };
      return { wrapped: position('Wallpaper'), settings: position('Settings') };
    });
    await page.evaluate(() => {
      const source = [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Google');
      const target = [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Wallpaper');
      const rect = target.getBoundingClientRect();
      const transfer = new DataTransfer();
      source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: rect.left + rect.width * .15, clientY: rect.top + rect.height / 2 }));
    });
    await page.waitForSelector('#site-items .insertion-preview[data-insert-index="1"]');
    await page.waitForFunction((original) => {
      const position = (name) => {
        const icon = [...document.querySelectorAll('#site-items .page[data-active="true"] .icon')].find((item) => item.querySelector('.icon-name').textContent === name);
        const style = getComputedStyle(icon);
        return { left: parseFloat(style.left), top: parseFloat(style.top), moving: icon.getAnimations().length > 0 };
      };
      const wrapped = position('Wallpaper');
      const settings = position('Settings');
      return wrapped.top > original.wrapped.top && wrapped.left < original.wrapped.left && settings.left > original.settings.left && wrapped.moving && settings.moving;
    }, { timeout: 5000 }, before);
    let stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site'].sites.flat().map((item) => item.name));
    assert.deepEqual(stored, ['Example', 'Wallpaper', 'Settings', 'Google'], 'Preview does not change stored order');

    await page.evaluate(() => {
      const source = [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Google');
      source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
    });
    await page.waitForFunction((original) => {
      if (document.querySelector('.insertion-preview')) return false;
      const position = (name) => {
        const icon = [...document.querySelectorAll('#site-items .page[data-active="true"] .icon')].find((item) => item.querySelector('.icon-name').textContent === name);
        const style = getComputedStyle(icon);
        return { left: parseFloat(style.left), top: parseFloat(style.top) };
      };
      const wrapped = position('Wallpaper');
      const settings = position('Settings');
      return Math.abs(wrapped.left - original.wrapped.left) < 1 && Math.abs(wrapped.top - original.wrapped.top) < 1 && Math.abs(settings.left - original.settings.left) < 1 && Math.abs(settings.top - original.settings.top) < 1;
    }, { timeout: 5000 }, before);
    stored = await sw.evaluate(async () => (await chrome.storage.local.get('store-site'))['store-site'].sites.flat().map((item) => item.name));
    assert.deepEqual(stored, ['Example', 'Wallpaper', 'Settings', 'Google'], 'Cancellation preserves stored order');

    await page.evaluate(() => {
      const source = [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Google');
      const target = [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Wallpaper');
      const rect = target.getBoundingClientRect();
      const transfer = new DataTransfer();
      window.__insertionTransfer = transfer;
      source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: rect.left + rect.width * .15, clientY: rect.top + rect.height / 2 }));
    });
    await page.waitForSelector('#site-items .insertion-preview[data-insert-index="1"]');
    await page.evaluate(() => {
      const target = [...document.querySelectorAll('#site-items .icon')].find((item) => item.querySelector('.icon-name').textContent === 'Wallpaper');
      const rect = target.getBoundingClientRect();
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__insertionTransfer, clientX: rect.left + rect.width * .15, clientY: rect.top + rect.height / 2 }));
      delete window.__insertionTransfer;
    });
    await page.waitForFunction(async () => {
      const items = (await chrome.storage.local.get('store-site'))['store-site'].sites.flat();
      return items.map((item) => item.name).join('|') === 'Example|Google|Wallpaper|Settings';
    }, { timeout: 5000 });
  });

  await step('no uncaught page errors', async () => {
    // Missing website icons are expected (they fall back to a letter); ignore those console lines.
    assert.deepEqual(errors.filter((e) => !e.includes('Failed to load resource')), []);
  });
} finally {
  await browser.close();
}

if (failures) {
  console.log(`${failures} step(s) failed`);
  process.exit(1);
}
console.log('e2e smoke passed');

