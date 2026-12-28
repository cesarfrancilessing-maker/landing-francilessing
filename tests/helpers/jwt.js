// Helper de tests: clave ES256 local y firma de JWTs (sin dependencias).
const enc = new TextEncoder();

function b64url(bytes) {
  const arr = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function makeTestKey(kid = 'test-key-1') {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const jwks = { keys: [{ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, kid, use: 'sig', alg: 'ES256' }] };
  return { privateKey: pair.privateKey, jwks, kid };
}

// Firma un JWT ES256. options: { alg, kid, corruptSignature }
export async function signJwt(privateKey, header, claims, options = {}) {
  const h = { alg: 'ES256', typ: 'JWT', ...header };
  if (options.kid !== undefined) h.kid = options.kid;
  const head = b64url(enc.encode(JSON.stringify(h)));
  const body = b64url(enc.encode(JSON.stringify(claims)));
  const data = `${head}.${body}`;
  if (h.alg !== 'ES256') {
    // alg distinto: firma irrelevante, debe rechazarse antes de verificar.
    return `${data}.${b64url(enc.encode('not-a-real-signature'))}`;
  }
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, enc.encode(data)),
  );
  if (options.corruptSignature) sig[0] = sig[0] ^ 0xff;
  return `${data}.${b64url(sig)}`;
}

export function baseClaims(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: 'https://auth.test.local',
    sub: 'agent_01TEST',
    aud: 'test-client',
    iat: now,
    exp: now + 600,
    nonce: 'test-nonce',
    email: 'cesar@agentid.test',
    email_verified: true,
    name: 'César Test',
    owner_email: 'owner@agentid.test',
    ...overrides,
  };
}
