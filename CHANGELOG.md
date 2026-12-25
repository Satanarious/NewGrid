# Changelog

All notable NewGrid releases are documented here. The project follows [Semantic Versioning](https://semver.org/).

## [1.2.0] — 2026-12-25

### Added

- **Fluid grid rearranging:** dragging opens a live insertion space, neighbouring shortcuts glide aside, and rows wrap naturally. Folder items can be reordered internally or dragged directly back onto the grid.
- **19 cinematic page turns:** Silk Slide, Momentum Surge, Elastic Ricochet, Prism Dissolve, Depth Dive, Cube Flip, Orbit Carousel, Gravity Cascade, Focus Rift, Snake Crawl, Cylinder Roll X/Y, Wheel Roll, Accordion, direction-aware Page Turn, Helix Twist, Origami Fold, Liquid Wave, and Portal Warp. Navigation wraps in both directions and single pages animate into themselves.
- **Motion Lab:** preview transitions, tune speed and intensity, randomize page turns, or choose low-power motion with reduced-motion support.
- **Power editing:** select and multi-drag shortcuts, duplicate items, move between pages, use precise keyboard placement, and undo up to 20 grid changes.
- **Smarter search and commands:** local recents, shortcut and folder suggestions, custom search bangs, and named command chains for links, searches, page navigation, and workspace switching.
- **Quick URL adding:** paste a URL or drag a link onto a grid, folder, or page dot.
- **Later Shelf organization:** notes, tags, search, pinning, reminders, snooze, and archive controls.
- **Selective recovery:** preview backup contents, choose import categories, and keep five local restore points.
- **Tab Sessions:** save and restore named windows. Restorable HTTP(S) tabs are stored locally, and optional `tabs` access is requested only when saving a session.
- **Feature discovery:** a searchable built-in guide, keyboard help, and replayable release highlights.
- **Responsive layouts:** imported desktop grids adapt to phone-sized screens without changing the original desktop data.

### Improved

- Page indicators now combine dots with a numbered active-page pill.
- Grid insertion, folder drag-out, page navigation, dialogs, and mobile spacing have more consistent interaction and motion.
- The combined first-run tour presents the complete 1.1.0 and 1.2.0 highlights.
- Existing shortcuts, workspaces, themes, wallpapers, and settings are preserved during upgrades.

## [1.1.0] — 2026-12-23

### Added

- **Workspaces:** independent grids, layouts, search preferences, themes, and wallpapers with additive migration of existing shortcuts.
- **Command palette:** `Ctrl/Cmd + K` launches shortcuts and actions, switches workspaces, performs local calculations and unit conversions, and saves pages for later.
- **Later Shelf:** save pages with reminders, then open, archive, restore, or remove them.
- **Living wallpapers:** drift/parallax, aurora, and particle motion with adjustable intensity and reduced-motion support.
- **Wallpaper-generated themes:** four coordinated, contrast-aware palettes generated locally from the current wallpaper.
- **Private launch insights:** seven-day activity, workspace comparisons, frequently used and overlooked shortcuts, and an optional smart page.
- **Shareable boards:** export a workspace or folder as portable JSON and merge shared boards without replacing the current setup.
- **Expanded backups:** versioned JSON, overwrite and additive-merge imports, current and legacy data support, and local-only storage.
