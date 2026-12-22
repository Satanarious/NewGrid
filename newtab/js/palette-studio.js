import { $, esc, html, toast } from '../../shared/util.js';
import { themesFromPixels } from '../../shared/palette.js';
import { currentWallpaper, sourceFor } from './wallpaper.js';

let requestToken = 0;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (/^https?:\/\//i.test(src)) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This image could not be read. Try a local wallpaper.'));
    image.src = src;
  });
}

async function sampleCurrentWallpaper() {
  const item = currentWallpaper();
  if (!item) throw new Error('Choose an image or video wallpaper first.');
  const canvas = document.createElement('canvas');
  canvas.width = 80;
  canvas.height = 80;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (item.kind === 'video') {
    const video = $('#wp-video');
    if (!video.readyState || video.videoWidth === 0) throw new Error('Wait for the video to load, then try again.');
    context.drawImage(video, 0, 0, 80, 80);
  } else {
    const source = await sourceFor(item);
    const image = await loadImage(source);
    context.drawImage(image, 0, 0, 80, 80);
  }
  return context.getImageData(0, 0, 80, 80).data;
}

function closePalette() {
  requestToken++;
  $('#overlay-palette').classList.add('hide');
}

function themeOption(theme) {
  const vars = Object.entries(theme.colors).map(([key, value]) => `--palette-${key}:${value}`).join(';');
  return `<button type="button" class="generated-theme" data-generated-theme="${esc(theme.id)}" style="${esc(vars)}">
    <span class="generated-theme-art" aria-hidden="true"><i></i><b></b><em></em></span>
    <strong>${esc(theme.name.replace('Wallpaper ', ''))}</strong>
    <span>Use this palette</span>
  </button>`;
}

export async function openPaletteGenerator() {
  const overlay = $('#overlay-palette');
  const results = $('#palette-results');
  const status = $('#palette-status');
  const token = ++requestToken;
  overlay.classList.remove('hide');
  results.replaceChildren();
  status.textContent = 'Sampling colours on this device…';
  $('#palette-generate-another').classList.add('hide');
  try {
    const pixels = await sampleCurrentWallpaper();
    const themes = themesFromPixels(pixels);
    if (token !== requestToken) return;
    status.textContent = 'Four accessible directions from your wallpaper. Nothing was uploaded.';
    results.replaceChildren(html(themes.map(themeOption).join('')));
    results.querySelectorAll('[data-generated-theme]').forEach((button) => button.addEventListener('click', () => {
      const theme = themes.find((item) => item.id === button.dataset.generatedTheme);
      document.dispatchEvent(new CustomEvent('newgrid-theme-seed', { detail: theme }));
      closePalette();
      toast('Palette ready — name it and save');
    }));
  } catch (error) {
    if (token !== requestToken) return;
    status.textContent = error.message.includes('taint') || error.name === 'SecurityError'
      ? 'This remote image blocks colour sampling. Download it and add it as a local wallpaper instead.'
      : error.message;
    $('#palette-generate-another').classList.remove('hide');
  }
}

export function bindPaletteStudio() {
  $('#overlay-palette .close').addEventListener('click', closePalette);
  $('#overlay-palette').addEventListener('click', (event) => { if (event.target.id === 'overlay-palette') closePalette(); });
  $('#palette-generate-another').addEventListener('click', openPaletteGenerator);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-palette').classList.contains('hide')) closePalette();
  });
}
