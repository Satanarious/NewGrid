<p align="center">
    <picture>
      <img alt="NewGrid" src="icons\icon128.png" width="200">
    </picture>
  </a>
</p>

<h1 align="center">NewGrid</h1>
<h3 align="center">Less Clutter. More Control.</h3>

A local-only Chrome/Edge/Firefox new tab extension which allows for a grid-based layout of your favourite websites. No accounts, backup locally. Everything lives in `chrome.storage.local` and IndexedDB.

<p align=center>
<a href="https://smollaunch.com" target="_blank" rel="noopener">
  <img src="https://smollaunch.com/badges/featured.svg" alt="NewGrid — Featured on Smol Launch" loading="lazy" width="250" height="60" />
</a>
<a href="https://tinylaunch.com" target="_blank" rel="noopener">
    <img src="https://tinylaunch.com/tinylaunch_badge_launching_soon.svg" alt="TinyLaunch Badge" style="width:202px; height:auto;" />
</a>
<a href="https://www.producthunt.com/products/newgrid?embed=true&amp;utm_source=badge-featured&amp;utm_medium=badge&amp;utm_campaign=badge-newgrid" target="_blank" rel="noopener noreferrer"><img alt="NewGrid - Less Clutter. More Control. | Product Hunt" width="250" height="54" src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1299983&amp;theme=light&amp;t=1793854811918"></a>
</p>

## Install

### Chrome / Edge

1. Open `chrome://extensions` (or `edge://extensions`) and turn on Developer mode.
2. Click **Load unpacked** and select this folder.
3. Open a new tab.

### Firefox

1. Install from [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/newgrid/), or load it temporarily:
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `release/NewGrid-x.y.z-firefox.xpi`.
3. Open a new tab.

Temporary add-ons are removed when Firefox closes, and a new-tab override loaded this way resets between sessions — for daily use, install the signed version from AMO.

<p align="center">
<a href="https://chromewebstore.google.com/detail/newgrid/blmoejlifahndadkjaiogklgbgfifoca">
<img src="icons\chrome_web_store.png" width=220></img>
</a>
<a href="https://addons.mozilla.org/en-US/firefox/addon/newgrid/">
<img src="icons\firefox_add_on.svg" width=180></img>
</a>
</p>

# Screenshots

<table>
<tr>
<th>Full View</th>
<th>Command Palette</th>
</tr>
  <tr>
    <td><img src="screenshots/full.png" alt="full-view" width=500></td>
    <td><img src="screenshots/command_palette.png" alt="command-palette" width="500"></td>
  </tr>
<tr>
<th>Themes</th>
<th>Workspaces</th>
</tr>
  <tr>
    <td><img src="screenshots/themes.png" alt="Themes" width="500"></td>
    <td><img src="screenshots/workspaces.png" alt="Workspaces" width="500"></td>
  </tr>
</table>

## Firefox support

Firefox is supported through a build of the same source. `node scripts/make-firefox.mjs` reads the Chrome `manifest.json` and writes a Gecko-adapted manifest into the package, producing `release/NewGrid-x.y.z-firefox.zip` and an identical `.xpi` (the zip is the one you upload to [AMO](https://addons.mozilla.org/developers/); validate it first with `npx web-ext lint --source-dir <extracted zip>`).

Differences from the Chrome build:

| Chrome (MV3) | Firefox (Gecko) |
| --- | --- |
| `background.service_worker` | `background.scripts` event page |
| `minimum_chrome_version: "105"` | removed |
| `unlimitedStorage` permission | removed (Firefox has no storage quota to lift) |
| `search` permission (default-provider search) | removed (Gecko has no `chrome.search`; the box uses its own engine menu) |
| extension ID from the CRX signing key | fixed Gecko ID `{e5ad6c4e-e78e-4644-80c1-726eadd24e04}` |
| — | `data_collection_permissions: required: ["none"]` (AMO requirement; see [PRIVACY.md](PRIVACY.md)) |

The Firefox build requires Firefox 142 or later — the first release where `data_collection_permissions` is supported on both desktop and Android. The add-on ID must never change between releases, or Firefox will treat updates as a different extension.

When you submit a new version to [AMO](https://addons.mozilla.org/developers/), reviewers can ask for the source. `node scripts/make-source.mjs` builds `release/NewGrid-x.y.z-firefox-source.zip` — the add-on contents plus the build scripts and an `AMO-REVIEW.md` note explaining how the packages are rebuilt from it (`node_modules/`, `release/` and `.git/` are excluded). Third-party icon requests are opt-in and off by default; see [PRIVACY.md](PRIVACY.md).

## Features

### Grid, shortcuts and folders

| Area | What works |
| --- | --- |
| Icon grid | Pages of icons with automatic new pages when the grid fills, page dots and optional arrows, mouse-wheel and arrow-key paging, drag to reorder, right-click to edit, and middle-click to open a site in a new tab |
| Grid layout | Default 3 × 6 layout. **Customize layout** unlocks independent row and column counts plus column and row spacing from −160 to 160 px. Screen zoom and page-turn buttons are configurable |
| Icon appearance | Independent glyph and tile-background sizing, square-to-circle corner radius, opacity, optional shadows, staggered entrance animation, minimalist mode, and optional hidden icon names |
| Folders | Drag one icon onto another to create a folder, or drag onto an existing folder to add to it. Flip-open dialog with rename, open all, release and confirmed deletion. The dialog shows up to 6 × 4 icons and scrolls beyond that; the tile previews the first nine icons in a centred 3 × 3 grid |
| Sites | Add, edit and delete shortcuts with a name, URL, website icon, custom image up to 15 MB, or a coloured text tile with up to four characters |
| Extension popup | Click the pinned NewGrid extension action to add the current website without opening the editor. The title, URL and available icon are detected automatically and remain editable. Paste an image link, upload a local image, choose a tile colour and two fallback letters, reset the icon, receive duplicate warnings, optionally open NewGrid after adding, or save the page to Later Shelf with a reminder |
| Icon editor | Website, image or text icons with drag positioning, cursor-centred zoom, fit/fill controls, arrow-key nudging, crop previews and a faded preview of hidden areas. Choose a tile background colour, including transparent |
| Page turns | Nine animations: slide, slide ease-in, kick back, fade, zoom, flip, carousel, drop and blur. While dragging an icon, hover over the invisible strips beside the grid to change pages |

### Search and productivity

| Area | What works |
| --- | --- |
| Search engines | DuckDuckGo, Ecosia, PrivacyWall, Google, Qwant, Bing, Brave, Perplexity, Yahoo, Baidu, Yandex, Sogou and 360, plus custom engines using `%s`. Available result-type tabs include Web, Images, News, Videos and Maps |
| Browser-default search | With Google selected on the Web tab in Chromium, Enter uses the browser's default search provider through `chrome.search`. Other engines and categories open directly on their own sites; Firefox always uses the engine menu |
| Search box controls | Adjust size, corner radius, opacity and shadow; hide the category tabs or search button; retain typed text between tabs; or hide the entire search box. Link and search-result opening preferences are independent |
| Command palette | Press `Ctrl/Cmd + K` to fuzzy-search and launch shortcuts, run actions, switch workspaces and save results to Later Shelf. Arithmetic and unit conversions are evaluated locally, with keyboard navigation and copy-on-enter |
| Workspaces | Create, switch, duplicate, rename and delete complete spaces, each with its own shortcuts, layout, search settings, theme and wallpaper. Existing shortcuts migrate additively into **Main**, preserving pre-workspace installations |
| Later Shelf | Save pages from the new tab, command palette or extension popup. Add no reminder, tomorrow-morning, weekend or next-week reminders; open, archive, restore and remove saved pages. Opening an item archives it automatically |
| Launch insights | On-device counts for NewGrid shortcut launches only: seven-day activity, most-used and overlooked shortcuts, per-workspace totals and a reset control. NewGrid does not read browser history |

### Appearance and personalization

| Area | What works |
| --- | --- |
| Themes | Twelve built-in palettes: Midnight, Graphite, Ocean, Forest, Ember, Rosewood, Porcelain, Glacier, Sage, Lilac, Citrus and Monochrome. Create custom palettes with live preview, then edit or delete them. Themes support standalone import/export and travel with full backups |
| Wallpaper | Use a solid colour, an image/GIF/video link, or a local image, GIF or video. Local files are stored in IndexedDB, up to 40 MB for images and 300 MB for video. Build a wallpaper library, switch on a schedule or every new tab, and adjust dimming and blur |
| Wallpaper-generated themes | Generate four coordinated, contrast-aware palettes from the current wallpaper entirely on-device, then fine-tune every interface colour in the theme studio |
| Living wallpapers | Add subtle drift/parallax, aurora or particle motion with adjustable intensity. Animation pauses in hidden tabs and respects the system's reduced-motion preference |
| Interface styling | Theme-aware glass surfaces, blur, smooth drawer/dialog transitions, icon hover feedback and staggered entrances. Outfit is used for headings and controls, Inter for body text; icon-label size, colour and shadow are configurable |
| Settings drawer | A right-side panel with dedicated sections for Links, View, Layout, Icons, Search box, Font, Themes, Wallpaper, Shareable boards, Custom search engines, Backup and privacy-related icon fetching |
| Release highlights | A one-time, versioned feature tour introduces major additions after an update without changing existing shortcuts, themes or settings |

### Backup, sharing and privacy

| Area | What works |
| --- | --- |
| Full backup | Export all stores to versioned JSON and import with either overwrite or additive merge. Workspaces, shortcuts, settings, search engines, themes, wallpaper metadata, Later Shelf and insights participate in both modes; legacy backups remain supported |
| Shareable boards | Export the current workspace or a single folder as portable JSON with shortcuts, icons, theme and wallpaper content. Local images are embedded when practical, with skipped oversized files reported. Imports validate content, regenerate colliding IDs and always merge rather than replace the current grid |
| Local-first storage | Shortcuts, workspaces, themes, reminders and insights stay in `chrome.storage.local` and IndexedDB. No account, cloud sync, analytics or browsing-history access is required |
| Optional network features | Searches, linked icons/wallpapers and other explicitly linked content use their respective sites. Third-party website-icon fetching is opt-in, off by default and clearly confirmed before use; without it, NewGrid uses local artwork or letter fallbacks |
| Restore and migration | Restore default settings when needed. Existing user shortcuts are preserved during workspace migration, and imports support both current and legacy data formats |

## Project layout

```text
manifest.json                 MV3 manifest: new-tab override, extension popup and service worker
background.js                 service worker and first-run initialization
default.json                  starter shortcuts, layout and wallpaper imported on a fresh install
package.json                  development, test, syntax-check and release commands
PRIVACY.md                    storage, network-request and data-collection details

shared/                       pure logic and storage helpers shared by pages and tests
  defaults.js                 storage keys, default settings, built-in engines and starter icons
  settings.js                 setting migration, updates and effective grid geometry
  sites.js                    page/folder model: move, merge, release, delete and normalise
  search.js                   engine lookup, result types and %s templates
  themes.js                   built-in palettes, custom-theme validation and merge logic
  workspaces.js               workspace snapshots, migration, switching models and merges
  wallpaper.js                wallpaper-library and living-motion normalization
  later.js                    Later Shelf items, reminders, normalization and merge logic
  insights.js                 private launch-insight normalization and aggregation
  commands.js                 fuzzy matching, local arithmetic and unit conversion
  palette.js                  wallpaper colour extraction and generated theme palettes
  boards.js                   portable-board validation, serialization and merge logic
  first-run.js                one-time default.json import on a fresh installation
  blobstore.js                IndexedDB storage for local wallpaper files
  icons.js                    website-icon URL and fallback helpers
  bgremove.js                 local edge-connected background removal for fetched icons
  storage.js                  chrome.storage.local helpers
  util.js                     DOM, URL, file, download and permission helpers

newtab/
  index.html, newtab.css      new-tab interface, themes, glass effects and animations
  js/app.js                   application boot and feature wiring
  js/context.js               shared state, workspace snapshots and persistence
  js/grid.js                  icon grid, drag/drop, folders, paging and site editor
  js/drawer.js                settings, themes, wallpaper, boards, engines and backups
  js/icon-editor.js           website/image/text icons, positioning, zoom and crop previews
  js/icon-cache.js            cached, locally processed transparent website icons
  js/wallpaper.js             wallpaper files, links, library, switching and playback
  js/living.js                drift, aurora and particle effects with reduced-motion handling
  js/palette-studio.js        wallpaper-to-theme generation and colour editing workflow
  js/workspaces-ui.js         workspace manager and switching interface
  js/command.js               Ctrl/Cmd+K command palette and keyboard navigation
  js/later-store.js           Later Shelf actions, reminders and opening behavior
  js/later-ui.js              Later Shelf interface
  js/insights-tracker.js      on-device shortcut-launch recording
  js/insights-ui.js           activity chart, usage lists and privacy controls
  js/boards-ui.js             workspace/folder board import and export interface
  js/release-notes.js         one-time, versioned release-highlights popup
  js/confirm.js               in-page confirmation dialogs
  js/launcher.js              shortcut opening and browser-specific behavior

popup/
  popup.html, popup.css       extension-action interface and live shortcut preview
  popup.js                    current-page detection, shortcut creation and Later Shelf saving

tests/
  sites.test.mjs              grid, folder and settings unit tests
  features.test.mjs           workspace, command, Later Shelf, insight and board unit tests
  e2e-smoke.mjs               loads the unpacked extension and exercises core interactions
  e2e-features.mjs            wallpaper, icon editor and page-turn browser tests
  e2e-themes.mjs              theme presets, customization, editing, import and export
  e2e-power-features.mjs      legacy migration, workspaces, palette, insights, boards and backups
  e2e-popup.mjs               current-page shortcut creation and popup behavior
  e2e-first-run.mjs           fresh-install starter-data import
  e2e-release-notes.mjs       release-popup presentation and persistence
  screenshots.mjs             captures the main development screenshot states

scripts/
  dev-server.mjs              local browser preview server
  make-icons.mjs              generates extension PNG icons
  make-chrome.mjs             builds the Chrome Web Store ZIP into release/
  make-crx.mjs                signs the Chrome ZIP into a CRX for manual installs
  make-firefox.mjs            builds the Firefox ZIP and XPI into release/
  make-source.mjs             builds the Firefox source ZIP for AMO review
  verify-release.py           verifies archives, manifests, payloads and source-package contents
  zip.mjs                     dependency-free ZIP writer and reader used by release builds
  make-store-screenshots.mjs  captures real extension states for store artwork
  compose-store-screenshots.py composes the final 1280 × 800 Chrome Web Store screenshots

store-assets/chrome/          final store screenshots, source captures and editable promo designs
release/                      generated Chrome, CRX, Firefox and AMO source packages
screenshots/                  development screenshots used in this README
```

## Develop and test

```powershell
npm install
npm run dev            # local browser preview at http://localhost:7100
npm test               # unit tests for the page and folder model and settings
npm run check          # syntax check of every entry module
npx eslint .           # lint
node tests/e2e-smoke.mjs   # loads the unpacked extension in a real browser
node tests/e2e-features.mjs  # wallpaper library, custom icons, icon editor, page turns
node tests/e2e-themes.mjs    # presets, custom themes, editing, import and export
npm run test:power           # real legacy migration, all seven features, boards and both backup modes
node tests/e2e-popup.mjs     # extension popup, current-page shortcuts and Later Shelf
node tests/e2e-first-run.mjs # one-time starter-data import on a fresh install
node tests/e2e-release-notes.mjs # release popup and seen-version persistence
node tests/screenshots.mjs # writes development screenshots to ./screenshots
node scripts/make-chrome.mjs   # builds release/NewGrid-<version>.zip (Chrome Web Store upload)
node scripts/make-crx.mjs      # signs that zip into release/NewGrid-<version>.crx (sideloading)
node scripts/make-firefox.mjs  # builds release/NewGrid-<version>-firefox.zip and .xpi
node scripts/make-source.mjs   # builds release/NewGrid-<version>-firefox-source.zip for AMO review
python scripts/verify-release.py # verifies every release archive and manifest
node scripts/make-store-screenshots.mjs # captures real states for store artwork
python scripts/compose-store-screenshots.py # composes 1280 × 800 store screenshots
```

A release is a version bump in `manifest.json` and `package.json`, followed by the four build scripts and `python scripts/verify-release.py`.

The CRX is signed with a private key (`NEWGRID_PEM`). Its extension ID is derived from that key, so if the Chrome Web Store assigned a different ID to the zip upload, a CRX install won't replace or update the store install — the store listing keeps updating from the zip. The CRX is only for manual installs.

The browser tests use `puppeteer-core`. Chrome 137+ branded builds removed `--load-extension`, so the tests default to Microsoft Edge. Set `CHROME_PATH` to another Chromium build that still supports it, such as Chrome for Testing.

## License

MIT. See [LICENSE](LICENSE).

## Notes
- `default.json` (a backup file) is imported silently the first time the extension is installed. It runs once, and only on a fresh install. Replace the file to change what new users start with. `tests/e2e-first-run.mjs` checks it.
- Storage keys: `store-site`, `store-setting`, `store-search`, `store-wallpaper`, `store-theme`, `store-workspaces`, `store-later`, `store-insights`.
- `unlimitedStorage` is requested because wallpaper files live in IndexedDB (Chrome only; Firefox has no quota to lift).
- Icons are plain placeholders. Replace `icons/*.png` before distributing.
- Cross-browser notes: `popup.js` opens the right new-tab page per browser (`chrome://newtab` vs `about:newtab`), and `launcher.js` guards `chrome.management` (Chromium-only) with a toast fallback on Firefox.
