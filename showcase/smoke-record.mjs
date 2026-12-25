import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'showcase', 'work', 'smoke');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['scripts/dev-server.mjs', '--port=7188'], { cwd: root, stdio: 'pipe' });
let browser;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  await wait(700);
  browser = await puppeteer.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=1'] });
  const page = await browser.newPage(); await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('PAGE', error.message));
  await page.goto('http://127.0.0.1:7188/showcase/stage.html', { waitUntil: 'networkidle0' });
  await page.evaluate(async () => { Demo.scene({ index: 0, mode: 'intro', title: 'Your corner of the internet.', subtitle: '' }); await Demo.wait(1200); Demo.scene({ index: 1, kicker: 'THE NEW TAB, REIMAGINED', title: 'Make space for what matters.', subtitle: 'A faster, calmer, beautifully personal start to every tab.', pills: ['Fluid grid', 'Local only', 'Made for you'] }); await Demo.reset(); });
  await wait(1200);
  await page.screenshot({ path: join(root, 'showcase', 'work', 'stage-preview.png') });
  const cdp = await page.createCDPSession(); let frames = 0;
  cdp.on('Page.screencastFrame', async (event) => { writeFileSync(join(out, `${String(++frames).padStart(5, '0')}.jpg`), Buffer.from(event.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }); } catch {} });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 3 });
  await page.evaluate(async () => { await Demo.move('[data-id="siteId-github"]'); await Demo.move('[data-id="siteId-youtube"]'); await Demo.drag('[data-id="siteId-reddit"]', '[data-id="siteId-notion"]', { ox: .15 }); await Demo.camera(1.25, '[data-id="siteId-github"]'); await Demo.wait(700); await Demo.camera(1); });
  await wait(800); await cdp.send('Page.stopScreencast');
  console.log(`Captured ${frames} frames`);
  console.log(`Preview: ${join(root, 'showcase', 'work', 'stage-preview.png')}`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
