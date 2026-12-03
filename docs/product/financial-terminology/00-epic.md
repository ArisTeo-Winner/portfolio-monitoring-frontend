# EPIC — Gestión de terminología financiera (FTS)

**ID:** EPIC-FT · **Product Owner:** Portfolio Monitoring · **Estado:** Propuesta para refinamiento
**Fecha:** 2026-12-03 · **Prioridad de backlog:** #1 del siguiente incremento
**Documentos hijos:** [Historias](./01-user-stories-mvp.md) · [PRD](./02-prd-mvp.md) · [FDRS](./03-fdrs-terminology.md)

---

## 1. Por qué ahora (decisión de negocio)

> **Tesis del PO:** el producto vende *confianza en las cifras*. Hoy la interfaz muestra cifras
> correctas con nombres incorrectos o en el idioma equivocado. Eso erosiona el activo principal
> del producto y cada pantalla nueva agrega más deuda.

**Deuda técnica visible hoy (evidencia, 2026-12-02/03):**

| Síntoma visible al usuario | Dónde | Severidad |
|---|---|---|
| La misma cifra se llamaba "Ganancia histórica" y "Ganancia total"; era solo ganancia **no realizada** | Portafolio · tarjetas de holdings | 🔴 Información engañosa — *corregido en `81d70f9`* |
| "Costo base / Costo promedio" mostraba el **total comprado histórico** (incluye ventas) | Portafolio · tarjeta de costo | 🔴 Información engañosa — *corregido en `81d70f9`* |
| `/en` muestra la mayoría del contenido en español ("Vista Consolidada", "Comprar", "Activos"…) | Portafolio escritorio y móvil | 🟠 Producto EN no vendible |
| `/es` muestra textos en inglés ("+ Add Transaction", "QUANTITY", "PRICE PER COIN"…) | Portafolio, modal de transacción | 🟠 Inconsistencia de marca |
| El menú de idioma estaba en español en `/en` y no existía en móvil | Shell | 🟡 Navegación — *corregido (pendiente de commit)* |
| "wallet" / "portfolio" / "portafolio" usados para el mismo concepto | Landing, onboarding, modal de creación | 🟡 Confunde a inversionistas de bolsa |

**Deuda estructural (la que genera la visible):**
- 46 archivos permitidos con textos hardcodeados (`i18nLegacyFiles`) y 37 usos de formato `es-MX`/`toLocaleString` sin centralizar.
- No existe contrato del significado de los campos financieros: el frontend los interpreta por su nombre (ver FDRS §1).
- Dos componentes con etiquetas financieras son código muerto (`charts/HoldingsChart.tsx`, `holding-history-chart.tsx`).

**Costo de esperar (cost of delay):**
1. **Riesgo de confianza/reputación:** una etiqueta fiscal o de ganancia incorrecta sobre dinero real.
2. **Bloqueo de mercado:** la versión EN no puede promocionarse a público internacional (objetivo de ADR-0048).
3. **Costo de retrabajo creciente:** integrar Tolgee *antes* de fijar conceptos y claves obliga a renombrar claves ya traducidas.
4. **Cada feature nueva** (dividendos, splits, CETES) agrega términos sin gobierno.

## 2. Objetivo de la Epic

**Resultado de negocio:** que cualquier cifra financiera del producto tenga **un nombre correcto,
consistente y en el idioma del usuario**, gobernado desde una sola fuente, para habilitar el
lanzamiento EN y escalar a nuevas regiones sin retrabajo.

### Key Results (medibles)

| KR | Métrica | Línea base | Meta MVP |
|---|---|---|---|
| KR1 | Conceptos financieros con más de una etiqueta para el mismo contexto | ≥ 2 (detectados) | **0** |
| KR2 | Textos del idioma contrario en pantallas core (`/es` y `/en`, 375×812 y escritorio) | Alto (sin medir) | **0** en portafolio, transacciones, shell |
| KR3 | Términos prohibidos por región en producción | Sin control | **0**, bloqueado en CI |
| KR4 | Comprensión de cifras clave (prueba con 5 usuarios) | Por medir | **≥ 4/5** |
| KR5 | Costo de agregar una región piloto | — | **0 archivos `.tsx` modificados** |

## 3. Alcance

### Dentro del MVP
- Pantallas core: **portafolio, transacciones, shell (nav/menús), ajustes**.
- Idiomas `es`/`en`, región `MX`/`US`, tipos de activo `crypto`/`equity`/`etf`/`fixedIncome`.
- Lote inicial de ~12 conceptos (PRD §7.1).
- Fuente de verdad única de términos + entrega cacheada + candados en CI.

### Fuera del MVP (decisión explícita del PO)
| Fuera | Motivo de negocio |
|---|---|
| Dominio fiscal (`tax`) | Requiere asesoría fiscal; riesgo legal si se improvisa |
| Contenido por nivel del inversor | Sin evidencia de demanda aún; el contrato lo soporta |
| Correos, PDFs, CSV | Menor exposición que la UI; segunda ola |
| Editor visual de conceptos | ~12 conceptos no lo justifican; PR revisado basta |
| Traducir toda la app | Solo pantallas core; el resto se migra incrementalmente |

## 4. Features y priorización (WSJF)

Escala Fibonacci relativa (1–13). **WSJF = (Valor de negocio + Criticidad temporal + Reducción de riesgo) / Tamaño.**

| # | Feature | Valor | Tiempo | Riesgo | Tamaño | **WSJF** | Release |
|---|---|---|---|---|---|---|---|
| F1 | **Contrato de significado de datos** (firma del diccionario FDRS §6, desglose garantizado) | 8 | 8 | 13 | 3 | **9.7** | R1 |
| F2 | **Glosario y convención de claves** (conceptos aprobados, prohibidos, IDs) | 8 | 13 | 8 | 3 | **9.7** | R1 |
| F3 | **Shell y pantallas core sin mezcla de idioma** (extracción + selector) | 13 | 8 | 5 | 5 | **5.2** | R1 |
| F4 | **Candados en CI** (prohibidos, anti-hardcode, paridad es/en, contrato) | 5 | 5 | 13 | 3 | **7.7** | R1 |
| F5 | **Terminology Service** (registro, resolución contextual, versión, caché, `<Term>`) | 8 | 5 | 8 | 13 | **1.6** | R2 |
| F6 | **Definiciones consultables** (tooltip accesible) | 8 | 3 | 5 | 3 | **5.3** | R2 |
| F7 | **Tolgee** (sync de UI + glosario de referencia) | 5 | 3 | 3 | 5 | **2.2** | R3 |
| F8 | **Formato centralizado** fecha/moneda/número por locale | 5 | 3 | 5 | 5 | **2.6** | R3 |

**Lectura del PO:** F1, F2 y F4 son baratos y eliminan el riesgo de información engañosa: van
primero aunque no "se vean". F3 es lo que el usuario nota. F5 es el más caro: se construye cuando
F1/F2 ya fijaron qué se va a servir, evitando construir un servicio sobre definiciones incorrectas.
F6 tiene WSJF alto pero va en R2 porque las definiciones las entrega F5; adelantarlo implicaría
hardcodear definiciones que luego habría que migrar.

## 5. Plan de releases

| Release | Objetivo de negocio | Features | Criterio de salida |
|---|---|---|---|
| **R1 — "Cifras confiables"** | Eliminar etiquetas engañosas y mezcla de idioma en lo que el usuario ve | F1, F2, F3, F4 | KR1 = 0, KR2 = 0 en core, KR3 bloqueado en CI |
| **R2 — "Una sola fuente"** | Términos servidos y versionados; definiciones visibles | F5, F6 | Pantallas core sin textos financieros fuera de `<Term>`; ≤ 1 request/página |
| **R3 — "Escalar"** | Traducción profesional y región piloto | F7, F8 | KR5 cumplido con región piloto; Tolgee en CI |

**MVP = R1 + R2.** R1 por sí solo ya se puede liberar y comunicar.

## 6. Backlog de historias

Tamaño en puntos (estimación inicial del PO, a refinar con el equipo). Trazabilidad a
historias de producto (US-xx), requisitos (Rxx) y datos (FDR-xx).

**Equipo responsable:** el primero listado **lidera** la historia y la cierra; el segundo
aporta una parte acotada (indicada entre paréntesis). Cada equipo trabaja en su propio repo:
**Frontend** = `crypto-portfolio-monitoring-frontend` · **Backend** = `crypto-portfolio-monitoring`
· **PO** = decisión o contenido de producto (sin código).

### R1 — Cifras confiables

| ID | Historia | Equipo | Feature | Traza | Pts | Estado |
|---|---|---|---|---|---|---|
| FT-01 | Como **inversionista**, quiero que la ganancia y el costo mostrados correspondan a la cifra real, para no tomar decisiones con etiquetas engañosas | Frontend | F1 | US-01, R10 | 3 | ✅ Hecho (`81d70f9`) |
| FT-02 | Como **inversionista**, quiero cambiar de idioma desde el menú en escritorio y móvil, y que el menú esté en mi idioma | Frontend | F3 | US-05, R9 | 2 | ✅ Hecho (pendiente commit) |
| FT-03 | Como **responsable de terminología**, quiero un glosario aprobado con términos preferidos y prohibidos por región, para que todos traduzcan igual | PO · Frontend (convención de claves) | F2 | US-08, US-09 | 3 | Listo para refinar |
| FT-04 | Como **inversionista**, quiero que el backend garantice el desglose realizada/no realizada y el costo abierto, para ver cifras consistentes en cualquier pantalla | Backend · Frontend (quitar derivación local) | F1 | FDR-04, FDR-05 | 5 | Bloqueada por firma backend |
| FT-05 | Como **inversionista en inglés**, quiero portafolio y transacciones completamente en inglés | Frontend | F3 | US-05, US-01 | 5 | Depende de FT-03 |
| FT-06 | Como **inversionista en español**, quiero no ver textos en inglés en el modal de transacción ni en portafolio | Frontend | F3 | US-01 | 3 | Depende de FT-03 |
| FT-07 | Como **inversionista de bolsa**, quiero que "monedero" solo aparezca al conectar un monedero cripto | Frontend | F3 | US-01 | 2 | Depende de FT-03 |
| FT-08 | Como **responsable de terminología**, quiero que un término prohibido o un texto financiero hardcodeado bloquee el merge | Frontend | F4 | US-09, US-13 | 3 | Depende de FT-03 |

**R1: 26 pts · 5 pts ya entregados** — Frontend 18 · Backend 5 · PO 3 (por equipo líder).

### R2 — Una sola fuente

| ID | Historia | Equipo | Feature | Traza | Pts |
|---|---|---|---|---|---|
| FT-09 | Como **inversionista**, quiero ver el término correcto según mi país y el tipo de activo | Backend (resolución contextual) · Frontend (`<Term>` y contexto) | F5 | US-02, US-03 | 8 |
| FT-10 | Como **inversionista**, quiero ver siempre un término legible aunque falte la traducción o falle el servicio | Frontend (caché BFF de última versión) · Backend (respaldo y errores RFC 7807) | F5 | US-06, FDR-06 | 3 |
| FT-11 | Como **responsable de terminología**, quiero publicar versiones con changelog revisable | Backend · PO (aprobación) | F5 | US-10, FDR-02 | 5 |
| FT-12 | Como **inversionista**, quiero consultar qué significa una cifra junto a ella (incl. móvil y teclado) | Frontend | F6 | US-04 | 3 |
| FT-13 | Como **inversionista**, quiero que las cifras y sus nombres carguen sin parpadeo ni retraso | Frontend (RSC + caché) · Backend (ETag/Cache-Control) | F5 | US-14 | 3 |

**R2: 22 pts** — Backend 13 · Frontend 9 (por equipo líder).

### R3 — Escalar (post-MVP)

| ID | Historia | Equipo |
|---|---|---|
| FT-14 | Glosario visible para traductores en Tolgee (US-15) | Backend (export) · Frontend (CLI de Tolgee) |
| FT-15 | Formato de números/fechas por locale | Frontend |
| FT-16 | Región piloto `es-ES` | PO (términos) · Backend (datos) |
| FT-17 | Términos por nivel del inversor (US-07) | Backend (campo de perfil) · Frontend (ajustes) · PO (contenido) |

### Vista por equipo (para planificar cada repo)

| Equipo | R1 | R2 | Primera historia sin bloqueo |
|---|---|---|---|
| **Backend** | FT-04 | FT-09, FT-11 (+ partes de FT-10, FT-13) | FT-04, en cuanto se firme FDRS §6 |
| **Frontend** | FT-01 ✅, FT-02 ✅, FT-05..08 (+ parte de FT-03, FT-04) | FT-10, FT-12, FT-13 (+ parte de FT-09) | FT-08 (candados), tras FT-03 |
| **PO** | FT-03 (9 conceptos firmados el 2026-12-03) | aprobación en FT-11 | decisiones D2–D3 y los 6 conceptos en borrador |

## 7. Definition of Ready (historia)
- [ ] Concepto(s) involucrados existen en el glosario con estado `approved`.
- [ ] Campos de datos usados tienen definición firmada (FDRS §6).
- [ ] Criterios de aceptación en Dado/Cuando/Entonces, con caso negativo.
- [ ] Pantallas afectadas listadas (incluye 375×812).

## 8. Definition of Done (historia)
- [ ] Sin textos financieros hardcodeados en archivos tocados; archivo retirado de `i18nLegacyFiles` si quedó limpio.
- [ ] Paridad de claves `es`/`en`; sin términos prohibidos.
- [ ] Verificado en `/es` y `/en`, escritorio y 375×812, **cambiando el idioma desde el menú**.
- [ ] lint, typecheck, tests y E2E xs-mobile en verde; snapshots solo con aprobación del PO.
- [ ] Revisión del PO sobre el término mostrado.

## 9. Dependencias y riesgos

| Tipo | Descripción | Mitigación | Dueño |
|---|---|---|---|
| Dependencia | Firma del diccionario de datos por backend (FDRS Q2) | Sesión de 1 h con backend; R1 avanza en F2/F3 mientras tanto | PO + Backend |
| Dependencia | ~~Decisión de dónde vive el servicio (PRD Q3)~~ Resuelta: Spring Boot (D1) | — | PO + Arquitectura |
| Riesgo | Extraer textos antes del glosario obliga a renombrar claves | FT-03 bloquea FT-05..08 | PO |
| Riesgo | Dos sesiones/equipos editando los mismos archivos | Reparto por archivos (glosario/infra vs extracción) | Tech lead |
| Riesgo | Términos fiscales mal usados | Dominio `tax` fuera del MVP; `forbidden` por región | PO |
| Riesgo | Sin evidencia de usuarios (riesgo detectado internamente) | KR4: prueba con 5 usuarios antes y después | PO + Diseño |

## 10. Decisiones pendientes del PO

| # | Decisión | Fecha objetivo |
|---|---|---|
| D1 | ~~¿El Terminology Service nace en Spring Boot o en BFF?~~ **Decidida 2026-12-03:** Spring Boot (ADR-0049 del backend) | ✅ |
| D2 | ¿% de ganancia sobre total comprado histórico o sobre costo abierto? | Antes de firmar FDRS §6 |
| D3 | ¿Quién es el responsable de terminología que aprueba conceptos? | Antes de FT-03 |
| D4 | ¿Se comunica R1 a usuarios (changelog/nota) por la corrección de etiquetas? | Al cerrar R1 |
