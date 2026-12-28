// C2: verificación del id_token ES256 contra JWKS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyIdToken, IdTokenError } from '../site/api/auth/_lib.js';
import { makeTestKey, signJwt, baseClaims } from './helpers/jwt.js';

const ISSUER = 'https://auth.test.local';
const AUD = 'test-client';
const NONCE = 'test-nonce';

const { privateKey, jwks, kid } = await makeTestKey();

function verify(token, overrides = {}) {
  return verifyIdToken(token, { jwks, issuer: ISSUER, audience: AUD, nonce: NONCE, ...overrides });
}

test('id_token válido ES256: devuelve claims', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims());
  const claims = await verify(token);
  assert.equal(claims.sub, 'agent_01TEST');
  assert.equal(claims.email, 'cesar@agentid.test');
  assert.equal(claims.owner_email, 'owner@agentid.test');
});

test('firma alterada: rechazado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims(), { corruptSignature: true });
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /firma/.test(err.message));
});

test('payload alterado (firma válida sobre otros claims): rechazado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims());
  const parts = token.split('.');
  const evil = Buffer.from(JSON.stringify(baseClaims({ email: 'intruso@evil.test' }))).toString('base64url');
  await assert.rejects(() => verify(`${parts[0]}.${evil}.${parts[2]}`), IdTokenError);
});

test('aud incorrecto: rechazado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims({ aud: 'otro-cliente' }));
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /aud/.test(err.message));
});

test('aud como array que no incluye al cliente: rechazado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims({ aud: ['otro-1', 'otro-2'] }));
  await assert.rejects(() => verify(token), IdTokenError);
});

test('aud como array que incluye al cliente: aceptado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims({ aud: ['otro-1', AUD] }));
  const claims = await verify(token);
  assert.deepEqual(claims.aud, ['otro-1', AUD]);
});

test('exp vencido: rechazado', async () => {
  const past = Math.floor(Date.now() / 1000) - 3600;
  const token = await signJwt(privateKey, { kid }, baseClaims({ exp: past, iat: past - 600 }));
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /expirado/.test(err.message));
});

test('nonce no coincide: rechazado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims({ nonce: 'otro-nonce' }));
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /nonce/.test(err.message));
});

test('iss distinto: rechazado', async () => {
  const token = await signJwt(privateKey, { kid }, baseClaims({ iss: 'https://evil.test' }));
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /iss/.test(err.message));
});

test('alg:none rechazado (sin verificar firma siquiera)', async () => {
  const token = await signJwt(privateKey, { alg: 'none', kid }, baseClaims());
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /alg no permitido/.test(err.message));
});

test('alg RS256 rechazado (previene confusión de algoritmo)', async () => {
  const token = await signJwt(privateKey, { alg: 'RS256', kid }, baseClaims());
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /alg no permitido/.test(err.message));
});

test('kid desconocido: rechazado', async () => {
  const token = await signJwt(privateKey, { kid: 'kid-inexistente' }, baseClaims());
  await assert.rejects(() => verify(token), (err) => err instanceof IdTokenError && /kid/.test(err.message));
});

test('token malformado (2 partes): rechazado', async () => {
  await assert.rejects(() => verify('solo.dos'), IdTokenError);
});
