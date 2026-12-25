import { $, esc, html } from '../../shared/util.js';

export const RELEASE_VERSION = '1.2.0';
export const PREVIOUS_RELEASE_VERSION = '1.1.0';
export const RELEASE_SEEN_KEY = 'newgrid-release-seen';

const CURRENT_FEATURES = [
  {
    icon: 'drag',
    title: 'Fluid grid rearranging',
    description: 'Open a live insertion space while dragging. Neighbours glide aside and wrap onto the next row, and folder shortcuts move naturally in either direction.',
  },
  {
    icon: 'motion',
    title: '19 cinematic page turns',
    description: 'Try Snake Crawl, Cylinder Roll, Page Turn, Portal Warp and more, with directional movement and graceful looping even when only one page exists.',
  },
  {
    icon: 'tune',
    title: 'Motion Lab',
    description: 'Preview every effect, tune speed and intensity, randomize page turns, or choose a calm low-power mode that respects reduced-motion preferences.',
  },
  {
    icon: 'edit',
    title: 'Power editing and Undo',
    description: 'Select and multi-drag shortcuts, duplicate them, move them between pages, use precise keyboard controls, and undo up to 20 grid changes.',
  },
  {
    icon: 'search',
    title: 'Smarter search and commands',
    description: 'Find shortcuts and local recents as you type, create custom search bangs, and chain actions such as opening links, searching and switching workspaces.',
  },
  {
    icon: 'backup',
    title: 'Recovery and tab sessions',
    description: 'Preview selective imports, keep five local restore points, and save or restore a window of tabs with access requested only when you choose to use it.',
  },
];

const PREVIOUS_FEATURES = [
  {
    icon: 'workspaces',
    title: 'Workspaces',
    description: 'Keep work, personal projects, and everything else in separate grids, each with its own shortcuts and appearance.',
  },
  {
    icon: 'command',
    title: 'Command palette',
    description: 'Press Ctrl K or ⌘ K to launch shortcuts, switch spaces, calculate, convert units, and more without reaching for the mouse.',
  },
  {
    icon: 'later',
    title: 'Later Shelf',
    description: 'Save pages you want to revisit, add gentle reminders, and archive them when you are done.',
  },
  {
    icon: 'living',
    title: 'Living wallpapers',
    description: 'Give your background subtle depth and ambient motion, with reduced-motion preferences respected automatically.',
  },
  {
    icon: 'palette',
    title: 'Themes from your wallpaper',
    description: 'Turn any wallpaper into four coordinated themes, then fine-tune every colour in the theme studio.',
  },
  {
    icon: 'insights',
    title: 'Private launch insights',
    description: 'Discover your most-used and overlooked shortcuts with useful trends that never leave this browser profile.',
  },
  {
    icon: 'boards',
    title: 'Shareable boards',
    description: 'Export a workspace as a portable board and merge shared boards into NewGrid without replacing your existing setup.',
  },
];

const ICONS = {
  workspaces: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  command: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4M8 11h6M11 8v6"/>',
  later: '<path d="M6 4h12v16l-6-4-6 4z"/><path d="M9 8h6"/>',
  living: '<path d="M3 15c3-5 6-5 9 0s6 5 9 0M3 9c3-5 6-5 9 0s6 5 9 0"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-3-4-6-9-6z"/><circle cx="7.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="6.5" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="7" r="1" fill="currentColor" stroke="none"/>',
  insights: '<path d="M5 19V9M12 19V5M19 19v-7M3 19h18"/>',
  boards: '<path d="M4 7h16v13H4zM8 7V4h8v3M4 12h16M10 12v3h4v-3"/>',
  drag: '<rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="13" width="7" height="7" rx="2"/><path d="M14 7h6m-3-3 3 3-3 3M4 17h6m-3-3-3 3 3 3"/>',
  motion: '<path d="M4 16c2-8 5-8 8 0s6 8 8 0"/><path d="M4 8c2-4 5-4 8 0s6 4 8 0"/>',
  tune: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  edit: '<path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4zM13 7l4 4"/><path d="M12 20h8"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M8 10.5h5M10.5 8v5"/>',
  backup: '<path d="M4 10a8 8 0 1 1 2 7M4 4v6h6"/><path d="M12 7v5l3 2"/>',
};

const featureMarkup = (features, offset = 0) => features.map((feature, index) => `
  <li class="release-feature" style="--feature-index:${index + offset}">
    <span class="release-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[feature.icon]}</svg></span>
    <div><h4>${esc(feature.title)}</h4><p>${esc(feature.description)}</p></div>
  </li>`).join('');

function renderReleaseNotes() {
  $('#overlay-release').replaceChildren(html(`
    <section class="box release-box" tabindex="-1" aria-describedby="release-summary">
      <div class="release-intro">
        <div class="release-brand"><img src="../icons/icon128.png" alt=""><span>NewGrid</span></div>
        <div class="release-copy">
          <span class="release-version">Version ${RELEASE_VERSION}</span>
          <h2 id="release-title">Your new tab,<br> <span>in a new rhythm.</span></h2>
          <p id="release-summary">Six new ways to move, organize and create—plus the complete highlights from 1.1.0, together in one first-run tour.</p>
        </div>
        <div class="release-mosaic" aria-hidden="true">
          <span class="release-tile tile-one"><svg viewBox="0 0 24 24">${ICONS.drag}</svg></span>
          <span class="release-tile tile-two"><svg viewBox="0 0 24 24">${ICONS.motion}</svg></span>
          <span class="release-tile tile-three"><svg viewBox="0 0 24 24">${ICONS.edit}</svg></span>
          <span class="release-tile tile-four"><svg viewBox="0 0 24 24">${ICONS.search}</svg></span>
          <i class="release-orbit"></i>
        </div>
        <p class="release-assurance"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-2.8 8-7 10-4.2-2-7-5.4-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg><span>Your shortcuts, themes, and settings are exactly where you left them.</span></p>
      </div>
      <div class="release-details">
        <header class="release-details-head"><div><p class="eyebrow">Release highlights</p><h3>Meet what’s new</h3></div><span>2 releases · 13 highlights</span></header>
        <div class="release-features">
          <section class="release-group current" aria-labelledby="release-current-title">
            <header class="release-group-head"><span id="release-current-title">New in ${RELEASE_VERSION}</span><small>6 additions</small></header>
            <ol class="release-feature-list">${featureMarkup(CURRENT_FEATURES)}</ol>
          </section>
          <section class="release-group previous" aria-labelledby="release-previous-title">
            <header class="release-group-head"><span id="release-previous-title">Also in ${PREVIOUS_RELEASE_VERSION}</span><small>7 additions</small></header>
            <ol class="release-feature-list">${featureMarkup(PREVIOUS_FEATURES, CURRENT_FEATURES.length)}</ol>
          </section>
        </div>
        <footer class="release-footer">
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Local by design</span>
          <button id="release-done" class="primary" type="button">Let’s explore<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M14 7l5 5-5 5"/></svg></button>
        </footer>
      </div>
      <button id="release-close" class="release-close icon-btn" type="button" aria-label="Close release highlights"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </section>`));
}

function trapFocus(event) {
  if (event.key !== 'Tab') return;
  const overlay = $('#overlay-release');
  const focusable = [...overlay.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])')]
    .filter((element) => element.getClientRects().length);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export async function showReleaseNotes(force = false) {
  const stored = await chrome.storage.local.get(RELEASE_SEEN_KEY);
  if (!force && stored[RELEASE_SEEN_KEY]?.version === RELEASE_VERSION) return;

  // Mark the combined release as presented before opening the modal so a burst
  // of new tabs cannot replay it. Both first installs and 1.1.0 upgrades see it.
  await chrome.storage.local.set({ [RELEASE_SEEN_KEY]: { version: RELEASE_VERSION, seenAt: Date.now() } });
  renderReleaseNotes();

  const overlay = $('#overlay-release');
  const previousFocus = document.activeElement;
  const onKeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else trapFocus(event);
  };
  const close = () => {
    if (overlay.classList.contains('is-closing')) return;
    overlay.classList.remove('is-open');
    overlay.classList.add('is-closing');
    document.removeEventListener('keydown', onKeydown, true);
    setTimeout(() => {
      overlay.classList.add('hide');
      overlay.classList.remove('is-closing');
      if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
    }, 180);
  };

  $('#release-close').addEventListener('click', close);
  $('#release-done').addEventListener('click', close);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  document.addEventListener('keydown', onKeydown, true);
  overlay.classList.remove('hide');
  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
    $('#release-close').focus({ preventScroll: true });
  });
}
