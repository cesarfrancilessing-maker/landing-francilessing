// Utilidades compartidas del flujo OIDC AgentID (login + panel).
// Solo APIs estándar (WebCrypto, fetch, btoa/atob): funciona en el runtime
// Node de Vercel, en el Routing Middleware y en Node local >= 20 (tests).
// No usar built-ins de Node (Buffer, crypto node) para mantener portabilidad.

const enc = new TextEncoder();
const dec = new TextDecoder();

export const SESSION_COOKIE = 'agentid_session';
export const TX_COOKIE = 'agentid_tx';
export const SESSION_TTL = 28800; // 8 h
export const TX_TTL = 600; // 10 min
export const DEFAULT_ISSUER = 'https://auth.agentid.com';

export class IdTokenError extends Error {}

// ---------- base64url ----------

export function b64urlFromBytes(bytes) {
  const arr = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function bytesFromB64url(str) {
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

export const b64urlFromString = (s) => b64urlFromBytes(enc.encode(s));
export const stringFromB64url = (s) => dec.decode(bytesFromB64url(s));

export function randomToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return b64urlFromBytes(arr);
}

// ---------- PKCE (RFC 7636, S256) ----------

export async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(verifier));
  return b64urlFromBytes(digest);
}

// ---------- cookies firmadas (HMAC-SHA256) ----------

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

// Formato del token: base64url(JSON) + "." + base64url(HMAC-SHA256)
export async function signToken(payload, secret) {
  const body = b64urlFromString(JSON.stringify(payload));
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return `${body}.${b64urlFromBytes(sig)}`;
}

export async function verifySignedToken(token, secret, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  try {
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      bytesFromB64url(parts[1]),
      enc.encode(parts[0]),
    );
    if (!ok) return null;
    const payload = JSON.parse(stringFromB64url(parts[0]));
    if (typeof payload !== 'object' || payload === null) return null;
    if (typeof payload.exp === 'number' && payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k) out[k] = part.slice(idx + 1).trim();
  }
  return out;
}

export function cookieAttrs(name, value, { maxAge, path = '/' }) {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Lax; Path=${path}; Max-Age=${maxAge}`;
}

// ---------- sesión ----------

export async function createSessionToken(claims, secret, now = Math.floor(Date.now() / 1000)) {
  return signToken(
    {
      sub: claims.sub ?? null,
      email: claims.email ?? null,
      name: claims.name ?? null,
      owner_email: claims.owner_email ?? null,
      iat: now,
      exp: now + SESSION_TTL,
    },
    secret,
  );
}

export async function readSessionFromCookieHeader(header, secret, now) {
  const cookies = parseCookies(header);
  return verifySignedToken(cookies[SESSION_COOKIE], secret, now);
}

// ---------- OIDC ----------

const discoveryCache = new Map();

export function clearDiscoveryCache() {
  discoveryCache.clear();
}

export async function discoverIssuer(issuer, fetchImpl = fetch) {
  const base = String(issuer).replace(/\/+$/, '');
  if (discoveryCache.has(base)) return discoveryCache.get(base);
  const res = await fetchImpl(`${base}/.well-known/openid-configuration`);
  if (!res.ok) throw new IdTokenError(`discovery falló: HTTP ${res.status}`);
  const cfg = await res.json();
  discoveryCache.set(base, cfg);
  return cfg;
}

export async function fetchJwks(uri, fetchImpl = fetch) {
  const res = await fetchImpl(uri);
  if (!res.ok) throw new IdTokenError(`jwks falló: HTTP ${res.status}`);
  return res.json();
}

// Verifica firma ES256 + iss/aud/exp/nonce. El algoritmo está FIJADO a ES256:
// se rechaza alg:none, RS256 y cualquier otro (previene confusión de algoritmo).
export async function verifyIdToken(
  token,
  { jwks, issuer, audience, nonce, now = Math.floor(Date.now() / 1000), clockSkew = 60 },
) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new IdTokenError('id_token con formato inválido');
  let header;
  let claims;
  try {
    header = JSON.parse(stringFromB64url(parts[0]));
    claims = JSON.parse(stringFromB64url(parts[1]));
  } catch {
    throw new IdTokenError('id_token con JSON inválido');
  }
  if (header.alg !== 'ES256') throw new IdTokenError(`alg no permitido: ${header.alg}`);
  const jwk = (jwks?.keys || []).find(
    (k) => k.kid === header.kid && k.kty === 'EC' && k.crv === 'P-256',
  );
  if (!jwk) throw new IdTokenError('kid no encontrado en el JWKS');
  let key;
  try {
    key = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
  } catch {
    throw new IdTokenError('clave JWK inválida');
  }
  const ok = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    bytesFromB64url(parts[2]),
    enc.encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new IdTokenError('firma del id_token inválida');
  if (claims.iss !== issuer) throw new IdTokenError(`iss inesperado: ${claims.iss}`);
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!auds.includes(audience)) throw new IdTokenError('aud no coincide con client_id');
  if (typeof claims.exp !== 'number' || claims.exp + clockSkew <= now) {
    throw new IdTokenError('id_token expirado');
  }
  if (nonce !== undefined && claims.nonce !== nonce) throw new IdTokenError('nonce no coincide');
  return claims;
}

// ---------- allowlist ----------

export function csvList(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

// Si ninguna lista está definida, entra cualquiera que se identifique.
// Si hay listas definidas, el email o el owner_email debe estar en alguna.
export function isIdentityAllowed(claims, { allowedEmails, allowedOwnerEmails }) {
  const emails = csvList(allowedEmails);
  const owners = csvList(allowedOwnerEmails);
  if (emails.length === 0 && owners.length === 0) return true;
  const email = String(claims.email || '').toLowerCase();
  const owner = String(claims.owner_email || '').toLowerCase();
  if (email && emails.includes(email)) return true;
  if (owner && owners.includes(owner)) return true;
  return false;
}

// ---------- helpers HTTP ----------

export function requestOrigin(req) {
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost';
  const bare = String(host).split(':')[0];
  const isLocal = bare === 'localhost' || bare === '127.0.0.1' || bare === '::1' || bare === '[::1]';
  const proto = req.headers?.['x-forwarded-proto'] || (isLocal ? 'http' : 'https');
  return `${String(proto).split(',')[0]}://${host}`;
}

// Solo rutas relativas internas: arranca con "/", no "//", sin "\", sin controles.
export function safeInternalRedirect(target, fallback = '/panel/') {
  if (typeof target !== 'string') return fallback;
  if (!target.startsWith('/')) return fallback;
  if (target.startsWith('//')) return fallback;
  if (target.includes('\\')) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(target)) return fallback;
  return target;
}

export function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}
