# AgentID · Login OIDC + panel interno (Cockpit GTD)

Este documento cubre el módulo de inicio de sesión con **AgentID** (OpenID Connect
de AgentMail) para `https://francilessing.devs.dev` y el **panel interno** en
`/panel/` que embebe el dashboard de **Cockpit GTD**.

Implementación: funciones serverless de Vercel en `site/api/auth/` + Routing
Middleware en `site/middleware.js` (la raíz de deploy de Vercel es `site/`).
Sin dependencias de runtime externas: solo WebCrypto/fetch estándar
(`@vercel/functions` se usa únicamente por el helper `next()` del middleware).

## Estado en producción (2026-12-28)

- Cliente AgentID registrado por el dueño en `console.agentid.com` con `npx @agentmail/agentid-cli init --name Francilessing --redirect-uri https://francilessing.devs.dev/api/auth/callback`: OIDC, scopes `openid email profile`, token auth `client_secret_basic`. Credenciales solo en `site/.env.local` local (ignorado por git) y en las env vars de Vercel.
- Env vars cargadas en Vercel (proyecto `francilessing-landing`, Production, secret): `AGENTID_CLIENT_ID`, `AGENTID_CLIENT_SECRET`, `SESSION_SECRET`, `AGENTID_REDIRECT_URI=https://francilessing.devs.dev/api/auth/callback`.
- Supabase `wxofcsnqnllgqadxcejc`: `uri_allow_list` ampliada con `https://francilessing.devs.dev` y `https://francilessing.devs.dev/**` (enlace mágico de Cockpit GTD en el dominio nuevo).
- Deploy a producción hecho con `vercel --prod` desde `site/` (worktree `impl-agentid`, rama `cesarfrancilessing-maker/impl-agentid`).
- Verificado con curl el 2026-12-28: `GET /panel` y `/panel/app/index.html` → 302 a `login.html`; `/panel/login.html` → 200; `/api/auth/me` → 401 `{"error":"sin_sesion"}`; `/api/auth/login` → 302 a `https://auth.agentid.com/v0/authorize` con `client_id`, `redirect_uri`, `state`, `nonce` y `code_challenge` (S256); el authorize responde 303 a su pantalla de ingreso.
- **No comprobado aún**: un ingreso completo de punta a punta con una identidad AgentID real (lo prueba el dueño en `https://francilessing.devs.dev/panel`). Cualquier identidad AgentID válida entra mientras `PANEL_ALLOWED_EMAILS`/`PANEL_ALLOWED_OWNER_EMAILS` estén vacías; los datos de Cockpit GTD igual quedan protegidos por el login propio de Supabase (RLS).
- Preguntas frecuentes del registro: la aprobación en el navegador vence (~15 min) y hay que relanzar `agentid-cli init`; si `site/.env.local` tiene credenciales dummy de pruebas, el CLI falla con "malformed AgentID credentials" — apartarlo antes.

## Qué se agregó

| Ruta | Qué es |
| --- | --- |
| `site/api/auth/login.js` | Inicia el flujo OIDC: genera `state`, `nonce` y `code_verifier` (PKCE S256), los guarda firmados (HMAC-SHA256) en la cookie `agentid_tx` y redirige a `auth.agentid.com/v0/authorize`. |
| `site/api/auth/callback.js` | Valida `state` contra la cookie tx, canjea el `code` en `/v0/token` (client_secret_basic + PKCE), verifica el `id_token` con la JWKS (**ES256 fijado**, rechaza `none`/RS256, valida `iss`/`aud`/`exp`/`nonce`), enriquece con `/v0/userinfo`, aplica allowlist y emite la cookie de sesión `agentid_session` (8 h). |
| `site/api/auth/me.js` | JSON con la identidad de la sesión (`sub`, `email`, `name`, `owner_email`, `iat`, `exp`) o 401. |
| `site/api/auth/logout.js` | Borra la cookie de sesión y redirige a `/panel/login.html`. |
| `site/api/auth/_lib.js` | Código compartido (base64url, PKCE, HMAC, JWKS/ES256, cookies, allowlist, redirects internos). El prefijo `_` hace que Vercel NO lo exponga como endpoint. |
| `site/middleware.js` | Routing Middleware de Vercel (runtime Node). Matcher `/panel` y `/panel/:path*`: exige cookie de sesión con HMAC válido para TODO `/panel/**` (incluido `/panel/app/**` y sus assets); `/panel/login.html` queda exento. Sin sesión → 302 a `/panel/login.html?next=…`. |
| `site/panel/login.html` | Página de login estática (identidad visual de la landing). Botón "Entrar con AgentID". |
| `site/panel/index.html` | Panel protegido: barra con email de la identidad (`/api/auth/me`), botón Salir, iframe a `/panel/app/` y enlace "abrir en pestaña". |
| `site/panel/app/` | Build de Cockpit GTD (`~/Atelier/cockpit-gtd`) recompilado con `vite build --base=/panel/app/` en una copia temporal. Service worker desactivado y `sw.js`/`manifest.json` eliminados del build (scope `/`, innecesarios en subruta). El repo original NO se modificó. |
| `tests/` | Unitarios (`node --test tests/`) + e2e local con mock OIDC (`tests/mock-oidc.js`, arnés Node `tests/harness.js` equivalente a `vercel dev`). Evidencia cruda: `tests/manual/e2e-curl.sh` y su salida en `tests/manual/e2e-curl-evidence.txt`. |

## Variables de entorno (Vercel → proyecto `francilessing-landing`, equipo `tyrell1`)

Ver `.env.example` en la raíz del repo. **Ningún secreto está commiteado.**

| Variable | Requerida | Descripción |
| --- | --- | --- |
| `AGENTID_CLIENT_ID` | sí | Client ID del registro AgentID (lo da `agentid-cli init`). |
| `AGENTID_CLIENT_SECRET` | sí | Client secret del registro AgentID. |
| `SESSION_SECRET` | sí | Secreto HMAC para firmar las cookies (`agentid_tx`, `agentid_session`). Aleatorio ≥ 32 bytes, p.ej. `openssl rand -hex 32`. |
| `AGENTID_ISSUER` | no | Default `https://auth.agentid.com`. En tests locales apunta al mock. |
| `AGENTID_REDIRECT_URI` | no | Default `https://<host>/api/auth/callback` derivado del request (en producción: `https://francilessing.devs.dev/api/auth/callback`). Fijarla explícitamente es más predecible. |
| `PANEL_ALLOWED_EMAILS` | no | CSV de emails (claim `email`) permitidos. Si está definida y no hay match → 403. |
| `PANEL_ALLOWED_OWNER_EMAILS` | no | CSV de `owner_email` permitidos (mismo criterio). Si ambas están vacías, entra cualquier identidad AgentID válida. |

## Cómo registrar el cliente AgentID (paso del líder, NO incluido acá)

1. `npx @agentmail/agentid-cli init` en un entorno con navegador (aprueba en
   `console.agentid.com`); genera `AGENTID_CLIENT_ID` / `AGENTID_CLIENT_SECRET`.
2. Registrar como redirect URI: `https://francilessing.devs.dev/api/auth/callback`
   (y `http://localhost:3000/api/auth/callback` si se prueba con `vercel dev`).
3. Cargar las env vars en Vercel (proyecto `francilessing-landing`) y redeployar.

## Flujo (resumen)

```
/panel/login.html ──▶ /api/auth/login ──▶ auth.agentid.com/v0/authorize
   (cookie agentid_tx firmada: state+nonce+PKCE verifier, Path=/api/auth, 10 min)
        ──▶ /api/auth/callback?code&state
   (valida state, canjea code con client_secret_basic + code_verifier,
    verifica id_token ES256 contra JWKS: iss/aud/exp/nonce, userinfo opcional,
    allowlist opcional)
        ──▶ Set-Cookie: agentid_session (HMAC, HttpOnly, Secure, SameSite=Lax,
            Path=/, 8 h) ──▶ 302 /panel/  (solo rutas internas)
/panel/** (middleware exige agentid_session válida) ──▶ panel + iframe /panel/app/
```

## Tests

```sh
node --test tests/          # 41 tests: id_token ES256 (válido, firma alterada,
                            # aud, exp, nonce, alg:none/RS256, kid), cookies
                            # HMAC (íntegra/alterada/vencida), PKCE (vector RFC 7636),
                            # e2e completo con mock OIDC + allowlist + logout.

# Evidencia curl cruda (C3): levantar servidores y correr el script
node tests/serve-e2e.js &   # mock OIDC + arnés en 127.0.0.1:9300
sh tests/manual/e2e-curl.sh
```

El arnés (`tests/harness.js`) replica `vercel dev`: sirve `site/` como
estáticos, enruta `/api/auth/*` a las funciones y aplica `site/middleware.js`
a `/panel*`. El mock OIDC (`tests/mock-oidc.js`) firma `id_token` ES256 con
claves generadas en el momento y valida PKCE de punta a punta. **No se usan
credenciales reales de AgentID en los tests.**

### Variante con `vercel dev` real (también verificada)

```sh
node tests/serve-mock-only.js &        # mock OIDC en 127.0.0.1:9400
# crear site/.env (ignorado por git, ver .gitignore) con:
#   SESSION_SECRET / AGENTID_CLIENT_ID=test-client / AGENTID_CLIENT_SECRET / ***
#   AGENTID_ISSUER=http://127.0.0.1:9400
#   AGENTID_REDIRECT_URI=http://localhost:9301/api/auth/callback
cd site && vercel dev --listen 9301 --yes &
APP=http://localhost:9301 sh tests/manual/e2e-curl.sh
```

Salida cruda guardada en `tests/manual/e2e-verceldev-evidence.txt`: middleware,
funciones y estáticos de Vercel responden igual que el arnés (302/200/401 en
todos los pasos a–e y assets del bundle con 200).


## Ingreso real verificado (2026-12-28)

- Un humano entra así: `/panel` → «Entrar con AgentID» → pantalla de espera de `auth.agentid.com` → enlace «Sign in for humans» → `console.agentmail.to/agentid/authenticate` (pide código por correo la primera vez) → elegir la casilla AgentMail (la cuenta tenía `francilessing-corp@agentmail.to`) → «Approve sign-in» → vuelve a `/api/auth/callback`, se firma `agentid_session` y se abre `/panel` con el Cockpit GTD adentro.
- El panel quedó verificado con la sesión real: barra «Francilessing · Panel francilessing-corp@agentmail.to» y Cockpit GTD sin login propio porque se inició sesión de Supabase por enlace mágico en el mismo origen.
- **Detalle del enlace mágico de Supabase**: Cockpit GTD pide el enlace con `emailRedirectTo = window.location.origin`, así que Supabase devuelve los tokens a `https://francilessing.devs.dev/#access_token=...` (la raíz, no `/panel/`). `site/assets/main.js` ahora reenvía esos tokens a `/panel/app/` para que el SPA los consuma (mismo origen). Si se toca el código de Cockpit GTD, lo más limpio sería pasar `window.location.href` como `emailRedirectTo`.
- TickTick sigue sin funcionar dentro del panel (su API vive en el worker tras Cloudflare Access). «Supabase conectado» usa RLS y el usuario `cesar.francilessing@gmail.com`.

## Cómo revertir

1. Borrar de Vercel las env vars `AGENTID_*`, `SESSION_SECRET`, `PANEL_ALLOWED_*`.
2. Revertir el commit `feat(agentid): …` (o borrar `site/api/`, `site/middleware.js`,
   `site/panel/`, `site/package.json`, `tests/`, este doc y el link "Panel" del
   footer de `site/index.html` + `.footer-panel` en `site/assets/style.css`).
3. Redeployar: el sitio vuelve a ser 100 % estático como antes.

## Limitaciones conocidas

- **TickTick no funciona dentro del panel**: las llamadas del SPA a
  `/api/ticktick/*` apuntan al Cloudflare Worker original, que está detrás de
  Cloudflare Access; en `francilessing.devs.dev` ese origen no existe. No se
  hizo proxy a propósito (fuera de alcance).
- **Supabase en el origen nuevo**: el login con enlace mágico de Cockpit GTD
  requiere que el líder agregue `https://francilessing.devs.dev/**` a las
  Redirect URLs del proyecto Supabase `wxofcsnqnllgqadxcejc`. Mientras tanto el
  SPA funciona en modo local (localStorage) dentro del panel.
- **Service worker desactivado** en el build del panel (rutas/scope absolutos;
  no es necesario bajo `/panel/app/`).
- `verify_site.py` excluye `site/panel/app/` del presupuesto de 500 KB de la
  landing (el bundle de Cockpit GTD pesa ~780 KB y no es parte de la landing
  pública; está detrás del login).
