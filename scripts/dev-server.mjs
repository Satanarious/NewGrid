// Local-only browser preview. The production extension continues to use chrome.storage;
// this server injects a small localStorage shim only into the preview HTML response.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const direct = args.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : fallback;
};
const port = Number(option('--port', process.env.PORT || 7100));
const host = option('--host', '127.0.0.1');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};

const previewShim = `(function () {
  if (window.chrome?.storage?.local) return;
  const prefix = 'newgrid-preview:';
  const listeners = new Set();
  const readAll = () => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) {
        try { out[key.slice(prefix.length)] = JSON.parse(localStorage.getItem(key)); } catch {}
      }
    }
    return out;
  };
  const local = {
    async get(keys) {
      const all = readAll();
      if (keys == null) return all;
      if (typeof keys === 'string') return { [keys]: all[keys] };
      if (Array.isArray(keys)) return Object.fromEntries(keys.map((key) => [key, all[key]]));
      return Object.fromEntries(Object.entries(keys).map(([key, fallback]) => [key, all[key] === undefined ? fallback : all[key]]));
    },
    async set(values) {
      const before = readAll();
      Object.entries(values).forEach(([key, value]) => localStorage.setItem(prefix + key, JSON.stringify(value)));
      const changes = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { oldValue: before[key], newValue: value }]));
      listeners.forEach((listener) => listener(changes, 'local'));
    },
    async remove(keys) { (Array.isArray(keys) ? keys : [keys]).forEach((key) => localStorage.removeItem(prefix + key)); },
    async clear() { Object.keys(readAll()).forEach((key) => localStorage.removeItem(prefix + key)); },
  };
  window.chrome = {
    storage: { local, onChanged: { addListener(listener) { listeners.add(listener); } } },
    runtime: { getURL(path) { return new URL(path, location.origin).href; } },
    tabs: {
      async query() {
        return [{
          title: 'MDN Web Docs',
          url: 'https://developer.mozilla.org/',
          favIconUrl: new URL('/icons/icon128.png', location.origin).href,
        }];
      },
      create({ url }) { window.open(url, '_blank', 'noopener'); },
    },
    permissions: {
      contains(_query, callback) { callback(false); },
      request(_query, callback) { callback(false); },
    },
  };
})();`;

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/') {
      response.writeHead(302, { Location: '/newtab/index.html' });
      response.end();
      return;
    }
    if (url.pathname === '/__newgrid_preview.js') {
      response.writeHead(200, { 'Content-Type': mime['.js'], 'Cache-Control': 'no-store' });
      response.end(previewShim);
      return;
    }
    const pathname = decodeURIComponent(url.pathname);
    const filePath = normalize(join(root, pathname));
    if (!filePath.startsWith(root + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('Not a file');
    let body = await readFile(filePath);
    if (pathname === '/newtab/index.html' || pathname === '/popup/popup.html') {
      body = Buffer.from(body.toString().replace('<script type="module"', '<script src="/__newgrid_preview.js"></script>\n  <script type="module"'));
    }
    response.writeHead(200, { 'Content-Type': mime[extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
});
server.listen(port, host, () => console.log(`NewGrid preview: http://${host}:${port}/`));
