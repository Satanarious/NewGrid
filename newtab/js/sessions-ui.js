import { state, saveSessions, currentWorkspace } from './context.js';
import { makeSession } from '../../shared/sessions.js';
import { $, esc, html, toast } from '../../shared/util.js';
import { confirmDialog } from './confirm.js';

function requestTabAccess() {
  return chrome.permissions.request({ permissions: ['tabs'] });
}

export function renderSessions() {
  const list = $('#session-list');
  if (!list) return;
  const items = state.sessions.items;
  list.replaceChildren(html(items.length ? items.map((session) => `<article class="session-row"><header><span><strong>${esc(session.name)}</strong><small>${session.tabs.length} tab${session.tabs.length === 1 ? '' : 's'} · ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(session.createdAt)}</small></span></header><p class="session-tabs">${esc(session.tabs.slice(0, 4).map((tab) => tab.title).join(' · '))}${session.tabs.length > 4 ? ` · +${session.tabs.length - 4} more` : ''}</p><div class="row end"><button type="button" class="danger" data-delete-session="${esc(session.id)}">Delete</button><button type="button" data-add-session="${esc(session.id)}">Add to this window</button><button type="button" class="primary" data-open-session="${esc(session.id)}">Open new window</button></div></article>`).join('') : '<div class="later-empty"><span aria-hidden="true">▣</span><h3>No saved sessions</h3><p>Name this window above to save its restorable HTTP(S) tabs. Browser-internal and private pages are left out.</p></div>'));
}

export function openSessions() {
  renderSessions();
  $('#overlay-sessions').classList.remove('hide');
  $('#session-name').focus();
}

async function saveCurrentWindow(name) {
  const granted = await requestTabAccess();
  if (!granted) throw new Error('Tab access was not granted. You can enable it later from the browser’s extension permissions.');
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const session = makeSession(name, tabs, currentWorkspace().id);
  await saveSessions({ ...state.sessions, items: [session, ...state.sessions.items] });
  toast(`Saved ${session.tabs.length} tabs`);
}

export function bindSessions() {
  $('#btn-sessions').addEventListener('click', openSessions);
  $('#overlay-sessions .close').addEventListener('click', () => $('#overlay-sessions').classList.add('hide'));
  $('#overlay-sessions').addEventListener('click', (event) => { if (event.target.id === 'overlay-sessions') $('#overlay-sessions').classList.add('hide'); });
  $('#session-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button');
    button.disabled = true;
    try {
      await saveCurrentWindow($('#session-name').value);
      event.target.reset();
    } catch (error) { toast(error.message); }
    finally { button.disabled = false; }
  });
  $('#session-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const id = button.dataset.openSession || button.dataset.addSession || button.dataset.deleteSession;
    const session = state.sessions.items.find((item) => item.id === id);
    if (!session) return;
    if (button.dataset.deleteSession) {
      const ok = await confirmDialog({ title: 'Delete saved session', message: `Delete “${session.name}”? This will not close any open tabs.`, okText: 'Delete', danger: true });
      if (ok) await saveSessions({ ...state.sessions, items: state.sessions.items.filter((item) => item.id !== id) });
    } else if (button.dataset.openSession) {
      await chrome.windows.create({ url: session.tabs.map((tab) => tab.url), focused: true });
    } else if (button.dataset.addSession) {
      await Promise.all(session.tabs.map((tab) => chrome.tabs.create({ url: tab.url, active: false })));
      toast(`Opened ${session.tabs.length} tabs`);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-sessions').classList.contains('hide')) $('#overlay-sessions').classList.add('hide');
  });
  document.addEventListener('newgrid-open-sessions', openSessions);
}
