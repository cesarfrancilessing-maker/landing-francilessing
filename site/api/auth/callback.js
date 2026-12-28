// GET /api/auth/callback — canjea el code por tokens, verifica el id_token
// (ES256 fijado, iss/aud/exp/nonce contra la cookie tx) y emite la cookie de
// sesión firmada. Redirige solo a rutas internas.
import {
  DEFAULT_ISSUER,
  IdTokenError,
  SESSION_COOKIE,
  SESSION_TTL,
  TX_COOKIE,
  cookieAttrs,
  createSessionToken,
  discoverIssuer,
  fetchJwks,
  isIdentityAllowed,
  parseCookies,
  requestOrigin,
  safeInternalRedirect,
  sendJson,
  verifyIdToken,
  verifySignedToken,
} from './_lib.js';

export default async function handler(req, res) {
  const clientId = process.env.AGENTID_CLIENT_ID;
  const clientSecret = process.env.AGENTID_CLIENT_SECRET;
  const secret = process.env.SESSION_SECRET;
  if (!clientId || !clientSecret || !secret) {
    return sendJson(res, 500, { error: 'configuracion_faltante' });
  }
  try {
    const url = new URL(req.url, requestOrigin(req));
    if (url.searchParams.get('error')) {
      return sendJson(res, 400, { error: 'login_cancelado', detail: url.searchParams.get('error') });
    }
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) return sendJson(res, 400, { error: 'code_o_state_faltante' });

    // 1) Validar state contra la transacción firmada en la cookie tx.
    const cookies = parseCookies(req.headers.cookie);
    const tx = await verifySignedToken(cookies[TX_COOKIE], secret);
    if (!tx || tx.state !== state) return sendJson(res, 400, { error: 'state_invalido' });

    // 2) Descubrimiento + intercambio de code (client_secret_basic + PKCE).
    const issuer = (process.env.AGENTID_ISSUER || DEFAULT_ISSUER).replace(/\/+$/, '');
    const cfg = await discoverIssuer(issuer);
    const redirectUri =
      process.env.AGENTID_REDIRECT_URI || `${requestOrigin(req)}/api/auth/callback`;
    const basic = btoa(`${clientId}:${clientSecret}`);
    const tokenRes = await fetch(cfg.token_endpoint || `${issuer}/v0/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: tx.verifier,
      }).toString(),
    });
    if (!tokenRes.ok) {
      console.error('[auth/callback] token endpoint HTTP', tokenRes.status);
      return sendJson(res, 502, { error: 'token_no_otorgado' });
    }
    const tokens = await tokenRes.json();
    if (!tokens.id_token) return sendJson(res, 502, { error: 'sin_id_token' });

    // 3) Verificar id_token: firma ES256 con JWKS + iss/aud/exp/nonce.
    const jwks = await fetchJwks(cfg.jwks_uri || `${issuer}/v0/jwks.json`);
    let claims;
    try {
      claims = await verifyIdToken(tokens.id_token, {
        jwks,
        issuer,
        audience: clientId,
        nonce: tx.nonce,
      });
    } catch (err) {
      console.error('[auth/callback] id_token rechazado:', err?.message || err);
      const status = err instanceof IdTokenError ? 401 : 502;
      return sendJson(res, status, { error: 'id_token_invalido' });
    }

    // 4) Enriquecer (opcional, no fatal) con userinfo.
    if (tokens.access_token && cfg.userinfo_endpoint) {
      try {
        const uiRes = await fetch(cfg.userinfo_endpoint, {
          headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: 'application/json' },
        });
        if (uiRes.ok) {
          const ui = await uiRes.json();
          claims = {
            ...claims,
            email: claims.email ?? ui.email,
            name: claims.name ?? ui.name,
            owner_email: claims.owner_email ?? ui.owner_email,
          };
        }
      } catch {
        /* userinfo es complementario: el id_token ya está verificado */
      }
    }

    // 5) Allowlist (si está configurada).
    const allowed = isIdentityAllowed(claims, {
      allowedEmails: process.env.PANEL_ALLOWED_EMAILS,
      allowedOwnerEmails: process.env.PANEL_ALLOWED_OWNER_EMAILS,
    });
    if (!allowed) return sendJson(res, 403, { error: 'identidad_no_permitida' });

    // 6) Cookie de sesión + limpieza de tx + redirect interno.
    const session = await createSessionToken(claims, secret);
    const next = safeInternalRedirect(tx.next || '/panel/');
    res.setHeader('Set-Cookie', [
      cookieAttrs(TX_COOKIE, '', { maxAge: 0, path: '/api/auth' }),
      cookieAttrs(SESSION_COOKIE, session, { maxAge: SESSION_TTL, path: '/' }),
    ]);
    res.writeHead(302, { Location: next, 'Cache-Control': 'no-store' });
    res.end();
  } catch (err) {
    console.error('[auth/callback]', err?.message || err);
    return sendJson(res, 502, { error: 'fallo_interno' });
  }
}
