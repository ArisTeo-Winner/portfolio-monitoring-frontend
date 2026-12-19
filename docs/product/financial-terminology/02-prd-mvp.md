# PRD — Financial Terminology Service (FTS) · MVP

**Estado:** Borrador v0.1 · **Fecha:** 2026-12-02 · **Dueño:** Dueño del producto
**Historias de usuario:** [01-user-stories-mvp.md](./01-user-stories-mvp.md)
**Relaciona:** ADR-0048 (i18n next-intl) · ADR-0010 (moneda de presentación)

---

## 1. Problem Statement

La interfaz mezcla idiomas y nombres para un mismo concepto financiero (p. ej. `Overview` /
`Vista Consolidada`, `COST BASIS` / `Costo base`, "wallet" / "portafolio" en la misma vista),
y las traducciones literales pueden asignar a una cifra un término que en el país del usuario
significa otra cosa (costo promedio contable ≠ costo fiscal en México).

**Origen:** riesgo detectado en revisión de UI, **no** respaldado aún por quejas de usuarios,
tickets ni pruebas de uso. Por eso el MVP incluye una línea base medible y una validación
ligera con usuarios (§6) antes de escalar el alcance.

**Costo de no resolverlo:** pérdida de confianza en las cifras (el activo principal de un
tracker financiero), riesgo de información engañosa sobre conceptos fiscales, y deuda que crece
con cada idioma, región o módulo nuevo; corregirlo después de integrar Tolgee implica renombrar
claves ya traducidas.

## 2. Goals

| # | Objetivo | Tipo | Cómo se mide |
|---|---|---|---|
| G1 | **Un concepto = una etiqueta por contexto** en todas las pantallas del MVP | Usuario | Auditoría automática: 0 conceptos con más de una etiqueta para el mismo contexto |
| G2 | **Cero mezcla de idioma** en etiquetas financieras de las pantallas del MVP | Usuario | Test E2E en `/es` y `/en` (375×812): 0 términos del otro idioma |
| G3 | **Cero términos prohibidos** por región en producción | Negocio / riesgo | Gate de CI: 0 ocurrencias; un hallazgo bloquea el merge |
| G4 | **Comprensión**: el usuario interpreta correctamente las cifras clave | Usuario | Prueba con 5 usuarios: ≥ 4/5 explican correctamente "total invertido" y la diferencia entre ganancia realizada y no realizada |
| G5 | **Agregar un idioma o región es un cambio de datos**, no de componentes | Negocio | Añadir una región piloto (p. ej. `es-ES`) sin tocar archivos `.tsx` |

## 3. Non-Goals

| No-objetivo | Por qué |
|---|---|
| Correos, PDFs, CSV y mensajes del backend | Requieren que el servicio viva en el backend (Q3); el MVP prueba el modelo en web |
| Términos y cálculos fiscales (dominio `tax`) | Requiere validación de un especialista fiscal por país; riesgo legal si se improvisa |
| Contenido por nivel del inversor | No existe el campo en el perfil; el contrato lo soporta para no rediseñar después (P1) |
| Editor visual de conceptos | En el MVP los cambios pasan por PR revisado; un editor es prematuro con ~10 conceptos |
| Traducir todos los textos de UI | Es trabajo de next-intl/Tolgee (ADR-0048); el FTS solo gobierna **términos financieros** |

## 4. User Stories

Ver [01-user-stories-mvp.md](./01-user-stories-mvp.md) — 15 historias en 6 personas
(12 P0, 3 P1), con criterios de aceptación.

## 5. Requirements

### P0 — Must-have

| ID | Requisito | Historias | Criterios de aceptación clave |
|---|---|---|---|
| R1 | **Registro de conceptos** con ID estable, definición por idioma, descripción del cálculo, campo de datos de origen, conceptos no equivalentes y variantes por contexto | US-08 | Validación de esquema; un concepto `approved` sin término para un idioma soportado no se publica |
| R2 | **Resolución contextual** (idioma, región, tipo de activo, dominio, nivel) eligiendo la variante más específica, con cadena de respaldo determinista | US-01, 02, 03, 06 | Misma entrada → misma salida; nunca devuelve un ID ni texto vacío; cobertura de tests ≥ 90 % |
| R3 | **Términos prohibidos** por región, verificados en variantes y en catálogos de UI | US-02, 09 | Gate de CI falla ante cualquier ocurrencia |
| R4 | **Versionado** del paquete de términos con changelog legible | US-10 | Cada cambio de término aparece en el diff del PR (antes/después) |
| R5 | **Entrega cacheada**: términos resueltos en servidor, una petición por versión y contexto, último paquete válido como respaldo | US-06, 14 | 0 textos que aparezcan tras la carga; la página no se rompe si el servicio falla |
| R6 | **API para componentes** por ID de concepto, con tipado estricto | US-12 | ID inexistente = error de `typecheck` |
| R7 | **Definición consultable** junto al término | US-04 | Accesible por teclado/lector de pantalla; usable en 375×812 |
| R8 | **Lint anti-hardcode** de términos financieros en JSX y `messages/*.json` | US-13 | Error con sugerencia del concepto a usar |
| R9 | **Cambio de idioma coherente** (escritorio y móvil) | US-05 | Todos los términos visibles cambian juntos, sin salto de layout |
| R10 | **Lote inicial** de ~10 conceptos aprobados para `es-MX` y `en`, aplicado a portafolio, transacciones, gráficas y ajustes | US-01–03 | Las pantallas del MVP no contienen textos financieros fuera del FTS |

### P1 — Nice-to-have (fast follow)

| ID | Requisito | Historias |
|---|---|---|
| R11 | Variantes por nivel del inversor + preferencia en ajustes | US-07 |
| R12 | Ciclo de vida `deprecated` con `replacedBy` y aviso en build | US-11 |
| R13 | Exportar glosario (definiciones, aprobados, prohibidos) a Tolgee | US-15 |

### P2 — Future considerations (diseñar para no bloquearlas)

- **Servicio en backend** (`GET /api/v1/terminology`): el contrato del MVP debe ser idéntico para que el BFF pase a proxy sin cambiar componentes.
- **Dominio `tax`** por país con validación experta.
- **Auditoría**: registrar qué versión de términos vio un usuario en una fecha.
- **Más regiones/idiomas** como datos; **editor visual** para el responsable de terminología.

## 6. Success Metrics

**Línea base (antes de empezar):** auditar las pantallas del MVP y contar (a) etiquetas
financieras hardcodeadas, (b) etiquetas en el idioma equivocado por vista, (c) conceptos con más
de un nombre. Hoy hay 46 archivos en la lista legacy de `react/jsx-no-literals` como referencia.

### Leading (días–semanas)

| Métrica | Éxito | Stretch | Medición |
|---|---|---|---|
| % de etiquetas financieras de pantallas MVP resueltas por el FTS | 100 % | — | Lint + auditoría en CI |
| Términos prohibidos en producción | 0 | — | Gate de CI |
| Conceptos aprobados con cobertura completa `es-MX` + `en` | 100 % del lote | +1 región piloto | Validación del registro |
| Peticiones de terminología por carga de página | ≤ 1 | 0 (inline en RSC) | Network en Playwright |

### Lagging (semanas–meses)

| Métrica | Éxito | Medición | Cuándo |
|---|---|---|---|
| Comprensión de cifras clave (G4) | ≥ 4/5 usuarios | Prueba moderada de 15 min | Antes y después del MVP |
| Reportes de confusión de términos | Se mantiene en ~0 | Etiqueta "terminología" en soporte/feedback (crear) | Mensual, 1 trimestre |
| Costo de agregar una región | Sin cambios en `.tsx` | Revisión del PR piloto | Al agregar la primera región |

## 7. Open Questions

| # | Pregunta | Quién | ¿Bloquea? |
|---|---|---|---|
| Q1 | ~~¿Qué calcula el backend en `costBasis` y P&L?~~ **Resuelta (§7.1)** | Backend | — |
| Q2 | ~~¿"Ganancia histórica" y "Ganancia total" son el mismo concepto?~~ **Resuelta (§7.1)**: no | Producto / Backend | — |
| Q8 | ¿El % de ganancia debe dividirse entre el total comprado histórico (actual) o entre el costo de las posiciones abiertas? | Producto / Finanzas | No — pero define la definición del concepto |
| Q3 | ~~¿Dónde vive el servicio: este repo (BFF) o Spring Boot?~~ **Resuelta (2026-12-03):** Spring Boot (Epic D1, ADR-0049 del backend). El BFF solo valida y reenvía | Dueño del producto / Backend | — |
| Q4 | ¿Quién aprueba conceptos (responsable de terminología)? | Dueño del producto | No |
| Q5 | ¿Se agrega "nivel del inversor" al perfil? ¿Cuántos niveles? | Producto / Backend | No (P1) |
| Q6 | ¿Término para renta fija fuera de MX? | Producto / Finanzas | No |
| Q7 | ¿Con qué 5 usuarios se hace la prueba de comprensión? | Producto / Diseño | No |

### 7.1 Respuestas a Q1/Q2 (revisión de código, 2026-12-02)

Fuente: backend `crypto-portfolio-monitoring` (`PortfolioService`, `AcbEngine`,
`PortfolioSummaryResponse`) y frontend (`holdings-chart.tsx`, `holding-history-chart.tsx`,
`portfolio-summary.types.ts`). La API en vivo no se consultó (401 sin sesión).

**Conceptos que el backend calcula realmente:**

| Concepto (ID propuesto) | Campo | Cálculo real |
|---|---|---|
| `fin.invested.cumulative` | `summary.costBasis` / `holdings-performance.costBasis` | Σ efectivo de **todas** las compras (comisiones incluidas, ADR-0045 D3), **incluye posiciones ya vendidas**. Sin ajuste por inflación. En moneda de presentación |
| `fin.costBasis.open` | `entry.totalInvested` (Σ en el frontend) | Costo de las unidades que aún se tienen, por costo promedio ponderado, comisiones incluidas |
| `fin.pnl.unrealized` | `entry.totalProfitLoss` · `summary.unrealizedPnl` | Valor actual − costo de la posición abierta |
| `fin.pnl.realized` | `summary.realizedPnl` · `/me/portfolio/realized` | Efectivo de venta − costo promedio de compra × unidades vendidas (el endpoint `/realized` también admite FIFO) |
| `fin.pnl.allTime` (plusvalía) | `summary.allTimeProfit` | Realizada + no realizada |
| `fin.income.dividendsNet` | `summary.dividendIncome` | Σ dividendos netos (bruto − retención) |
| `fin.return.total` | `summary.totalReturn` | Plusvalía + dividendos netos; % sobre `fin.invested.cumulative` |

**Q1 — `costBasis` no es "costo promedio" ni "costo fiscal":** es el **total comprado
histórico**. No hay ajuste inflacionario (así que nunca puede llamarse "costo fiscal" en MX).

**Q2 — No son el mismo concepto, y hoy la UI los cruza:**

1. `holdings-chart.tsx`: si no llega el resumen del backend, el titular dice **"Ganancia
   histórica"** y la tarjeta **"Ganancia total"**, pero ambos muestran Σ `entry.totalProfitLoss`,
   que es **solo ganancia no realizada**. El backend llama `allTimeProfit` a realizada + no
   realizada. → Misma cifra con dos nombres, y un nombre que corresponde a otra cifra.
2. La tarjeta **"Costo base"** con subtítulo **"Costo promedio"** muestra `summary.costBasis`
   (total comprado histórico) cuando hay resumen, y Σ `entry.totalInvested` (costo abierto)
   cuando no. → Una sola etiqueta para dos conceptos distintos según la disponibilidad de datos.
3. `holding-history-chart.tsx`: "Ganancia histórica" por activo = ganancia **no realizada** de
   esa posición (texto hardcodeado).

**Impacto en el lote inicial (R10):** se reemplaza "costo base/costo promedio" por dos
conceptos (`fin.invested.cumulative` y `fin.costBasis.open`), y "ganancia histórica" deja de
ser un concepto: se usa `fin.pnl.unrealized` o `fin.pnl.allTime` según la cifra. "Costo
promedio" queda como nombre del **método** (`fin.method.averageCost`), no de una cifra.

## 8. Timeline Considerations

- **Sin fecha límite dura** conocida.
- **Dependencias:** Q1/Q2 resueltas (§7.1); Q3 resuelta: la entrega se implementa en Spring Boot. La extracción del "lote de inglés" pendiente (ADR-0048 #1) debe esperar al lote de conceptos para no renombrar claves después. La integración de Tolgee (R13) va **después** del registro.

| Fase | Contenido | Requisitos | Depende de |
|---|---|---|---|
| 0 | Línea base + prueba de comprensión inicial | §6 | Q7 |
| 1 | Núcleo: registro, resolución, versionado (ADR-0049, repo backend `crypto-portfolio-monitoring`) | R1, R2, R4 | — |
| 2 | Entrega: caché, API de componentes, definición | R5, R6, R7, R9 | Fase 1 |
| 3 | Candados: prohibidos + lint anti-hardcode | R3, R8 | Fase 1 |
| 4 | Migración de pantallas MVP | R10 | Fases 1–3 |
| 5 | Fast follow: nivel, deprecación, glosario Tolgee | R11–R13 | Q5 |
