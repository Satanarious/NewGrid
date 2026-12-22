import { state } from './context.js';
import { laterCounts } from '../../shared/later.js';
import { $, esc, html, toast } from '../../shared/util.js';
import { addToLater, updateLaterItem, removeLaterItem, openLaterItem, changeReminder } from './later-store.js';
import { confirmDialog } from './confirm.js';

let tab = 'pending';
const reminderLabel = (timestamp) => {
  if (!timestamp) return 'No reminder';
  const due = timestamp <= Date.now();
  return `${due ? 'Due' : 'Reminds'} ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(timestamp)}`;
};

export function openLaterShelf() {
  renderLaterShelf();
  $('#overlay-later').classList.remove('hide');
}

function closeLaterShelf() {
  $('#overlay-later').classList.add('hide');
}

function itemRow(item) {
  const due = !item.archived && item.remindAt > 0 && item.remindAt <= Date.now();
  return `<article class="later-row${due ? ' due' : ''}">
    <button class="later-open" type="button" data-open-later="${esc(item.id)}">
      <span class="later-icon">${item.icon ? `<img src="${esc(item.icon)}" alt="">` : esc(item.title.charAt(0).toUpperCase())}</span>
      <span><strong>${esc(item.title)}</strong><small>${esc(reminderLabel(item.remindAt))}</small></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>
    </button>
    <div class="later-row-actions">
      ${item.archived ? '' : `<select data-remind-later="${esc(item.id)}" aria-label="Reminder for ${esc(item.title)}">${item.remindAt ? `<option value="scheduled" selected disabled hidden>${due ? 'Reminder due' : 'Reminder set'}</option>` : ''}<option value="none" ${item.remindAt ? '' : 'selected'}>No reminder</option><option value="tomorrow">Tomorrow morning</option><option value="weekend">This weekend</option><option value="next-week">Next week</option></select>`}
      <button type="button" data-archive-later="${esc(item.id)}">${item.archived ? 'Restore' : 'Archive'}</button>
      <button type="button" class="danger" data-delete-later="${esc(item.id)}">Delete</button>
    </div>
  </article>`;
}

export function renderLaterShelf() {
  const counts = laterCounts(state.later);
  $('#later-count').textContent = counts.due || counts.pending || '';
  $('#later-count').classList.toggle('hide', !(counts.due || counts.pending));
  $('#later-count').classList.toggle('has-due', counts.due > 0);
  document.querySelectorAll('[data-later-tab]').forEach((button) => {
    button.classList.toggle('active', button.dataset.laterTab === tab);
    button.setAttribute('aria-selected', button.dataset.laterTab === tab ? 'true' : 'false');
  });
  const items = state.later.items.filter((item) => item.archived === (tab === 'archived')).sort((a, b) => {
    if (!a.archived && a.remindAt && b.remindAt) return a.remindAt - b.remindAt;
    return b.createdAt - a.createdAt;
  });
  $('#later-list').replaceChildren(html(items.length ? items.map(itemRow).join('') : `<div class="later-empty"><span aria-hidden="true">✦</span><h3>${tab === 'archived' ? 'Nothing archived yet' : 'A calm place for later'}</h3><p>${tab === 'archived' ? 'Opened and archived links will appear here.' : 'Save a page from the extension popup, command palette, or this shelf.'}</p></div>`));
}

export function bindLaterShelf() {
  $('#btn-later').addEventListener('click', openLaterShelf);
  $('#overlay-later .close').addEventListener('click', closeLaterShelf);
  $('#overlay-later').addEventListener('click', (event) => { if (event.target.id === 'overlay-later') closeLaterShelf(); });
  document.querySelectorAll('[data-later-tab]').forEach((button) => button.addEventListener('click', () => { tab = button.dataset.laterTab; renderLaterShelf(); }));
  $('#later-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await addToLater({ title: $('#later-page-title').value, url: $('#later-url').value }, $('#later-reminder').value);
      event.target.reset();
      tab = 'pending';
      renderLaterShelf();
      toast('Saved to Later Shelf');
    } catch (error) {
      toast(error.message);
    }
  });
  $('#later-list').addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const id = button.dataset.openLater || button.dataset.archiveLater || button.dataset.deleteLater;
    const item = state.later.items.find((entry) => entry.id === id);
    if (!item) return;
    if (button.dataset.openLater) await openLaterItem(item, event);
    else if (button.dataset.archiveLater) await updateLaterItem(id, { archived: !item.archived });
    else if (button.dataset.deleteLater) {
      const ok = await confirmDialog({ title: 'Delete saved page', message: `Remove “${item.title}” from Later Shelf?`, okText: 'Delete', danger: true });
      if (ok) await removeLaterItem(id);
    }
  });
  $('#later-list').addEventListener('change', async (event) => {
    const select = event.target.closest('[data-remind-later]');
    if (!select) return;
    const item = state.later.items.find((entry) => entry.id === select.dataset.remindLater);
    if (item) await changeReminder(item, select.value);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-later').classList.contains('hide')) closeLaterShelf();
  });
  renderLaterShelf();
}
