// Arnés Node equivalente a `vercel dev` para e2e local:
// sirve site/ como estáticos, enruta /api/auth/* a las funciones serverless y
// aplica site/middleware.js a /panel* igual que el Routing Middleware de Vercel.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SITE_DIR = path.resolve(HERE, '..', 'site');

const API_MODULES = {
  '/api/auth/login': '../site/api/auth/login.js',
  '/api/auth/callback': '../site/api/auth/callback.js',
  '/api/auth/me': '../site/api/auth/me.js',
  '/api/auth/logout': '../site/api/auth/logout.js',
};

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.woff2': 'font/woff2',
};

async function resolveStatic(pathname) {
  const rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  let file = path.join(SITE_DIR, rel);
  if (!file.startsWith(SITE_DIR)) return null; // path traversal
  if (pathname.endsWith('/')) file = path.join(file, 'index.html');
  try {
    const data = await readFile(file);
    return { data, type: CONTENT_TYPES[path.extname(file)] || 'application/octet-stream' };
  } catch {
    // /panel → /panel/index.html (cleanUrls de Vercel)
    try {
      const idx = path.join(file, 'index.html');
      const data = await readFile(idx);
      return { data, type: CONTENT_TYPES['.html'] };
    } catch {
      return null;
    }
  }
}

export async function startHarness({ env = {}, port = 0 } = {}) {
  const handlers = {};
  for (const [route, mod] of Object.entries(API_MODULES)) {
    handlers[route] = (await import(new URL(mod, import.meta.url).href)).default;
  }
  const middleware = (await import(pathToFileURL(path.join(SITE_DIR, 'middleware.js')).href)).default;

  const savedEnv = {};
  for (const [k, v] of Object.entries(env)) {
    savedEnv[k] = process.env[k];
    process.env[k] = v;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const pathname = url.pathname;

      if (handlers[pathname]) {
        return await handlers[pathname](req, res);
      }

      if (pathname === '/panel' || pathname.startsWith('/panel/')) {
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) headers.set(k, String(v));
        const mreq = new Request(url.href, { method: req.method, headers });
        const mres = await middleware(mreq);
        const isNext = !mres || mres.headers?.get('x-middleware-next') === '1';
        if (!isNext) {
          const outHeaders = {};
          mres.headers.forEach((v, k) => { outHeaders[k] = v; });
          res.writeHead(mres.status, outHeaders);
          return res.end(await mres.text());
        }
        // pass-through: seguir a estáticos
      }

      const stat = await resolveStatic(pathname);
      if (!stat) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('404');
      }
      res.writeHead(200, { 'Content-Type': stat.type, 'Content-Length': stat.data.length });
      res.end(stat.data);
    } catch (err) {
      console.error('[harness]', err);
      if (!res.headersSent) res.writeHead(500);
      res.end('error interno del arnés');
    }
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    port: server.address().port,
    stop: async () => {
      await new Promise((resolve) => server.close(resolve));
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    },
  };
}
