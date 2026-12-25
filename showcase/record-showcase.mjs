import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = join(root, 'showcase', 'work');
const scenesOut = join(work, 'scenes');
const framesOut = join(work, 'frames');
const manifestPath = join(work, 'scene-manifest.json');
const ffmpeg = join(root, 'showcase', 'tools', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');
const browserPath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const only = new Set((process.argv.find((arg) => arg.startsWith('--only='))?.slice(7) || '').split(',').filter(Boolean));
const force = process.argv.includes('--force');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync(scenesOut, { recursive: true });
mkdirSync(framesOut, { recursive: true });

const scenes = [
  {
    id: 'intro', mode: 'intro',
    config: { index: 0, mode: 'intro', title: 'Your corner of the internet. Beautifully organized.', progress: 0 },
    async capture(page) {
      await page.evaluate(async () => { await Demo.wait(5200); });
    },
  },
  {
    id: 'grid',
    config: { index: 1, kicker: 'THE FLUID GRID', title: 'Everything you love. Right where you want it.', subtitle: 'Drag, drop and watch every shortcut make room — across rows and pages.', pills: ['Live insertion reflow', 'Quick add', 'Custom icons'], accent: '#a7c7ff', rgb: '167,199,255' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(700);
        await Demo.move('[data-id="siteId-notion"]');
        Demo.callout('Drop in. The grid makes room.', '[data-id="siteId-notion"]', { x: 45, y: -85 });
        await Demo.drag('[data-id="siteId-reddit"]', '[data-id="siteId-notion"]', { ox: .14, preview: 1050 });
        Demo.hideCallout();
        await Demo.camera(1.24, '[data-id="siteId-reddit"]');
        await Demo.wait(650);
        await Demo.camera(1);
        await Demo.click('#btn-add');
        await Demo.type('#editor-form [name="name"]', 'Readwise Reader', { delay: 34 });
        await Demo.type('#editor-form [name="target"]', 'https://readwise.io/read', { delay: 18 });
        await Demo.click('#overlay-editor [data-mode="image"]');
        await Demo.type('#ed-link', 'http://127.0.0.1:7188/showcase/assets/icons/readwise.svg', { delay: 12 });
        await Demo.click('#ed-link-use', { after: 700 });
        await Demo.click('#ed-zoom-in', { after: 350 });
        await Demo.click('#editor-form .primary', { after: 900 });
      });
    },
  },
  {
    id: 'folders',
    config: { index: 2, kicker: 'FOLDERS WITHOUT FRICTION', title: 'Group more. Clutter less.', subtitle: 'Reorder inside a folder, then drag anything straight back onto the grid.', pills: ['Nested organization', 'Internal reordering', 'Drag out to grid'], accent: '#c4b5fd', rgb: '196,181,253' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(650);
        await Demo.click('[data-id="folderId-dev"]', { after: 700 });
        Demo.callout('A home for your everyday tools', '#overlay-folder .folder-items', { x: 35, y: -70 });
        await Demo.wait(700);
        Demo.hideCallout();
        await Demo.drag('#overlay-folder [data-id="siteId-codepen"]', '#overlay-folder [data-id="siteId-github"]', { ox: .2, preview: 700 });
        Demo.callout('Drag beyond the folder to release a shortcut', '#overlay-folder .folder-items', { x: 40, y: -70 });
        await Demo.drag('#overlay-folder [data-id="siteId-mdn"]', '.page[data-active="true"] .cell.empty', { overlay: '#overlay-folder', preview: 950, after: 1200 });
        Demo.hideCallout();
        await Demo.wait(900);
      });
    },
  },
  {
    id: 'motion',
    config: { index: 3, kicker: 'MOTION LAB', title: 'Every page turn has a personality.', subtitle: 'Nineteen handcrafted transitions. Named pages. Infinite turns — even on a single page.', pills: ['19 transitions', 'Speed + intensity', 'Infinite wrap'], accent: '#f0abfc', rgb: '240,171,252' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(600);
        await Demo.click('#next', { after: 1150 });
        await Demo.click('#next', { after: 1150 });
        await Demo.click('#next', { after: 1000 });
        await Demo.click('#btn-settings');
        await Demo.select('#set-layout-easing', 'snake_crawl');
        await Demo.click('#motion-preview', { after: 1250 });
        await Demo.select('#set-layout-easing', 'page_turn');
        await Demo.click('#motion-preview', { after: 1350 });
        await Demo.select('#set-layout-easing', 'portal_warp');
        Demo.callout('Preview every effect before you commit', '#motion-preview', { x: -380, y: -70 });
        await Demo.click('#motion-preview', { after: 1400 });
        Demo.hideCallout();
        await Demo.value('#set-motion-speed', '1.25');
        await Demo.value('#set-motion-intensity', '1.2');
        await Demo.click('#motion-preview', { after: 1400 });
      });
    },
  },
  {
    id: 'layout',
    config: { index: 4, kicker: 'PRECISION LAYOUT', title: 'Tune the grid to your rhythm.', subtitle: 'Rows, columns, breathing room and icon styling — all independently adjustable.', pills: ['Up to 6 × 10', 'Fine spacing', 'Visual icon editor'], accent: '#93c5fd', rgb: '147,197,253' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(550);
        await Demo.click('#btn-settings');
        await Demo.value('#set-layout-colGap', '44');
        await Demo.value('#set-layout-rowGap', '32');
        await Demo.value('#set-layout-col', '5');
        await Demo.value('#set-icon-scale', '.92');
        await Demo.value('#set-icon-radius', '.5');
        await Demo.click('#drawer .close');
        await Demo.move('[data-id="siteId-figma"]');
        Demo.q('[data-id="siteId-figma"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        await Demo.wait(800);
        await Demo.camera(1.09, '#overlay-editor .editor-box');
        await Demo.click('#overlay-editor [data-mode="image"]');
        await Demo.click('#ed-zoom-in', { after: 450 });
        await Demo.click('#ed-zoom-in', { after: 650 });
        await Demo.click('#editor-form .primary', { after: 700 });
      });
    },
  },
  {
    id: 'wallpaper',
    config: { index: 5, kicker: 'AMBIENT WALLPAPERS', title: 'Set the scene. Then make it move.', subtitle: 'Images, GIFs and video, with focal cropping, living motion and palettes made from your wallpaper.', pills: ['Image · GIF · video', 'Living ambience', 'Generated palettes'], accent: '#7dd3c0', rgb: '125,211,192' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(550);
        await Demo.click('#btn-settings');
        await Demo.click('[data-use="wp-aurora"]', { after: 800 });
        await Demo.value('#wp-fx', '68');
        await Demo.value('#wp-zoom', '1.2');
        await Demo.select('#wp-ambience', 'aurora');
        await Demo.click('#wp-living', { after: 900 });
        Demo.callout('Subtle motion. Full control.', '#wp-living', { x: -350, y: -65 });
        await Demo.wait(850);
        Demo.hideCallout();
        await Demo.click('#wp-generate-theme', { after: 2100 });
        await Demo.camera(1.09, '#overlay-palette .palette-box');
        await Demo.wait(1100);
      });
    },
  },
  {
    id: 'search',
    config: { index: 6, kicker: 'SMARTER SEARCH', title: 'Search without breaking your flow.', subtitle: 'Switch engines and categories, rediscover local recents, find shortcuts, or jump with a bang.', pills: ['Multiple engines', 'Local suggestions', '!yt · !gh · !g'], accent: '#fcd34d', rgb: '252,211,77' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(550);
        await Demo.camera(1.36, '#search-form');
        await Demo.click('#engine-btn');
        await Demo.wait(400);
        await Demo.click('#engine-menu [data-engine="bing"]');
        await Demo.click('#type-tabs [data-type="photos"]');
        await Demo.type('#search-input', 'calm software design', { delay: 55, after: 900 });
        await Demo.type('#search-input', '!yt ambient focus', { delay: 60, after: 1200 });
        Demo.callout('A faster route to exactly where you’re going', '#search-suggestions', { x: 80, y: 70 });
        await Demo.wait(1500);
      });
    },
  },
  {
    id: 'themes',
    config: { index: 7, kicker: 'THEME STUDIO', title: 'A look that feels like you.', subtitle: 'Twelve presets, custom palettes and fonts, live contrast checks, safe CSS, and portable theme files.', pills: ['12 presets', 'Custom theme builder', 'Import + export'], accent: '#f9a8d4', rgb: '249,168,212' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-settings');
        await Demo.click('[data-theme="ocean"]', { after: 650 });
        await Demo.click('[data-theme="porcelain"]', { after: 650 });
        await Demo.click('[data-theme="rose"]', { after: 650 });
        await Demo.click('#theme-builder summary');
        await Demo.type('#theme-form [name="themeName"]', 'Aurora Mist', { delay: 50 });
        await Demo.value('#theme-form [name="canvas"]', '#11162b');
        await Demo.value('#theme-form [name="surface"]', '#202743');
        await Demo.value('#theme-form [name="accent"]', '#a99bf8');
        await Demo.select('#theme-form [name="font"]', 'Inter');
        await Demo.move('#theme-contrast');
        await Demo.wait(650);
        await Demo.click('#theme-save', { after: 1000 });
        await Demo.camera(1.07, '#sec-themes');
        await Demo.move('#theme-export');
        Demo.callout('Your themes travel with every backup', '#theme-export', { x: -430, y: -60 });
        await Demo.wait(1200);
      });
    },
  },
  {
    id: 'power',
    config: { index: 8, kicker: 'POWER EDITING', title: 'Small shortcuts. Serious speed.', subtitle: 'Select, duplicate, reposition and undo — with precise mouse and keyboard control.', pills: ['Multi-select', 'Alt + arrows', '20-step Undo'], accent: '#fdba74', rgb: '253,186,116' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(550);
        await Demo.click('#btn-select');
        await Demo.click('[data-id="siteId-youtube"]');
        await Demo.click('[data-id="siteId-gmail"]');
        Demo.callout('Two shortcuts. One action.', '#selection-toolbar', { x: 30, y: -70 });
        await Demo.wait(650);
        await Demo.click('[data-selection-action="duplicate"]', { after: 900 });
        Demo.hideCallout();
        Demo.showKey('Ctrl + Z');
        Demo.q('[data-id="siteId-notion"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
        await Demo.wait(1000);
        const notion = Demo.q('[data-id="siteId-notion"]');
        notion.focus();
        Demo.showKey('Alt + →');
        notion.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true }));
        await Demo.wait(1100);
        await Demo.camera(1.24, '[data-id="siteId-notion"]');
        await Demo.wait(650);
        await Demo.camera(1);
      });
    },
  },
  {
    id: 'workspaces',
    config: { index: 9, kicker: 'WORKSPACES + COMMANDS', title: 'A different space for every state of mind.', subtitle: 'Keep separate grids and appearances, then reach anything from one local command palette.', pills: ['Independent spaces', 'Ctrl K', 'Local answers'], accent: '#5eead4', rgb: '94,234,212' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-workspaces', { after: 650 });
        await Demo.camera(1.1, '#overlay-workspaces .workspaces-box');
        await Demo.move('[data-switch-workspace="studio"]');
        await Demo.click('[data-switch-workspace="focus"]', { after: 1000 });
        await Demo.camera(1);
        Demo.callout('Deep Focus. One click away.', '#btn-workspaces', { x: 40, y: 55 });
        await Demo.wait(750);
        Demo.hideCallout();
        await Demo.click('#btn-command', { after: 600 });
        await Demo.type('#command-input', '128 / 8', { delay: 90, after: 1100 });
        await Demo.type('#command-input', 'Design Studio', { delay: 55, after: 1000 });
        Demo.callout('Launch, switch, calculate — all locally', '#command-results', { x: 70, y: 65 });
        await Demo.wait(1000);
      });
    },
  },
  {
    id: 'popup', mode: 'popup',
    config: { index: 10, mode: 'popup', kicker: 'ONE-CLICK CAPTURE', title: 'See it. Save it. Find it instantly.', subtitle: 'The current site, ready to file exactly where it belongs.', pills: ['Auto title + icon', 'Upload or link', 'Workspace · page · folder'], accent: '#a5b4fc', rgb: '165,180,252' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(650);
        await Demo.type('#name', 'MDN · Web Docs', { delay: 48 });
        await Demo.value('#bg-color', '#5b5bd6');
        await Demo.type('#icon-url', 'http://127.0.0.1:7188/showcase/assets/icons/mdn.svg', { delay: 14 });
        await Demo.click('#use-icon-link', { after: 800 });
        await Demo.select('#target-workspace', 'focus');
        await Demo.select('#target-page', '1');
        await Demo.move('#icon-file');
        Demo.callout('Use the detected icon, a link, or your own image', '#icon-file', { x: -545, y: -80 });
        await Demo.wait(1200);
        Demo.hideCallout();
        await Demo.move('#icon-zoom');
        await Demo.wait(500);
        await Demo.click('#add-button', { after: 1200 });
      });
    },
  },
  {
    id: 'later',
    config: { index: 11, kicker: 'LATER SHELF', title: 'Not now does not mean never.', subtitle: 'A calm, searchable home for pages — with notes, tags, pins, reminders and a snooze button.', pills: ['Notes + tags', 'Reminders', 'Smart archive'], accent: '#bef264', rgb: '190,242,100' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-later', { after: 650 });
        await Demo.camera(1.08, '#overlay-later .later-box');
        await Demo.type('#later-search', 'webgl', { delay: 85, after: 750 });
        await Demo.type('#later-search', '', { after: 600 });
        await Demo.click('#later-list .later-edit summary');
        await Demo.type('#later-list [data-note-later="later-1"]', ' Save the references for Friday.', { append: true, delay: 30 });
        await Demo.select('[data-remind-later="later-2"]', 'tomorrow');
        await Demo.click('[data-pin-later="later-2"]');
        await Demo.click('[data-later-tab="archived"]', { after: 850 });
        await Demo.click('[data-later-tab="pending"]', { after: 800 });
      });
    },
  },
  {
    id: 'insights',
    config: { index: 12, kicker: 'PRIVATE INSIGHTS', title: 'Your habits. Your data. Nothing leaves.', subtitle: 'Understand what you actually use, compare workspaces, and surface your frequently used shortcuts.', pills: ['No history access', 'Local-only metrics', 'Frequently used page'], accent: '#67e8f9', rgb: '103,232,249' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-insights', { after: 750 });
        await Demo.camera(1.08, '#overlay-insights .insights-box');
        await Demo.move('#insight-chart');
        await Demo.wait(700);
        await Demo.move('#insights-smart-page');
        await Demo.click('#insights-smart-page', { after: 800 });
        await Demo.click('#overlay-insights .close');
        await Demo.camera(1);
        Demo.callout('A smart page, generated only on this device', '#site-dots', { x: 60, y: -75 });
        await Demo.click('#site-dots .dot:last-child', { after: 1300 });
        Demo.hideCallout();
        await Demo.wait(650);
      });
    },
  },
  {
    id: 'sessions',
    config: { index: 13, kicker: 'TAB SESSIONS', title: 'Pick up exactly where you left off.', subtitle: 'Name a window now. Restore its tabs later — here, or in a fresh window.', pills: ['Named sessions', 'Optional tab access', 'Two restore modes'], accent: '#c4b5fd', rgb: '196,181,253' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-sessions', { after: 750 });
        await Demo.camera(1.1, '#overlay-sessions .sessions-box');
        await Demo.type('#session-name', 'Research — Friday', { delay: 60 });
        await Demo.move('[data-open-session="session-research"]');
        Demo.callout('Restore in this window or open a new one', '[data-open-session="session-research"]', { x: -500, y: -75 });
        await Demo.wait(1700);
        await Demo.move('[data-add-session="session-project"]');
        await Demo.wait(900);
      });
    },
  },
  {
    id: 'boards',
    config: { index: 14, kicker: 'PORTABLE BOARDS', title: 'Share the setup. Keep the control.', subtitle: 'Package a workspace or a single folder. Shared boards merge in — they never replace your existing grid.', pills: ['Workspace or folder', 'Theme + wallpaper', 'Merge-only imports'], accent: '#93c5fd', rgb: '147,197,253' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-settings');
        await Demo.select('#board-source', 'folder:folderId-dev');
        await Demo.move('#board-export');
        Demo.callout('A complete little world, in one JSON file', '#sec-boards', { x: -520, y: -70 });
        await Demo.click('#board-export', { after: 1000 });
        await Demo.move('#board-import');
        await Demo.wait(700);
        Demo.hideCallout();
        await Demo.camera(1.14, '#sec-boards');
        await Demo.wait(1100);
      });
    },
  },
  {
    id: 'backup',
    config: { index: 15, kicker: 'BACKUP + RECOVERY', title: 'Move devices. Not your shortcuts around.', subtitle: 'Preview every import, choose categories, merge safely, and keep five local restore points.', pills: ['Full backups', 'Selective import', 'Local restore points'], accent: '#86efac', rgb: '134,239,172' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(500);
        await Demo.click('#btn-settings');
        await Demo.click('#btn-restore-point', { after: 900 });
        await Demo.click('input[name="import-mode"][value="merge"]');
        const payload = { version: 1, exportedAt: Date.now(), data: Demo.stores() };
        const transfer = new DataTransfer();
        transfer.items.add(new File([JSON.stringify(payload)], 'newgrid-backup.json', { type: 'application/json' }));
        const input = Demo.q('#import-file');
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await Demo.wait(1000);
        await Demo.move('#import-preview');
        Demo.callout('See exactly what arrives before anything changes', '#import-preview', { x: -540, y: -75 });
        await Demo.camera(1.13, '#import-preview');
        await Demo.wait(1600);
        await Demo.move('#restore-points');
        await Demo.wait(850);
      });
    },
  },
  {
    id: 'mobile', mode: 'mobile',
    config: { index: 16, mode: 'mobile', kicker: 'RESPONSIVE BY DESIGN', title: 'Your desktop layout. Beautifully at home on mobile.', subtitle: 'Imported grids reflow automatically — no microscopic icons, no broken spacing.', pills: ['Adaptive columns', 'Touch-friendly controls', 'Same local data'], accent: '#f0abfc', rgb: '240,171,252' },
    async capture(page) {
      await page.evaluate(async () => {
        await Demo.wait(750);
        await Demo.move('#search-input');
        await Demo.wait(450);
        await Demo.move('[data-id="siteId-notion"]');
        await Demo.wait(550);
        await Demo.click('#next', { after: 1250 });
        await Demo.click('#next', { after: 1250 });
        await Demo.click('#site-dots .dot:first-child', { after: 1100 });
        await Demo.move('[data-id="folderId-dev"]');
        await Demo.click('[data-id="folderId-dev"]', { after: 850 });
        await Demo.wait(600);
      });
    },
  },
  {
    id: 'closing', mode: 'intro',
    config: { index: 18, mode: 'intro', title: 'Make every new tab feel like yours.', progress: 100 },
    async capture(page) {
      await page.evaluate(async () => {
        document.querySelector('.intro p').innerHTML = 'Local only. No account. No tracking.<br><strong>Make every new tab feel like yours.</strong>';
        document.querySelector('.hero-pills').innerHTML = '<span>Chrome</span><span>Firefox</span><span>Your grid. Your rules.</span>';
        document.querySelector('.intro').classList.remove('hide');
        await Demo.wait(5600);
      });
    },
  },
];

function runFfmpeg(args) {
  const result = spawnSync(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`FFmpeg failed (${result.status}): ${result.stderr?.slice(-4000)}`);
}

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try { const response = await fetch('http://127.0.0.1:7188/showcase/stage.html'); if (response.ok) return; } catch {}
    await wait(120);
  }
  throw new Error('The showcase server did not start.');
}

const selected = scenes.filter((scene) => !only.size || only.has(scene.id));
if (!selected.length) throw new Error(`No matching scenes. Available: ${scenes.map((scene) => scene.id).join(', ')}`);
const server = spawn(process.execPath, ['scripts/dev-server.mjs', '--port=7188'], { cwd: root, stdio: 'pipe' });
let serverOutput = '';
server.stdout.on('data', (chunk) => { serverOutput += chunk; });
server.stderr.on('data', (chunk) => { serverOutput += chunk; });
let browser;
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { width: 1920, height: 1080, fps: 30, scenes: {} };

try {
  await waitForServer();
  browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=1', '--hide-scrollbars'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => console.error('PAGE', error.message));
  await page.goto('http://127.0.0.1:7188/showcase/stage.html', { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);

  for (const scene of selected) {
    const clip = join(scenesOut, `${scene.id}.mp4`);
    if (existsSync(clip) && manifest.scenes[scene.id] && !force) {
      console.log(`SKIP ${scene.id} (${manifest.scenes[scene.id].duration.toFixed(2)}s)`);
      continue;
    }
    const frames = join(framesOut, scene.id);
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames, { recursive: true });
    console.log(`RECORD ${scene.id}`);

    await page.evaluate(async ({ config, mode, id }) => {
      Demo.hideCallout();
      Demo.hideCursor();
      if (id === 'intro' || id === 'closing') {
        Demo.scene(config);
        return;
      }
      if (mode === 'popup') {
        Demo.seed();
        Demo.scene(config);
        await Demo.load('/popup/popup.html', '#add-button');
        Demo.scene(config);
      } else if (mode === 'mobile') {
        Demo.seed();
        Demo.scene(config);
        await Demo.load('/newtab/index.html');
        Demo.scene(config);
      } else {
        await Demo.reset();
        Demo.scene(config);
      }
    }, { config: scene.config, mode: scene.mode, id: scene.id });

    const cdp = await page.createCDPSession();
    let count = 0;
    cdp.on('Page.screencastFrame', async (event) => {
      writeFileSync(join(frames, `${String(++count).padStart(5, '0')}.jpg`), Buffer.from(event.data, 'base64'));
      try { await cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }); } catch {}
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 3 });
    try {
      await scene.capture(page);
      await wait(650);
    } finally {
      try { await cdp.send('Page.stopScreencast'); } catch {}
      await wait(250);
      await cdp.detach().catch(() => {});
    }
    if (count < 2) throw new Error(`${scene.id}: only ${count} frames captured`);
    await page.screenshot({ path: join(work, `scene-${scene.id}-end.png`) });
    runFfmpeg(['-y', '-framerate', '30', '-i', join(frames, '%05d.jpg'), '-frames:v', String(count), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip]);
    manifest.scenes[scene.id] = { id: scene.id, frames: count, duration: count / 30, file: clip, title: scene.config.title };
    manifest.order = scenes.map((item) => item.id);
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`DONE ${scene.id}: ${count} frames, ${(count / 30).toFixed(2)}s`);
  }
} catch (error) {
  console.error(error.stack || error);
  if (serverOutput) console.error(serverOutput.slice(-2000));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
