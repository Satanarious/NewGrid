import { STORE_KEYS } from '../shared/defaults.js';
import { read, write } from '../shared/storage.js';
import { mergeSetting } from '../shared/settings.js';
import { addSite, allSites, capacityOf, defaultSite, normalize, findPos, getItem, removeById, moveIntoFolder } from '../shared/sites.js';
import { normalizeUrl, readFileAsDataUrl } from '../shared/util.js';
import { getActiveTheme, isDarkTheme } from '../shared/themes.js';
import { normalizeLaterState, upsertLaterItem } from '../shared/later.js';
import { normalizeWorkspaceStore, replaceWorkspaceSnapshot } from '../shared/workspaces.js';

const $ = (id) => document.getElementById(id);
const form = $('add-form');
const nameInput = $('name');
const urlInput = $('url');
const iconUrlInput = $('icon-url');
const letterInput = $('icon-letter');
const colorInput = $('bg-color');
const addButton = $('add-button');
const laterButton = $('later-button');
const status = $('status');
const MAX_FILE = 10 * 1024 * 1024;
const MAX_ICON_SIZE = 512;

let detectedIcon = null;
let icon = { kind: 'text', src: '', natW: 0, natH: 0, zoom: 1 };
let loadToken = 0;
let letterTouched = false;
let duplicate = false;
let duplicateItem = null;
let duplicateTimer = 0;
let duplicateCheckToken = 0;
let saving = false;

function setStatus(message = '', state = '') {
  status.textContent = message;
  if (state) status.dataset.state = state;
  else delete status.dataset.state;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be loaded. Check the link and try again.'));
    image.src = src;
  });
}

function letterForName() {
  const source = nameInput.value.trim() || $('current-host').textContent || 'N';
  return [...source].find((character) => /[\p{L}\p{N}]/u.test(character))?.toUpperCase() || 'N';
}

function renderPreview() {
  const name = nameInput.value.trim() || 'Your shortcut';
  $('preview-name').textContent = name;
  $('preview-name').title = name;
  $('preview-letter').textContent = letterInput.value || 'N';
  $('icon-preview').style.background = colorInput.value;
  const image = $('preview-image');
  const hasImage = icon.kind !== 'text' && Boolean(icon.src);
  image.classList.toggle('hide', !hasImage);
  image.classList.toggle('favicon', icon.kind === 'favicon');
  $('preview-letter').classList.toggle('hide', hasImage);
  if (hasImage && image.src !== icon.src) image.src = icon.src;
  image.style.transform = `scale(${icon.zoom || 1})`;
  if (!hasImage) image.removeAttribute('src');
  $('icon-zoom-label').classList.toggle('hide', !hasImage);
  $('icon-zoom').value = icon.zoom || 1;
  addButton.querySelector('span').textContent = duplicate && !$('duplicate-copy').checked ? 'Update existing shortcut' : 'Add to NewGrid';
}

function validImageLink(value) {
  const input = value.trim();
  if (/^data:image\//i.test(input)) return input;
  const url = normalizeUrl(input);
  return url && /^https?:\/\//i.test(url) ? url : null;
}

async function useImageLink(value, kind = 'image', automatic = false) {
  const src = validImageLink(value);
  if (!src) {
    if (!automatic) setStatus('Enter a valid HTTP(S) image link.', 'error');
    return false;
  }
  const token = ++loadToken;
  if (!automatic) setStatus('Loading image…');
  try {
    const image = await loadImage(src);
    if (token !== loadToken) return false;
    icon = { kind, src, natW: image.naturalWidth, natH: image.naturalHeight, zoom: kind === 'favicon' ? 0.62 : 1 };
    iconUrlInput.value = src;
    renderPreview();
    setStatus();
    return true;
  } catch (error) {
    if (token === loadToken && !automatic) setStatus(error.message, 'error');
    return false;
  }
}

async function detectIcon(tab) {
  const candidates = [];
  if (tab.favIconUrl) candidates.push(tab.favIconUrl);
  try {
    const origin = new URL(tab.url).origin;
    if (/^https?:/.test(origin)) candidates.push(`${origin}/favicon.ico`);
  } catch {
    // Restricted browser pages simply use the letter fallback.
  }
  for (const candidate of [...new Set(candidates)]) {
    const src = validImageLink(candidate);
    if (!src) continue;
    try {
      const image = await loadImage(src);
      detectedIcon = { kind: 'favicon', src, natW: image.naturalWidth, natH: image.naturalHeight, zoom: 0.62 };
      icon = { ...detectedIcon };
      iconUrlInput.value = src;
      renderPreview();
      return;
    } catch {
      // Try the site's conventional favicon location next.
    }
  }
  renderPreview();
}

async function applyTheme() {
  const stored = await read(STORE_KEYS.theme, { active: 'midnight', custom: [] });
  const theme = getActiveTheme(stored);
  for (const [key, value] of Object.entries(theme.colors)) document.documentElement.style.setProperty(`--theme-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`, value);
  document.documentElement.style.colorScheme = isDarkTheme(theme) ? 'dark' : 'light';
}

async function prefill() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    nameInput.value = (tab.title || '').trim() || tab.url || '';
    urlInput.value = tab.url || '';
    letterInput.value = letterForName();
    try {
      $('current-host').textContent = new URL(tab.url).hostname || tab.url || 'Current website';
    } catch {
      $('current-host').textContent = tab.url || 'Current website';
    }
    renderPreview();
    await Promise.all([detectIcon(tab), checkDuplicate()]);
  } catch {
    setStatus('You can still enter a website manually.', 'error');
  }
}

async function readGrid(workspaceId = $('target-workspace').value) {
  const [siteStore, settingStore, workspaceValue] = await Promise.all([
    read(STORE_KEYS.site, { sites: [] }),
    read(STORE_KEYS.setting, { setting: {} }),
    read(STORE_KEYS.workspaces, null),
  ]);
  const workspaceStore = normalizeWorkspaceStore(workspaceValue);
  const workspace = workspaceStore?.workspaces.find((item) => item.id === workspaceId) || workspaceStore?.workspaces.find((item) => item.id === workspaceStore.activeId);
  const site = workspace?.snapshot.site || siteStore;
  const settingRaw = workspace?.snapshot.setting || settingStore;
  const setting = mergeSetting(settingRaw.setting);
  const capacity = capacityOf(setting.layout);
  const pages = normalize(structuredClone(site.sites?.length ? site.sites : [[]]), capacity);
  return { pages, capacity, siteStore: site, settingStore: settingRaw, workspaceStore, workspace };
}

function renderDestinationPages(pages, siteStore = null) {
  const pageSelect = $('target-page');
  const previous = pageSelect.value;
  const meta = pages.map((_, index) => siteStore?.pageMeta?.[index]?.name ? `${siteStore.pageMeta[index].name} · Page ${index + 1}` : statePageName(index));
  pageSelect.replaceChildren(...pages.map((_, index) => new Option(meta[index], String(index))), new Option('New page', 'new'));
  pageSelect.value = pages.some((_, index) => String(index) === previous) ? previous : '0';
  renderDestinationFolders(pages);
}

function statePageName(index) {
  return `Page ${index + 1}`;
}

function renderDestinationFolders(pages) {
  const select = $('target-folder');
  const page = pages[Number($('target-page').value)] || [];
  select.replaceChildren(new Option('No folder', ''), ...page.filter((item) => item.children).map((folder) => new Option(folder.name, folder.id)));
}

async function setupDestinations() {
  const { pages, workspaceStore } = await readGrid('');
  const select = $('target-workspace');
  const workspaces = workspaceStore?.workspaces || [{ id: 'main', name: 'Main' }];
  select.replaceChildren(...workspaces.map((workspace) => new Option(workspace.name, workspace.id)));
  select.value = workspaceStore?.activeId || 'main';
  renderDestinationPages(pages, (await readGrid()).siteStore);
}

function clearDuplicate() {
  duplicate = false;
  duplicateItem = null;
  $('duplicate-note').classList.add('hide');
  $('duplicate-copy-label').classList.add('hide');
}

async function checkDuplicate() {
  const token = ++duplicateCheckToken;
  const target = normalizeUrl(urlInput.value);
  if (!target) {
    clearDuplicate();
    renderPreview();
    return;
  }
  const { pages } = await readGrid();
  // A slower workspace/storage read must never apply to a newer URL or target.
  if (token !== duplicateCheckToken || normalizeUrl(urlInput.value) !== target) return;
  duplicateItem = allSites(pages).find((site) => normalizeUrl(site.target) === target) || null;
  duplicate = Boolean(duplicateItem);
  $('duplicate-note').classList.toggle('hide', !duplicate);
  $('duplicate-copy-label').classList.toggle('hide', !duplicate);
  renderPreview();
}

nameInput.addEventListener('input', () => {
  if (!letterTouched) letterInput.value = letterForName();
  renderPreview();
});
letterInput.addEventListener('input', () => {
  letterTouched = true;
  letterInput.value = letterInput.value.toUpperCase();
  renderPreview();
});
colorInput.addEventListener('input', renderPreview);
$('target-workspace').addEventListener('change', async () => {
  const { pages, siteStore } = await readGrid();
  renderDestinationPages(pages, siteStore);
  await checkDuplicate();
});
$('target-page').addEventListener('change', async () => renderDestinationFolders((await readGrid()).pages));
$('duplicate-copy').addEventListener('change', renderPreview);
$('icon-zoom').addEventListener('input', (event) => { icon.zoom = Number(event.target.value); $('preview-image').style.transform = `scale(${icon.zoom})`; });
urlInput.addEventListener('input', () => {
  clearTimeout(duplicateTimer);
  ++duplicateCheckToken;
  clearDuplicate();
  renderPreview();
  duplicateTimer = setTimeout(checkDuplicate, 180);
  try {
    $('current-host').textContent = new URL(normalizeUrl(urlInput.value)).hostname || 'Website';
  } catch {
    $('current-host').textContent = 'Website';
  }
});

$('use-icon-link').addEventListener('click', () => useImageLink(iconUrlInput.value));
iconUrlInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  useImageLink(iconUrlInput.value);
});
$('use-letter').addEventListener('click', () => {
  ++loadToken;
  icon = { kind: 'text', src: '', natW: 0, natH: 0, zoom: 1 };
  iconUrlInput.value = '';
  setStatus();
  renderPreview();
});
$('reset-icon').addEventListener('click', () => {
  ++loadToken;
  if (!detectedIcon) {
    icon = { kind: 'text', src: '', natW: 0, natH: 0, zoom: 1 };
    iconUrlInput.value = '';
    setStatus('No favicon was detected; using the letter fallback.');
  } else {
    icon = { ...detectedIcon };
    iconUrlInput.value = detectedIcon.src;
    setStatus();
  }
  renderPreview();
});

async function processIconFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) return setStatus('Choose an image file.', 'error');
  if (file.size > MAX_FILE) return setStatus('Choose an image smaller than 10 MB.', 'error');
  setStatus('Preparing image…');
  try {
    const source = await readFileAsDataUrl(file, MAX_FILE);
    const image = await loadImage(source);
    const scale = Math.min(1, MAX_ICON_SIZE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const keepAlpha = /png|webp|gif/i.test(file.type);
    const src = canvas.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', 0.9);
    ++loadToken;
    icon = { kind: 'image', src, natW: canvas.width, natH: canvas.height, zoom: 1 };
    iconUrlInput.value = '';
    setStatus('Image ready');
    renderPreview();
  } catch {
    setStatus('This image could not be read. Try a different file.', 'error');
  }
}

$('icon-file').addEventListener('change', async (event) => {
  await processIconFile(event.target.files[0]);
  event.target.value = '';
});
const previewDrop = $('icon-preview');
previewDrop.addEventListener('dragover', (event) => { event.preventDefault(); previewDrop.classList.add('accepting'); });
previewDrop.addEventListener('dragleave', () => previewDrop.classList.remove('accepting'));
previewDrop.addEventListener('drop', (event) => { event.preventDefault(); previewDrop.classList.remove('accepting'); processIconFile(event.dataTransfer.files[0]); });
document.addEventListener('paste', (event) => {
  const image = [...(event.clipboardData?.items || [])].find((item) => item.type.startsWith('image/'));
  if (image) { event.preventDefault(); processIconFile(image.getAsFile()); }
});

async function saveDestination(grid, pages) {
  const normalized = normalize(pages, grid.capacity);
  const site = { ...grid.siteStore, sites: normalized, redirectVersion: grid.siteStore.redirectVersion || '', updatedIconVersion: grid.siteStore.updatedIconVersion || '11.0.41' };
  if (grid.workspaceStore && grid.workspace) {
    const workspaceStore = replaceWorkspaceSnapshot(grid.workspaceStore, grid.workspace.id, { ...grid.workspace.snapshot, site });
    await write(STORE_KEYS.workspaces, workspaceStore);
    if (grid.workspaceStore.activeId === grid.workspace.id) await write(STORE_KEYS.site, site);
  } else await write(STORE_KEYS.site, site);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saving) return;
  const name = nameInput.value.trim();
  const target = normalizeUrl(urlInput.value);
  if (!name) {
    nameInput.focus();
    return setStatus('Enter a shortcut name.', 'error');
  }
  if (!target) {
    urlInput.focus();
    return setStatus('Enter a valid website URL.', 'error');
  }
  saving = true;
  addButton.disabled = true;
  addButton.querySelector('span').textContent = 'Adding…';
  setStatus('Saving shortcut…');
  try {
    clearTimeout(duplicateTimer);
    await checkDuplicate();
    const grid = await readGrid();
    const { pages, capacity } = grid;
    let item = defaultSite({
      name,
      target,
      type: 'web',
      bgType: icon.kind === 'text' ? 'color' : 'image',
      bgColor: colorInput.value,
      bgText: (letterInput.value.trim() || letterForName()).slice(0, 2),
    });
    if (icon.kind !== 'text' && icon.src) {
      item.iconEdit = {
        mode: 'image', linked: true, src: icon.src,
        natW: icon.natW, natH: icon.natH, zoom: icon.zoom,
        x: 0, y: 0, fx: 0, fy: 0, bg: colorInput.value,
      };
    }
    const updating = duplicateItem && !$('duplicate-copy').checked;
    if (updating) {
      const position = findPos(pages, duplicateItem.id);
      const previous = position ? getItem(pages, position) : duplicateItem;
      item = { ...item, id: previous.id, uuid: previous.uuid, createdAt: previous.createdAt };
      if (position) removeById(pages, previous.id);
    }
    const pageValue = $('target-page').value;
    const folderId = $('target-folder').value;
    if (folderId && !updating) {
      const pageIndex = Number(pageValue) || 0;
      if (!pages[pageIndex]) pages[pageIndex] = [];
      const folder = pages[pageIndex].find((entry) => entry.id === folderId && entry.children);
      if (folder) folder.children.push(item);
      else addSite(pages, item, capacity, pageIndex);
    } else if (folderId && updating) {
      addSite(pages, item, capacity, Number(pageValue) || 0);
      moveIntoFolder(pages, item.id, folderId);
    } else addSite(pages, item, capacity, pageValue === 'new' ? pages.length : Number(pageValue) || 0);
    await saveDestination(grid, pages);
    setStatus(updating ? 'Shortcut updated in your grid.' : 'Shortcut added to your grid.', 'success');
    addButton.querySelector('span').textContent = updating ? 'Updated' : 'Added';
    if ($('open-after').checked) openNewGrid();
  } catch {
    addButton.querySelector('span').textContent = 'Try again';
    setStatus('The shortcut could not be saved. Please try again.', 'error');
  } finally {
    saving = false;
    addButton.disabled = false;
  }
});

laterButton.addEventListener('click', async () => {
  if (saving) return;
  const title = nameInput.value.trim();
  const url = normalizeUrl(urlInput.value);
  if (!title || !url || !/^https?:\/\//i.test(url)) {
    setStatus('Enter a valid page name and HTTP(S) URL.', 'error');
    return;
  }
  saving = true;
  addButton.disabled = true;
  laterButton.disabled = true;
  setStatus('Saving to Later Shelf…');
  try {
    const [current, workspaces] = await Promise.all([
      read(STORE_KEYS.later, { version: 1, items: [] }),
      read(STORE_KEYS.workspaces, { activeId: 'main' }),
    ]);
    const result = upsertLaterItem(normalizeLaterState(current), {
      title, url, icon: icon.kind !== 'text' ? icon.src : '',
    }, $('popup-later-reminder').value, Date.now(), workspaces.activeId || 'main');
    await write(STORE_KEYS.later, result.state);
    laterButton.textContent = result.duplicate ? 'Reminder updated' : 'Saved for later';
    setStatus('Saved locally to your Later Shelf.', 'success');
  } catch (error) {
    laterButton.textContent = 'Try again';
    setStatus(error.message || 'Could not save this page.', 'error');
  } finally {
    saving = false;
    addButton.disabled = false;
    laterButton.disabled = false;
  }
});

function openNewGrid() {
  // The new tab page is overridden by this extension in both browsers.
  const url = /Firefox\//i.test(navigator.userAgent) ? 'about:newtab' : 'chrome://newtab';
  chrome.tabs.create({ url });
}

$('open-newtab').addEventListener('click', openNewGrid);

await applyTheme();
await setupDestinations();
await prefill();
