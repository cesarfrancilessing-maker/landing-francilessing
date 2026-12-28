// GET /api/auth/login — inicio del flujo OIDC (Authorization Code + PKCE S256).
// Genera state/nonce/code_verifier, los guarda firmados en la cookie agentid_tx
// y redirige al authorization_endpoint de AgentID.
import {
  DEFAULT_ISSUER,
  TX_COOKIE,
  TX_TTL,
  cookieAttrs,
  discoverIssuer,
  pkceChallenge,
  randomToken,
  requestOrigin,
  safeInternalRedirect,
  sendJson,
  signToken,
} from './_lib.js';

export default async function handler(req, res) {
  const clientId = process.env.AGENTID_CLIENT_ID;
  const secret = process.env.SESSION_SECRET;
  if (!clientId || !secret) {
    return sendJson(res, 500, { error: 'configuracion_faltante' });
  }
  try {
    const issuer = (process.env.AGENTID_ISSUER || DEFAULT_ISSUER).replace(/\/+$/, '');
    const cfg = await discoverIssuer(issuer).catch(() => ({}));
    const url = new URL(req.url, requestOrigin(req));
    const next = safeInternalRedirect(url.searchParams.get('next') || '/panel/');

    const state = randomToken(16);
    const nonce = randomToken(16);
    const verifier = randomToken(32);
    const challenge = await pkceChallenge(verifier);
    const iat = Math.floor(Date.now() / 1000);
    const tx = await signToken({ state, nonce, verifier, next, iat, exp: iat + TX_TTL }, secret);

    const redirectUri =
      process.env.AGENTID_REDIRECT_URI || `${requestOrigin(req)}/api/auth/callback`;
    const authUrl = new URL(cfg.authorization_endpoint || `${issuer}/v0/authorize`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('nonce', nonce);
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    res.setHeader(
      'Set-Cookie',
      cookieAttrs(TX_COOKIE, tx, { maxAge: TX_TTL, path: '/api/auth' }),
    );
    res.writeHead(302, { Location: authUrl.toString(), 'Cache-Control': 'no-store' });
    res.end();
  } catch (err) {
    console.error('[auth/login]', err?.message || err);
    return sendJson(res, 502, { error: 'proveedor_no_disponible' });
  }
}
