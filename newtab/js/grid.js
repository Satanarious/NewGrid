import { state, savePages, savePageMeta } from './context.js';
import { $, esc, html, isNewGridTarget, toast } from '../../shared/util.js';
import {
  findPos, getItem, moveBefore, moveIntoFolder, mergeIntoFolder, destroyFolder,
  deleteFolder, renameFolder, addSite, defaultSite, removeById, findIconById,
  duplicateGridItem, normalizePageMeta,
} from '../../shared/sites.js';
import { smartShortcuts } from '../../shared/insights.js';
import { displayLayout, effectiveLayout } from '../../shared/settings.js';
import { siteIconUrl, siteDomain } from '../../shared/icons.js';
import { upgradeIcons } from './icon-cache.js';
import { openTarget } from './launcher.js';
import { confirmDialog } from './confirm.js';
import { openIconEditor } from './icon-editor.js';

const dragState = { id: null, ids: [], isFolder: false, fromFolder: false, committing: false };
let insertionPreview = null;
let insertionPreviewTimer = null;
let insertionPreviewRequest = null;
const modal = { folderId: null };
const selectedIcons = new Set();
let selectionMode = false;

function gridPages() {
  const smart = state.setting?.insightsView?.smartPage
    ? smartShortcuts(state.insights, state.pages, effectiveLayout(state.setting).capacity)
    : [];
  return smart.length ? [...state.pages, smart] : state.pages;
}

function pageMeta() {
  const meta = normalizePageMeta(state.siteStore?.pageMeta, state.pages.length);
  if (gridPages().length > state.pages.length) meta.push({ name: 'Frequently used', accent: '' });
  return meta;
}

// A linked picture that can't be copied: drawn at the zoom and position chosen in the editor, clipped to the tile.
// --w and --h are the picture's size as a fraction of the tile, --fx and --fy its offset from the centre.
function pictureTile(item, tileClass) {
  const e = item.iconEdit;
  const largest = Math.max(e.natW, e.natH) || 1;
  const w = (e.zoom * e.natW) / largest;
  const h = (e.zoom * e.natH) / largest;
  const fx = e.fx ?? (e.x || 0) / TILE_EDITOR;
  const fy = e.fy ?? (e.y || 0) / TILE_EDITOR;
  const bg = e.bg || 'transparent';
  return `<div class="${tileClass} pic-tile" style="background-color:${esc(bg)}"><img class="pic" alt="" draggable="false" src="${esc(e.src)}" style="--w:${w};--h:${h};--fx:${fx};--fy:${fy}"></div>`;
}

// The icon editor works in a 240 px window; offsets are stored as fractions of that window.
const TILE_EDITOR = 240;

// Zoom and position chosen for a website icon, as CSS custom properties (fx and fy are fractions of the tile).
function siteTransform(item) {
  const edit = item.iconEdit;
  if (!edit || edit.mode !== 'site') return '';
  return `--z:${Number(edit.zoom) || 1};--fx:${Number(edit.fx) || 0};--fy:${Number(edit.fy) || 0}`;
}

// A transparent tile has no glass backdrop or shadow, so the icon floats on the wallpaper.
function clearTile(item) {
  if (item.bgType === 'image') return (item.iconEdit?.bg || 'transparent') === 'transparent';
  return (item.bgColor || 'transparent') === 'transparent';
}

function cssUrl(dataUrl) {
  return `url("${String(dataUrl).replace(/"/g, '%22')}")`;
}

// One tile: its background follows "Icon background size"; a glyph inside follows "Icon size".
// Website favicons come from third-party services only when the user has allowed it; otherwise
// the tile falls back to its letter on a glass background.
function iconVisual(item) {
  const thirdParty = !!state.setting?.icon?.thirdPartyIcons;
  const tileClass = clearTile(item) ? 'icon-content clear' : 'icon-content';
  if (item.iconEdit?.mode === 'image' && item.iconEdit.linked) return pictureTile(item, tileClass);
  const style = (extra = '') => `style="${esc(extra)}"`;
  if (item.bgType === 'image' && item.bgImage) {
    return `<div class="${tileClass}" ${style(`background-image:${cssUrl(item.bgImage)}`)}></div>`;
  }
  const bg = item.bgColor || 'transparent';
  const tileStyle = `background-color:${bg}`;
  if (item.bgText) {
    return `<div class="${tileClass}" ${style(tileStyle)}><span class="icon-text">${esc(item.bgText)}</span></div>`;
  }
  if (thirdParty && !isNewGridTarget(item.target) && item.target) {
    const letter = (item.name || '?').trim().charAt(0).toUpperCase() || '?';
    return `<div class="${tileClass}" ${style(tileStyle)}><img class="favicon" alt="" data-letter="${esc(letter)}" data-domain="${esc(siteDomain(item.target))}" src="${esc(siteIconUrl(item.target))}" style="${esc(siteTransform(item))}"></div>`;
  }
  const letter = (item.name || '?').trim().charAt(0).toUpperCase() || '?';
  // No remote request allowed: keep the tile glassy behind the letter so it stays readable.
  return `<div class="icon-content" ${style(tileStyle)}><span class="icon-text">${esc(letter)}</span></div>`;
}

function renderIcon(item, page, index, style = '') {
  const selected = selectedIcons.has(item.id);
  const interaction = `role="button" tabindex="${index === 0 ? '0' : '-1'}" aria-label="${esc(item.name)}${item.children ? ', folder' : ''}" aria-pressed="${selected}"`;
  const classes = `icon${item.children ? ' folder' : ''}${selected ? ' selected' : ''}`;
  const count = item.usageCount ? ` · ${item.usageCount} launches` : '';
  if (item.children) {
    const minis = item.children.slice(0, 9).map((child) => `<div class="mini-cell">${iconVisual(child)}</div>`).join('');
    return `
      <div class="${classes}" draggable="${!item.smartSource}" data-id="${esc(item.id)}" data-kind="folder" data-page="${page}" data-index="${index}" ${interaction} style="${style}">
        <div class="icon-content folder-box"><div class="mini-grid">${minis}</div></div>
        <div class="icon-name">${esc(item.name)}${count}</div>
      </div>`;
  }
  return `
    <div class="${classes}" draggable="${!item.smartSource}" data-id="${esc(item.id)}" data-kind="site" data-page="${page}" data-index="${index}" ${interaction} style="${style}">
      ${iconVisual(item)}
      <div class="icon-name">${esc(item.name)}${count}</div>
    </div>`;
}

// Each cell is placed on the grid: the whole block is centred in the page, and gaps can be negative.
function cellPosition(i, layout) {
  const cols = layout.col;
  const rows = layout.row;
  const c = i % cols;
  const r = Math.floor(i / cols);
  const left = `calc(50% - (${cols} * var(--t) + ${cols - 1} * var(--col-gap) * 1px) / 2 + ${c} * (var(--t) + var(--col-gap) * 1px))`;
  const top = `calc(50% - (${rows} * (var(--t) + 34px) + ${rows - 1} * var(--row-gap) * 1px) / 2 + ${r} * (var(--t) + 34px + var(--row-gap) * 1px))`;
  return { left, top };
}

function cellStyle(i, layout) {
  const { left, top } = cellPosition(i, layout);
  return `left:${left};top:${top}`;
}

// Drag previews only move the presentation. The stored order changes on drop,
// so Escape/cancel always returns every shortcut to its original cell.
function clearInsertionPreview(restore = true) {
  clearTimeout(insertionPreviewTimer);
  insertionPreviewTimer = null;
  insertionPreviewRequest = null;
  const preview = insertionPreview;
  if (!preview) return;
  insertionPreview = null;
  preview.animations.forEach((animation) => animation.cancel());
  preview.ghost?.remove();
  preview.icons.forEach((icon) => icon.classList.remove('insertion-shifting'));
  if (!restore) return;
  preview.originalStyles.forEach((position, icon) => {
    if (!icon.isConnected) return;
    icon.style.left = position.left;
    icon.style.top = position.top;
  });
}

function updateInsertionPreview(pageIndex, targetId) {
  const ids = dragState.ids.length ? dragState.ids : [dragState.id];
  const key = `${pageIndex}:${targetId || 'end'}:${ids.join(',')}`;
  if (insertionPreview?.key === key || insertionPreviewRequest?.key === key) return;
  clearTimeout(insertionPreviewTimer);
  insertionPreviewRequest = { key, pageIndex, targetId };
  // Crossing an icon's edge on the way to its centre should not move the merge
  // target. A deliberate pause opens the insertion space instead.
  insertionPreviewTimer = setTimeout(() => {
    const request = insertionPreviewRequest;
    insertionPreviewRequest = null;
    insertionPreviewTimer = null;
    if (request && dragState.id) showInsertionPreview(request.pageIndex, request.targetId);
  }, 70);
}

function showInsertionPreview(pageIndex, targetId) {
  const layout = displayLayout(state.setting, window.innerWidth);
  const items = state.pages[pageIndex] || [];
  const ids = dragState.ids.length ? dragState.ids : [dragState.id];
  const key = `${pageIndex}:${targetId || 'end'}:${ids.join(',')}`;
  if (insertionPreview?.key === key) return;

  const remaining = items.filter((item) => !ids.includes(item.id));
  const targetIndex = targetId ? remaining.findIndex((item) => item.id === targetId) : remaining.length;
  if (targetIndex < 0 || remaining.length + ids.length > layout.capacity) {
    clearInsertionPreview();
    return;
  }
  const order = [...remaining.slice(0, targetIndex).map((item) => item.id), ...ids, ...remaining.slice(targetIndex).map((item) => item.id)];
  const page = originalPages().find((item) => Number(item.dataset.page) === pageIndex);
  const grid = page?.querySelector('.items-grid');
  if (!grid || page.dataset.active !== 'true') return;
  const icons = [...grid.querySelectorAll('.icon')].filter((icon) => !ids.includes(icon.dataset.id));

  // Capture the on-screen position before cancelling an in-flight preview. This
  // makes rapid changes of direction continue smoothly from the current frame.
  const oldRects = new Map(icons.map((icon) => [icon, icon.getBoundingClientRect()]));
  const originalStyles = insertionPreview?.originalStyles || new Map(icons.map((icon) => [icon, { left: icon.style.left, top: icon.style.top }]));
  insertionPreview?.animations.forEach((animation) => animation.cancel());
  insertionPreview?.ghost?.remove();
  insertionPreview?.icons.forEach((icon) => icon.classList.remove('insertion-shifting'));

  const ghost = document.createElement('div');
  ghost.className = 'cell insertion-preview';
  ghost.dataset.insertPage = String(pageIndex);
  ghost.dataset.insertIndex = String(targetIndex);
  if (ids.length > 1) ghost.dataset.count = `+${ids.length}`;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.innerHTML = '<div class="insertion-preview-tile"><span></span></div>';
  ghost.style.cssText = cellStyle(targetIndex, layout);
  grid.append(ghost);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || state.setting.motion?.lowPower;
  const animations = [];
  icons.forEach((icon) => {
    const index = order.indexOf(icon.dataset.id);
    if (index < 0) return;
    const position = cellPosition(index, layout);
    icon.style.left = position.left;
    icon.style.top = position.top;
    icon.classList.add('insertion-shifting');
    if (reduced) return;
    const before = oldRects.get(icon);
    const after = icon.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    if (Math.abs(dx) < .5 && Math.abs(dy) < .5) return;
    const oldIndex = items.findIndex((item) => item.id === icon.dataset.id);
    animations.push(icon.animate([
      { transform: `translate(${dx}px, ${dy}px)` },
      { transform: 'translate(0, 0)' },
    ], {
      duration: 280,
      delay: Math.min(Math.abs(index - oldIndex) * 12, 36),
      easing: 'cubic-bezier(.2,.8,.2,1)',
      fill: 'both',
    }));
  });
  if (!reduced) animations.push(ghost.firstElementChild.animate([
    { opacity: 0, transform: 'scale(.72)' },
    { opacity: 1, transform: 'scale(1)' },
  ], { duration: 200, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' }));
  insertionPreview = { key, page: pageIndex, targetId, icons, originalStyles, animations, ghost };
}

function animateDroppedIcons(ids) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || state.setting.motion?.lowPower) return;
  const icons = [...document.querySelectorAll('#site-items .page[data-active="true"] .icon')];
  ids.forEach((id, index) => {
    const icon = icons.find((item) => item.dataset.id === id);
    icon?.animate([
      { opacity: .35, transform: 'translateY(-10px) scale(.78)' },
      { opacity: 1, transform: 'translateY(2px) scale(1.035)', offset: .72 },
      { opacity: 1, transform: 'translateY(0) scale(1)' },
    ], { duration: 340, delay: index * 35, easing: 'cubic-bezier(.16,1,.3,1)' });
  });
}

export function renderGrid() {
  const track = $('#site-items');
  if (!track) return;
  clearPageTurn(false);
  clearInsertionPreview(false);
  dragState.committing = false;
  const layout = displayLayout(state.setting, window.innerWidth);
  const cap = layout.capacity;
  const pages = gridPages();
  state.currentPage = Math.max(0, Math.min(state.currentPage, pages.length - 1));
  track.replaceChildren(html(pages.map((page, p) => {
    const cells = [];
    for (let i = 0; i < cap; i++) {
      const style = `${cellStyle(i, layout)};--cell-index:${i};--cell-col:${i % layout.col};--cell-row:${Math.floor(i / layout.col)}`;
      if (i < page.length) cells.push(renderIcon(page[i], p, i, style));
      else cells.push(`<div class="cell empty" data-drop-page="${p}" style="${style}"></div>`);
    }
    return `<div class="page" data-page="${p}" ${p >= state.pages.length ? 'data-smart="true"' : ''}><div class="items-card"><div class="items-grid">${cells.join('')}</div></div></div>`;
  }).join('')));
  track.style.setProperty('--icon-col', layout.col);
  track.style.setProperty('--icon-row', layout.row);
  updatePages();
  renderDots();
  renderPageLabel();
  renderSelectionToolbar();
  if (state.setting?.icon?.thirdPartyIcons) upgradeIcons(track);
  if (modal.folderId) renderFolderModal();
}

function renderPageLabel() {
  const label = $('#page-label');
  if (!label) return;
  const meta = pageMeta()[state.currentPage];
  label.classList.toggle('hide', !meta?.name);
  label.textContent = meta?.name || '';
  label.style.setProperty('--page-accent', meta?.accent || 'var(--theme-accent)');
  label.setAttribute('aria-label', meta?.name ? `${meta.name}. Edit page name and colour` : 'Edit page name and colour');
}

function renderSelectionToolbar() {
  const toolbar = $('#selection-toolbar');
  if (!toolbar) return;
  toolbar.classList.toggle('hide', !selectionMode);
  document.body.classList.toggle('selection-mode', selectionMode);
  $('#btn-select')?.classList.toggle('active', selectionMode);
  $('#selection-count').textContent = `${selectedIcons.size} selected`;
  toolbar.querySelectorAll('[data-selection-action]').forEach((button) => { button.disabled = !selectedIcons.size; });
}

function renderDots() {
  const dots = $('#site-dots');
  if (!dots) return;
  const pages = gridPages();
  const count = Math.max(1, pages.length);
  if (dots.children.length !== count) {
    dots.replaceChildren(html(pages.map((_, p) => `<button type="button" class="dot" data-goto="${p}"><span class="dot-label" aria-hidden="true"></span></button>`).join('')));
  }
  [...dots.children].forEach((dot, p) => {
    const active = p === state.currentPage;
    dot.classList.toggle('active', active);
    const meta = pageMeta()[p];
    const accessible = meta?.name ? `${meta.name}, page ${p + 1} of ${count}` : `Page ${p + 1} of ${count}`;
    dot.setAttribute('aria-label', accessible);
    dot.setAttribute('title', accessible);
    dot.style.setProperty('--page-accent', meta?.accent || 'var(--theme-accent)');
    if (active) dot.setAttribute('aria-current', 'page');
    else dot.removeAttribute('aria-current');
    dot.querySelector('.dot-label').textContent = active ? `${p + 1} / ${count}` : '';
  });
  dots.setAttribute('aria-label', `Page ${state.currentPage + 1} of ${count}`);
}

// ---- page turn animations -------------------------------------------------
// WAAPI keeps both page layers independent of layout rendering. A turn is always
// committed before another begins, so rapid wheels, keys and drag-hover paging
// cannot leave half-transformed pages or interactive clones behind.

const EFFECTS = {
  linear: { duration: 340, easing: 'linear' },
  ease_in: { duration: 380, easing: 'cubic-bezier(.55,.06,.68,.19)' },
  cubic_bezier: { duration: 620, easing: 'cubic-bezier(.68,-.38,.27,1.38)' },
  fade: { duration: 420, easing: 'ease' },
  zoom: { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' },
  flip: { duration: 760, easing: 'cubic-bezier(.65,0,.35,1)' },
  carousel: { duration: 650, easing: 'cubic-bezier(.16,1,.3,1)' },
  drop: { duration: 580, easing: 'cubic-bezier(.22,.9,.26,1)' },
  blur: { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)' },
  snake_crawl: { duration: 840, easing: 'cubic-bezier(.45,0,.2,1)' },
  cylinder_x: { duration: 820, easing: 'cubic-bezier(.65,0,.35,1)' },
  cylinder_y: { duration: 820, easing: 'cubic-bezier(.65,0,.35,1)' },
  wheel_roll: { duration: 900, easing: 'cubic-bezier(.45,.02,.18,1)' },
  accordion: { duration: 800, easing: 'cubic-bezier(.7,0,.2,1)' },
  page_turn: { duration: 920, easing: 'cubic-bezier(.55,.02,.22,1)' },
  helix_twist: { duration: 960, easing: 'cubic-bezier(.4,0,.2,1)' },
  origami_fold: { duration: 880, easing: 'cubic-bezier(.6,0,.25,1)' },
  liquid_wave: { duration: 900, easing: 'cubic-bezier(.37,0,.2,1)' },
  portal_warp: { duration: 940, easing: 'cubic-bezier(.6,0,.2,1)' },
};

function pageFrames(anim, outgoing, d) {
  const from = outgoing ? 0 : d;
  const to = outgoing ? -d : 0;
  const startOpacity = outgoing ? 1 : 0;
  const endOpacity = outgoing ? 0 : 1;
  switch (anim) {
    case 'fade':
      return [
        { transform: `translateX(${from * 10}%) scale(${outgoing ? 1 : 1.04})`, opacity: startOpacity, filter: outgoing ? 'blur(0) brightness(1)' : 'blur(12px) brightness(1.8)', clipPath: 'inset(0 0 0 0 round 0)' },
        { transform: `translateX(${to * 10}%) scale(${outgoing ? .96 : 1})`, opacity: endOpacity, filter: outgoing ? 'blur(12px) brightness(1.8)' : 'blur(0) brightness(1)', clipPath: outgoing ? `inset(0 ${d > 0 ? 100 : 0}% 0 ${d < 0 ? 100 : 0}% round 32px)` : 'inset(0 0 0 0 round 0)' },
      ];
    case 'zoom':
      return outgoing
        ? [{ transform: 'scale(1) translateZ(0)', opacity: 1 }, { transform: 'scale(1.3) translateZ(100px)', opacity: 0 }]
        : [{ transform: 'scale(.48) translateZ(-240px)', opacity: 0 }, { transform: 'scale(1) translateZ(0)', opacity: 1 }];
    case 'flip':
      return outgoing
        ? [{ transform: 'translateX(0) translateZ(0) rotateY(0)', opacity: 1 }, { transform: `translateX(${-d * 32}%) translateZ(-260px) rotateY(${-d * 92}deg)`, opacity: 0 }]
        : [{ transform: `translateX(${d * 32}%) translateZ(-260px) rotateY(${d * 92}deg)`, opacity: 0 }, { transform: 'translateX(0) translateZ(0) rotateY(0)', opacity: 1 }];
    case 'carousel':
      return [{ transform: `translateX(${from * 78}%) rotateY(${-from * 52}deg) scale(${outgoing ? 1 : .78})`, opacity: startOpacity }, { transform: `translateX(${to * 78}%) rotateY(${-to * 52}deg) scale(${outgoing ? .78 : 1})`, opacity: endOpacity }];
    case 'drop':
      return [{ transform: `translateY(${from * 108}%) rotateX(${from * 10}deg)`, opacity: outgoing ? 1 : 0 }, { transform: `translateY(${to * 108}%) rotateX(${to * 10}deg)`, opacity: outgoing ? 0 : 1 }];
    case 'blur':
      return [{ transform: `translateX(${from * 24}%) scale(${outgoing ? 1 : .96})`, opacity: startOpacity, filter: outgoing ? 'blur(0)' : 'blur(18px)' }, { transform: `translateX(${to * 24}%) scale(${outgoing ? .96 : 1})`, opacity: endOpacity, filter: outgoing ? 'blur(18px)' : 'blur(0)' }];
    case 'snake_crawl':
      return [{ transform: `translateX(${from * 12}%) rotateZ(${-from * 1.8}deg)`, opacity: outgoing ? 1 : .15 }, { transform: `translateX(${to * 12}%) rotateZ(${-to * 1.8}deg)`, opacity: outgoing ? 0 : 1 }];
    case 'cylinder_x':
      return [{ transform: `translateY(${from * 32}%) translateZ(${outgoing ? 0 : -180}px) rotateX(${from * 102}deg)`, opacity: outgoing ? 1 : .25, filter: 'brightness(1)' }, { transform: `translateY(${to * 32}%) translateZ(${outgoing ? -180 : 0}px) rotateX(${to * 102}deg)`, opacity: outgoing ? 0 : 1, filter: outgoing ? 'brightness(.35)' : 'brightness(1)' }];
    case 'cylinder_y':
      return [{ transform: `translateX(${from * 32}%) translateZ(${outgoing ? 0 : -180}px) rotateY(${-from * 102}deg)`, opacity: outgoing ? 1 : .25, filter: 'brightness(1)' }, { transform: `translateX(${to * 32}%) translateZ(${outgoing ? -180 : 0}px) rotateY(${-to * 102}deg)`, opacity: outgoing ? 0 : 1, filter: outgoing ? 'brightness(.35)' : 'brightness(1)' }];
    case 'wheel_roll':
      return [{ transform: `translate(${from * 105}%, ${outgoing ? 0 : 18}%) rotateZ(${-from * 155}deg) scale(${outgoing ? 1 : .38})`, opacity: startOpacity, filter: outgoing ? 'blur(0)' : 'blur(8px)' }, { transform: `translate(${to * 105}%, ${outgoing ? 18 : 0}%) rotateZ(${-to * 155}deg) scale(${outgoing ? .38 : 1})`, opacity: endOpacity, filter: outgoing ? 'blur(8px)' : 'blur(0)' }];
    case 'accordion':
      return [{ transform: `translateX(${from * 42}%) rotateY(${-from * 22}deg) scaleX(${outgoing ? 1 : .035})`, opacity: outgoing ? 1 : .2, filter: 'brightness(1)' }, { transform: `translateX(${to * 42}%) rotateY(${-to * 22}deg) scaleX(${outgoing ? .035 : 1})`, opacity: outgoing ? 0 : 1, filter: outgoing ? 'brightness(1.8)' : 'brightness(1)' }];
    case 'page_turn':
      return outgoing
        ? [{ transform: 'translateX(0) rotateY(0) scale(1)', opacity: 1, offset: 0 }, { transform: `translateX(${-d * 3}%) rotateY(${-d * 82}deg) scale(.985)`, opacity: 1, offset: .52 }, { transform: `translateX(${-d * 8}%) rotateY(${-d * 178}deg) scale(.96)`, opacity: 0, offset: 1 }]
        : [{ transform: `translateX(${d * 5}%) scale(.91)`, opacity: .35, filter: 'brightness(.55)' }, { transform: 'translateX(0) scale(1)', opacity: 1, filter: 'brightness(1)' }];
    case 'helix_twist':
      return [{ transform: `translateX(${from * 30}%) rotateY(${-from * 55}deg) scale(${outgoing ? 1 : .68})`, opacity: startOpacity }, { transform: `translateX(${to * 30}%) rotateY(${-to * 55}deg) scale(${outgoing ? .68 : 1})`, opacity: endOpacity }];
    case 'origami_fold':
      return [{ transform: `translateY(${from * 16}%) rotateX(${from * 78}deg) scaleY(${outgoing ? 1 : .025})`, opacity: outgoing ? 1 : .15, filter: 'brightness(1)', clipPath: outgoing ? 'inset(0 0 0 0)' : 'inset(48% 0 48% 0)' }, { transform: `translateY(${to * 16}%) rotateX(${to * 78}deg) scaleY(${outgoing ? .025 : 1})`, opacity: outgoing ? 0 : 1, filter: outgoing ? 'brightness(1.7)' : 'brightness(1)', clipPath: outgoing ? 'inset(48% 0 48% 0)' : 'inset(0 0 0 0)' }];
    case 'liquid_wave':
      return [{ transform: `translateX(${from * 48}%) skewY(${from * 8}deg) scale(${outgoing ? 1 : .82}, ${outgoing ? 1 : 1.08})`, opacity: startOpacity, filter: outgoing ? 'blur(0)' : 'blur(12px)', clipPath: outgoing ? 'inset(0 0 0 0 round 0)' : 'inset(42% 0 42% 0 round 50%)' }, { transform: `translateX(${to * 48}%) skewY(${to * 8}deg) scale(${outgoing ? .82 : 1}, ${outgoing ? 1.08 : 1})`, opacity: endOpacity, filter: outgoing ? 'blur(12px)' : 'blur(0)', clipPath: outgoing ? 'inset(42% 0 42% 0 round 50%)' : 'inset(0 0 0 0 round 0)' }];
    case 'portal_warp':
      return [{ transform: `rotateZ(${from * -32}deg) scale(${outgoing ? 1 : 1.65})`, opacity: outgoing ? 1 : .8, filter: outgoing ? 'blur(0) brightness(1)' : 'blur(14px) brightness(2)', clipPath: outgoing ? 'circle(120% at 50% 50%)' : 'circle(0% at 50% 50%)' }, { transform: `rotateZ(${to * -32}deg) scale(${outgoing ? .12 : 1})`, opacity: outgoing ? 0 : 1, filter: outgoing ? 'blur(14px) brightness(2)' : 'blur(0) brightness(1)', clipPath: outgoing ? 'circle(0% at 50% 50%)' : 'circle(120% at 50% 50%)' }];
    case 'ease_in':
      return [
        { transform: `translateX(${from * 112}%) skewX(${from * -7}deg) scale(${outgoing ? 1 : .88})`, opacity: startOpacity, filter: outgoing ? 'blur(0)' : 'blur(8px)' },
        { transform: `translateX(${to * 112}%) skewX(${to * -7}deg) scale(${outgoing ? .88 : 1})`, opacity: endOpacity, filter: outgoing ? 'blur(8px)' : 'blur(0)' },
      ];
    case 'cubic_bezier':
      return [
        { transform: `translateX(${from * 112}%) rotateY(${from * -12}deg) scale(${outgoing ? 1 : .82})`, opacity: startOpacity, offset: 0 },
        { transform: `translateX(${to * 112 + (outgoing ? -d : d) * 6}%) rotateY(${to * -4}deg) scale(${outgoing ? .82 : 1.025})`, opacity: endOpacity, offset: .8 },
        { transform: `translateX(${to * 112}%) rotateY(0) scale(${outgoing ? .82 : 1})`, opacity: endOpacity, offset: 1 },
      ];
    default:
      return [
        { transform: `translateX(${from * 106}%) translateZ(${outgoing ? 0 : -90}px) rotateY(${from * -5}deg)`, opacity: 1 },
        { transform: `translateX(${(from + (to - from) * .55) * 106}%) translateZ(-45px) rotateY(${(from + (to - from) * .55) * -5}deg)`, opacity: 1, offset: .55 },
        { transform: `translateX(${to * 106}%) translateZ(${outgoing ? -90 : 0}px) rotateY(${to * -5}deg)`, opacity: 1 },
      ];
  }
}

function iconMotion(anim, icon, outgoing, d) {
  const index = Number(icon.dataset.index) || 0;
  const { col: cols } = displayLayout(state.setting, window.innerWidth);
  const col = index % cols;
  const row = Math.floor(index / cols);
  const snakeOrder = row * cols + (row % 2 ? cols - 1 - col : col);
  const wave = Math.sin((col + 1) * 1.15 + row * .8);
  const side = col % 2 ? 1 : -1;
  const travel = outgoing ? -d : d;
  const finish = outgoing ? -d : 0;
  const start = outgoing ? 0 : d;
  const fade = outgoing ? [1, 0] : [0, 1];
  const classic = {
    linear: { delay: col * 12 + row * 7, x: 24, y: 10, turn: 4, scale: .86, blur: 0, fade: [1, 1] },
    ease_in: { delay: (cols - col) * 12, x: 42, y: 0, turn: 8, scale: .72, blur: 5, fade },
    cubic_bezier: { delay: index * 10, x: 40, y: wave * 20, turn: 20, scale: .62, blur: 0, fade },
    fade: { delay: index * 9, x: 0, y: 12, turn: 0, scale: .82, blur: 8, fade },
    zoom: { delay: index * 9, x: 0, y: 0, turn: 4, scale: .45, blur: 3, fade },
    flip: { delay: col * 18, x: 16, y: 0, turn: 24, scale: .72, blur: 0, fade },
    carousel: { delay: col * 18 + row * 8, x: 30, y: wave * 18, turn: 12, scale: .68, blur: 0, fade },
    drop: { delay: col * 22 + row * 12, x: 0, y: 58, turn: side * 9, scale: .8, blur: 0, fade },
    blur: { delay: col * 16 + row * 9, x: 18, y: 0, turn: 3, scale: .9, blur: 10, fade },
  }[anim];
  if (classic) {
    const tune = classic;
    return { delay: tune.delay, frames: [
      { transform: `translate(${start * tune.x}px, ${start * tune.y}px) rotate(${start * tune.turn}deg) scale(${outgoing ? 1 : tune.scale})`, opacity: tune.fade[0], filter: `blur(${outgoing ? 0 : tune.blur}px)` },
      { transform: `translate(${travel * tune.x * .55}px, ${-wave * 12}px) rotate(${-travel * tune.turn * .6}deg) scale(${outgoing ? .92 : .94})`, opacity: .9, filter: `blur(${tune.blur * .35}px)`, offset: .55 },
      { transform: `translate(${finish * tune.x}px, ${finish * tune.y}px) rotate(${finish * tune.turn}deg) scale(${outgoing ? tune.scale : 1})`, opacity: tune.fade[1], filter: `blur(${outgoing ? tune.blur : 0}px)` },
    ] };
  }
  switch (anim) {
    case 'snake_crawl':
      return { delay: snakeOrder * 22, frames: [
        { transform: `translate(${start * 115}px, ${start * wave * 36}px) rotate(${start * wave * 12}deg) scale(1)`, opacity: fade[0] },
        { transform: `translate(${travel * 58}px, ${-wave * 34}px) rotate(${-travel * wave * 10}deg) scale(.82)`, opacity: .8, offset: .55 },
        { transform: `translate(${finish * 150}px, ${finish * wave * 36}px) rotate(${finish * wave * 12}deg) scale(${outgoing ? .45 : 1})`, opacity: fade[1] },
      ] };
    case 'accordion':
      return { delay: col * 34, frames: [
        { transform: `translateX(${start * side * 45}px) rotateY(${start * side * 82}deg) scaleX(1)`, opacity: fade[0] },
        { transform: `translateX(${finish * side * 45}px) rotateY(${finish * side * 82}deg) scaleX(${outgoing ? .03 : 1})`, opacity: fade[1] },
      ] };
    case 'helix_twist':
      return { delay: (col + row) * 34, frames: [
        { transform: `translate(${start * 110}px, ${start * wave * 50}px) rotateY(${start * 480}deg) rotateZ(${start * wave * 25}deg) scale(1)`, opacity: fade[0] },
        { transform: `translate(${travel * 48}px, ${-wave * 65}px) rotateY(${travel * 240}deg) rotateZ(${-travel * wave * 18}deg) scale(.62)`, opacity: .85, offset: .5 },
        { transform: `translate(${finish * 110}px, ${finish * -wave * 50}px) rotateY(${finish * 480}deg) rotateZ(${finish * wave * 25}deg) scale(${outgoing ? .18 : 1})`, opacity: fade[1] },
      ] };
    case 'origami_fold':
      return { delay: row * 30 + (col % 2) * 55, frames: [
        { transform: `perspective(600px) rotateX(${start * side * 88}deg) rotateY(${start * -side * 55}deg) scale(${outgoing ? 1 : .15})`, transformOrigin: side > 0 ? '0 0' : '100% 100%', opacity: fade[0] },
        { transform: `perspective(600px) rotateX(${finish * side * 88}deg) rotateY(${finish * -side * 55}deg) scale(${outgoing ? .15 : 1})`, transformOrigin: side > 0 ? '0 0' : '100% 100%', opacity: fade[1] },
      ] };
    case 'liquid_wave':
      return { delay: col * 38 + row * 14, frames: [
        { transform: `translate(${start * 95}px, ${start * wave * 65}px) rotate(${start * wave * 20}deg) scale(1, 1)`, opacity: fade[0] },
        { transform: `translate(${travel * 40}px, ${-wave * 55}px) rotate(${-travel * wave * 15}deg) scale(.8, 1.25)`, opacity: .75, offset: .52 },
        { transform: `translate(${finish * 95}px, ${finish * -wave * 65}px) rotate(${finish * wave * 20}deg) scale(${outgoing ? .35 : 1}, ${outgoing ? 1.4 : 1})`, opacity: fade[1] },
      ] };
    case 'portal_warp':
      return { delay: index * 7, frames: [
        { transform: `translate(${start * 90}px, ${start * wave * 55}px) rotateZ(${start * 210}deg) scale(1)`, opacity: fade[0] },
        { transform: `translate(${finish * 90}px, ${finish * -wave * 55}px) rotateZ(${finish * 210}deg) scale(${outgoing ? .05 : 1})`, opacity: fade[1] },
      ] };
    default:
      return null;
  }
}

let pageTurn = null;
let turnSequence = 0;

function originalPages(track = $('#site-items')) {
  return track ? [...track.querySelectorAll('.page:not(.page-clone)')] : [];
}

function updatePages() {
  const track = $('#site-items');
  if (!track) return;
  const anim = EFFECTS[state.setting.layout.easing] ? state.setting.layout.easing : 'linear';
  track.dataset.animation = anim;
  originalPages(track).forEach((page) => {
    const here = Number(page.dataset.page) === state.currentPage;
    page.style.transition = 'none';
    page.style.transform = 'none';
    page.style.opacity = here ? '1' : '0';
    page.style.filter = 'none';
    page.style.clipPath = 'none';
    page.style.transformOrigin = '50% 50%';
    page.style.zIndex = here ? '2' : '1';
    page.style.visibility = here ? 'visible' : 'hidden';
    page.style.pointerEvents = here ? 'auto' : 'none';
    page.inert = !here;
    page.setAttribute('aria-hidden', String(!here));
    page.dataset.active = String(here);
  });
}

function clearPageTurn(update = true) {
  const active = pageTurn;
  if (!active) return;
  pageTurn = null;
  clearTimeout(active.timer);
  active.animations.forEach((animation) => animation.cancel());
  active.clones.forEach((clone) => clone.remove());
  active.decorations.forEach((decoration) => decoration.remove());
  originalPages(active.track).forEach((page) => {
    page.classList.remove('turn-active', 'turn-outgoing', 'turn-incoming');
    [...page.classList].filter((name) => name.startsWith('fx-')).forEach((name) => page.classList.remove(name));
    delete page.dataset.turnDirection;
  });
  if (update && active.track.isConnected) {
    updatePages();
    document.dispatchEvent(new CustomEvent('newgrid-page-settled', { detail: { page: state.currentPage } }));
  }
}

function animateDecoration(element, frames, duration, active) {
  active.decorations.push(element);
  active.animations.push(element.animate(frames, { duration, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' }));
}

function tunedFrames(frames, intensity, lowPower) {
  return frames.map((frame) => ({
    ...frame,
    transform: frame.transform?.replace(/(translate(?:3d|X|Y|Z)?|rotate[XYZ]?|skew[XY]?)\(([^)]+)\)/g, (whole, fn, values) => `${fn}(${values.replace(/-?\d+(?:\.\d+)?(?:deg|px|%)?/g, (value) => {
      const number = parseFloat(value);
      if (!Number.isFinite(number)) return value;
      return value.replace(value.match(/-?\d+(?:\.\d+)?/)[0], String(Number((number * intensity).toFixed(3))));
    })})`),
    ...(lowPower ? { filter: 'none' } : {}),
  }));
}

function beginPageTurn(from, to, direction) {
  const track = $('#site-items');
  const source = originalPages(track).find((page) => Number(page.dataset.page) === from);
  if (!source) return;
  const motion = state.setting.motion || { speed: 1, intensity: 1, random: false, lowPower: false };
  const names = Object.keys(EFFECTS);
  let anim = motion.random ? names[Math.floor(Math.random() * names.length)] : state.setting.layout.easing;
  if (!EFFECTS[anim]) anim = 'linear';
  if (motion.lowPower) anim = 'fade';
  const effect = EFFECTS[anim];
  const duration = effect.duration / Math.max(.5, Math.min(2, Number(motion.speed) || 1));
  const intensity = Math.max(.25, Math.min(1.5, Number(motion.intensity) || 1));
  track.dataset.animation = anim;
  const selfLoop = from === to;
  let destination = originalPages(track).find((page) => Number(page.dataset.page) === to);
  const clones = [];
  if (selfLoop) {
    destination = source.cloneNode(true);
    destination.classList.add('page-clone');
    destination.setAttribute('aria-hidden', 'true');
    destination.inert = true;
    clones.push(destination);
    track.append(destination);
  }
  const active = { id: ++turnSequence, track, animations: [], clones, decorations: [], timer: null };
  pageTurn = active;
  originalPages(track).forEach((page) => {
    page.style.visibility = page === source || page === destination ? 'visible' : 'hidden';
    page.inert = true;
    page.style.pointerEvents = 'none';
  });
  const layers = [[source, true], [destination, false]];
  layers.forEach(([page, outgoing]) => {
    page.classList.add('turn-active', outgoing ? 'turn-outgoing' : 'turn-incoming', `fx-${anim}`);
    page.dataset.turnDirection = String(direction);
    page.style.visibility = 'visible';
    page.style.pointerEvents = 'none';
    page.inert = true;
    page.style.zIndex = anim === 'page_turn' ? (outgoing ? '5' : '4') : (outgoing ? '4' : '5');
    if (anim === 'page_turn') page.style.transformOrigin = direction > 0 ? '0% 50%' : '100% 50%';
    else if (anim === 'accordion') page.style.transformOrigin = direction > 0 ? '0% 50%' : '100% 50%';
    else if (anim === 'cylinder_x') page.style.transformOrigin = direction > 0 ? '50% 0%' : '50% 100%';
    else page.style.transformOrigin = '50% 50%';
    active.animations.push(page.animate(tunedFrames(pageFrames(anim, outgoing, direction), intensity, motion.lowPower), { duration, easing: effect.easing, fill: 'both' }));
    if (!motion.lowPower) page.querySelectorAll('.icon').forEach((icon) => {
      const motion = iconMotion(anim, icon, outgoing, direction);
      if (!motion) return;
      active.animations.push(icon.animate(tunedFrames(motion.frames, intensity, false), {
        duration: Math.max(360, duration - 260), delay: motion.delay,
        easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both',
      }));
    });
  });

  if (anim === 'page_turn' && !motion.lowPower) {
    const shade = document.createElement('div');
    shade.className = 'page-curl-shade';
    source.append(shade);
    animateDecoration(shade, [{ opacity: 0 }, { opacity: .9, offset: .52 }, { opacity: .15 }], duration, active);
  }
  if (!motion.lowPower && (anim === 'origami_fold' || anim === 'liquid_wave')) {
    const sheen = document.createElement('div');
    sheen.className = `effect-sheen ${anim}`;
    source.append(sheen);
    animateDecoration(sheen, [{ opacity: 0, transform: 'translateX(-70%)' }, { opacity: .75 }, { opacity: 0, transform: 'translateX(70%)' }], duration, active);
  }
  if (anim === 'portal_warp' && !motion.lowPower) {
    const ring = document.createElement('div');
    ring.className = 'portal-warp-ring';
    track.append(ring);
    animateDecoration(ring, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.15) rotate(0)' },
      { opacity: .9, transform: `translate(-50%, -50%) scale(.8) rotate(${direction * 80}deg)`, offset: .48 },
      { opacity: 0, transform: `translate(-50%, -50%) scale(1.7) rotate(${direction * 170}deg)` },
    ], duration, active);
  }

  const longest = active.animations.reduce((end, animation) => {
    const timing = animation.effect.getComputedTiming();
    return Math.max(end, Number(timing.endTime) || duration);
  }, duration);
  active.timer = setTimeout(() => {
    if (pageTurn?.id === active.id) clearPageTurn();
  }, longest + 250);
  Promise.all(active.animations.map((animation) => animation.finished.catch(() => {}))).then(() => {
    if (pageTurn?.id === active.id) clearPageTurn();
  });
}

// ---- drag and drop -------------------------------------------------------

function dropZone(event, el) {
  const rect = el.getBoundingClientRect();
  const rx = (event.clientX - rect.left) / rect.width;
  const ry = (event.clientY - rect.top) / rect.height;
  return rx > 0.3 && rx < 0.7 && ry > 0.3 && ry < 0.7 ? 'merge' : 'before';
}

// Only a top-level site dropped onto another top-level icon creates a folder.
// Children leaving a folder always move normally, even over the icon's centre.
function canMerge(icon) {
  return !dragState.isFolder && !dragState.fromFolder && !icon.closest('.folder-items');
}

function clearDropMarks() {
  document.querySelectorAll('.drop-merge,.drop-before').forEach((el) => el.classList.remove('drop-merge', 'drop-before'));
}

function finishDrag({ commit = false } = {}) {
  // Native dragend can arrive while the storage write is still in flight. Keep
  // the preview visible until renderGrid replaces it with the committed order.
  const keepPreview = commit || dragState.committing;
  dragState.id = null;
  dragState.ids = [];
  dragState.committing = commit;
  if (!keepPreview) clearInsertionPreview();
  document.body.classList.remove('drag-paging');
  $('#overlay-folder')?.classList.remove('folder-drag-active');
  document.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
  clearDropMarks();
}

function bindDnD(root) {
  root.addEventListener('dragstart', (e) => {
    const el = e.target.closest('.icon');
    if (!el) return;
    dragState.id = el.dataset.id;
    dragState.ids = selectedIcons.has(el.dataset.id) ? [...selectedIcons] : [el.dataset.id];
    dragState.isFolder = el.dataset.kind === 'folder';
    dragState.fromFolder = Boolean(el.closest('.folder-items'));
    dragState.committing = false;
    clearInsertionPreview();
    el.classList.add('dragging');
    document.body.classList.add('drag-paging'); // arms the invisible edge zones
    $('#overlay-folder')?.classList.remove('folder-drag-active');
    if (dragState.fromFolder) toast('Drag outside the folder to move this shortcut to the grid');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-newgrid-shortcuts', JSON.stringify(dragState.ids));
    e.dataTransfer.setData('text/plain', el.dataset.id);
  });

  root.addEventListener('dragend', finishDrag);

  root.addEventListener('dragover', (e) => {
    if (!dragState.id) return;
    const icon = e.target.closest('.icon');
    const cell = e.target.closest('.cell.empty');
    const placeholder = e.target.closest('.insertion-preview');
    if (!icon && !cell && !placeholder) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    // The placeholder owns the insertion point even after neighbours move out
    // from under the pointer, preventing target flicker during a live preview.
    if (placeholder) {
      clearTimeout(insertionPreviewTimer);
      insertionPreviewTimer = null;
      insertionPreviewRequest = null;
      return;
    }
    clearDropMarks();
    if (cell) {
      cell.classList.add('drop-before');
      updateInsertionPreview(Number(cell.dataset.dropPage), null);
      return;
    }
    if (icon.dataset.id === dragState.id) {
      clearInsertionPreview();
      return;
    }
    const zone = canMerge(icon) ? dropZone(e, icon) : 'before';
    icon.classList.add(zone === 'merge' ? 'drop-merge' : 'drop-before');
    if (zone === 'before' && icon.closest('#site-items')) updateInsertionPreview(Number(icon.dataset.page), icon.dataset.id);
    else clearInsertionPreview();
  });

  root.addEventListener('dragleave', (e) => {
    const el = e.target.closest?.('.icon,.cell');
    if (el && !el.contains(e.relatedTarget)) el.classList.remove('drop-merge', 'drop-before');
  });

  root.addEventListener('drop', async (e) => {
    if (!dragState.id) return;
    e.preventDefault();
    const dragId = dragState.id;
    const ids = dragState.ids.length ? [...dragState.ids] : [dragId];
    const icon = e.target.closest('.icon');
    const cell = e.target.closest('.cell.empty');
    const placeholder = e.target.closest('.insertion-preview');
    const requested = insertionPreviewRequest;
    const preview = (placeholder || e.target.closest('#site-items'))
      ? requested ? { page: requested.pageIndex, targetId: requested.targetId } : insertionPreview
      : null;
    if (cell || placeholder || preview) {
      const page = preview?.page ?? Number(cell.dataset.dropPage);
      const targetId = preview?.targetId || null;
      finishDrag({ commit: true });
      await savePages((pages) => ids.filter((id) => id !== targetId).forEach((id) => moveBefore(pages, id, targetId, page)));
      animateDroppedIcons(ids);
      toast(`${ids.length} shortcut${ids.length === 1 ? '' : 's'} moved`);
      return;
    }
    if (!icon || (ids.length === 1 && icon.dataset.id === dragId)) { finishDrag(); return; }
    const targetId = icon.dataset.id;
    const zone = ids.length === 1 && canMerge(icon) ? dropZone(e, icon) : 'before';
    finishDrag({ commit: true });
    if (zone === 'merge') {
      const targetIsFolder = icon.dataset.kind === 'folder';
      await savePages((pages) => {
        if (targetIsFolder) moveIntoFolder(pages, dragId, targetId);
        else mergeIntoFolder(pages, targetId, dragId, 'Folder');
      });
      animateDroppedIcons([targetId]);
    } else {
      await savePages((pages) => ids.filter((id) => id !== targetId).forEach((id) => moveBefore(pages, id, targetId, Number(icon.dataset.page))));
      animateDroppedIcons(ids);
    }
    toast(`${ids.length} shortcut${ids.length === 1 ? '' : 's'} moved`);
  });
}

// ---- page turn -----------------------------------------------------------

function syncPager() {
  const count = gridPages().length;
  const prev = $('#prev');
  const next = $('#next');
  if (prev) {
    prev.disabled = false;
    prev.setAttribute('aria-label', `Previous page${count > 1 ? ' (wraps to the last page)' : ' (loops this page)'}`);
  }
  if (next) {
    next.disabled = false;
    next.setAttribute('aria-label', `Next page${count > 1 ? ' (wraps to the first page)' : ' (loops this page)'}`);
  }
}

function navigateToPage(p, { force = false, direction = 0 } = {}) {
  const count = gridPages().length;
  if (!count) return;
  clearPageTurn();
  const from = state.currentPage;
  const to = ((p % count) + count) % count;
  if (!force && to === from) {
    updatePages();
    renderDots();
    syncPager();
    return;
  }
  const d = direction < 0 ? -1 : direction > 0 ? 1 : (to >= from ? 1 : -1);
  state.currentPage = to;
  renderDots();
  syncPager();
  const announcement = $('#grid-announcement');
  if (announcement) announcement.textContent = `${pageMeta()[to]?.name || `Page ${to + 1}`}, ${to + 1} of ${count}`;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    updatePages();
    document.dispatchEvent(new CustomEvent('newgrid-page-settled', { detail: { page: to } }));
  } else beginPageTurn(from, to, d);
}

export function goToPage(p) {
  navigateToPage(Number.isFinite(Number(p)) ? Number(p) : 0);
}

export function turnPage(delta) {
  const step = Number(delta) < 0 ? -1 : 1;
  navigateToPage(state.currentPage + step, { force: gridPages().length === 1, direction: step });
}

export function previewAnimation() {
  navigateToPage(state.currentPage, { force: true, direction: 1 });
}

// ---- folder dialog -------------------------------------------------------

export function openFolder(folderId) {
  modal.folderId = folderId;
  const overlay = $('#overlay-folder');
  overlay.classList.remove('hide');
  renderFolderModal();
  const box = overlay.querySelector('.box');
  box.classList.remove('flip-in');
  void box.offsetWidth;
  box.classList.add('flip-in');
}

export function closeFolder() {
  modal.folderId = null;
  $('#overlay-folder').classList.add('hide');
}

function renderFolderModal() {
  const folder = folderOf(modal.folderId);
  if (!folder) {
    if (modal.folderId) closeFolder();
    return;
  }
  const overlay = $('#overlay-folder');
  overlay.dataset.folderId = folder.id;
  overlay.style.setProperty('--folder-cols', Math.min(6, Math.max(1, folder.children.length)));
  overlay.querySelector('.folder-name').value = folder.name;
  const items = overlay.querySelector('.folder-items');
  items.replaceChildren(html(folder.children.length
    ? folder.children.map((child, i) => `
        <div class="icon" draggable="true" data-id="${esc(child.id)}" data-kind="site" data-page="-1" data-index="${i}">
          ${iconVisual(child)}
          <div class="icon-name">${esc(child.name)}</div>
        </div>`).join('')
    : '<p class="empty">This folder is empty.</p>'));
  if (state.setting?.icon?.thirdPartyIcons) upgradeIcons(items);
}

function folderOf(id) {
  if (!id) return null;
  const item = findIconById(state.pages, id);
  return item && item.children ? item : null;
}

// ---- icon editor hookup ---------------------------------------------------

export function openEditor(id = null, preset = null) {
  const item = id ? findIconById(state.pages, id) : (preset ? defaultSite(preset) : null);
  openIconEditor(item, {
    onSave: async (patch) => {
      if (id) {
        await savePages((pages) => {
          const pos = findPos(pages, id);
          if (pos) Object.assign(getItem(pages, pos), patch);
        });
      } else {
        const item = defaultSite(patch);
        await savePages((pages) => {
          state.currentPage = addSite(pages, item, effectiveLayout(state.setting).capacity, state.currentPage);
        });
        goToPage(state.currentPage);
      }
    },
    onDelete: async () => {
      const ok = await confirmDialog({ title: 'Delete icon', message: 'Do you want to delete this icon?', okText: 'Delete', danger: true });
      if (!ok) return;
      await savePages((pages) => removeById(pages, id));
      $('#overlay-editor').classList.add('hide');
    },
  });
}

// ---- selection and keyboard editing --------------------------------------

function toggleSelectionMode() {
  selectionMode = !selectionMode;
  if (!selectionMode) selectedIcons.clear();
  renderSelectionToolbar();
  renderGrid();
}

async function selectionAction(action) {
  const ids = [...selectedIcons];
  if (!ids.length) return;
  if (action === 'cancel') return toggleSelectionMode();
  if (action === 'delete') {
    const ok = await confirmDialog({ title: 'Delete selected shortcuts', message: `Delete ${ids.length} selected item${ids.length === 1 ? '' : 's'}? You can undo this afterwards.`, okText: 'Delete', danger: true });
    if (!ok) return;
    await savePages((pages) => ids.forEach((id) => removeById(pages, id)));
  } else if (action === 'duplicate') {
    await savePages((pages) => ids.forEach((id) => {
      const item = findIconById(pages, id);
      if (item && !item.children) addSite(pages, duplicateGridItem(item), effectiveLayout(state.setting).capacity, state.currentPage);
      else if (item) addSite(pages, duplicateGridItem(item), effectiveLayout(state.setting).capacity, state.currentPage);
    }));
  } else if (action === 'move-next') {
    const target = (Math.min(state.currentPage, state.pages.length - 1) + 1) % state.pages.length;
    await savePages((pages) => ids.forEach((id) => moveBefore(pages, id, null, target)));
  }
  selectedIcons.clear();
  selectionMode = false;
  renderGrid();
  toast('Selection updated · Ctrl Z to undo');
}

function focusWhenReady(pageIndex, iconIndex) {
  let attempts = 0;
  const attempt = () => {
    const page = originalPages().find((item) => Number(item.dataset.page) === pageIndex);
    const icons = [...(page?.querySelectorAll('.icon') || [])];
    const target = icons[Math.max(0, Math.min(iconIndex, icons.length - 1))];
    if (target && !page.inert) {
      page.querySelectorAll('.icon').forEach((icon) => { icon.tabIndex = icon === target ? 0 : -1; });
      target.focus({ preventScroll: true });
    } else if (++attempts < 40) setTimeout(attempt, 50);
  };
  attempt();
}

async function moveWithKeyboard(icon, key) {
  const id = icon.dataset.id;
  const page = Number(icon.dataset.page);
  const index = Number(icon.dataset.index);
  const cols = displayLayout(state.setting, window.innerWidth).col;
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[key];
  let targetPage = page;
  let targetIndex = index + delta;
  const pageItems = gridPages()[page] || [];
  if ((key === 'ArrowUp' || key === 'ArrowDown') && (targetIndex < 0 || targetIndex >= pageItems.length)) return;
  if (key === 'ArrowLeft' && index === 0) { targetPage = (page - 1 + state.pages.length) % state.pages.length; targetIndex = -1; }
  if (key === 'ArrowRight' && index === pageItems.length - 1) { targetPage = (page + 1) % state.pages.length; targetIndex = -1; }
  await savePages((pages) => {
    const item = removeById(pages, id);
    if (!item) return;
    if (!pages[targetPage]) pages[targetPage] = [];
    if (targetIndex < 0) {
      // Crossing right enters the next page at its start; crossing left joins
      // the previous page at its end.
      if (key === 'ArrowRight') pages[targetPage].unshift(item);
      else pages[targetPage].push(item);
      return;
    }
    // Remove first, then use the visual destination index. Looking up the
    // original neighbour before removal would insert a right/down move in
    // front of itself and leave the shortcut stationary.
    const destination = Math.max(0, Math.min(targetIndex, pages[targetPage].length));
    pages[targetPage].splice(destination, 0, item);
  });
  goToPage(targetPage);
  focusWhenReady(targetPage, targetIndex < 0 ? (key === 'ArrowLeft' ? state.pages[targetPage].length - 1 : 0) : targetIndex);
  toast('Shortcut moved · Ctrl Z to undo');
}

function bindKeyboardGrid(track) {
  track.addEventListener('keydown', async (event) => {
    const icon = event.target.closest('.icon');
    if (!icon || event.target !== icon) return;
    if (event.altKey && /^Arrow/.test(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (!icon.closest('[data-smart="true"]')) await moveWithKeyboard(icon, event.key);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      icon.click();
      return;
    }
    if (event.key.toLowerCase() === 'e') {
      event.preventDefault();
      event.stopPropagation();
      openEditor(icon.dataset.id);
      return;
    }
    if (event.key === 'Delete') {
      event.preventDefault();
      event.stopPropagation();
      const item = findIconById(state.pages, icon.dataset.id);
      const ok = await confirmDialog({ title: 'Delete shortcut', message: `Delete “${item?.name}”? You can undo this afterwards.`, okText: 'Delete', danger: true });
      if (ok) await savePages((pages) => removeById(pages, icon.dataset.id));
      return;
    }
    if (!/^Arrow/.test(event.key) && !['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const icons = [...icon.closest('.page').querySelectorAll('.icon')];
    const index = icons.indexOf(icon);
    const cols = displayLayout(state.setting, window.innerWidth).col;
    let next = event.key === 'Home' ? 0 : event.key === 'End' ? icons.length - 1 : index + ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[event.key] || 0);
    if (next >= 0 && next < icons.length) return focusWhenReady(state.currentPage, next);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const targetPage = (state.currentPage + direction + gridPages().length) % gridPages().length;
      turnPage(direction);
      focusWhenReady(targetPage, direction > 0 ? 0 : 999);
    }
  });
}

// ---- wiring --------------------------------------------------------------

export function bindGrid(openSiteTarget = openTarget) {
  const track = $('#site-items');
  bindDnD(track);
  bindKeyboardGrid(track);
  bindDnD($('#overlay-folder .folder-items'));
  const folderOverlay = $('#overlay-folder');
  document.addEventListener('dragover', (event) => {
    if (!dragState.id || !dragState.fromFolder || folderOverlay.classList.contains('hide')) return;
    const rect = folderOverlay.querySelector('.folder-box-modal').getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    // Keep native reordering available inside the dialog. Only the backdrop
    // yields pointer events, allowing the same drag to continue onto the grid.
    folderOverlay.classList.toggle('folder-drag-active', !inside);
  });
  $('#btn-select')?.addEventListener('click', toggleSelectionMode);
  $('#selection-toolbar')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-selection-action]');
    if (button) selectionAction(button.dataset.selectionAction).catch((error) => toast(error.message));
  });
  $('#page-label')?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('newgrid-page-settings')));

  // Website icons that can't load fall back to their letter.
  track.addEventListener('error', (e) => {
    if (!e.target.matches || !e.target.matches('img.favicon')) return;
    const letter = e.target.dataset.letter || '?';
    e.target.replaceWith(Object.assign(document.createElement('span'), { className: 'icon-text', textContent: letter }));
  }, true);

  track.addEventListener('click', (e) => {
    const el = e.target.closest('.icon');
    if (!el) return;
    if (selectionMode && !el.closest('[data-smart="true"]')) {
      if (selectedIcons.has(el.dataset.id)) selectedIcons.delete(el.dataset.id);
      else selectedIcons.add(el.dataset.id);
      el.classList.toggle('selected', selectedIcons.has(el.dataset.id));
      el.setAttribute('aria-pressed', String(selectedIcons.has(el.dataset.id)));
      renderSelectionToolbar();
      return;
    }
    if (el.dataset.kind === 'folder') {
      openFolder(el.dataset.id);
      return;
    }
    const item = findIconById(state.pages, el.dataset.id);
    if (item) openSiteTarget(item, e);
  });

  // Middle mouse button opens the site in a new tab. Browsers deliver button 1
  // as an auxclick (click never fires for it); preventDefault stops autoscroll.
  // The launcher already treats event.button === 1 as "open in a new tab".
  track.addEventListener('auxclick', (e) => {
    if (e.button !== 1) return;
    const el = e.target.closest('.icon');
    if (!el || el.dataset.kind === 'folder') return;
    e.preventDefault();
    const item = findIconById(state.pages, el.dataset.id);
    if (item) openSiteTarget(item, e);
  });

  track.addEventListener('contextmenu', (e) => {
    const el = e.target.closest('.icon');
    if (!el || el.dataset.kind === 'folder') return;
    e.preventDefault();
    openEditor(el.dataset.id);
  });

  $('#overlay-folder .folder-items').addEventListener('click', (e) => {
    const el = e.target.closest('.icon');
    if (!el) return;
    const item = findIconById(state.pages, el.dataset.id);
    if (item) openSiteTarget(item, e);
  });

  $('#overlay-folder .folder-items').addEventListener('auxclick', (e) => {
    if (e.button !== 1) return;
    const el = e.target.closest('.icon');
    if (!el) return;
    e.preventDefault();
    const item = findIconById(state.pages, el.dataset.id);
    if (item) openSiteTarget(item, e);
  });

  $('#overlay-folder .folder-name').addEventListener('change', async (e) => {
    const name = e.target.value.trim();
    if (!name || !modal.folderId) return;
    await savePages((pages) => renameFolder(pages, modal.folderId, name));
  });

  $('#overlay-folder .open-all').addEventListener('click', () => {
    const folder = folderOf(modal.folderId);
    if (!folder) return;
    folder.children.forEach((child) => openSiteTarget(child, { ctrlKey: true }));
  });

  $('#overlay-folder .release').addEventListener('click', async () => {
    if (!modal.folderId) return;
    const ok = await confirmDialog({
      title: 'Release folder',
      message: 'The folder will be removed and its icons kept on the page. Are you sure?',
      okText: 'Release',
    });
    if (!ok) return;
    await savePages((pages) => destroyFolder(pages, modal.folderId));
    closeFolder();
    toast('Folder released');
  });

  $('#overlay-folder .delete-folder').addEventListener('click', async () => {
    if (!modal.folderId) return;
    const ok = await confirmDialog({
      title: 'Delete folder',
      message: 'Are you sure you want to delete this folder and everything in it?',
      okText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    await savePages((pages) => deleteFolder(pages, modal.folderId));
    closeFolder();
  });

  $('#overlay-folder .folder-items').addEventListener('contextmenu', (e) => {
    const el = e.target.closest('.icon');
    if (!el) return;
    e.preventDefault();
    openEditor(el.dataset.id);
  });

  $('#overlay-folder .close').addEventListener('click', closeFolder);

  $('#site-dots').addEventListener('click', (e) => {
    const dot = e.target.closest('[data-goto]');
    if (dot) goToPage(Number(dot.dataset.goto));
  });

  const pagerDropDelay = (el, delta) => {
    let timer;
    el.addEventListener('dragenter', () => { timer = setTimeout(() => turnPage(delta), 600); });
    el.addEventListener('dragleave', () => clearTimeout(timer));
    el.addEventListener('drop', () => clearTimeout(timer));
  };
  pagerDropDelay($('#prev'), -1);
  pagerDropDelay($('#next'), 1);

  // While an icon is dragged, hovering the invisible strip beside the grid (the
  // vertical space of the page turn buttons) turns the page after a short cooldown.
  const zoneCooldown = { prev: 0, next: 0 };
  const bindEdgeZone = (el, delta) => {
    el.addEventListener('dragenter', () => {
      const key = delta < 0 ? 'prev' : 'next';
      const now = Date.now();
      if (now - zoneCooldown[key] < 400) return;
      zoneCooldown[key] = now;
      turnPage(delta);
    });
  };
  bindEdgeZone($('#zone-prev'), -1);
  bindEdgeZone($('#zone-next'), 1);
}

