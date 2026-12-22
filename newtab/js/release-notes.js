import { $, esc, html } from '../../shared/util.js';

export const RELEASE_VERSION = '1.1.0';
export const RELEASE_SEEN_KEY = 'newgrid-release-seen';

const FEATURES = [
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
};

const featureMarkup = FEATURES.map((feature, index) => `
  <li class="release-feature" style="--feature-index:${index}">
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
          <p id="release-summary">Seven thoughtful additions designed to make every new tab feel more personal, capable, and calm.</p>
        </div>
        <div class="release-mosaic" aria-hidden="true">
          <span class="release-tile tile-one"><svg viewBox="0 0 24 24">${ICONS.workspaces}</svg></span>
          <span class="release-tile tile-two"><svg viewBox="0 0 24 24">${ICONS.command}</svg></span>
          <span class="release-tile tile-three"><svg viewBox="0 0 24 24">${ICONS.palette}</svg></span>
          <span class="release-tile tile-four"><svg viewBox="0 0 24 24">${ICONS.later}</svg></span>
          <i class="release-orbit"></i>
        </div>
        <p class="release-assurance"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-2.8 8-7 10-4.2-2-7-5.4-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg><span>Your shortcuts, themes, and settings are exactly where you left them.</span></p>
      </div>
      <div class="release-details">
        <header class="release-details-head"><div><p class="eyebrow">Release highlights</p><h3>Meet what’s new</h3></div><span>7 features</span></header>
        <ol class="release-features">${featureMarkup}</ol>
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

export async function showReleaseNotes() {
  const stored = await chrome.storage.local.get(RELEASE_SEEN_KEY);
  if (stored[RELEASE_SEEN_KEY]?.version === RELEASE_VERSION) return;

  // Mark the release as presented before opening the modal so a burst of new tabs
  // does not keep replaying it. This marker is intentionally outside backup data.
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
