// Local preview with the same routes as Netlify: static files, /admin, /api/leads, /api/admin-leads.
// Usage: put SHEET_ID, SHEET_GID and ADMIN_PASSWORD in a .env file at the repo root, then
//   node scripts/dev-server.mjs            (http://localhost:8888)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || process.argv[2] || 8888);

const envFile = join(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const routes = {
  '/api/leads': join(root, 'netlify/functions/leads.mjs'),
  '/api/admin-leads': join(root, 'netlify/functions/admin-leads.mjs'),
};
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    if (routes[url.pathname]) {
      const fn = (await import(pathToFileURL(routes[url.pathname]).href)).default;
      const out = await fn(new Request(url, { method: req.method, headers: req.headers }));
      res.writeHead(out.status, Object.fromEntries(out.headers));
      return res.end(Buffer.from(await out.arrayBuffer()));
    }
    let path = url.pathname === '/' || /^\/admin\/?$/.test(url.pathname) ? '/index.html' : url.pathname;
    if (/^\/(netlify|scripts)\//.test(path) || path.includes('..')) { res.writeHead(404); return res.end('Not found'); }
    const file = normalize(join(root, path));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain' });
    res.end(err.code === 'ENOENT' ? 'Not found' : String(err));
  }
}).listen(port, '127.0.0.1', () => console.log(`Scope dashboard on http://localhost:${port}  (admin: /admin)`));
