// GET /api/auth/logout — borra la cookie de sesión y vuelve al login.
import { SESSION_COOKIE, cookieAttrs } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Set-Cookie', cookieAttrs(SESSION_COOKIE, '', { maxAge: 0, path: '/' }));
  res.writeHead(302, { Location: '/panel/login.html', 'Cache-Control': 'no-store' });
  res.end();
}
