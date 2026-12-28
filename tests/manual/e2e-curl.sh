#!/bin/sh
# Evidencia cruda C3: flujo completo contra arnés local (tests/serve-e2e.js).
# curl no envía cookies Secure por http, así que extraemos los Set-Cookie a mano.
set -e
APP=${APP:-http://127.0.0.1:9300}
OUT=$(mktemp -d)
sep() { printf '\n============================================================\n'; }

sep; echo "### (a) GET /panel/ SIN cookie"; sep
curl -isS "$APP/panel/"
sep; echo "### (a) GET /panel/app/index.html SIN cookie"; sep
curl -isS "$APP/panel/app/index.html"
sep; echo "### (a) GET /panel/app/assets/<js del bundle> SIN cookie"; sep
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
ASSET=$(ls "$ROOT/site/panel/app/assets" | grep '^index-.*\.js$' | head -1)
curl -isS "$APP/panel/app/assets/$ASSET"
sep; echo "### (a) GET /panel/login.html (exento) → 200"; sep
curl -isS "$APP/panel/login.html" | head -8

sep; echo "### (b) 1/3 GET /api/auth/login → 302 al authorize del mock + cookie tx"; sep
curl -isS "$APP/api/auth/login" -o "$OUT/r1"
cat "$OUT/r1"
TX=$(grep -i '^set-cookie: agentid_tx=' "$OUT/r1" | sed 's/^[^:]*: //; s/;.*//' | tr -d '\r')
LOC=$(grep -i '^location:' "$OUT/r1" | sed 's/^[^:]*: //' | tr -d '\r')

sep; echo "### (b) 2/3 GET authorize (mock OIDC) → 302 al callback con code+state"; sep
curl -isS "$LOC" -o "$OUT/r2"
cat "$OUT/r2"
CB=$(grep -i '^location:' "$OUT/r2" | sed 's/^[^:]*: //' | tr -d '\r')

sep; echo "### (b) 3/3 GET callback con cookie tx → 302 a /panel/ + cookie agentid_session"; sep
curl -isS -H "Cookie: $TX" "$CB" -o "$OUT/r3"
cat "$OUT/r3"
SESS=$(grep -i '^set-cookie: agentid_session=' "$OUT/r3" | sed 's/^[^:]*: //; s/;.*//; s/^agentid_session=//' | tr -d '\r')
SESSHDR="agentid_session=$SESS"
TAMPERED="${SESS%????}ZZZZ"  # estructura válida, firma HMAC inválida

sep; echo "### (c) GET /api/auth/me con sesión → 200 claims"; sep
curl -isS -H "Cookie: agentid_session=$SESS" "$APP/api/auth/me"
sep; echo "### (c) GET /panel/ con sesión → 200"; sep
curl -isS -H "Cookie: agentid_session=$SESS" "$APP/panel/" | head -6
sep; echo "### (c) GET /panel/app/ con sesión → 200 (Cockpit GTD)"; sep
curl -isS -H "Cookie: agentid_session=$SESS" "$APP/panel/app/" | head -12

sep; echo "### (c/C4) GET /panel/app/assets/<js> con sesión → 200"; sep
curl -isS -H "Cookie: $SESSHDR" "$APP/panel/app/assets/$ASSET" | head -8
sep; echo "### (c/C4) GET /panel/app/assets/<css> con sesión → 200"; sep
CSS=$(ls "$ROOT/site/panel/app/assets" | grep '\.css$' | head -1)
curl -isS -H "Cookie: $SESSHDR" "$APP/panel/app/assets/$CSS" | head -6

sep; echo "### (d) GET /api/auth/me con cookie ALTERADA → 401"; sep
curl -isS -H "Cookie: agentid_session=$TAMPERED" "$APP/api/auth/me"
sep; echo "### (d) GET /panel/ con cookie ALTERADA → 302"; sep
curl -isS -H "Cookie: agentid_session=$TAMPERED" "$APP/panel/"

sep; echo "### (e) GET /api/auth/logout → 302 + Max-Age=0"; sep
curl -isS -H "Cookie: agentid_session=$SESS" "$APP/api/auth/logout"
sep; echo "### (e) GET /api/auth/me tras logout (sin cookie) → 401"; sep
curl -isS "$APP/api/auth/me"

rm -rf "$OUT"
sep; echo "### FIN evidencia C3"
