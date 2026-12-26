# DESIGN.md — Sistema de diseño de Francilessing Corp

Especificación vinculante para `site/index.html`, `site/apply-kit.html`,
`site/assets/style.css` y `site/assets/main.js`. Todo componente nuevo o
editado debe usar los tokens de este documento. Si algo no está acá, no se
inventa: se agrega acá primero.

Metodología: los sistemas de diseño oficiales listados abajo se usaron como
**referencia para extraer reglas concretas**, no como librerías. Hay un sistema
**base** (Apple HIG) y cada otro aporta un área puntual. Las cuatro secciones
finales de "Reglas" son el contrato de revisión.

---

## 1. Sistemas de referencia y qué se toma de cada uno

| Sistema | Rol | Qué se toma concretamente | Qué NO se toma |
|---|---|---|---|
| **Apple Human Interface Guidelines** (base) | Sistema base | Jerarquía tipográfica por tamaño/peso (no por color), claridad del layout, áreas táctiles ≥ 44 px, foco y estados visibles, `prefers-reduced-motion`, contenido legible sin JS, una acción primaria por vista. | Materiales translúcidos (glass) y SF Pro (no disponible en web abierta). |
| **Google Material Design 3** | Layout responsive | Tres puntos de corte por ancho de ventana: **compact** `< 600px`, **medium** `600–1023px`, **expanded** `≥ 1024px`. Márgenes laterales por clase de ventana y grilla que colapsa a una columna. | Elevación con sombras grandes, ripple, FAB, colores dinámicos. |
| **Microsoft Fluent 2** | Espaciado y tokens | **Base de 4 px** para la escala de espaciado y espaciado semántico nombrado por tokens (no valores sueltos). | Tipografía Segoe y radios grandes (Fluent usa 4–8 px; acá también se usan 4/8). |
| **IBM Carbon** | Espaciado y grilla | Escala de espaciado acotada y **grilla de 12 columnas con gutter fijo de 24 px**; uso de monoespaciada para anotaciones técnicas. | Tema oscuro de producto (el sitio es claro), tipografía IBM Plex Sans para display. |
| **Atlassian Design System** | Ritmo vertical | **Ritmo de 8 px** para bloques y secciones: los saltos grandes de la escala son múltiplos de 8 (16/24/32/48/64/96) y el ritmo vertical de secciones no se mezcla con medios saltos. | Bordes y superficies de la UI de producto Atlassian. |
| **Ant Design** | Dashboards / grilla amplia | **Grilla de 24 columnas** en la lógica de spans (12-col del sistema = 24-col de Ant: un bloque "7/12" es un span de 14/24) y lectura de filas tipo ficha de datos para métricas. | Componentes React, sombras y colores de marca de Ant. |

**Regla de base:** si dos sistemas se contradicen, gana **Apple HIG** para
jerarquía, accesibilidad y estados; **Fluent 2 + Atlassian** ganan para
espaciado; **Material 3** gana para breakpoints; **Carbon** para la grilla.

---

## 2. Dirección de arte (commit-sheet)

1. **Momento signature ("peak"):** el hero es un **plano técnico dibujado en
   vivo** — el diagrama del pipeline (implementador ∥ auditor → evidencia →
   producción) se traza con líneas SVG en ~1,8 s al cargar y después aparecen
   las **marcas de redline** (recuadro punteado sobre el auditor, sello
   "AUDITADO" girado). Nada más en la página compite a esa intensidad.
2. **Color:** tema **claro "papel de plano"** — fondo `oklch(0.975 0.005 245)`
   (fuera de ~0.01 de neutral, frío, no crema/hue 40–100), tinta azul-negro,
   y **un solo acento: rojo óxido de redline** `oklch(0.50 0.19 27)`. Luz
   media del fondo ≈ **0.96** en OKLCH (no es un sitio oscuro). La calidez y la
   energía viven en el acento rojo y en las anotaciones mono.
   - Por qué no es el reflejo del rubro: la primera respuesta "agencia de
     automatización con IA" es dark navy + violeta/celeste con glass; la
     segunda (evitar eso) es terminal verde menta sobre negro, que es
     exactamente la versión anterior de este sitio. La elección es **papel
     técnico claro + redlines de auditoría**: el rojo representa literalmente
     lo que hace el auditor al revisar un plano.
3. **Tipografía:** contraste de ejes **display geométrico-expandido + texto
   humanista + mono técnica**:
   - Display: **Bricolage Grotesque** (variable, con carácter; no es Inter ni
     Space Grotesk ni un serif de moda).
   - Texto: **Public Sans** (grotesca humanista, legible, no es Inter).
   - Mono/anotaciones: **IBM Plex Mono** (conecta con el origen Carbon del
     sistema y con el lenguaje de planos técnicos).
   Solo Google Fonts, con `display=swap` y fallbacks de sistema.
4. **Grid break (lo que rompe la simetría):**
   - El **plano del hero se desborda** del contenedor hasta el borde derecho de
     la ventana en ≥ 1024px (`margin-right: calc(50% - 50vw)`).
   - El **proyecto 2 (Sistema multiagente) es una banda full-bleed** azul-plano
     (`--blueprint`) que interrumpe las filas claras.
5. **Presupuesto de movimiento (≤ 3 familias, sin listener de scroll):**
   1. Trazado SVG del hero al cargar (una vez, ~1,8 s, solo `stroke-dashoffset`,
      `opacity` y `transform`).
   2. Revelados por `IntersectionObserver` **variados por tipo**
      (`["rise"]` texto 16 px, `["rule"]` regla que se dibuja con `scaleX`,
      `["wipe"]` recorte `clip-path` para la banda oscura). Nunca hay contenido
      oculto sin JS.
   3. Micro-interacciones de foco/hover (100–160 ms): botones, links, chips.
6. **Reflex check:**
   - (a) Reflejo de primer orden del rubro: dark mode, gradiente violeta→azul,
     glassmorphism, fila de métricas gigantes con gradiente.
   - (b) Reflejo de segundo orden: terminal hacker verde menta sobre casi negro
     (la versión v1 de este sitio).
   - (c) Desviación elegida: **papel técnico claro, tinta azul-plano y redline
     rojo óxido**, con un plano dibujado como pieza central.
7. **House tells rotos deliberadamente:**
   - No hay fondo casi negro: el sitio es claro (L 0.975).
   - No hay acento ámbar/ácido: el acento es rojo óxido de auditoría.
   - No hay etiqueta mono de "servicio" arriba de cada sección: como máximo una
     línea meta en el hero y anotaciones técnicas dentro de figuras.
   - No hay wordmark-como-hero: el hero lo lidera un titular tipográfico con
     subrayado redline, no el nombre de la marca.

---

## 3. Tokens

### 3.1 Color (OKLCH; hex de referencia calculado con la fórmula oficial OKLCH→sRGB)

| Token | OKLCH | Hex ref. | Uso |
|---|---|---|---|
| `--paper` | `oklch(0.975 0.005 245)` | `#f4f7fa` | Fondo de página |
| `--surface` | `oklch(0.995 0.002 245)` | `#fcfeff` | Hoja/plano del hero, bloques elevados |
| `--sunken` | `oklch(0.945 0.006 245)` | `#eaedf1` | Banda alterna, bloques de código, chips |
| `--ink` | `oklch(0.235 0.025 260)` | `#171e2a` | Texto principal y títulos |
| `--ink-2` | `oklch(0.430 0.020 260)` | `#49505b` | Texto secundario/muted |
| `--line` | `oklch(0.860 0.008 255)` | `#cdd1d6` | Bordes de 1 px, reglas |
| `--line-strong` | `oklch(0.700 0.010 255)` | `#9a9fa5` | Bordes de controles en hover/énfasis |
| `--accent` | `oklch(0.500 0.190 27)` | `#b7191c` | Acento único (redline): links, botón primario, marcas |
| `--accent-hover` | `oklch(0.440 0.180 27)` | `#9e000d` | Hover/pressed del acento |
| `--accent-soft` | `oklch(0.945 0.030 27)` | `#ffe6e2` | Fondo de selección/nota de auditoría |
| `--blueprint` | `oklch(0.270 0.035 260)` | `#1c2738` | Banda oscura full-bleed |
| `--bp-line` | `oklch(0.400 0.030 260)` | `#3e4858` | Bordes sobre `--blueprint` |
| `--bp-ink` | `oklch(0.960 0.006 245)` | `#eff2f6` | Texto sobre `--blueprint` |
| `--bp-ink-2` | `oklch(0.810 0.015 250)` | `#bac2ca` | Texto secundario sobre `--blueprint` |
| `--bp-accent` | `oklch(0.780 0.140 30)` | `#ff9381` | Acento sobre `--blueprint` |

Contraste WCAG 2.1 medido (script de verificación OKLCH→sRGB, todos los pares
que se usan en el sitio):

| Par | Ratio | Mínimo | Estado |
|---|---|---|---|
| `--ink` sobre `--paper` | 15,52:1 | 4,5 | OK |
| `--ink-2` sobre `--paper` | 7,54:1 | 4,5 | OK |
| `--accent` sobre `--paper` | 6,17:1 | 4,5 | OK |
| `--ink-2` sobre `--sunken` | 6,91:1 | 4,5 | OK |
| `--accent` sobre `--sunken` | 5,64:1 | 4,5 | OK |
| `--accent` sobre `--accent-soft` | 5,56:1 | 4,5 | OK |
| blanco sobre `--accent` (botón) | 6,62:1 | 4,5 | OK |
| blanco sobre `--accent-hover` | 8,51:1 | 4,5 | OK |
| `--bp-ink` sobre `--blueprint` | 13,43:1 | 4,5 | OK |
| `--bp-ink-2` sobre `--blueprint` | 8,36:1 | 4,5 | OK |
| `--bp-accent` sobre `--blueprint` | 6,99:1 | 4,5 | OK |

Reglas de color: nada de gradientes (ni de texto ni de fondo), nada de
`backdrop-filter`, el acento nunca es texto sobre `--surface` del mismo tono
sin verificar; estados disabled usarían `--line-strong` sobre `--sunken`.

### 3.2 Espaciado — UNA sola escala, base 4/8 px

Tomada de Fluent 2 (base 4) + Atlassian (ritmo 8). **No existe otro espaciado
en el CSS:** ni `rem` sueltos, ni `em` para márgenes/paddings/gaps, ni valores
arbitrarios. Márgenes con `auto` y `clamp()` sobre tokens están permitidos;
cualquier número fuera de esta lista es un error de revisión.

| Token | Valor | Paso |
|---|---|---|
| `--sp-1` | `4px` | 1 |
| `--sp-2` | `8px` | 2 |
| `--sp-3` | `12px` | 3 |
| `--sp-4` | `16px` | 4 |
| `--sp-5` | `24px` | 6 |
| `--sp-6` | `32px` | 8 |
| `--sp-7` | `48px` | 12 |
| `--sp-8` | `64px` | 16 |
| `--sp-9` | `96px` | 24 |

**REGLA ESCRITA (no mezclar escalas de espaciado):** todo margen, padding, gap
y separación vertical usa exclusivamente los tokens `--sp-1 … --sp-9`. Prohibido
mezclar esta escala con `rem`/`em` sueltos (p. ej. `1.25rem`, `0.9em`), con la
escala de Tailwind o con valores "a ojo". Un cambio de espaciado se hace
cambiando el token, nunca un número.

Uso vertical estándar:

| Contexto | Token |
|---|---|
| Ritmo vertical de sección (`padding-block`) | `clamp(var(--sp-6), 5vw, var(--sp-8))` |
| Hero y bandas (`padding-block`) | `clamp(var(--sp-7), 7vw, var(--sp-9))` |
| Título de sección → intro | `--sp-3` |
| Intro → contenido | `--sp-6` |
| Título de bloque → párrafo | `--sp-2` |
| Párrafos entre sí | `--sp-4` |
| Gutter de grilla | `--sp-5` (24 px, Carbon) |
| Margen lateral de página | `clamp(var(--sp-4), 4vw, var(--sp-7))` |
| Padding interno de bloque | `--sp-5` / `--sp-6` |

### 3.3 Tipografía

| Token | Valor | Uso |
|---|---|---|
| `--font-display` | `"Bricolage Grotesque", "Arial Narrow", sans-serif` | h1, h2, wordmark, cifras de ficha |
| `--font-text` | `"Public Sans", system-ui, -apple-system, sans-serif` | body, párrafos, botones |
| `--font-mono` | `"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace` | anotaciones, diagramas, chips, datos, `pre` |

Familia de fuente como variable; se cargan pesos 400/600 (texto) y 400/600/700
(display) + 400/500/600 (mono) por una sola request de Google Fonts.

| Token | `clamp()` | Peso | Tracking | Line-height |
|---|---|---|---|---|
| `--fs-display` | `clamp(2.5rem, 5.2vw, 4.25rem)` | 700 | `-0.03em` | 1.02 |
| `--fs-h2` | `clamp(1.75rem, 3.2vw, 2.5rem)` | 600 | `-0.02em` | 1.1 |
| `--fs-h3` | `1.25rem` | 600 | `-0.01em` | 1.25 |
| `--fs-contact` | `clamp(1.25rem, 3.2vw, 2.25rem)` | 700 | `-0.02em` | 1.15 |
| `--fs-lead` | `clamp(1.125rem, 1.5vw, 1.3125rem)` | 400 | `0` | 1.55 |
| `--fs-body` | `1.0625rem` | 400 | `0` | 1.65 |
| `--fs-small` | `0.9375rem` | 400 | `0` | 1.55 |
| `--fs-mono` | `0.8125rem` | 400 | `0.01em` | 1.6 |

El `--fs-display` es un hero tipográfico deliberado (exento del techo de 6rem;
su máximo 4,25rem queda por debajo igual). Medida de línea de párrafos:
`max-width: 68ch` (rango 65–75ch). Display `letter-spacing` ≥ −0.04em.
Etiquetas mono en SVG: unidades ≥ 14 con `viewBox` 600×460 para que en 390 px
no bajen de ~11 px renderizados; alternativa: ancho mínimo 300 px.

### 3.4 Grilla y breakpoints

- Contenedor: `--max: 1200px`, 12 columnas lógicas (Ant 24 → span = cols×2),
  gutter `--sp-5` (24 px), margen lateral `clamp(--sp-4, 4vw, --sp-7)`.
- Breakpoints (Material 3):
  - **compact** `< 600px`: 1 columna, padding de sección reducido.
  - **medium** `600–1023px`: 2 columnas máximo por bloque, hero apilado.
  - **expanded** `≥ 1024px`: grilla completa (6/6, 7/5, 8/4), plano del hero
    con bleed derecho, navegación horizontal.
- Sin JS el menú mobile queda abierto/visible (el toggle solo oculta si hay
  JS: `html.js`). El nav horizontal colapsa a botón "Menú" por debajo de
  **900 px** (dentro de medium) porque en 768 px los seis destinos no entran
  en una fila sin partir el header.

### 3.5 Radios, bordes, sombras

| Token | Valor | Uso |
|---|---|---|
| `--r-1` | `4px` | Bloques, chips, inputs |
| `--r-2` | `8px` | Botones, la hoja del plano |
| `--r-pill` | `999px` | Píldoras de estado (×, no se usa si no hace falta) |
| `--bw` | `1px` | Todos los bordes |
| `--sh-1` | `0 1px 2px oklch(0.235 0.025 260 / 0.08)` | Hoja del plano, bloques |
| `--sh-2` | `0 12px 32px oklch(0.235 0.025 260 / 0.10)` | Solo la hoja del hero |

Sin `box-shadow` decorativo fuera de estos dos; sin bordes laterales de color
(`border-left` > 1px) — prohibido como acento.

### 3.6 Movimiento

| Token | Valor |
|---|---|
| `--dur-fast` | `120ms` |
| `--dur-med` | `240ms` |
| `--dur-slow` | `480ms` |
| `--dur-draw` | `1100ms` |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` |
| `--ease-inout` | `cubic-bezier(0.65, 0, 0.35, 1)` |

Los revelados usan `IntersectionObserver` y traen un failsafe: si la pestaña
está oculta (`document.visibilityState === "hidden"`, p. ej. precarga en
segundo plano) a los 1,2 s se marcan todos como visibles, porque los
navegadores no entregan IntersectionObserver en pestañas sin render.
El `wipe` se aplica al hijo del elemento observado: un target con
`clip-path: inset(0 0 100% 0)` sobre sí mismo no intersecta nunca.

Reglas: solo `transform`, `opacity`, `clip-path`, `stroke-dashoffset`; nunca
`transition: all` (siempre propiedades listadas); sin `ease-in` en UI; sin
`window` scroll listener (solo `IntersectionObserver`); sin `scale(0)`
(entradas desde `scale(0.95)` + opacity); stagger 60 ms; duración de botón
120 ms, hover de link 120 ms, reveal 480 ms. `prefers-reduced-motion: reduce`
muestra directamente el estado final (plano dibujado completo, secciones
visibles, sin transiciones).

---

## 4. Componentes y estados

| Componente | Variantes / estados |
|---|---|
| **Botón** `.btn` | Primario (fondo `--accent`, texto blanco), fantasma (borde `--line-strong`, texto `--ink`). Estados: hover (`--accent-hover` / `--sunken`), `:focus-visible` (outline 2px `--accent`, offset 2px), `:active` (translateY 1px), disabled no usado. Altura mínima 44 px en touch. |
| **Link inline** | `--accent`, subrayado 1 px, offset 3 px; hover `--accent-hover`; focus visible con outline. |
| **Link de nav** | `--ink-2`; hover/focus `--ink` + regla inferior; `aria-current="page"` no usado en one-page. |
| **Nav mobile** | Botón toggle `aria-expanded`; sin JS el nav queda visible. |
| **Hoja de plano** (hero) | SVG con `role="img"` + `<title>`/`<desc>`, patrón de puntos, cajas de nodo, marcador de flecha, sello. |
| **Bloque de propuesta** | Regla superior `--line`, título h3, párrafo, variante visual (flujo mono / chips / chips). |
| **Ficha de proyecto** | Variante clara (fila 5/7) y variante invertida sobre `--blueprint` full-bleed. |
| **Tabla de datos** (`dl`) | `dt` mono `--ink-2`, `dd` `--ink`, filas regladas con `--line`. |
| **Bloque `pre`** (apply-kit) | Fondo `--sunken`, borde `--line`, `--r-1`, `white-space: pre-wrap`, mono `--fs-small`, botón "Copiar" solo con JS. |
| **Chip** | Mono `--fs-mono`, fondo `--sunken`, borde `--line`, `--r-1`, padding `--sp-1 --sp-3`. |
| **Footer** | Regla superior, 3 zonas, `--ink-2` `--fs-small`. |
| **Skip link** | Visible al foco, salta a `#contenido`. |

Foco visible global: `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`.

---

## 5. Reglas de revisión (contract)

1. **Una sola escala de espaciado:** todos los paddings/margins/gaps salen de
   `--sp-1 … --sp-9` (o `clamp()` entre tokens). Cero `rem`/`em` de espaciado
   sueltos, cero px arbitrarios.
2. **Un solo acento y contraste ≥ 4,5:1** en todo texto (tabla §3.1).
3. **Accesibilidad:** `lang="es"`, skip link, foco visible, navegable por
   teclado, `prefers-reduced-motion`, `role="img"` con texto alterno en el SVG,
   contenido legible con JS apagado (los reveals solo mejoran un estado visible
   por defecto: el estado inicial oculto se aplica únicamente con `html.js.reveals`).
4. **Anti-slop (auteur, lista "Banned" respetada):** sin gradientes de texto, sin
   glass por defecto, sin grilla de tarjetas idénticas, sin kicker por sección
   (máximo una línea meta en el hero), sin numeración decorativa 01/02/03,
   sin Inter/Space Grotesk/Instrument Serif, sin violeta→azul, sin fondo crema,
   sin mismo fade en todas las secciones (revelados variados), sin
   `transition: all`, sin `scroll` listener, sin `scale(0)`, sin bento vacío,
   sin copy "Revolutionize/Seamless/Elevate", sin bordes laterales de color,
   máx. una marquee (cero en este sitio).
5. **Responsive real** en 390 / 768 / 1440: sin scroll horizontal, sin texto
   cortado, sin secciones vacías; el plano del hero se ve completo en 390.
6. **Contenido real:** sistema multiagente con auditor independiente, Social
   CRM con datos locales (9.378 contactos · 32.882 sesiones · 237.227 mensajes),
   automatización con n8n/AWS/Cloudflare, GitHub `cesarfrancilessing-maker`,
   email `cesar.francilessing@gmail.com`, apply kit. Sin métricas, clientes ni
   testimonios inventados. Español es-AR.
7. **Dominio único:** canonical, `og:url`, `og:image`, `sitemap.xml` y
   `robots.txt` apuntan a `https://francilessing.devs.dev/`.
