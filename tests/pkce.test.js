// C2: PKCE — code_challenge = base64url(sha256(code_verifier)).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pkceChallenge, randomToken } from '../site/api/auth/_lib.js';

test('vector RFC 7636 Apéndice B', async () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  assert.equal(await pkceChallenge(verifier), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('challenge = base64url(sha256(verifier)) para verifier aleatorio', async () => {
  const verifier = randomToken(32);
  const expected = Buffer.from(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
  ).toString('base64url');
  assert.equal(await pkceChallenge(verifier), expected);
});

test('randomToken: url-safe, longitud y entropía', () => {
  const a = randomToken(32);
  const b = randomToken(32);
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]+$/);
  // 32 bytes → 43 chars base64url sin padding
  assert.equal(a.length, 43);
});
