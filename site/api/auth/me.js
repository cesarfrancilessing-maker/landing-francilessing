// GET /api/auth/me — identidad de la sesión actual (JSON) o 401.
import { readSessionFromCookieHeader, sendJson } from './_lib.js';

export default async function handler(req, res) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return sendJson(res, 500, { error: 'configuracion_faltante' });
  const session = await readSessionFromCookieHeader(req.headers.cookie, secret);
  if (!session) return sendJson(res, 401, { error: 'sin_sesion' });
  return sendJson(res, 200, {
    sub: session.sub,
    email: session.email,
    name: session.name,
    owner_email: session.owner_email,
    iat: session.iat,
    exp: session.exp,
  });
}
