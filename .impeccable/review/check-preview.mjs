import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto('http://127.0.0.1:7100/', { waitUntil: 'networkidle0' });
  await page.waitForSelector('#site-items .icon');
  await page.click('#btn-settings');
  const presetCount = await page.$$eval('#sec-themes [data-theme]', (elements) => elements.length);
  await page.click('[data-theme="ocean"]');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'ocean');
  console.log(JSON.stringify({ presetCount, errors, preview: 'ok' }));
} finally {
  await browser.close();
}
