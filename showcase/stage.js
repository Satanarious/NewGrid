/* Showcase-only presentation helpers. The packaged extension is never modified. */
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const prefix = 'newgrid-preview:';
  const app = $('#app');
  const shell = $('#app-shell');
  const viewport = $('#viewport');
  const cursor = $('#cursor');
  const product = $('#product');
  let cam = { scale: 1, dx: 0, dy: 0 };
  let pointer = { x: 850, y: 400 };
  let currentScene = 0;

  const svgWallpaper = (name, a, b, c) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset=".52" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient><radialGradient id="r"><stop stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="70"/></filter></defs><rect width="1920" height="1080" fill="url(#g)"/><g filter="url(#b)" opacity=".8"><ellipse cx="400" cy="250" rx="460" ry="270" fill="${c}"/><ellipse cx="1500" cy="760" rx="540" ry="320" fill="${a}"/></g><circle cx="1380" cy="220" r="460" fill="url(#r)"/><g fill="none" stroke="#fff" stroke-opacity=".1"><path d="M-100 850Q400 250 900 740T2020 390"/><path d="M-100 900Q400 300 900 790T2020 440"/><path d="M-100 950Q400 350 900 840T2020 490"/></g><text x="90" y="980" fill="#fff" fill-opacity=".12" font-family="Arial" font-size="34" letter-spacing="12">${name.toUpperCase()}</text></svg>`;
    return `data:image/svg+xml;base64,${btoa(svg)}`;
  };

  function site(id, name, color, letter, url) {
    const artworkId = id.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return { id: `siteId-${id}`, uuid: `site-${id}`, name, target: url || `https://${id}.example/`, type: 'web', bgType: 'image', bgImage: `/showcase/assets/icons/${artworkId}.svg`, bgColor: color, bgText: letter || name[0], updatetime: 1 };
  }
  function folder(id, name, color, children) {
    return { id: `folderId-${id}`, uuid: `folder-${id}`, name, type: 'folder', bgType: 'color', bgColor: color, bgText: name[0], children, updatetime: 1 };
  }
  function demoStores() {
    const dev = folder('dev', 'Developer', '#263a5c', [
      site('github', 'GitHub', '#24292f', 'GH', 'https://github.com/'),
      site('stackoverflow', 'Stack Overflow', '#e87e24', 'S', 'https://stackoverflow.com/'),
      site('mdn', 'MDN Web Docs', '#1b1b1b', 'M', 'https://developer.mozilla.org/'),
      site('codepen', 'CodePen', '#111318', 'C', 'https://codepen.io/'),
    ]);
    const pages = [[
      site('youtube', 'YouTube', '#e52d27', '▶', 'https://youtube.com/'),
      site('gmail', 'Gmail', '#ea4335', 'M', 'https://mail.google.com/'),
      site('calendar', 'Calendar', '#4285f4', '31', 'https://calendar.google.com/'),
      site('notion', 'Notion', '#f4f4f2', 'N', 'https://notion.so/'),
      site('github', 'GitHub', '#24292f', 'GH', 'https://github.com/'),
      site('figma', 'Figma', '#a259ff', 'F', 'https://figma.com/'),
      site('drive', 'Drive', '#34a853', 'D', 'https://drive.google.com/'),
      dev,
      site('spotify', 'Spotify', '#1db954', 'S', 'https://spotify.com/'),
      site('reddit', 'Reddit', '#ff4500', 'R', 'https://reddit.com/'),
      site('wikipedia', 'Wikipedia', '#f8f9fa', 'W', 'https://wikipedia.org/'),
      site('chatgpt', 'ChatGPT', '#10a37f', 'AI', 'https://chatgpt.com/'),
      site('vercel', 'Vercel', '#111111', '▲', 'https://vercel.com/'),
      site('twitch', 'Twitch', '#9146ff', 'T', 'https://twitch.tv/'),
      site('linkedin', 'LinkedIn', '#0a66c2', 'in', 'https://linkedin.com/'),
      site('pinterest', 'Pinterest', '#bd081c', 'P', 'https://pinterest.com/'),
    ], [
      site('dribbble', 'Dribbble', '#ea4c89', 'D', 'https://dribbble.com/'),
      site('behance', 'Behance', '#1769ff', 'Bē', 'https://behance.net/'),
      site('unsplash', 'Unsplash', '#17202a', 'U', 'https://unsplash.com/'),
      site('fonts', 'Google Fonts', '#f8f9fa', 'Aa', 'https://fonts.google.com/'),
      site('colorhunt', 'Color Hunt', '#f15b5d', 'CH', 'https://colorhunt.co/'),
      site('removebg', 'Remove BG', '#4553e4', 'RB', 'https://remove.bg/'),
      site('spline', 'Spline', '#e86aa9', 'S', 'https://spline.design/'),
      site('framer', 'Framer', '#0055ff', 'F', 'https://framer.com/'),
      site('webflow', 'Webflow', '#146ef5', 'W', 'https://webflow.com/'),
      site('awwwards', 'Awwwards', '#222222', 'A', 'https://awwwards.com/'),
      site('canva', 'Canva', '#00c4cc', 'C', 'https://canva.com/'),
      site('photopea', 'Photopea', '#18a497', 'P', 'https://photopea.com/'),
    ], [
      site('hackernews', 'Hacker News', '#ff6600', 'Y', 'https://news.ycombinator.com/'),
      site('medium', 'Medium', '#202020', 'M', 'https://medium.com/'),
      site('producthunt', 'Product Hunt', '#da552f', 'P', 'https://producthunt.com/'),
      site('smashing', 'Smashing', '#d33a2c', 'S', 'https://smashingmagazine.com/'),
      site('css tricks', 'CSS Tricks', '#f3652c', 'CSS', 'https://css-tricks.com/'),
      site('devto', 'DEV', '#1c1c1c', 'DEV', 'https://dev.to/'),
      site('ars', 'Ars Technica', '#ff4e00', 'A', 'https://arstechnica.com/'),
      site('theverge', 'The Verge', '#5b46df', 'V', 'https://theverge.com/'),
    ]];
    const setting = { setting: {
      link: { icon: false, search: true }, view: { pagin: true, scaleMain: 1 },
      layout: { custom: true, row: 3, col: 6, colGap: 28, rowGap: 20, easing: 'linear' },
      icon: { miniMode: false, shadow: true, startAnimation: false, opacity: .98, radius: .5, scale: .82, bgScale: .94, isHideIconName: false, thirdPartyIcons: false },
      search: { hide: false, keepSearchInput: false, hideCategory: false, hideButton: true, shadow: true, scale: 1, radius: .6, opacity: .94 },
      font: { shadow: true, size: 13, color: '#f2f5fa' }, wallpaper: { mask: .16, blur: 0 },
      motion: { speed: 1, intensity: 1, random: false, lowPower: false }, insightsView: { smartPage: false }, commands: { custom: [] }, updatetime: 1,
    } };
    const search = { searchEngine: { custom: [], addList: [], current: 'google' }, recent: ['new grid ideas', 'creative coding', 'ambient focus music'], bangs: [{ trigger: 'g', template: 'https://www.google.com/search?q=%s' }, { trigger: 'yt', template: 'https://www.youtube.com/results?search_query=%s' }, { trigger: 'gh', template: 'https://github.com/search?q=%s' }, { trigger: 'w', template: 'https://en.wikipedia.org/wiki/Special:Search?search=%s' }], version: 1 };
    const theme = { active: 'midnight', custom: [], schedule: { enabled: false, day: 'porcelain', night: 'midnight', dayStart: 6, nightStart: 18 } };
    const wallpaper = { mode: 'color', color: '#111a2d', library: [
      { id: 'wp-aurora', name: 'Aurora Valley', kind: 'image', source: 'embedded', dataUrl: svgWallpaper('Aurora Valley', '#101c3a', '#345c78', '#8869b7'), fx: 50, fy: 50, zoom: 1 },
      { id: 'wp-dunes', name: 'Golden Dunes', kind: 'image', source: 'embedded', dataUrl: svgWallpaper('Golden Dunes', '#4a2533', '#c06a55', '#edb676'), fx: 50, fy: 50, zoom: 1 },
      { id: 'wp-forest', name: 'Forest Light', kind: 'image', source: 'embedded', dataUrl: svgWallpaper('Forest Light', '#071e25', '#176253', '#82aa78'), fx: 50, fy: 50, zoom: 1 },
      { id: 'wp-motion', name: 'Motion Study', kind: 'video', source: 'url', url: 'data:video/mp4;base64,', fx: 50, fy: 50, zoom: 1 },
    ], index: 0, switchType: 'none', lastSwitch: 0, living: { enabled: false, intensity: .35, ambience: 'drift' }, schedule: { enabled: false, dayId: 'wp-dunes', nightId: 'wp-aurora', dayStart: 6, nightStart: 18 } };
    const siteStore = { sites: pages, pageMeta: [{ name: 'Everyday', accent: '#93baff' }, { name: 'Create', accent: '#e7a6d7' }, { name: 'Explore', accent: '#7dd3c0' }], redirectVersion: 'showcase', updatedIconVersion: '11.0.41' };
    const snapshot = () => ({ site: structuredClone(siteStore), setting: structuredClone(setting), search: structuredClone(search), wallpaper: structuredClone(wallpaper), theme: structuredClone(theme) });
    const now = Date.now();
    const workspaces = { version: 1, activeId: 'main', workspaces: [
      { id: 'main', name: 'Main', color: '#93baff', createdAt: now, updatedAt: now, snapshot: snapshot() },
      { id: 'focus', name: 'Deep Focus', color: '#7dd3c0', createdAt: now, updatedAt: now, snapshot: snapshot() },
      { id: 'studio', name: 'Design Studio', color: '#e7a6d7', createdAt: now, updatedAt: now, snapshot: snapshot() },
    ] };
    const bySite = {}; const shortcuts = pages.flat().filter((item) => !item.children);
    shortcuts.slice(0, 10).forEach((item, index) => { bySite[item.uuid] = { name: item.name, target: item.target, count: [42, 35, 29, 25, 20, 16, 12, 8, 5, 3][index], lastLaunchedAt: now - index * 3600000, workspaceId: 'main' }; });
    const daily = {}; for (let i = 20; i >= 0; i--) { const d = new Date(now - i * 86400000).toISOString().slice(0, 10); daily[d] = [8, 13, 11, 19, 15, 24, 21, 28][(20 - i) % 8] || 12; }
    const insights = { version: 1, totalLaunches: 287, bySite, byWorkspace: { main: { name: 'Main', count: 171 }, focus: { name: 'Deep Focus', count: 73 }, studio: { name: 'Design Studio', count: 43 } }, daily };
    const later = { version: 1, items: [
      { id: 'later-1', title: 'The future of calm software', url: 'https://example.com/calm-software', icon: '/showcase/assets/icons/calm-software.svg', createdAt: now - 3600000, remindAt: now + 86400000, archived: false, pinned: true, note: 'A thoughtful read on designing quieter, more intentional tools.', tags: ['design', 'reading'], workspaceId: 'main' },
      { id: 'later-2', title: 'Creative WebGL techniques', url: 'https://example.com/webgl', icon: '/showcase/assets/icons/webgl.svg', createdAt: now - 7200000, remindAt: 0, archived: false, pinned: false, note: 'Shader examples to revisit for the next visual experiment.', tags: ['webgl', 'inspiration'], workspaceId: 'main' },
      { id: 'later-3', title: 'A better personal knowledge system', url: 'https://example.com/knowledge', icon: '/showcase/assets/icons/knowledge.svg', createdAt: now - 86400000, remindAt: now + 3 * 86400000, archived: false, pinned: false, note: 'Notes and ideas for organizing research.', tags: ['productivity'], workspaceId: 'main' },
      { id: 'later-4', title: 'Typography that works everywhere', url: 'https://example.com/type', icon: '/showcase/assets/icons/fonts.svg', createdAt: now - 2 * 86400000, remindAt: 0, archived: true, pinned: false, note: '', tags: ['typography'], workspaceId: 'main' },
    ] };
    const sessions = { version: 1, items: [
      { id: 'session-research', name: 'Weekend research', createdAt: now - 86400000, workspaceId: 'main', tabs: [{ title: 'Design systems, explained', url: 'https://example.com/design-systems' }, { title: 'Motion principles', url: 'https://example.com/motion' }, { title: 'Color and contrast', url: 'https://example.com/color' }, { title: 'Notes · Research', url: 'https://example.com/notes' }] },
      { id: 'session-project', name: 'NewGrid launch', createdAt: now - 3600000, workspaceId: 'main', tabs: [{ title: 'NewGrid · Local project', url: 'https://example.com/newgrid' }, { title: 'Release checklist', url: 'https://example.com/checklist' }, { title: 'Store assets', url: 'https://example.com/assets' }] },
    ] };
    return { 'store-site': siteStore, 'store-setting': setting, 'store-search': search, 'store-wallpaper': wallpaper, 'store-theme': theme, 'store-workspaces': workspaces, 'store-later': later, 'store-insights': insights, 'store-tab-sessions': sessions, 'newgrid-release-seen': { version: '1.2.0', seenAt: now } };
  }

  function seed() {
    for (let i = localStorage.length - 1; i >= 0; i--) { const key = localStorage.key(i); if (key?.startsWith(prefix) || key === 'newgrid-preview:newgrid-restore-points') localStorage.removeItem(key); }
    const stores = demoStores(); Object.entries(stores).forEach(([key, value]) => localStorage.setItem(prefix + key, JSON.stringify(value)));
    return stores;
  }
  function doc() { return app.contentDocument; }
  function prepareArtwork() {
    const frame = doc(); if (!frame || frame.querySelector('#showcase-artwork')) return;
    const style = frame.createElement('style'); style.id = 'showcase-artwork';
    style.textContent = `
      .icon-content, .mini-cell .icon-content, .ed-prev-frame { border-radius: 50% !important; }
      .icon-content:not(.folder-box) {
        box-shadow: inset 0 1px 0 #ffffff70, inset 0 0 0 1px #ffffff24, 0 12px 30px #02061055 !important;
        background-color: #f7f9ff;
      }
      .icon-content::after {
        content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
        box-shadow: inset 0 0 0 1px #ffffff2e, inset 0 1px 1px #ffffff40;
      }
      .icon-content .favicon, .icon-content .pic, #preview-image, #later-list img { border-radius: 50% !important; }
      .folder-box { box-shadow: inset 0 1px 0 #ffffff38, 0 14px 32px #02061055 !important; }
      .mini-cell .icon-content { box-shadow: inset 0 0 0 1px #ffffff30 !important; }
      .ed-prev-frame { box-shadow: inset 0 0 0 1px #ffffff30, 0 8px 24px #0004; }
    `;
    frame.head.appendChild(style);
  }
  function q(selector) { const el = doc()?.querySelector(selector); if (!el) throw new Error(`Showcase target not found: ${selector}`); return el; }
  function point(el, ox = .5, oy = .5) { const r = el.getBoundingClientRect(); return { x: r.left + r.width * ox, y: r.top + r.height * oy, rect: { left: r.left, top: r.top, width: r.width, height: r.height } }; }
  function globalPoint(local) { const r = viewport.getBoundingClientRect(); return { x: r.left + r.width / 2 + cam.dx + (local.x - r.width / 2) * cam.scale, y: r.top + r.height / 2 + cam.dy + (local.y - r.height / 2) * cam.scale }; }
  function drawPointer() { const p = globalPoint(pointer); cursor.style.transform = `translate3d(${p.x - 3}px,${p.y - 3}px,0)`; const chip = $('#drag-chip'); chip.style.left = `${p.x}px`; chip.style.top = `${p.y}px`; }
  async function move(target, options = {}) {
    let p = target;
    if (typeof target === 'string' || typeof target?.getBoundingClientRect === 'function') {
      const el = typeof target === 'string' ? q(target) : target;
      el.scrollIntoView({ block: options.block || 'center', inline: 'nearest', behavior: 'instant' });
      await wait(options.scrollWait ?? 180);
      p = point(el, options.ox ?? .5, options.oy ?? .5);
    }
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) throw new Error('Showcase pointer target has no valid coordinates');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    pointer = { x: p.x, y: p.y };
    const duration = options.duration ?? 560;
    cursor.style.transitionDuration = `${duration}ms`;
    drawPointer(); cursor.classList.add('visible');
    await wait(duration);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return p;
  }
  async function click(target, options = {}) {
    const el = typeof target === 'string' ? q(target) : target;
    await move(el, options); await wait(90);
    cursor.classList.add('down', 'clicked'); await wait(130); el.click(); await wait(105);
    cursor.classList.remove('down'); await wait(250); cursor.classList.remove('clicked');
    await wait(options.after ?? 360);
  }
  async function type(selector, text, options = {}) {
    const el = q(selector); await click(el, { after: 100 }); if (!options.append) el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    for (const char of text) { el.value += char; el.dispatchEvent(new Event('input', { bubbles: true })); await wait(options.delay ?? 42); }
    if (options.change !== false) el.dispatchEvent(new Event('change', { bubbles: true })); await wait(options.after ?? 400);
  }
  async function value(selector, next, options = {}) {
    const el = q(selector); await move(el, { duration: 350 }); el.value = next; el.dispatchEvent(new Event('input', { bubbles: true })); await wait(220); el.dispatchEvent(new Event('change', { bubbles: true })); await wait(options.after ?? 550);
  }
  async function select(selector, next) { const el = q(selector); await move(el, { duration: 350 }); el.value = next; el.dispatchEvent(new Event('change', { bubbles: true })); await wait(700); }
  async function key(key, modifiers = {}) {
    const event = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ctrlKey: !!modifiers.ctrl, metaKey: !!modifiers.meta, altKey: !!modifiers.alt, shiftKey: !!modifiers.shift });
    (doc().activeElement || doc().body).dispatchEvent(event); doc().dispatchEvent(new KeyboardEvent('keydown', { ...modifiers, key, bubbles: true, cancelable: true })); showKey(`${modifiers.ctrl ? 'Ctrl + ' : ''}${modifiers.alt ? 'Alt + ' : ''}${key}`); await wait(600);
  }
  async function drag(sourceSelector, targetSelector, options = {}) {
    const source = q(sourceSelector); const target = q(targetSelector); const from = point(source, .5, .45); await move(from, { duration: 450 });
    const transfer = new DataTransfer(); const label = source.querySelector('.icon-name')?.textContent || source.textContent.trim().slice(0, 24);
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: from.x, clientY: from.y }));
    cursor.classList.add('down'); if (options.chip !== false) { $('#drag-chip').textContent = label; $('#drag-chip').classList.remove('hide'); }
    await wait(300); target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); await wait(250); const to = point(target, options.ox ?? .5, options.oy ?? .5);
    pointer = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 45 }; cursor.style.transitionDuration = '330ms'; drawPointer(); await wait(330);
    pointer = to; cursor.style.transitionDuration = '520ms'; drawPointer(); await wait(520);
    const opts = { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: to.x, clientY: to.y };
    if (options.overlay) q(options.overlay).dispatchEvent(new DragEvent('dragover', opts));
    target.dispatchEvent(new DragEvent('dragover', opts)); await wait(options.preview ?? 850); target.dispatchEvent(new DragEvent('drop', opts));
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: to.x, clientY: to.y }));
    cursor.classList.remove('down'); $('#drag-chip').classList.add('hide'); await wait(options.after ?? 1000);
  }
  async function camera(scale = 1, target = null, options = {}) {
    const width = viewport.clientWidth, height = viewport.clientHeight;
    if (scale === 1 || !target) cam = { scale: 1, dx: 0, dy: 0 };
    else {
      const p = typeof target === 'string' ? point(q(target), options.ox ?? .5, options.oy ?? .5) : target;
      cam = { scale, dx: (width / 2 - p.x) * (scale - 1), dy: (height / 2 - p.y) * (scale - 1) };
      const maxX = width * (scale - 1) / 2, maxY = height * (scale - 1) / 2;
      cam.dx = Math.max(-maxX, Math.min(maxX, cam.dx)); cam.dy = Math.max(-maxY, Math.min(maxY, cam.dy));
    }
    shell.style.transitionDuration = `${options.duration ?? 1100}ms`; shell.style.transform = `translate(${cam.dx}px,${cam.dy}px) scale(${cam.scale})`; drawPointer(); await wait(options.duration ?? 1100);
  }
  async function load(src = '/newtab/index.html', selector = '#site-items .icon') {
    const loaded = new Promise((resolve) => app.addEventListener('load', resolve, { once: true })); app.src = src; await loaded;
    const started = Date.now(); while (Date.now() - started < 12000) { try { if (doc()?.querySelector(selector)) break; } catch {} await wait(100); }
    if (!doc()?.querySelector(selector)) throw new Error(`Timed out loading ${src}`); prepareArtwork(); await wait(850); cam = { scale: 1, dx: 0, dy: 0 }; shell.style.transform = ''; cursor.classList.remove('visible');
  }
  async function closeOverlays() {
    const d = doc(); if (!d) return;
    d.querySelectorAll('.overlay:not(.hide)').forEach((overlay) => { const close = overlay.querySelector('.close'); if (close) close.click(); else overlay.classList.add('hide'); });
    q('#drawer').classList.remove('open'); await camera(1, null, { duration: 450 }); await wait(350);
  }
  function showKey(text) { const el = $('#keystroke'); el.textContent = text; el.classList.remove('hide'); clearTimeout(showKey.timer); showKey.timer = setTimeout(() => el.classList.add('hide'), 1250); }
  function callout(text, target, offset = { x: 30, y: -60 }) {
    const el = $('#callout'); el.querySelector('strong').textContent = text;
    const p = globalPoint(typeof target === 'string' ? point(q(target)) : target); el.style.left = `${Math.max(40, Math.min(1540, p.x + offset.x))}px`; el.style.top = `${Math.max(190, Math.min(930, p.y + offset.y))}px`; el.classList.remove('hide');
  }
  function scene(config) {
    currentScene = config.index ?? currentScene + 1; document.body.className = config.mode ? `${config.mode}-mode` : '';
    $('#intro').classList.toggle('hide', config.mode !== 'intro'); $('#product').classList.toggle('hide', config.mode === 'intro');
    $('#chapter-number').textContent = String(currentScene).padStart(2, '0'); $('#chapter-label').textContent = config.kicker || 'NEWGRID SHOWCASE';
    $('#headline').textContent = config.title; $('#subhead').textContent = config.subtitle || '';
    $('#feature-pills').replaceChildren(...(config.pills || []).map((text) => { const span = document.createElement('span'); span.textContent = text; return span; }));
    $('#progress i').style.width = `${config.progress ?? Math.min(100, currentScene / 18 * 100)}%`;
    document.documentElement.style.setProperty('--accent', config.accent || '#a7c7ff');
    const rgb = config.rgb || '167,199,255'; document.documentElement.style.setProperty('--accent-rgb', rgb);
    $('#address-text').textContent = config.mode === 'popup' ? 'extension://newgrid · Add shortcut' : config.mode === 'mobile' ? 'NewGrid · Mobile layout' : 'newtab://newgrid';
    const cap = $('#caption'); cap.classList.remove('enter'); product.classList.remove('enter'); void cap.offsetWidth; cap.classList.add('enter'); if (config.mode !== 'intro') product.classList.add('enter');
    cursor.classList.remove('visible'); $('#callout').classList.add('hide'); $('#keystroke').classList.add('hide');
  }
  async function reset(src = '/newtab/index.html') { seed(); document.body.className = ''; await load(src); }
  function stores() { const out = {}; for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key?.startsWith(prefix)) { try { out[key.slice(prefix.length)] = JSON.parse(localStorage.getItem(key)); } catch {} } } return out; }
  function setStore(key, value) { localStorage.setItem(prefix + key, JSON.stringify(value)); }

  window.Demo = { wait, seed, reset, load, scene, click, type, value, select, key, drag, camera, move, callout, closeOverlays, stores, setStore, q, doc, point, showKey,
    hideCursor: () => cursor.classList.remove('visible'), hideCallout: () => $('#callout').classList.add('hide'),
    app, shell, product,
  };
})();
