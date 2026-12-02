# ADR-0048: Internacionalización (i18n) del frontend — ES/EN multi-mercado

**Status:** Accepted (Phase 1 + Phase 2 slice implemented)
**Date:** 2026-11-30
**Deciders:** Dueño del producto · Frontend · Backend (GBM) para contenido localizable de API
**Relates:** ADR-0010 (presentation currency — moneda ≠ idioma, se mantienen desacoplados)

## Context

La app era **español-only y hardcodeado**: `<html lang="es">` fijo, `metadata` en un solo
idioma, ~48 puntos con `es-MX`/`toLocaleString`/`Intl.*`, y contenido MX-específico
(CETES/UDIBONO/BONDM, MXN) mezclado con el genérico. El objetivo es soportar público
internacional (ES/EN) de forma profesional, escalable y con SEO correcto (hreflang, title/
description/`lang` por idioma).

Restricciones del stack: Next.js 15 App Router (sin i18n-routing integrado), middleware ya en
uso para el nonce CSP, `force-dynamic` app-wide, React 19/RSC.

## Decision

Adoptar **`next-intl`** con **routing por sub-path (`/es`, `/en`) vía segmento `[locale]`**,
catálogos de mensajes, y **composición** del middleware de locale con el de CSP. Separar tres
ejes: **idioma de UI** (next-intl), **mercado/contenido** (CETES solo MX), y **moneda de
presentación** (ADR-0010).

## Options Considered

- **A. next-intl (elegida):** RSC-first, sub-path, helpers de metadata/hreflang, formatos ICU,
  mensajes tipados, middleware componible.
- **B. Paraglide (inlang):** zero-runtime/compile-time; más moderno pero menos convención
  App-Router llave en mano y choca con contenido dinámico.
- **C. i18next/react-i18next:** el más maduro pero orientado a cliente, fricción en RSC.
- **D. Roll-your-own:** barato al inicio, deuda técnica alta (plurales, formato, hreflang, TMS).

## Consequences

**Más fácil:** añadir idiomas = añadir `messages/{locale}.json`; SEO multi-idioma correcto;
formato centralizado; separar contenido por mercado.
**Costos:** reestructurar rutas bajo `app/[locale]/`; componer middleware; extraer textos
(incremental); tests en ambos locales.

## Implementación (estado actual)

**Fase 1 — fundamentos (hecho):**
- `next-intl@4.16.2`; `src/i18n/{routing,request,navigation}.ts`.
- `next.config.ts` con `withNextIntl`.
- Rutas movidas a `app/[locale]/`; `app/[locale]/layout.tsx` con `<html lang>` dinámico,
  `generateMetadata` por locale (title/description/hreflang).
- `src/middleware.ts`: next-intl routing **+ nonce CSP** compuestos.
- Catálogos `messages/es.json` y `messages/en.json`.

**Fase 2 — slice (hecho):**
- `src/components/i18n/language-switcher.tsx` (selector ES/EN, navegación locale-aware).
- Landing (`demo-dashboard.tsx`) con header + hero extraídos a `landing`/`common`.

Verificado: `/` → 307 `/es`; `/es` y `/en` con `lang` y title por locale; nonce CSP vivo;
hreflang; switcher cambia idioma en vivo; lint + typecheck + 375 tests en verde.

## Action Items (pendientes)

1. [ ] Extraer el resto de strings de la UI (dashboard, settings, transactions, auth-dialog…).
2. [ ] Centralizar formato (fecha/moneda/número) migrando los ~48 usos de `es-MX`/`toLocaleString`.
3. [ ] Cambiar `next/link` y `next/navigation` → `@/i18n/navigation` dentro de rutas localizadas.
4. [ ] `not-found` por locale + tests Playwright en `/es` y `/en`.
5. [ ] Capa de **mercado** (CETES solo MX) desacoplada de idioma y moneda (ADR-0010).
6. [ ] Contenido localizable del **backend** (coordinar contrato código+locale con GBM).
7. [ ] (Futuro) TMS (Tolgee/Crowdin/Localazy) cuando crezca el volumen.
