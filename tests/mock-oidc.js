// Mock local de proveedor OIDC (estilo AgentID) para tests e2e.
// Endpoints: discovery, authorize (auto-aprueba), token (valida PKCE y basic
// auth), jwks y userinfo. Solo para pruebas locales: claves generadas en el momento.
import http from 'node:http';
import { makeTestKey, signJwt } from './helpers/jwt.js';

const enc = new TextEncoder();

function b64url(bytes) {
  const arr = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
  res.end(data);
}

export async function startMockOidc({ clientId = 'test-client', clientSecret = 'test-secret', claimsOverride = {}, port = 0 } = {}) {
  const { privateKey, jwks, kid } = await makeTestKey('mock-agentid-key');
  const codes = new Map();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const base = `http://127.0.0.1:${server.address().port}`;

    if (url.pathname === '/.well-known/openid-configuration') {
      return json(res, 200, {
        issuer: base,
        authorization_endpoint: `${base}/v0/authorize`,
        token_endpoint: `${base}/v0/token`,
        jwks_uri: `${base}/v0/jwks.json`,
        userinfo_endpoint: `${base}/v0/userinfo`,
        response_types_supported: ['code'],
        code_challenge_methods_supported: ['S256'],
        id_token_signing_alg_values_supported: ['ES256'],
        scopes_supported: ['openid', 'email', 'profile'],
      });
    }

    if (url.pathname === '/v0/jwks.json') {
      return json(res, 200, { ...jwks, keys: jwks.keys.map((k) => ({ ...k, kid })) });
    }

    if (url.pathname === '/v0/authorize' && req.method === 'GET') {
      const p = url.searchParams;
      if (p.get('client_id') !== clientId) return json(res, 400, { error: 'invalid_client' });
      if (p.get('response_type') !== 'code') return json(res, 400, { error: 'unsupported_response_type' });
      if (p.get('code_challenge_method') !== 'S256' || !p.get('code_challenge')) {
        return json(res, 400, { error: 'invalid_request', error_description: 'PKCE S256 requerido' });
      }
      for (const required of ['redirect_uri', 'state', 'nonce']) {
        if (!p.get(required)) return json(res, 400, { error: 'invalid_request', error_description: required });
      }
      const code = b64url(crypto.getRandomValues(new Uint8Array(24)));
      codes.set(code, {
        nonce: p.get('nonce'),
        challenge: p.get('code_challenge'),
        redirectUri: p.get('redirect_uri'),
      });
      const back = new URL(p.get('redirect_uri'));
      back.searchParams.set('code', code);
      back.searchParams.set('state', p.get('state'));
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }

    if (url.pathname === '/v0/token' && req.method === 'POST') {
      const auth = req.headers.authorization || '';
      const expected = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
      if (auth !== expected) return json(res, 401, { error: 'invalid_client' });
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const form = new URLSearchParams(Buffer.concat(chunks).toString());
      if (form.get('grant_type') !== 'authorization_code') return json(res, 400, { error: 'unsupported_grant_type' });
      const entry = codes.get(form.get('code'));
      if (!entry) return json(res, 400, { error: 'invalid_grant' });
      codes.delete(form.get('code'));
      if (entry.redirectUri !== form.get('redirect_uri')) return json(res, 400, { error: 'invalid_grant', error_description: 'redirect_uri' });
      // Verificar PKCE: base64url(sha256(verifier)) === challenge guardado
      const verifier = form.get('code_verifier') || '';
      const digest = await crypto.subtle.digest('SHA-256', enc.encode(verifier));
      if (b64url(digest) !== entry.challenge) return json(res, 400, { error: 'invalid_grant', error_description: 'pkce' });

      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: base,
        sub: 'agent_01MOCKTEST',
        aud: clientId,
        iat: now,
        exp: now + 600,
        nonce: entry.nonce,
        email: 'cesar@agentid.test',
        email_verified: true,
        name: 'César Mock',
        owner_email: 'owner@agentid.test',
        ...claimsOverride,
      };
      const idToken = await signJwt(privateKey, { kid }, claims);
      return json(res, 200, {
        access_token: 'mock-access-token',
        token_type: 'Bearer',
        expires_in: 600,
        id_token: idToken,
      });
    }

    if (url.pathname === '/v0/userinfo') {
      if (req.headers.authorization !== 'Bearer mock-access-token') return json(res, 401, { error: 'invalid_token' });
      return json(res, 200, {
        sub: 'agent_01MOCKTEST',
        email: 'cesar@agentid.test',
        name: 'César Mock',
        owner_email: 'owner@agentid.test',
      });
    }

    return json(res, 404, { error: 'not_found' });
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const issuer = `http://127.0.0.1:${server.address().port}`;
  return {
    issuer,
    clientId,
    clientSecret,
    port: server.address().port,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
