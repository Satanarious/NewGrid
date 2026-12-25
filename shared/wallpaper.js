export const DEFAULT_WALLPAPER = {
  mode: 'color',
  color: '#2d3142',
  library: [],
  index: 0,
  switchType: 'none',
  lastSwitch: 0,
  living: { enabled: false, intensity: 0.35, ambience: 'drift' },
  schedule: { enabled: false, dayId: '', nightId: '', dayStart: 6, nightStart: 18 },
};

const AMBIENCES = new Set(['drift', 'aurora', 'particles']);
const SWITCHES = new Set(['none', 'hour', '12h', 'day', 'open']);
const HEX = /^#[0-9a-f]{6}$/i;

function normalizeLibraryItem(item) {
  if (!item || typeof item !== 'object' || typeof item.id !== 'string') return null;
  if (!['image', 'video'].includes(item.kind)) return null;
  const framing = {
    fx: Number.isFinite(item.fx) ? Math.max(0, Math.min(100, item.fx)) : 50,
    fy: Number.isFinite(item.fy) ? Math.max(0, Math.min(100, item.fy)) : 50,
    zoom: Number.isFinite(item.zoom) ? Math.max(1, Math.min(2, item.zoom)) : 1,
  };
  if (item.source === 'url') {
    if (typeof item.url !== 'string' || !/^(https?:\/\/|data:(?:image|video)\/)/i.test(item.url)) return null;
    return { id: item.id, name: String(item.name || 'Wallpaper').slice(0, 160), kind: item.kind, source: 'url', url: item.url, ...framing };
  }
  if (item.source === 'file' && typeof item.key === 'string') {
    return { id: item.id, name: String(item.name || 'Wallpaper').slice(0, 160), kind: item.kind, source: 'file', key: item.key, ...framing };
  }
  if (item.source === 'embedded' && item.kind === 'image' && /^data:image\//i.test(item.dataUrl || '')) {
    return { id: item.id, name: String(item.name || 'Wallpaper').slice(0, 160), kind: item.kind, source: 'embedded', dataUrl: item.dataUrl, ...framing };
  }
  return null;
}

export function normalizeWallpaper(value = {}) {
  const input = value && typeof value === 'object' ? value : {};
  const library = Array.isArray(input.library) ? input.library.map(normalizeLibraryItem).filter(Boolean).slice(0, 100) : [];
  const requestedIndex = Number.isInteger(input.index) ? input.index : 0;
  const living = input.living && typeof input.living === 'object' ? input.living : {};
  const schedule = input.schedule && typeof input.schedule === 'object' ? input.schedule : {};
  const validWallpaper = (id) => library.some((item) => item.id === id) ? id : '';
  return {
    mode: input.mode === 'library' && library.length ? 'library' : 'color',
    color: HEX.test(input.color) ? input.color : DEFAULT_WALLPAPER.color,
    library,
    index: library.length ? Math.max(0, Math.min(requestedIndex, library.length - 1)) : 0,
    switchType: SWITCHES.has(input.switchType) ? input.switchType : 'none',
    lastSwitch: Number.isFinite(input.lastSwitch) ? Math.max(0, input.lastSwitch) : 0,
    living: {
      enabled: living.enabled === true,
      intensity: Number.isFinite(living.intensity) ? Math.max(0.1, Math.min(1, living.intensity)) : 0.35,
      ambience: AMBIENCES.has(living.ambience) ? living.ambience : 'drift',
    },
    schedule: {
      enabled: schedule.enabled === true,
      dayId: validWallpaper(schedule.dayId), nightId: validWallpaper(schedule.nightId),
      dayStart: Number.isInteger(schedule.dayStart) ? Math.max(0, Math.min(23, schedule.dayStart)) : 6,
      nightStart: Number.isInteger(schedule.nightStart) ? Math.max(0, Math.min(23, schedule.nightStart)) : 18,
    },
  };
}

export function scheduledWallpaperId(value, now = Date.now()) {
  const wallpaper = normalizeWallpaper(value);
  const schedule = wallpaper.schedule;
  if (!schedule.enabled) return '';
  const hour = new Date(now).getHours();
  const isDay = schedule.dayStart < schedule.nightStart
    ? hour >= schedule.dayStart && hour < schedule.nightStart
    : hour >= schedule.dayStart || hour < schedule.nightStart;
  return isDay ? schedule.dayId : schedule.nightId;
}
