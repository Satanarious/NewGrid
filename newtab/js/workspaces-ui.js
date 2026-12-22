import { state, currentWorkspace, switchWorkspace, createWorkspace, duplicateWorkspace, renameWorkspace, deleteWorkspace } from './context.js';
import { WORKSPACE_COLORS } from '../../shared/workspaces.js';
import { allSites } from '../../shared/sites.js';
import { $, esc, html, toast } from '../../shared/util.js';
import { confirmDialog } from './confirm.js';

function closeManager() {
  $('#overlay-workspaces').classList.add('hide');
  resetForm();
}

export function openWorkspaceManager() {
  renderWorkspaces();
  $('#overlay-workspaces').classList.remove('hide');
  setTimeout(() => $('#workspace-name-input').focus(), 80);
}

function resetForm() {
  const form = $('#workspace-form');
  form.reset();
  form.dataset.editId = '';
  $('#workspace-copy').checked = true;
  $('#workspace-copy-field').classList.remove('hide');
  $('#workspace-submit').textContent = 'Create workspace';
  $('#workspace-cancel-edit').classList.add('hide');
  $('#workspace-color').value = WORKSPACE_COLORS[state.workspaceStore.workspaces.length % WORKSPACE_COLORS.length];
}

function workspaceRow(workspace) {
  const active = workspace.id === state.workspaceStore.activeId;
  const count = allSites(workspace.snapshot.site.sites).length;
  return `<article class="workspace-row${active ? ' active' : ''}" style="--workspace-color:${esc(workspace.color)}">
    <button class="workspace-open" type="button" data-switch-workspace="${esc(workspace.id)}" ${active ? 'aria-current="true"' : ''}>
      <span class="workspace-orb" aria-hidden="true"></span>
      <span><strong>${esc(workspace.name)}</strong><small>${count} shortcut${count === 1 ? '' : 's'}${active ? ' · Current' : ''}</small></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
    </button>
    <div class="workspace-row-actions">
      <button type="button" data-rename-workspace="${esc(workspace.id)}">Edit</button>
      <button type="button" data-duplicate-workspace="${esc(workspace.id)}">Duplicate</button>
      <button type="button" class="danger" data-delete-workspace="${esc(workspace.id)}" ${state.workspaceStore.workspaces.length === 1 ? 'disabled' : ''}>Delete</button>
    </div>
  </article>`;
}

export function renderWorkspaces() {
  const current = currentWorkspace();
  $('#workspace-name').textContent = current.name;
  $('#workspace-dot').style.backgroundColor = current.color;
  document.title = `${current.name} · New Tab`;
  const list = $('#workspace-list');
  list.replaceChildren(html(state.workspaceStore.workspaces.map(workspaceRow).join('')));
}

export function bindWorkspaces() {
  $('#btn-workspaces').addEventListener('click', openWorkspaceManager);
  $('#overlay-workspaces .close').addEventListener('click', closeManager);
  $('#overlay-workspaces').addEventListener('click', (event) => { if (event.target.id === 'overlay-workspaces') closeManager(); });
  $('#workspace-cancel-edit').addEventListener('click', resetForm);
  $('#workspace-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const submit = $('#workspace-submit');
    submit.disabled = true;
    try {
      if (form.dataset.editId) {
        await renameWorkspace(form.dataset.editId, $('#workspace-name-input').value, $('#workspace-color').value);
        toast('Workspace updated');
      } else {
        await createWorkspace($('#workspace-name-input').value, $('#workspace-color').value, $('#workspace-copy').checked, true);
        toast('Workspace ready');
        closeManager();
      }
      resetForm();
    } catch (error) {
      toast(error.message);
    } finally {
      submit.disabled = false;
    }
  });
  $('#workspace-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    try {
      if (button.dataset.switchWorkspace) {
        await switchWorkspace(button.dataset.switchWorkspace);
        closeManager();
        toast(`Switched to ${currentWorkspace().name}`);
      } else if (button.dataset.renameWorkspace) {
        const workspace = state.workspaceStore.workspaces.find((item) => item.id === button.dataset.renameWorkspace);
        const form = $('#workspace-form');
        form.dataset.editId = workspace.id;
        $('#workspace-name-input').value = workspace.name;
        $('#workspace-color').value = workspace.color;
        $('#workspace-copy-field').classList.add('hide');
        $('#workspace-submit').textContent = 'Save changes';
        $('#workspace-cancel-edit').classList.remove('hide');
        $('#workspace-name-input').focus();
      } else if (button.dataset.duplicateWorkspace) {
        await duplicateWorkspace(button.dataset.duplicateWorkspace);
        closeManager();
        toast('Workspace duplicated');
      } else if (button.dataset.deleteWorkspace) {
        const workspace = state.workspaceStore.workspaces.find((item) => item.id === button.dataset.deleteWorkspace);
        const ok = await confirmDialog({ title: 'Delete workspace', message: `Delete “${workspace.name}” and its shortcuts, wallpaper and theme? Your other workspaces are not affected.`, okText: 'Delete', danger: true });
        if (!ok) return;
        await deleteWorkspace(workspace.id);
        toast('Workspace deleted');
      }
    } catch (error) {
      toast(error.message);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-workspaces').classList.contains('hide')) closeManager();
  });
  resetForm();
  renderWorkspaces();
}
