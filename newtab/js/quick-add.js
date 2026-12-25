import { state, savePages } from './context.js';
import { defaultSite, addSite, moveIntoFolder } from '../../shared/sites.js';
import { effectiveLayout } from '../../shared/settings.js';
import { normalizeUrl, toast } from '../../shared/util.js';
import { getActiveTheme } from '../../shared/themes.js';

const INTERNAL_DRAG_TYPE = 'application/x-newgrid-shortcuts';
const isInternalGridDrag = (dataTransfer) => Array.from(dataTransfer?.types || []).includes(INTERNAL_DRAG_TYPE);

function droppedUrl(dataTransfer) {
  const raw = dataTransfer?.getData('text/uri-list')?.split(/\r?\n/).find((line) => line && !line.startsWith('#'))
    || dataTransfer?.getData('text/plain') || '';
  const url = normalizeUrl(raw.trim());
  return url && /^https?:\/\//i.test(url) ? url : null;
}

async function addUrl(url, page = state.currentPage, folderId = '') {
  const parsed = new URL(url);
  const name = parsed.hostname.replace(/^www\./, '') || parsed.hostname;
  const theme = getActiveTheme(state.theme);
  const item = defaultSite({ name, target: url, type: 'web', bgType: 'color', bgColor: theme.colors.accent, bgText: name.charAt(0).toUpperCase() });
  await savePages((pages) => {
    if (folderId) {
      addSite(pages, item, effectiveLayout(state.setting).capacity, Math.min(page, pages.length - 1));
      moveIntoFolder(pages, item.id, folderId);
    } else state.currentPage = addSite(pages, item, effectiveLayout(state.setting).capacity, Math.max(0, Math.min(page, pages.length - 1)));
  });
  toast(folderId ? 'Link added to folder · Ctrl Z to undo' : `Added ${name} · Ctrl Z to undo`);
}

export function bindQuickAdd() {
  document.addEventListener('paste', (event) => {
    if (event.target.closest('input, textarea, [contenteditable="true"]') || document.querySelector('.overlay:not(.hide)')) return;
    const url = droppedUrl(event.clipboardData);
    if (!url) return;
    event.preventDefault();
    addUrl(url).catch((error) => toast(error.message));
  });
  document.addEventListener('dragover', (event) => {
    if (isInternalGridDrag(event.dataTransfer)) return;
    if (!event.dataTransfer?.types.includes('text/uri-list') && !event.dataTransfer?.types.includes('text/plain')) return;
    if (event.target.closest('.overlay:not(.hide):not(#overlay-folder)') || event.target.closest('#drawer, input, textarea')) return;
    if (!event.target.closest('#main, #overlay-folder, #prev, #next, #site-dots')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    document.body.classList.add('quick-url-drag');
  });
  document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) document.body.classList.remove('quick-url-drag'); });
  document.addEventListener('drop', (event) => {
    document.body.classList.remove('quick-url-drag');
    if (isInternalGridDrag(event.dataTransfer)) return;
    if (event.target.closest('.overlay:not(.hide):not(#overlay-folder)') || event.target.closest('#drawer, input, textarea')) return;
    if (!event.target.closest('#main, #overlay-folder, #prev, #next, #site-dots')) return;
    const url = droppedUrl(event.dataTransfer);
    if (!url) return;
    event.preventDefault();
    event.stopPropagation();
    const folderIcon = event.target.closest('.icon[data-kind="folder"]');
    const folderOverlay = event.target.closest('#overlay-folder');
    const dot = event.target.closest('[data-goto]');
    const page = dot ? Number(dot.dataset.goto) : Number(event.target.closest('[data-page]')?.dataset.page ?? state.currentPage);
    const folderId = folderIcon?.dataset.id || folderOverlay?.dataset.folderId || '';
    addUrl(url, Number.isFinite(page) ? page : state.currentPage, folderId).catch((error) => toast(error.message));
  });
}
