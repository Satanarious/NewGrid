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
  return `<article class="later-row${due ? ' due' : ''}${item.pinned ? ' pinned' : ''}">
    <button class="later-open" type="button" data-open-later="${esc(item.id)}">
      <span class="later-icon">${item.icon ? `<img src="${esc(item.icon)}" alt="">` : esc(item.title.charAt(0).toUpperCase())}</span>
      <span><strong>${item.pinned ? '<i class="pin-indicator" title="Pinned">◆</i> ' : ''}${esc(item.title)}</strong><small>${esc(reminderLabel(item.remindAt))}</small></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>
    </button>
    ${item.tags.length ? `<div class="later-tag-list">${item.tags.map((tag) => `<span>#${esc(tag)}</span>`).join('')}</div>` : ''}
    ${item.note ? `<p class="later-note">${esc(item.note)}</p>` : ''}
    <details class="later-edit"><summary>Edit note and tags</summary><label>Note<textarea data-note-later="${esc(item.id)}" rows="3" maxlength="1000">${esc(item.note)}</textarea></label><label>Tags<input data-tags-later="${esc(item.id)}" value="${esc(item.tags.join(', '))}" placeholder="research, design"></label></details>
    <div class="later-row-actions">
      <button type="button" data-pin-later="${esc(item.id)}" aria-pressed="${item.pinned}">${item.pinned ? 'Unpin' : 'Pin'}</button>
      ${!item.archived && due ? `<button type="button" data-snooze-later="${esc(item.id)}">Snooze 1 day</button>` : ''}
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
  const query = ($('#later-search')?.value || '').trim().toLowerCase();
  const sort = $('#later-sort')?.value || 'smart';
  const items = state.later.items.filter((item) => item.archived === (tab === 'archived')
    && (!query || [item.title, item.note, item.url, ...item.tags].join(' ').toLowerCase().includes(query))).sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title);
    if (sort === 'newest') return b.createdAt - a.createdAt;
    if (sort === 'oldest') return a.createdAt - b.createdAt;
    return Number(b.pinned) - Number(a.pinned) || (a.remindAt || Infinity) - (b.remindAt || Infinity) || b.createdAt - a.createdAt;
  });
  $('#later-list').replaceChildren(html(items.length ? items.map(itemRow).join('') : `<div class="later-empty"><span aria-hidden="true">✦</span><h3>${query ? 'No matching pages' : tab === 'archived' ? 'Nothing archived yet' : 'A calm place for later'}</h3><p>${query ? 'Try another title, note, URL, or tag.' : tab === 'archived' ? 'Opened and archived links will appear here.' : 'Save a page from the extension popup, command palette, or this shelf.'}</p></div>`));
}

export function bindLaterShelf() {
  $('#btn-later').addEventListener('click', openLaterShelf);
  $('#overlay-later .close').addEventListener('click', closeLaterShelf);
  $('#overlay-later').addEventListener('click', (event) => { if (event.target.id === 'overlay-later') closeLaterShelf(); });
  document.querySelectorAll('[data-later-tab]').forEach((button) => button.addEventListener('click', () => { tab = button.dataset.laterTab; renderLaterShelf(); }));
  $('#later-search').addEventListener('input', renderLaterShelf);
  $('#later-sort').addEventListener('change', renderLaterShelf);
  $('#later-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await addToLater({ title: $('#later-page-title').value, url: $('#later-url').value, note: $('#later-note').value, tags: $('#later-tags').value }, $('#later-reminder').value);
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
    const id = button.dataset.openLater || button.dataset.archiveLater || button.dataset.deleteLater || button.dataset.pinLater || button.dataset.snoozeLater;
    const item = state.later.items.find((entry) => entry.id === id);
    if (!item) return;
    if (button.dataset.openLater) await openLaterItem(item, event);
    else if (button.dataset.archiveLater) await updateLaterItem(id, { archived: !item.archived });
    else if (button.dataset.pinLater) await updateLaterItem(id, { pinned: !item.pinned });
    else if (button.dataset.snoozeLater) { await updateLaterItem(id, { remindAt: Date.now() + 86400000 }); toast('Snoozed until tomorrow'); }
    else if (button.dataset.deleteLater) {
      const ok = await confirmDialog({ title: 'Delete saved page', message: `Remove “${item.title}” from Later Shelf?`, okText: 'Delete', danger: true });
      if (ok) await removeLaterItem(id);
    }
  });
  $('#later-list').addEventListener('change', async (event) => {
    const select = event.target.closest('[data-remind-later]');
    if (select) {
      const item = state.later.items.find((entry) => entry.id === select.dataset.remindLater);
      if (item) await changeReminder(item, select.value);
    }
    const note = event.target.closest('[data-note-later]');
    if (note) { await updateLaterItem(note.dataset.noteLater, { note: note.value }); toast('Note saved'); }
    const tags = event.target.closest('[data-tags-later]');
    if (tags) { await updateLaterItem(tags.dataset.tagsLater, { tags: tags.value.split(',') }); toast('Tags saved'); }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#overlay-later').classList.contains('hide')) closeLaterShelf();
  });
  renderLaterShelf();
}
