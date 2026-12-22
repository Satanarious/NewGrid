const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const channelHex = (value) => Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0');
const hex = (rgb) => `#${rgb.map(channelHex).join('')}`;

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  s = clamp(s); l = clamp(l);
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const convert = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [convert(h + 1 / 3) * 255, convert(h / 3) * 255, convert(h - 1 / 3) * 255];
}

function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function luminance(color) {
  const rgb = color.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrast(a, b) {
  const one = luminance(a), two = luminance(b);
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
}

const onColor = (background) => contrast(background, '#101724') >= contrast(background, '#ffffff') ? '#101724' : '#ffffff';
const color = (h, s, l) => hex(hslToRgb(h, s, l));

export function extractPalette(pixels) {
  if (!pixels || pixels.length < 4) throw new Error('No image colours were available.');
  const buckets = new Map();
  for (let i = 0; i < pixels.length; i += 16) {
    const alpha = pixels[i + 3];
    if (alpha < 100) continue;
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const key = rgb.map((value) => value >> 4).join('-');
    const old = buckets.get(key) || { count: 0, rgb: [0, 0, 0] };
    old.count += 1;
    old.rgb = old.rgb.map((value, index) => value + rgb[index]);
    buckets.set(key, old);
  }
  if (!buckets.size) throw new Error('The wallpaper has no usable colours.');
  const colors = [...buckets.values()].map((bucket) => {
    const rgb = bucket.rgb.map((value) => value / bucket.count);
    const [h, s, l] = rgbToHsl(rgb);
    return { rgb, h, s, l, count: bucket.count, score: bucket.count * (0.3 + s) * (1 - Math.abs(l - 0.55) * 0.5) };
  }).sort((a, b) => b.score - a.score);
  const dominant = [...colors].sort((a, b) => b.count - a.count)[0];
  const accent = colors.find((item) => item.s > 0.2 && item.l > 0.15 && item.l < 0.85) || dominant;
  return { dominant, accent };
}

function makeTheme(id, name, canvas, surface, text, muted, accent, search, searchText) {
  return { id, name, builtIn: false, colors: { canvas, surface, text, muted, accent, accentText: onColor(accent), search, searchText } };
}

export function themesFromPixels(pixels) {
  const { dominant, accent } = extractPalette(pixels);
  const h = dominant.h;
  const a = accent.h;
  return [
    makeTheme('custom-wallpaper-dark', 'Wallpaper Dark', color(h, 0.28, 0.09), color(h, 0.25, 0.16), '#f5f7fa', color(h, 0.16, 0.72), color(a, Math.max(0.48, accent.s), 0.68), '#f4f6f9', color(h, 0.25, 0.14)),
    makeTheme('custom-wallpaper-light', 'Wallpaper Light', color(h, 0.24, 0.94), color(h, 0.2, 0.99), color(h, 0.3, 0.15), color(h, 0.18, 0.4), color(a, Math.max(0.42, accent.s * 0.8), 0.4), '#ffffff', color(h, 0.3, 0.15)),
    makeTheme('custom-wallpaper-vibrant', 'Wallpaper Vibrant', color(a, 0.52, 0.1), color(a, 0.46, 0.19), '#fffafc', color(a, 0.25, 0.75), color(a, 0.88, 0.65), '#fff8fc', color(a, 0.4, 0.16)),
    makeTheme('custom-wallpaper-muted', 'Wallpaper Muted', color(h, 0.1, 0.18), color(h, 0.09, 0.25), color(h, 0.08, 0.92), color(h, 0.08, 0.67), color(a, 0.3, 0.68), color(h, 0.09, 0.95), color(h, 0.12, 0.18)),
  ];
}
