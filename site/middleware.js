// Routing Middleware de Vercel (runtime Node por defecto).
// Protege /panel y todo /panel/app/* (incluidos index.html y assets):
// exige cookie agentid_session con HMAC válido; si no, 302 al login.
// /panel/login.html queda libre (es la puerta de entrada).
import { next } from '@vercel/functions';
import { readSessionFromCookieHeader } from './api/auth/_lib.js';

export const config = {
  runtime: 'nodejs',
  matcher: ['/panel', '/panel/:path*'],
};

export default async function middleware(request) {
  const url = new URL(request.url);
  if (url.pathname === '/panel/login.html') return next();

  const secret = process.env.SESSION_SECRET;
  const cookieHeader = request.headers.get('cookie');
  if (secret) {
    const session = await readSessionFromCookieHeader(cookieHeader, secret);
    if (session) return next();
  }

  const target = `/panel/login.html?next=${encodeURIComponent(url.pathname + url.search)}`;
  return new Response(null, {
    status: 302,
    headers: { Location: target, 'Cache-Control': 'no-store' },
  });
}
