export const THEME_FORMAT = 'newgrid-themes';
export const THEME_VERSION = 1;
export const DEFAULT_THEME_ID = 'midnight';

export const THEME_COLOR_FIELDS = [
  ['canvas', 'Page background'],
  ['surface', 'Panel surface'],
  ['text', 'Primary text'],
  ['muted', 'Secondary text'],
  ['accent', 'Accent'],
  ['accentText', 'Text on accent'],
  ['search', 'Search surface'],
  ['searchText', 'Search text'],
];

export const BUILTIN_THEMES = [
  {
    id: 'midnight', name: 'Midnight', builtIn: true,
    colors: { canvas: '#171c2b', surface: '#252e42', text: '#f2f5fa', muted: '#adb7c9', accent: '#93baff', accentText: '#14213a', search: '#f4f7fb', searchText: '#1b2535' },
  },
  {
    id: 'graphite', name: 'Graphite', builtIn: true,
    colors: { canvas: '#202224', surface: '#2e3134', text: '#f2f3f3', muted: '#b4b9bc', accent: '#d9e0e3', accentText: '#202426', search: '#f1f3f4', searchText: '#24282b' },
  },
  {
    id: 'ocean', name: 'Ocean', builtIn: true,
    colors: { canvas: '#0e2230', surface: '#19374a', text: '#eaf6fa', muted: '#a4bfcb', accent: '#6bd9e8', accentText: '#0a2b36', search: '#edf8fa', searchText: '#12303d' },
  },
  {
    id: 'forest', name: 'Forest', builtIn: true,
    colors: { canvas: '#14261f', surface: '#233a30', text: '#edf6f0', muted: '#acc1b4', accent: '#91d9aa', accentText: '#112d1e', search: '#eff7f1', searchText: '#1b3527' },
  },
  {
    id: 'ember', name: 'Ember', builtIn: true,
    colors: { canvas: '#2a1c18', surface: '#402c24', text: '#fbf0e9', muted: '#cfb4a5', accent: '#ffb17c', accentText: '#3d1e0e', search: '#fff4ec', searchText: '#3c271e' },
  },
  {
    id: 'rose', name: 'Rosewood', builtIn: true,
    colors: { canvas: '#281b28', surface: '#3f2c3f', text: '#f8edf7', muted: '#cbafc8', accent: '#edabd8', accentText: '#3e1733', search: '#fbf0f8', searchText: '#3c2539' },
  },
  {
    id: 'porcelain', name: 'Porcelain', builtIn: true,
    colors: { canvas: '#e8ecf1', surface: '#f7f9fb', text: '#1d2735', muted: '#5b6878', accent: '#356fc4', accentText: '#f7fbff', search: '#f9fbfd', searchText: '#1d2735' },
  },
  {
    id: 'glacier', name: 'Glacier', builtIn: true,
    colors: { canvas: '#e5eef2', surface: '#f4f8fa', text: '#17303b', muted: '#526d78', accent: '#147b91', accentText: '#f2fbfd', search: '#f8fbfc', searchText: '#17303b' },
  },
  {
    id: 'sage', name: 'Sage', builtIn: true,
    colors: { canvas: '#e7ede6', surface: '#f5f8f3', text: '#243127', muted: '#5c6d5f', accent: '#467a50', accentText: '#f6fbf6', search: '#fafcf8', searchText: '#243127' },
  },
  {
    id: 'lilac', name: 'Lilac', builtIn: true,
    colors: { canvas: '#eae8f2', surface: '#f7f6fa', text: '#2d2839', muted: '#696176', accent: '#735aa8', accentText: '#fbf9ff', search: '#fbfafd', searchText: '#2d2839' },
  },
  {
    id: 'citrus', name: 'Citrus', builtIn: true,
    colors: { canvas: '#efeedf', surface: '#f9f8ee', text: '#303021', muted: '#6d6d54', accent: '#727a20', accentText: '#fcfcf2', search: '#fcfbf3', searchText: '#303021' },
  },
  {
    id: 'mono', name: 'Monochrome', builtIn: true,
    colors: { canvas: '#161718', surface: '#27282a', text: '#f4f4f2', muted: '#b0b0aa', accent: '#eeeeea', accentText: '#1b1c1c', search: '#f3f3ef', searchText: '#20211f' },
  },
];

export const DEFAULT_THEME_STATE = {
  active: DEFAULT_THEME_ID,
  custom: [],
  schedule: { enabled: false, day: 'porcelain', night: 'midnight', dayStart: 6, nightStart: 18 },
};

export const THEME_FONTS = ['Outfit', 'Inter', 'Georgia', 'monospace'];

function safeCustomCss(value) {
  const source = String(value || '').slice(0, 20000);
  if (/[<>\\]|@|url\s*\(|expression\s*\(|javascript\s*:/i.test(source)) return '';
  const allowedSelector = /^(?:(?:#(?:site-items|site-box|site-dots|topbar|page-label)|\.(?:search-card|icon-name|items-card|page|glass|glass-strong|drawer|overlay|box))(?:\s*[ ,:+][^{}]*)?)$/;
  const allowedProperty = /^(?:color|background-color|border(?:-(?:color|width|style|radius|top|right|bottom|left)(?:-(?:color|width|style))?)?|box-shadow|opacity|font(?:-family|-size|-weight|-style)?|letter-spacing|text-(?:shadow|transform|decoration)|padding(?:-(?:top|right|bottom|left))?|margin(?:-(?:top|right|bottom|left))?|gap|backdrop-filter)$/;
  const output = [];
  for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim();
    if (selector.length > 300 || !selector.split(',').every((part) => allowedSelector.test(part.trim()))) continue;
    const declarations = match[2].split(';').map((rule) => rule.trim()).filter((rule) => {
      const colon = rule.indexOf(':');
      return colon > 0 && allowedProperty.test(rule.slice(0, colon).trim().toLowerCase()) && rule.length < 1000;
    });
    if (declarations.length) output.push(`${selector} { ${declarations.join('; ')}; }`);
  }
  return output.join('\n').slice(0, 20000);
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function normalizeCustomTheme(value) {
  if (!value || typeof value !== 'object') return null;
  const id = typeof value.id === 'string' ? value.id : '';
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 32) : '';
  if (!/^custom-[a-z0-9-]+$/i.test(id) || !name || !value.colors) return null;
  const colors = {};
  for (const [key] of THEME_COLOR_FIELDS) {
    const color = value.colors[key];
    if (typeof color !== 'string' || !HEX_COLOR.test(color)) return null;
    colors[key] = color.toLowerCase();
  }
  const gridText = HEX_COLOR.test(value.colors.gridText || '') ? value.colors.gridText.toLowerCase() : colors.text;
  return {
    id, name, builtIn: false, colors: { ...colors, gridText },
    font: THEME_FONTS.includes(value.font) ? value.font : 'Outfit',
    customCss: safeCustomCss(value.customCss),
  };
}

export function normalizeThemeState(value = {}) {
  const custom = Array.isArray(value?.custom)
    ? value.custom.map(normalizeCustomTheme).filter(Boolean).slice(0, 100)
    : [];
  const requested = typeof value?.active === 'string' ? value.active : DEFAULT_THEME_ID;
  const available = BUILTIN_THEMES.some((theme) => theme.id === requested) || custom.some((theme) => theme.id === requested);
  const validId = (id, fallback) => BUILTIN_THEMES.some((theme) => theme.id === id) || custom.some((theme) => theme.id === id) ? id : fallback;
  const schedule = value?.schedule || {};
  return {
    active: available ? requested : DEFAULT_THEME_ID,
    custom,
    schedule: {
      enabled: schedule.enabled === true,
      day: validId(schedule.day, 'porcelain'),
      night: validId(schedule.night, DEFAULT_THEME_ID),
      dayStart: Number.isInteger(schedule.dayStart) ? Math.max(0, Math.min(23, schedule.dayStart)) : 6,
      nightStart: Number.isInteger(schedule.nightStart) ? Math.max(0, Math.min(23, schedule.nightStart)) : 18,
    },
  };
}

export function getActiveTheme(themeState, now = Date.now()) {
  const normalized = normalizeThemeState(themeState);
  let id = normalized.active;
  if (normalized.schedule.enabled) {
    const hour = new Date(now).getHours();
    const { dayStart, nightStart } = normalized.schedule;
    const isDay = dayStart < nightStart ? hour >= dayStart && hour < nightStart : hour >= dayStart || hour < nightStart;
    id = isDay ? normalized.schedule.day : normalized.schedule.night;
  }
  const theme = BUILTIN_THEMES.find((item) => item.id === id)
    || normalized.custom.find((item) => item.id === id)
    || BUILTIN_THEMES[0];
  return {
    ...theme,
    colors: { ...theme.colors, gridText: theme.colors.gridText || theme.colors.text },
    font: theme.font || 'Outfit',
    customCss: theme.customCss || '',
  };
}

export function mergeThemeStates(current, incoming) {
  const a = normalizeThemeState(current);
  const b = normalizeThemeState(incoming);
  const ids = new Set(a.custom.map((theme) => theme.id));
  const custom = [...a.custom, ...b.custom.filter((theme) => !ids.has(theme.id))];
  return normalizeThemeState({ active: b.active, custom, schedule: b.schedule });
}

export function isDarkTheme(theme) {
  const hex = theme.colors.canvas.slice(1);
  const channels = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 0.35;
}
