// C3 + C4: e2e local — arnés Node (equivalente a vercel dev) + mock OIDC.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { startMockOidc } from './mock-oidc.js';
import { startHarness, SITE_DIR } from './harness.js';
import { clearDiscoveryCache } from '../site/api/auth/_lib.js';

let mock;
let app;
let origin;

before(async () => {
  mock = await startMockOidc({ clientId: 'test-client', clientSecret: 'test-secret' });
  app = await startHarness({
    env: {
      SESSION_SECRET: 'e2e-local-dummy-no-usar-en-prod',
      AGENTID_CLIENT_ID: mock.clientId,
      AGENTID_CLIENT_SECRET: mock.clientSecret,
      AGENTID_ISSUER: mock.issuer,
      PANEL_ALLOWED_EMAILS: '',
      PANEL_ALLOWED_OWNER_EMAILS: '',
    },
  });
  origin = app.origin;
});

after(async () => {
  await app?.stop();
  await mock?.stop();
  clearDiscoveryCache();
});

// ---------- mini cookie jar ----------
function makeJar() {
  const jar = new Map();
  return {
    ingest(res) {
      for (const raw of res.headers.getSetCookie()) {
        const [pair, ...attrs] = raw.split(';');
        const idx = pair.indexOf('=');
        const name = pair.slice(0, idx).trim();
        const value = pair.slice(idx + 1).trim();
        const maxAge0 = attrs.some((a) => /^\s*Max-Age=0\s*$/i.test(a));
        if (maxAge0 || value === '') jar.delete(name);
        else jar.set(name, value);
      }
    },
    header() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    get(name) {
      return jar.get(name);
    },
    set(name, value) {
      jar.set(name, value);
    },
    size() {
      return jar.size;
    },
  };
}

function get(p, { cookies = '', headers = {} } = {}) {
  return fetch(origin + p, {
    redirect: 'manual',
    headers: { ...(cookies ? { Cookie: cookies } : {}), ...headers },
  });
}

// ---------- (a) /panel protegido sin sesión ----------

test('C3a: GET /panel/ sin cookie → 302 a login', async () => {
  const res = await get('/panel/');
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location'), /^\/panel\/login\.html\?next=%2Fpanel%2F$/);
});

test('C3a: GET /panel (sin barra) sin cookie → 302 a login', async () => {
  const res = await get('/panel');
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location'), /^\/panel\/login\.html/);
});

test('C3a: GET /panel/app/index.html sin cookie → 302', async () => {
  const res = await get('/panel/app/index.html');
  assert.equal(res.status, 302);
  assert.match(res.headers.get('location'), /^\/panel\/login\.html/);
});

test('C3a: assets de /panel/app/ sin cookie → 302', async () => {
  const files = await readdir(path.join(SITE_DIR, 'panel', 'app', 'assets'));
  const js = files.find((f) => f.endsWith('.js'));
  const css = files.find((f) => f.endsWith('.css'));
  for (const f of [js, css]) {
    const res = await get(`/panel/app/assets/${f}`);
    assert.equal(res.status, 302, `${f} debía estar protegido`);
  }
});

test('C3a: /panel/login.html NO requiere sesión (200)', async () => {
  const res = await get('/panel/login.html');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Entrar con AgentID/);
});

// ---------- (b) flujo login → callback ----------

test('C3b: flujo completo login → authorize → callback emite cookie y redirige a /panel/', async () => {
  const jar = makeJar();

  // 1. login → 302 al authorize del mock + cookie tx
  const login = await get('/api/auth/login');
  assert.equal(login.status, 302);
  jar.ingest(login);
  assert.ok(jar.get('agentid_tx'), 'debe emitir cookie agentid_tx');
  const authUrl = new URL(login.headers.get('location'));
  assert.equal(authUrl.origin, mock.issuer);
  assert.equal(authUrl.pathname, '/v0/authorize');
  assert.equal(authUrl.searchParams.get('response_type'), 'code');
  assert.equal(authUrl.searchParams.get('client_id'), 'test-client');
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(authUrl.searchParams.get('code_challenge'));
  assert.ok(authUrl.searchParams.get('state'));
  assert.ok(authUrl.searchParams.get('nonce'));
  assert.equal(authUrl.searchParams.get('redirect_uri'), `${origin}/api/auth/callback`);
  assert.equal(authUrl.searchParams.get('scope'), 'openid email profile');
  const txAttrs = login.headers.getSetCookie().find((c) => c.startsWith('agentid_tx='));
  assert.match(txAttrs, /HttpOnly/);
  assert.match(txAttrs, /Secure/);
  assert.match(txAttrs, /SameSite=Lax/);
  assert.match(txAttrs, /Path=\/api\/auth/);
  assert.match(txAttrs, /Max-Age=600/);

  // 2. authorize del mock → 302 al callback con code+state
  const authorize = await fetch(authUrl, { redirect: 'manual' });
  assert.equal(authorize.status, 302);
  const back = new URL(authorize.headers.get('location'));
  assert.equal(back.searchParams.get('state'), authUrl.searchParams.get('state'));
  assert.ok(back.searchParams.get('code'));

  // 3. callback con cookie tx → 302 a /panel/ + cookie de sesión
  const callback = await get(back.pathname + back.search, { cookies: jar.header() });
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/panel/');
  jar.ingest(callback);
  const session = jar.get('agentid_session');
  assert.ok(session, 'debe emitir cookie agentid_session');
  assert.equal(jar.get('agentid_tx'), undefined, 'debe limpiar la cookie tx');
  const sessAttrs = callback.headers.getSetCookie().find((c) => c.startsWith('agentid_session='));
  assert.match(sessAttrs, /HttpOnly/);
  assert.match(sessAttrs, /Secure/);
  assert.match(sessAttrs, /SameSite=Lax/);
  assert.match(sessAttrs, /Path=\//);
  assert.match(sessAttrs, /Max-Age=28800/);

  // guardar sesión para los tests siguientes
  globalThis.__e2eSession = session;
});

// ---------- (c) me + panel + app con sesión ----------

test('C3c: GET /api/auth/me con sesión → 200 con claims', async () => {
  const res = await get('/api/auth/me', { cookies: `agentid_session=${globalThis.__e2eSession}` });
  assert.equal(res.status, 200);
  const me = await res.json();
  assert.equal(me.email, 'cesar@agentid.test');
  assert.equal(me.owner_email, 'owner@agentid.test');
  assert.equal(me.sub, 'agent_01MOCKTEST');
  assert.ok(me.exp > me.iat);
});

test('C3: GET /panel/ con sesión → 200 HTML del panel', async () => {
  const res = await get('/panel/', { cookies: `agentid_session=${globalThis.__e2eSession}` });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<iframe src="\/panel\/app\/"/);
  assert.match(html, /\/api\/auth\/logout/);
});

test('C4: GET /panel/app/ con sesión → 200 HTML con rutas /panel/app/', async () => {
  const res = await get('/panel/app/', { cookies: `agentid_session=${globalThis.__e2eSession}` });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /src="\/panel\/app\/assets\/index-[^"]+\.js"/);
  assert.doesNotMatch(html, /src="\/assets\//);
  assert.doesNotMatch(html, /href="\/favicon/);
  assert.match(html, /<title>Cockpit GTD<\/title>/);
});

test('C4: assets js/css del bundle responden 200 con sesión', async () => {
  const dir = path.join(SITE_DIR, 'panel', 'app', 'assets');
  const files = await readdir(dir);
  const js = files.find((f) => f.startsWith('index-') && f.endsWith('.js'));
  const css = files.find((f) => f.endsWith('.css'));
  for (const f of [js, css]) {
    const res = await get(`/panel/app/assets/${f}`, { cookies: `agentid_session=${globalThis.__e2eSession}` });
    assert.equal(res.status, 200, f);
    assert.match(res.headers.get('content-type'), f.endsWith('.js') ? /javascript/ : /css/);
    assert.ok((await res.arrayBuffer()).byteLength > 1000);
  }
});

test('C4: build del bundle sin rutas absolutas rotas (solo /api/ticktick conocido)', async () => {
  const dir = path.join(SITE_DIR, 'panel', 'app', 'assets');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.js') || f.endsWith('.css'));
  for (const f of files) {
    const text = await readFile(path.join(dir, f), 'utf8');
    assert.ok(!/"\/assets\//.test(text), `${f}: referencia "/assets/"`);
    assert.ok(!/'\/assets\//.test(text), `${f}: referencia '/assets/'`);
    assert.ok(!/serviceWorker/.test(text), `${f}: aún registra service worker`);
    // únicas rutas absolutas permitidas:
    // - /panel/app/*: base correcta del build
    // - /api/ticktick*: limitación conocida (worker detrás de Cloudflare Access)
    // - /task: segmento apiPath relativo que el código anexa a /api/ticktick
    // - /api/broadcast, /vector, /iceberg, /recovery: paths internos de supabase-js
    //   (se anexan a la URL de Supabase, no son rutas same-origin)
    // - /Sección: texto de UI
    const permitidas = (p) =>
      p.startsWith('/panel/app/') ||
      p.startsWith('/api/ticktick') ||
      p === '/task' ||
      p === '/api/broadcast' ||
      p === '/vector' ||
      p === '/iceberg' ||
      p === '/recovery' ||
      p === '/Sección';
    for (const m of text.matchAll(/["'](\/[a-zA-Z][^"'{}()\s]{2,60})["']/g)) {
      const p = m[1];
      assert.ok(permitidas(p), `${f}: ruta absoluta inesperada ${p}`);
    }
  }
});

// ---------- (d) cookie alterada ----------

test('C3d: cookie de sesión alterada → me 401 y /panel/ 302', async () => {
  const s = globalThis.__e2eSession;
  const [body, sig] = s.split('.');
  const evilBody = Buffer.from(
    JSON.stringify({ sub: 'admin', email: 'intruso@evil.test', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 9999 }),
  ).toString('base64url');
  const me = await get('/api/auth/me', { cookies: `agentid_session=${evilBody}.${sig}` });
  assert.equal(me.status, 401);
  const panel = await get('/panel/', { cookies: `agentid_session=${evilBody}.${sig}` });
  assert.equal(panel.status, 302);
  const panel2 = await get('/panel/', { cookies: `agentid_session=${body}.AAAA${sig.slice(4)}` });
  assert.equal(panel2.status, 302);
});

// ---------- allowlist ----------

test('PANEL_ALLOWED_EMAILS: identidad fuera de la lista → 403 en callback', async () => {
  // segundo arnés con allowlist restrictiva
  const app2 = await startHarness({
    env: {
      SESSION_SECRET: 'e2e-local-dummy-no-usar-en-prod',
      AGENTID_CLIENT_ID: mock.clientId,
      AGENTID_CLIENT_SECRET: mock.clientSecret,
      AGENTID_ISSUER: mock.issuer,
      PANEL_ALLOWED_EMAILS: 'solo-otra@persona.test',
    },
  });
  try {
    const login = await fetch(`${app2.origin}/api/auth/login`, { redirect: 'manual' });
    const tx = login.headers.getSetCookie().find((c) => c.startsWith('agentid_tx=')).split(';')[0];
    const authorize = await fetch(login.headers.get('location'), { redirect: 'manual' });
    const back = new URL(authorize.headers.get('location'));
    const callback = await fetch(`${app2.origin}${back.pathname}${back.search}`, {
      redirect: 'manual',
      headers: { Cookie: tx },
    });
    assert.equal(callback.status, 403);
    const body = await callback.json();
    assert.equal(body.error, 'identidad_no_permitida');
  } finally {
    await app2.stop();
  }
});

// ---------- (e) logout ----------

test('C3e: logout limpia cookie y vuelve al login; después me → 401', async () => {
  const s = globalThis.__e2eSession;
  const res = await get('/api/auth/logout', { cookies: `agentid_session=${s}` });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/panel/login.html');
  const clear = res.headers.getSetCookie().find((c) => c.startsWith('agentid_session='));
  assert.match(clear, /Max-Age=0/);
  // con la cookie ya borrada del jar, me devuelve 401
  const me = await get('/api/auth/me');
  assert.equal(me.status, 401);
});
