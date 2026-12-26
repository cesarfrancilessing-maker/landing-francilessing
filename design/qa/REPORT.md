# QA — rediseño v2 de la landing (2026-12-26)

Spec: `design/DESIGN.md`. Producción: https://francilessing.devs.dev (Vercel,
proyecto `francilessing-landing`, deploy `francilessing-landing-d5z98e50o-tyrell1`).

## Evidencia cruda

### `curl -sI https://francilessing.devs.dev/`

Ver `design/qa/evidence-curl.txt`. Resumen: `HTTP/2 200`, `server: Vercel`,
`content-type: text/html; charset=utf-8`, `content-length: 15806`.

### Title en producción

```
$ curl -s https://francilessing.devs.dev/ | grep -i '<title>'
  <title>Francilessing Corp — Automatización con agentes de IA para negocios reales</title>
```

### Canonical / OG / sitemap / robots en producción

```
<link rel="canonical" href="https://francilessing.devs.dev/">
<meta property="og:url" content="https://francilessing.devs.dev/">
<meta property="og:image" content="https://francilessing.devs.dev/assets/og-cover.png">
sitemap.xml → https://francilessing.devs.dev/ y https://francilessing.devs.dev/apply-kit.html
robots.txt  → Sitemap: https://francilessing.devs.dev/sitemap.xml
```

Assets: `/apply-kit.html`, `/assets/style.css`, `/assets/main.js`,
`/assets/og-cover.png` → todos HTTP 200. `.env.local` y `.vercel/project.json`
→ 404 (no expuestos). `site/.vercelignore` y `.gitignore` los excluyen.

### Estructura del sitio

`python3 scripts/verify_site.py` → `RESULTADO: OK` (referencias locales OK,
tags balanceados, peso `site/` ≈ 137 KB · límite 500 KB).

## Verificación en navegador (Chrome real vía CDP)

| Ancho | `document.scrollWidth` | Overflow de elementos | Reveals pendientes | Captura |
|---|---|---|---|---|
| 1440 | 1440 (sin scroll horizontal) | 0 | 0 | `design/qa/prod-1440.png` |
| 768 | 768 | 0 | 0 | `design/qa/prod-768.png` |
| 390 | 390 | 0 | 0 | `design/qa/prod-390.png` |
| 390 apply-kit | 390 | 0 | — | `design/qa/prod-apply-kit-390.png` |

- IntersectionObserver: los 9 `[data-reveal]` pasan a `is-in` al scrollear (probado
  paso a paso con espera real). Failsafe verificado: en pestaña oculta
  (`visibilityState=hidden`) se marcan todos a los 1,2 s.
- Menú mobile a 390: `nav display: none` cerrado → click en "Menú" →
  `display: flex`, `aria-expanded=true`.
- Sin JavaScript (`Emulation.setScriptExecutionDisabled`): `html` sin clase
  `js`, nav visible (`display: flex`), reveals con `opacity: 1`, hero visible,
  `scrollWidth = 390`.
- `prefers-reduced-motion`: regla CSS global que anula animaciones y
  transiciones y deja todos los estados finales visibles.
- Fuentes cargadas en producción: Bricolage Grotesque, Public Sans, IBM Plex Mono.

## Correcciones hechas después de mirar las capturas

1. **Conector paralelo del plano (SVG):** el glifo `∥` a 22 px se veía como una
   raya roja suelta; se reemplazó por dos líneas verticales punteadas entre
   "implementador" y "auditor".
2. **Header a 768:** el nav de escritorio se partía en dos filas (Contacto caía
   abajo). El colapso a botón "Menú" se subió de 767 a **900 px**.
3. **Jerarquía en Recursos:** "Recursos para postulaciones" (h2) y "Apply kit"
   (h3) tenían el mismo tamaño (ambos `--fs-h2`); el h3 pasó a `--fs-h3`.
4. **Meta del hero a 390:** "FRANCILESSING CORP · ARGENTINA · DESDE 2026"
   envolvía a dos líneas con el cuadrito colgando; quedó "· 2026" (entra en
   una línea).
5. **Banda `[data-reveal="wipe"]` no se revelaba nunca:** el `clip-path` sobre
   el propio elemento observado hacía que IntersectionObserver lo viera con
   altura 0. El recorte pasó al hijo (`.band > .wrap`).
6. **Apply kit:** bloques apilados sin separación en "Copy-paste para
   formularios" → `.kit-block + .kit-block { margin-top: var(--sp-4) }`.
7. **og-cover.png:** regenerado 1200×630 con la marca nueva (Chrome headless
   sobre `design/og-cover.html`).

## Pendientes / riesgos

- Las fuentes Google Fonts son la única petición externa de runtime; si no
  cargan, caen a fuentes de sistema (layout estable, sin CLS crítico) pero se
  pierde el carácter tipográfico. No hay self-hosting porque el pedido permite
  Google Fonts.
- El plan visual lo revisa el coordinador sobre el sitio deployado (en este
  entorno el navegador cloud inyectaba un prefijo 🐴 en el `<title>`; curl
  confirma que el HTML servido no lo tiene).
- `design/og-cover.html` y `design/qa/og-cover.png` aparecieron sin trackear
  en el worktree durante la sesión (05:25), consistentes con los tokens del
  spec; se commitearon junto con el resto.
- El deploy es manual (`vercel --prod --yes` desde `site/`); el repo no está
  conectado a git para auto-deploy (`vercel git connect` queda pendiente si se
  quiere CI/CD).
