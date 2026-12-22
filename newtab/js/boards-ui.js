import { state, savePages, saveTheme, saveWallpaper } from './context.js';
import { BOARD_MAX_FILE_BYTES, createBoard, mergeBoardPages, parseBoard } from '../../shared/boards.js';
import { getActiveTheme, normalizeCustomTheme } from '../../shared/themes.js';
import { normalizeWallpaper } from '../../shared/wallpaper.js';
import { getBlob, putBlob } from '../../shared/blobstore.js';
import { effectiveLayout } from '../../shared/settings.js';
import { $, downloadText, esc, readFileAsDataUrl, toast } from '../../shared/util.js';
import { alertDialog } from './confirm.js';

export function boardCard() {
  const folders = state.pages.flat().filter((item) => item.children);
  return `<section class="card" id="sec-boards">
    <h3>Shareable boards</h3>
    <p class="hint">Package a workspace or folder as a portable JSON board. Imports always merge; they never replace your shortcuts.</p>
    <label class="board-source">Board to export<select id="board-source"><option value="workspace">Current workspace</option>${folders.map((folder) => `<option value="folder:${esc(folder.id)}">Folder · ${esc(folder.name)}</option>`).join('')}</select></label>
    <div class="board-actions"><button id="board-export" type="button">Export board</button><label class="btn-file">Import board…<input type="file" id="board-import" accept=".json,application/json" hidden></label></div>
    <p class="hint">Icons, theme and wallpaper metadata are included. Local images are embedded when practical; oversized files and videos are reported.</p>
  </section>`;
}

async function portableWallpaper(wallpaper) {
  const copy = structuredClone(wallpaper);
  const skipped = [];
  const library = [];
  for (const item of copy.library) {
    if (item.source !== 'file') {
      library.push(item);
      continue;
    }
    const blob = await getBlob(item.key);
    if (item.kind === 'image' && blob && blob.size <= 8 * 1024 * 1024) {
      const dataUrl = await readFileAsDataUrl(blob);
      library.push({ id: item.id, name: item.name, kind: item.kind, source: 'embedded', dataUrl });
    } else {
      skipped.push(item.name);
    }
  }
  copy.library = library;
  if (!library.length) copy.mode = 'color';
  else copy.index = Math.min(copy.index, library.length - 1);
  return { wallpaper: copy, skipped };
}

async function exportBoard() {
  const source = $('#board-source').value;
  let pages = state.pages;
  let name = `${state.workspaceStore.workspaces.find((item) => item.id === state.workspaceStore.activeId)?.name || 'NewGrid'} board`;
  let kind = 'workspace';
  let folderId = null;
  if (source.startsWith('folder:')) {
    folderId = source.slice(7);
    const folder = state.pages.flat().find((item) => item.id === folderId);
    if (!folder) return toast('That folder is no longer available');
    pages = [[folder]];
    name = folder.name;
    kind = 'folder';
  }
  try {
    const { wallpaper, skipped } = await portableWallpaper(state.wallpaper);
    const board = createBoard({ name, kind, folderId, pages, theme: getActiveTheme(state.theme), wallpaper });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(`newgrid-${kind}-${stamp}.json`, JSON.stringify(board, null, 2));
    toast(skipped.length ? `Board exported; ${skipped.length} wallpaper${skipped.length === 1 ? '' : 's'} skipped` : 'Board exported');
  } catch (error) {
    toast(error.message);
  }
}

async function hydrateWallpaper(boardWallpaper) {
  if (!boardWallpaper) return null;
  const copy = structuredClone(boardWallpaper);
  const library = [];
  let skipped = 0;
  for (const item of copy.library) {
    if (item.source === 'embedded') {
      const response = await fetch(item.dataUrl);
      const blob = await response.blob();
      const id = crypto.randomUUID();
      const key = `board-${id}`;
      await putBlob(key, blob);
      library.push({ id, name: item.name, kind: 'image', source: 'file', key });
    } else if (item.source === 'url') {
      library.push({ ...item, id: crypto.randomUUID() });
    } else skipped++;
  }
  copy.library = library;
  if (!library.length) copy.mode = 'color';
  else copy.index = Math.min(copy.index, library.length - 1);
  return { wallpaper: normalizeWallpaper(copy), skipped };
}

function importedThemeState(boardTheme) {
  if (!boardTheme) return null;
  if (boardTheme.builtIn) return { ...state.theme, active: boardTheme.id };
  let theme = normalizeCustomTheme(boardTheme);
  if (!theme) return null;
  const existing = state.theme.custom.find((item) => item.id === theme.id);
  if (existing && JSON.stringify(existing.colors) !== JSON.stringify(theme.colors)) theme = { ...theme, id: `custom-${crypto.randomUUID()}` };
  const custom = existing ? state.theme.custom.map((item) => item.id === theme.id ? theme : item) : [...state.theme.custom, theme];
  return { active: theme.id, custom };
}

async function importBoard(file) {
  if (!file) return;
  try {
    if (file.size > BOARD_MAX_FILE_BYTES) throw new Error('Board files must be smaller than 30 MB.');
    const board = parseBoard(JSON.parse(await file.text()));
    const merged = mergeBoardPages(state.pages, board.pages, effectiveLayout(state.setting).capacity);
    await savePages((pages) => { pages.splice(0, pages.length, ...merged); });
    const theme = importedThemeState(board.theme);
    if (theme) await saveTheme(theme);
    const hydrated = await hydrateWallpaper(board.wallpaper);
    if (hydrated) await saveWallpaper(hydrated.wallpaper);
    const count = board.pages.flat().reduce((sum, item) => sum + (item.children?.length || 1), 0);
    await alertDialog({ title: 'Board imported', message: `Added ${count} shortcut${count === 1 ? '' : 's'} from “${board.name}” to the current workspace.${hydrated?.skipped ? ` ${hydrated.skipped} wallpaper item(s) were skipped.` : ''}` });
  } catch (error) {
    await alertDialog({ title: 'Board import failed', message: error.message || 'This board could not be imported.' });
  }
}

export function bindBoardCard(root) {
  if (!root) return;
  root.querySelector('#board-export').addEventListener('click', exportBoard);
  root.querySelector('#board-import').addEventListener('change', (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    importBoard(file);
  });
}
