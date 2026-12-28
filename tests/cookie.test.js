// C2: cookie de sesión firmada (HMAC-SHA256): íntegra vs alterada vs vencida.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signToken,
  verifySignedToken,
  createSessionToken,
  readSessionFromCookieHeader,
  parseCookies,
  safeInternalRedirect,
  isIdentityAllowed,
  SESSION_COOKIE,
} from '../site/api/auth/_lib.js';

const SECRET = 'secreto-local-de-prueba-32b';

test('token firmado íntegro: payload recuperado', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await signToken({ sub: 'x', exp: now + 100 }, SECRET);
  const payload = await verifySignedToken(token, SECRET, now);
  assert.equal(payload.sub, 'x');
});

test('token con firma alterada: null', async () => {
  const token = await signToken({ sub: 'x', exp: Math.floor(Date.now() / 1000) + 100 }, SECRET);
  const [body, sig] = token.split('.');
  const evilSig = sig.replace(/^./, sig[0] === 'A' ? 'B' : 'A');
  assert.equal(await verifySignedToken(`${body}.${evilSig}`, SECRET), null);
});

test('token con payload alterado (firma original): null', async () => {
  const token = await signToken({ sub: 'x', exp: Math.floor(Date.now() / 1000) + 100 }, SECRET);
  const [, sig] = token.split('.');
  const evilBody = Buffer.from(JSON.stringify({ sub: 'admin', exp: Math.floor(Date.now() / 1000) + 9999 })).toString('base64url');
  assert.equal(await verifySignedToken(`${evilBody}.${sig}`, SECRET), null);
});

test('token firmado con otro secreto: null', async () => {
  const token = await signToken({ sub: 'x' }, SECRET);
  assert.equal(await verifySignedToken(token, 'otro-secreto-distinto'), null);
});

test('token vencido: null', async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await signToken({ sub: 'x', exp: now - 1 }, SECRET);
  assert.equal(await verifySignedToken(token, SECRET, now), null);
});

test('basura / vacío / formato incorrecto: null', async () => {
  assert.equal(await verifySignedToken('', SECRET), null);
  assert.equal(await verifySignedToken('abc', SECRET), null);
  assert.equal(await verifySignedToken('a.b.c', SECRET), null);
  assert.equal(await verifySignedToken(undefined, SECRET), null);
});

test('sesión: createSessionToken → readSessionFromCookieHeader roundtrip', async () => {
  const token = await createSessionToken(
    { sub: 'agent_1', email: 'a@b.c', name: 'A B', owner_email: 'o@b.c' },
    SECRET,
  );
  const header = `${SESSION_COOKIE}=${token}`;
  const session = await readSessionFromCookieHeader(header, SECRET);
  assert.equal(session.email, 'a@b.c');
  assert.equal(session.owner_email, 'o@b.c');
  assert.ok(session.exp > session.iat);
});

test('sesión vencida en cookie: null', async () => {
  const past = Math.floor(Date.now() / 1000) - 10;
  const token = await createSessionToken({ sub: 'agent_1', email: 'a@b.c' }, SECRET, past - 28800);
  const session = await readSessionFromCookieHeader(`${SESSION_COOKIE}=${token}`, SECRET, past);
  assert.equal(session, null);
});

test('parseCookies con varias cookies', () => {
  const c = parseCookies('a=1; b=2; agentid_session=xyz');
  assert.deepEqual(c, { a: '1', b: '2', agentid_session: 'xyz' });
  assert.deepEqual(parseCookies(undefined), {});
});

test('safeInternalRedirect rechaza //, http y \\\\', () => {
  assert.equal(safeInternalRedirect('/panel/app/'), '/panel/app/');
  assert.equal(safeInternalRedirect('//evil.com'), '/panel/');
  assert.equal(safeInternalRedirect('http://evil.com'), '/panel/');
  assert.equal(safeInternalRedirect('/\\evil.com'), '/panel/');
  assert.equal(safeInternalRedirect('/redirect\u0000x'), '/panel/');
  assert.equal(safeInternalRedirect(null), '/panel/');
});

test('allowlist: sin listas entra todos; con listas exige match', () => {
  const claims = { email: 'ce@x.com', owner_email: 'ow@x.com' };
  assert.equal(isIdentityAllowed(claims, {}), true);
  assert.equal(isIdentityAllowed(claims, { allowedEmails: 'ce@x.com' }), true);
  assert.equal(isIdentityAllowed(claims, { allowedEmails: 'otro@x.com' }), false);
  assert.equal(isIdentityAllowed(claims, { allowedOwnerEmails: 'OW@x.com' }), true);
  assert.equal(isIdentityAllowed(claims, { allowedEmails: 'otro@x.com', allowedOwnerEmails: 'otro2@x.com' }), false);
});
