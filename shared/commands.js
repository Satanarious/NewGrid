export function fuzzyScore(query, text) {
  const q = String(query || '').trim().toLowerCase();
  const value = String(text || '').toLowerCase();
  if (!q) return 1;
  if (value === q) return 1000;
  if (value.startsWith(q)) return 800 - value.length;
  const words = value.split(/[^\p{L}\p{N}]+/u);
  if (words.some((word) => word.startsWith(q))) return 650 - value.length;
  const index = value.indexOf(q);
  if (index >= 0) return 500 - index;
  let at = 0;
  let score = 0;
  for (const char of q) {
    const found = value.indexOf(char, at);
    if (found < 0) return 0;
    score += Math.max(1, 20 - (found - at));
    at = found + 1;
  }
  return score;
}

const UNITS = {
  length: { base: 'm', units: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, inch: 0.0254, inches: 0.0254, ft: 0.3048, foot: 0.3048, feet: 0.3048, yd: 0.9144, mi: 1609.344, mile: 1609.344, miles: 1609.344 } },
  mass: { base: 'kg', units: { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237, lbs: 0.45359237 } },
};

export function convertUnits(query) {
  const match = String(query).trim().match(/^(-?\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:in|to)\s+([a-z]+)$/i);
  if (!match) return null;
  const value = Number(match[1]);
  const from = match[2].toLowerCase(), to = match[3].toLowerCase();
  if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    const celsius = from === 'c' ? value : from === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
    const output = to === 'c' ? celsius : to === 'f' ? celsius * 9 / 5 + 32 : celsius + 273.15;
    return `${Number(output.toFixed(6))} °${to.toUpperCase()}`;
  }
  for (const group of Object.values(UNITS)) {
    if (!(from in group.units) || !(to in group.units)) continue;
    const output = value * group.units[from] / group.units[to];
    return `${Number(output.toFixed(8))} ${to}`;
  }
  return null;
}

// Small recursive-descent arithmetic parser. It never evaluates JavaScript.
export function calculate(query) {
  const source = String(query).replace(/[×÷]/g, (char) => char === '×' ? '*' : '/').replace(/\s+/g, '');
  if (!source || source.length > 80 || !/^[\d+\-*/().%]+$/.test(source) || !/[+*/%-]/.test(source.slice(1))) return null;
  let at = 0;
  const number = () => {
    const match = source.slice(at).match(/^\d+(?:\.\d+)?/);
    if (!match) throw new Error('number');
    at += match[0].length;
    return Number(match[0]);
  };
  const primary = () => {
    if (source[at] === '+') { at++; return primary(); }
    if (source[at] === '-') { at++; return -primary(); }
    if (source[at] === '(') {
      at++;
      const value = expression();
      if (source[at++] !== ')') throw new Error('parenthesis');
      return value;
    }
    return number();
  };
  const product = () => {
    let value = primary();
    while (/[*\/%]/.test(source[at] || '')) {
      const op = source[at++];
      const right = primary();
      if (op === '*') value *= right;
      else if (op === '/') value /= right;
      else value %= right;
    }
    return value;
  };
  const expression = () => {
    let value = product();
    while (/[+-]/.test(source[at] || '')) {
      const op = source[at++];
      const right = product();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  };
  try {
    const result = expression();
    if (at !== source.length || !Number.isFinite(result)) return null;
    return String(Number(result.toFixed(10)));
  } catch {
    return null;
  }
}
