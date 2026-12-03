# Frontend Data Requirements Specification (FDRS) — Terminología financiera · v1

**Estado:** Borrador v0.1 · **Fecha:** 2026-12-03 · **Dueño:** Frontend
**Consumidor:** `crypto-portfolio-monitoring-frontend` (Next.js 15, BFF + RSC)
**Proveedor:** `crypto-portfolio-monitoring` (Spring Boot, PostgreSQL, Redis)
**Relaciona:** [PRD FTS](./02-prd-mvp.md) · [Historias](./01-user-stories-mvp.md) · ADR-0010 · ADR-0014 · ADR-0048

> **Qué es este documento.** Declara, desde el lado consumidor, **qué datos necesita el
> frontend del backend, con qué significado y con qué garantías**. No diseña la implementación
> del backend; define el contrato que el frontend dará por hecho. Cada requisito tiene un ID
> (`FDR-xx`) para trazarlo en tickets, ADRs y tests de contrato.
>
> **Alcance v1:** lo necesario para el MVP del Financial Terminology Service (FTS). Un FDRS de
> otros dominios (transacciones, mercado, dividendos) se escribe aparte con esta misma plantilla.

---

## 1. Problem Statement

Hoy el frontend **infiere** el significado de campos financieros a partir de su nombre y de
comentarios en tipos TypeScript. La revisión del 2026-12-02 (PRD §7.1) demostró el costo:
`costBasis` significa "total comprado histórico" y se mostraba como "costo promedio";
`totalProfitLoss` es ganancia **no realizada** y se mostraba como "ganancia total". No existe
un contrato escrito de semántica, ni un origen para los términos financieros, ni datos de
contexto (nivel del inversor) que el FTS requiere. Sin este documento, cada pantalla nueva
repite la inferencia y el riesgo de mostrar cifras con etiquetas incorrectas.

## 2. Goals

| # | Objetivo | Cómo se verifica |
|---|---|---|
| G1 | **Cero inferencia semántica**: cada campo financiero que el frontend etiqueta tiene definición escrita y aceptada por backend | 100 % de campos de §6 con estado "Acordado" |
| G2 | **Contrato de terminología estable** consumible sin cambios en componentes al migrar BFF → Spring Boot | Tests de contrato del BFF pasan contra ambos orígenes |
| G3 | **Una petición de terminología por contexto y versión** | Medición en Playwright: ≤ 1 request/página |
| G4 | **Cambios de contrato detectados antes de producción** | Test de contrato en CI de ambos repos; un campo renombrado rompe el build |

## 3. Non-Goals

| No-objetivo | Por qué |
|---|---|
| Diseñar tablas, servicios o caché internos del backend | Responsabilidad del backend; aquí solo se exigen garantías observables (§7) |
| Catalogar todos los endpoints existentes | v1 cubre solo lo que el FTS y sus pantallas necesitan |
| Textos de UI traducidos desde el backend | Viven en next-intl/Tolgee (ADR-0048); el backend entrega **conceptos**, no frases |
| Mensajes de error localizados por el backend | El frontend ya localiza por `status` (`problem-details.ts`); el backend solo garantiza el formato RFC 7807 |
| Edición de conceptos vía API | Fuera del MVP; los cambios entran por migración revisada (PRD §3) |

## 4. Consumidores (historias del lado frontend)

- **FC-1** Como **pantalla de portafolio (RSC)**, necesito los términos resueltos para el contexto del usuario **en una sola respuesta cacheable**, para renderizar en servidor sin parpadeo. *(US-12, US-14)*
- **FC-2** Como **componente `<Term>`**, necesito la etiqueta, la versión corta y la definición de un concepto, para mostrar la cifra y su tooltip. *(US-04)*
- **FC-3** Como **tarjeta financiera**, necesito saber qué concepto representa cada campo numérico, para pedir el término correcto y no inferirlo del nombre del campo. *(US-01, US-02)*
- **FC-4** Como **resolución de contexto**, necesito región, moneda de presentación y nivel del inversor del perfil, para elegir la variante. *(US-02, US-07)*
- **FC-5** Como **capa de caché**, necesito una versión y un `ETag` estables, para no volver a descargar ni mostrar términos mezclados de dos versiones. *(R4, R5)*
- **FC-6** Como **pantalla en estado degradado**, necesito errores en formato conocido y una forma de seguir con la última versión válida. *(US-06)*

---

## 5. Requisitos de datos

### P0 — Must-have

#### FDR-01 · Paquete de terminología por contexto
- **Endpoint:** `GET /api/v1/terminology`
- **Query:** `locale` (BCP-47 de idioma: `es`, `en`) · `region` (ISO-3166 alfa-2, opcional) · `domain` (`portfolio` | `transactions` | `reporting`) · `assetClass` (`crypto` | `equity` | `etf` | `fixedIncome`, opcional) · `level` (`default` en v1)
- **Auth:** pública dentro de la app (no contiene datos del usuario). Debe aceptar llamadas del BFF sin token de usuario.
- **Respuesta 200:**

```json
{
  "version": "1.4.0",
  "context": { "locale": "es", "region": "MX", "domain": "portfolio", "assetClass": null, "level": "default" },
  "terms": {
    "fin.invested.cumulative": {
      "label": "Total invertido",
      "short": "Invertido",
      "definition": "Suma de lo pagado en todas tus compras, incluidas las posiciones ya vendidas.",
      "conceptVersion": "1.0.0",
      "resolvedFrom": { "locale": "es", "region": null, "assetClass": null, "level": null }
    }
  }
}
```

- **Criterios de aceptación**
  - [ ] **Dado** un contexto sin variante exacta, **entonces** `resolvedFrom` indica la variante usada y `label` nunca está vacío ni es el ID.
  - [ ] Todos los conceptos `approved` aparecen en cada respuesta, para cualquier contexto soportado.
  - [ ] Un parámetro desconocido o un valor inválido responde `400` RFC 7807 (`errorCode: TERMINOLOGY_INVALID_CONTEXT`), no un paquete vacío.
  - [ ] Negativo: la respuesta no incluye conceptos `draft` ni términos `forbidden`.

#### FDR-02 · Caché y versión
- Cabeceras: `ETag: "tv-{version}-{hash}"` · `Cache-Control: public, max-age=300, stale-while-revalidate=86400` · `Vary` por los parámetros de contexto (o contexto en la URL).
- `If-None-Match` con ETag vigente → `304` sin cuerpo.
- `version` sigue semver: **major** = cambia la forma del JSON; **minor** = conceptos nuevos; **patch** = cambios de etiqueta/definición.
- [ ] Dos respuestas con la misma `version` y contexto son idénticas byte a byte.
- [ ] Publicar una versión nueva cambia el `ETag` en todas las instancias en ≤ 60 s.

#### FDR-03 · Concepto por ID (revisión y auditoría)
- **Endpoint:** `GET /api/v1/terminology/concepts/{id}` → concepto completo: definición, `computation` (método, ajuste inflacionario, campo origen), `notEquivalentTo`, todas las variantes, `status`, `replacedBy`.
- Uso: herramientas internas, tests de contrato y glosario de Tolgee; **no** se llama desde pantallas de usuario.
- [ ] `404` RFC 7807 para ID inexistente; `410` para concepto retirado, con `replacedBy`.

#### FDR-04 · Semántica de campos financieros (contrato de significado)
El backend acepta como contrato la definición de cada campo de §6 y su concepto asociado. Un
cambio de significado de un campo existente **es un cambio incompatible** y requiere campo nuevo
o versión de API, aunque el tipo no cambie.
- [ ] Cada campo de §6 tiene estado "Acordado" firmado por backend.
- [ ] El OpenAPI del backend incluye la descripción de §6 en cada propiedad.

#### FDR-05 · Exponer el desglose que hoy el frontend deriva
`PortfolioSummaryResponse` ya incluye `realizedPnl` y `unrealizedPnl` en el backend, pero el
frontend los declara opcionales y los deriva si faltan (`holdings-chart.tsx`, `TotalReturnCard`).
- [ ] El backend garantiza ambos campos como **no nulos** cuando el portafolio tiene transacciones.
- [ ] Añadir `openCostBasis` (costo de posiciones abiertas, costo promedio ponderado, comisiones incluidas) al resumen, para que el frontend no lo sume desde `entries`.
- Al cumplirse, el frontend elimina las ramas de derivación local.

#### FDR-06 · Errores
- Todas las respuestas de error en RFC 7807 con `status`, `title`, `errorCode`, `traceId` (formato actual del backend).
- `5xx` y timeouts: el frontend usa la última versión en caché (BFF) y no bloquea la pantalla; el backend no debe devolver `200` con paquete parcial.
- [ ] Ningún error expone stack traces ni nombres de tablas (CLAUDE.md §6).

### P1 — Nice-to-have

| ID | Requisito | Habilita |
|---|---|---|
| FDR-07 | Campo `investorLevel` (`beginner` \| `intermediate` \| `advanced` \| `professional`, default `intermediate`) en `GET /users/me` y editable en `PATCH /users/me` | US-07, R11 |
| FDR-08 | Metadato de concepto por campo en respuestas financieras (p. ej. `"_concepts": { "costBasis": "fin.invested.cumulative" }`) para que el frontend no mantenga el mapeo a mano | FC-3, G1 |
| FDR-09 | Webhook o evento `terminology.released` para que el BFF purgue su caché sin esperar `max-age` | R5 |
| FDR-10 | Export del glosario (aprobados, definiciones, prohibidos) en formato que acepte Tolgee | US-15, R13 |

### P2 — Future considerations

- Dominio `tax` con conceptos por jurisdicción (requiere validación fiscal).
- Términos para correos, PDFs y CSV generados por el backend usando el mismo servicio.
- Consulta histórica: `GET /api/v1/terminology?version=1.2.0` para auditoría de qué vio un usuario.
- Contextos de región adicionales (`ES`, `AR`, `CO`) sin cambio de contrato.

---

## 6. Diccionario de datos financieros (contrato de significado)

Fuente: revisión de `PortfolioService`, `AcbEngine` y `PortfolioSummaryResponse` (PRD §7.1).
Todos los importes vienen en la moneda de presentación declarada en `presentation`
(`MoneyPresentation`, ADR-0010).

| Endpoint · campo | Concepto | Definición acordada | Estado |
|---|---|---|---|
| `summary.costBasis` | `fin.invested.cumulative` | Σ efectivo de todas las compras (comisiones incluidas), **incluye posiciones vendidas**, sin ajuste inflacionario | Pendiente de firma |
| `summary.openCostBasis` *(nuevo, FDR-05)* | `fin.costBasis.open` | Costo de las unidades en tenencia, costo promedio ponderado, comisiones incluidas | Propuesto |
| `entry.totalInvested` | `fin.costBasis.open` | Igual que el anterior, por posición | Pendiente de firma |
| `entry.totalProfitLoss` | `fin.pnl.unrealized` | Valor actual − costo de la posición abierta | Pendiente de firma |
| `summary.unrealizedPnl` | `fin.pnl.unrealized` | Σ `entry.totalProfitLoss` | Pendiente de firma |
| `summary.realizedPnl` | `fin.pnl.realized` | Efectivo de venta − costo promedio × unidades vendidas | Pendiente de firma |
| `summary.allTimeProfit` | `fin.pnl.allTime` | Realizada + no realizada (plusvalía) | Pendiente de firma |
| `summary.allTimeProfitPercent` | `fin.pnl.allTime` (%) | `allTimeProfit / costBasis × 100` (ver Q4) | Pendiente de firma |
| `summary.dividendIncome` | `fin.income.dividendsNet` | Σ dividendos netos (bruto − retención) | Pendiente de firma |
| `summary.totalReturn` / `totalReturnPercent` | `fin.return.total` | `allTimeProfit + dividendIncome`; % sobre `costBasis` | Pendiente de firma |
| `GET /me/portfolio/realized?method=` | `fin.method.averageCost` / `fin.method.fifo` | Método de asignación de costo usado en la cifra | Pendiente de firma |
| `users/me.country` | contexto `region` | ISO-3166 alfa-2; `null` → variante base del idioma | Pendiente de firma |

## 7. Requisitos no funcionales

| Área | Requisito |
|---|---|
| Latencia | `GET /api/v1/terminology` p95 ≤ 50 ms con caché caliente, ≤ 300 ms en frío |
| Tamaño | Paquete por contexto ≤ 30 KB sin comprimir (v1 ≈ 12 conceptos) |
| Disponibilidad | Si el endpoint falla, el frontend opera con la última versión cacheada; el backend no es punto único de fallo del render |
| Compatibilidad | Campos nuevos son aditivos; eliminar o cambiar el significado de un campo exige nueva versión major |
| Seguridad | Sin datos personales en el paquete; sin parámetros de contexto en logs con datos de usuario; CSP: el navegador nunca llama al backend de terminología directamente (pasa por BFF) |
| Observabilidad | `traceId` en errores; métricas de hit-rate de caché y de respuestas con `resolvedFrom` ≠ contexto pedido (términos faltantes) |
| Pruebas de contrato | El backend publica el JSON Schema del paquete; el frontend lo valida con Zod en el BFF y en CI |

## 8. Success Metrics

| Métrica | Éxito | Medición | Cuándo |
|---|---|---|---|
| Campos de §6 en estado "Acordado" | 100 % | Este documento | Antes de iniciar fase 2 del PRD |
| Ramas de derivación local eliminadas en el frontend (FDR-05) | 100 % | Revisión de código | Tras entrega de FDR-05 |
| Requests de terminología por carga de página | ≤ 1 | Playwright network | Continuo en CI |
| Respuestas con término de respaldo (`resolvedFrom` ≠ contexto) | < 5 % de conceptos por contexto soportado | Métrica del backend | Semanal, 1 mes |
| Roturas de contrato detectadas en CI vs en producción | 100 % en CI | Historial de incidentes | Trimestral |

## 9. Open Questions

| # | Pregunta | Quién | ¿Bloquea? |
|---|---|---|---|
| Q1 | ~~¿El servicio nace en Spring Boot o en el BFF primero? (PRD Q3)~~ **Resuelta (2026-12-03):** Spring Boot (Epic D1, ADR-0049 del backend) | Dueño del producto / Backend | — |
| Q2 | ¿Quién firma el diccionario §6 en backend? | Backend | **Sí** — FDR-04 |
| Q3 | ¿Se acepta añadir `openCostBasis` al resumen o se prefiere un endpoint aparte? | Backend | No |
| Q4 | ¿El % de ganancia se calcula sobre el total comprado histórico o sobre el costo abierto? (PRD Q8) | Producto / Finanzas | No, pero fija la definición de §6 |
| Q5 | ~~¿El endpoint de terminología debe ser público o requerir token de servicio del BFF?~~ **Resuelta (ADR-0049 del backend):** público, solo GET, sin datos del usuario; límite de 600 peticiones/min por cliente | Backend / Seguridad | — |
| Q6 | ¿Cuántos niveles de inversor y con qué nombres? (FDR-07) | Producto | No (P1) |

## 10. Timeline y dependencias

| Paso | Contenido | Depende de |
|---|---|---|
| 1 | Firma del diccionario §6 + respuesta a Q4 | Q2 |
| 2 | FDR-05 (desglose garantizado + `openCostBasis`) | Paso 1 |
| 3 | FDR-01..03, FDR-06 + JSON Schema publicado (escrito en el backend, sin desplegar) | — |
| 4 | Ruta BFF + validación Zod + tests de contrato en CI | Paso 3 |
| 5 | P1: `investorLevel`, metadato de conceptos, evento de release, export a Tolgee | Pasos 3–4 |

**Cambio de contrato:** cualquier modificación a este documento tras su aprobación se registra
en una tabla de historial al final, con fecha, FDR afectado y versión.
