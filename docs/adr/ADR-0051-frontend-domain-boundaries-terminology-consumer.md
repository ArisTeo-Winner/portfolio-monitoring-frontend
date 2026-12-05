# ADR-0051: Límites de dominio en el frontend y el BFF: la terminología se consume, no se convierte en cajón de sastre

**Status:** Accepted (2026-12-04) tras converger con el backend sobre ADR-0049/0050 (ver "Convergencia"). F1 implementada sin commit.
**Date:** 2026-12-04
**Deciders:** Dueño del producto · Frontend
**Relacionado:** [[ADR-0049]] (Terminology Service), [[ADR-0050]] (límites de dominio del backend; este ADR es su contraparte), [[ADR-0048]] (i18n), [[ADR-0010]] (moneda de presentación), [[ADR-0011]] (splits)

> La numeración se comparte con el backend. El 0051 está libre en los dos repositorios (verificado el 2026-12-04).

## Context

El ADR-0050 decidió en el backend que `terminology` es **lenguaje y no hechos**. Cada espacio `fin.<espacio>` tiene un dueño de significado. Reference Data, Corporate Actions, Market Data y, en el futuro, SEC Filings se quedan en sus módulos.

El frontend tiene sus propias formas de romper ese límite, aunque el backend lo cumpla:

1. **`/api/terminology` como proxy genérico.** Es tentador pasarle "lo que falte": nombres de bolsa, estado del mercado, eventos corporativos. Así acabaría siendo un `/api/metadata` que agrega todo.
2. **`features/terminology` como almacén global.** Si el módulo empieza a importar `transactions`, `marketdata` o `portfolio` para "resolver" etiquetas, queda acoplado a todas las features y todas dependen de él.
3. **Tres fuentes para el mismo texto.** El catálogo de next-intl (ADR-0048), el paquete de terminología y un `switch` en un componente pueden nombrar el mismo concepto de tres formas. Es justo la deuda que motivó el ADR-0049.
4. **Mapas de enums centralizados.** Un archivo `labels.ts` con todos los `TransactionType`, `CorporateActionType` y `AssetClass` repite, del lado del cliente, el cajón de sastre que el ADR-0050 D3 prohíbe.

Lo que ya está construido:

- `features/terminology` (contrato vendorizado, tipos generados, Zod desde el JSON Schema);
- un cliente BFF con caché ETag y single-flight;
- la ruta `/api/terminology`;
- snapshot de build.

Ninguna pantalla lo consume todavía, así que es el momento de fijar el límite antes de que exista el primer consumidor.

## Decision

### D1. Tres fuentes de texto, un dueño cada una

| Qué se muestra | Ejemplo | Fuente | Dueño |
|---|---|---|---|
| Texto de interfaz | "Guardar", "Reintentar", "Sin transacciones", menú, errores controlados | Catálogos next-intl (`messages/*.json`) | Frontend (ADR-0048) |
| Nombre o definición de un concepto financiero | "Ganancia no realizada" y su tooltip | Paquete de terminología (`fin.*`) | `terminology` (lenguaje) + dueño del espacio (significado), ADR-0050 D2 |
| Valor o hecho | "GOOGL", "Bolsa Mexicana de Valores", "Split 20:1 del 2022-07-15", "Mercado cerrado" | API del módulo dueño del hecho | `asset`, `marketdata`, `transaction`, `portfolio` |

La prueba es la misma de ADR-0050 D1. Si cambia porque cambió el mercado, el usuario o un proveedor, es un **hecho**, y viene de su API. Si es el nombre de una idea financiera, es **terminología**. Todo lo demás es **texto de interfaz**.

Un concepto financiero que ya está en el paquete no se duplica en `messages/*.json`. Mientras una pantalla no haya migrado, conserva su clave de catálogo. Cuando migra, la clave se borra en el mismo PR. El respaldo cuando el servicio cae es el snapshot de build (ADR-0049), **nunca** el catálogo.

### D2. Una familia de rutas BFF por contexto acotado; sin agregador genérico

```text
/api/terminology/*   → solo GET /api/v1/terminology y /concepts/{id} (contrato v1)
/api/marketdata/*    → precios, calendario, eventos corporativos (dueño: marketdata)
/api/portfolio/*     → posiciones, rendimiento (dueño: portfolio)
/api/me/*            → usuario y preferencias (dueño: user)
/api/filings/*       → solo cuando exista el módulo filings (ADR-0050 D6/F4)
```

- `/api/terminology` acepta solo los parámetros del contrato v1. La allowlist ya está implementada y lo que sobra devuelve 400. No se le agregan endpoints de otros dominios.
- **No se crea** `/api/metadata`, `/api/reference` ni `/api/lookup`. Si una pantalla necesita datos de varios contextos, la composición ocurre en el server component o en el hook de la feature, que hace las llamadas en paralelo. No ocurre en una ruta que conozca todos los dominios.
- Cada ruta BFF elige su política de caché según la volatilidad del dato:
  - terminología: 300 s + ETag;
  - calendario: horas;
  - precios: segundos o sin caché.

  Una política única para "todo lo de referencia" mezclaría volatilidades incompatibles.

### D3. La correspondencia código → concepto llega del dueño; el frontend no mantiene mapas

*(Enmendado por la convergencia C1. La versión propuesta tenía un `terminology-map.ts` por feature; se descartó porque duplicaba la correspondencia del backend y las dos copias acabarían desalineándose.)*

- El enum del módulo dueño expone `conceptId()` en el backend, y su DTO serializa el ID al lado del código con la convención `<campo>ConceptId`. Ejemplo: `{ "type": "SPLIT", "typeConceptId": "fin.corporateAction.split" }`. El cambio es aditivo y solo aplica a los códigos que se muestran.
- La prueba de que cada código tiene un concepto servible vive en el dueño (ADR-0050 D3), una sola vez.
- El frontend pasa ese `typeConceptId` a `label()`, `short()` o `definition()`. `features/terminology` no conoce ningún enum de negocio.
- **Tipo `ConceptId` (C2).** El backend publica `docs/contracts/terminology/terminology-concepts.v1.json`, generado y comparado contra el catálogo sembrado. A partir de él se genera la unión literal de los IDs `approved | deprecated`. Los `retired`, con su `replacedBy`, sirven para manejar el 410. Mientras el archivo no exista, `ConceptId` es `` `fin.${string}` ``.
- Un ID desconocido resuelve a `undefined` y la pantalla muestra su respaldo ("—"). Nunca se muestra el ID crudo ni una clave del catálogo de UI.

### D4. Funciones de aptitud en el frontend

1. **Dependencia de un solo sentido (ESLint `no-restricted-imports` por carpeta):**
   - `src/features/terminology/**` solo importa de `@/lib/**`, de sí mismo, de `zod` y del contrato vendorizado. Nunca de otra feature.
   - El resto de las features importa solo la API pública de `@/features/terminology`. No importa `server/**` ni `generated/**` desde componentes cliente.
2. **Allowlist de la ruta:** las pruebas de `src/app/api/terminology/__tests__/route.test.ts` ya fijan que `region`, `level` y cualquier parámetro desconocido devuelven 400. Ampliar la ruta exige cambiar esas pruebas, y ese diff es el que se revisa.
3. **Sin duplicados entre fuentes:** `i18n:check` gana una regla. Una clave de catálogo marcada como migrada a un `fin.*` no puede volver a aparecer.
4. **Contrato vendorizado intocable:** `contracts/terminology/**` y `generated/**` solo cambian con `npm run terminology:contract`. Un cambio de major (v2) es otra carpeta y otro cliente, nunca una edición del v1. Cuando el backend publique `SHA256SUMS` (S2), el sync y el CI verifican las sumas de los 3 artefactos. Eso detecta desalineación o edición accidental, no autenticidad.
5. **Presupuesto (C3):** `terminology:snapshot` falla si un paquete pasa de 300 conceptos o de 100 KB gzip. Son las mismas cifras de `TerminologyApiIT.everyBundleFitsTheBudget` y se cambian allí primero.

### D6. Seguridad del consumo

| # | Regla | Dónde se aplica |
|---|---|---|
| S1 | `label`, `short`, `definition` y `computation.method` son texto plano. Se renderizan como nodos de texto de React. | `react/no-danger` es error en todo el repo; el backend rechaza `<` y `>` con CHECK en la base |
| S3 | La terminología es pública y no depende de la identidad. El navegador llama al BFF sin bearer y con `credentials: "omit"`, y el BFF llama al servicio sin `Authorization` ni cookies. Por eso las respuestas pueden llevar `Cache-Control: public`. | `api/get-terminology-bundle.ts`, `server/terminology-client.ts`, con sus pruebas |
| S3 | Caché acotada: la allowlist solo admite 30 contextos (2 × 3 × 5), con single-flight y respeto de Retry-After. Un cliente no puede agotar la cuota de 600/min del servicio ni inflar la memoria. | `route.ts`, `terminology-client.ts` |
| S4 | Un ID se valida con `^fin(\.[a-z][A-Za-z]*)+$` y un máximo de 100 caracteres antes de buscarlo o de armar una URL. El backend responde 400 `TERMINOLOGY_INVALID_CONCEPT_ID`. | `isConceptId` |
| S4 | Se toleran errores que no son problem+json, como un 400 en HTML del contenedor: no se parsean ni se registran. | `terminology-client.ts` |
| S5 | Solo se propagan `errorCode` conocidos. El `traceId` va al log del servidor y nunca a la UI. | `contract.ts`, `route.ts` |
| S6 | Si el servicio deja de ser público, el BFF usa la credencial firmada de ADR-0038. Nada de lista de IPs ni API key estática, y el JWT del usuario nunca llega al servicio. | ADR-0049 D6 (backend) |

## Convergencia con ADR-0049/0050 (2026-12-04)

Acordado con la sesión del backend y aprobado por el usuario:

| Punto | Backend (ADR-0049/0050) | Frontend (este ADR) |
|---|---|---|
| C1 fuente única | Enum `conceptId()` + `<campo>ConceptId` en los DTO; prueba en el dueño | D3 consume el ID; sin mapas propios |
| C2 conceptos | `terminology-concepts.v1.json` generado + prueba de deriva | Unión `ConceptId` generada |
| C3 presupuesto | ADR-0050 D7, `TerminologyApiIT` | `terminology:snapshot` |
| S1 texto plano | Contrato + migración con CHECK | `react/no-danger` |
| S2 integridad | `SHA256SUMS`, `contractVersion = info.version` | Verificación en el sync y el CI |
| S3 caché pública | Confirmado: sin Vary por identidad, ruta `permitAll` | Sin credenciales en ninguno de los dos saltos |
| S4 ID | Validación antes del caso de uso, 400 problem+json | `isConceptId`; tolera un 400 que no sea JSON |
| S5 errores | Manejador general: 500 `TERMINOLOGY_INTERNAL_ERROR` | Solo `errorCode` conocidos |
| S6 credencial | ADR-0049 D6 | Sin cambio hasta que el servicio deje de ser público |

### D5. Escala por contexto, con un patrón reutilizable y no un módulo central

Cada integración nueva con un contexto del backend (por ejemplo `filings` el día que exista) repite el patrón del ADR-0049 en **su propia feature**:

- contrato vendorizado;
- tipos generados;
- validación Zod en el borde;
- cliente BFF con caché y respaldo propios;
- ruta BFF propia.

La lógica de caché ETag, single-flight y Retry-After se extrae a `@/lib/http/cached-upstream.ts` **cuando haya un segundo consumidor real**, no antes. Es infraestructura sin conocimiento de dominio. `features/terminology` la usaría igual que las demás features, sin volverse dueño de ella.

## Options Considered

### Opción A: BFF de "reference data" agregado (`/api/reference`)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja al inicio, alta después |
| Costo | Bajo al inicio |
| Escalabilidad | Mala: una sola caché y un solo punto de fallo para datos de volatilidad distinta |
| Familiaridad del equipo | Alta |

**Pros:** una sola llamada por pantalla y un solo cliente.
**Contras:** reproduce en el cliente el cajón de sastre que el ADR-0050 prohíbe en el servidor. Mezcla políticas de caché. Cualquier cambio de un dominio toca la ruta de todos.

### Opción B: rutas BFF por contexto y terminología como lenguaje publicado (elegida)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Media: más rutas, cada una pequeña |
| Costo | Bajo: el patrón ya existe en `features/terminology` |
| Escalabilidad | Buena: cada contexto escala, falla y se cachea por separado |
| Familiaridad del equipo | Alta: es la estructura actual de `src/app/api` |

**Pros:** los límites del frontend coinciden con los del backend (ADR-0050). Las pruebas detectan el deslizamiento en el PR. El fallo de un contexto no tumba los demás.
**Contras:** una pantalla compuesta hace varias llamadas, en paralelo y desde el servidor. Mostrar un código nuevo exige su concepto en el backend y su `*ConceptId` en el DTO del dueño.

### Opción C: gateway GraphQL / federación

| Dimensión | Evaluación |
|---|---|
| Complejidad | Alta |
| Costo | Alto: esquema federado, nueva infraestructura, nuevas competencias |
| Escalabilidad | Muy buena a gran escala |
| Familiaridad del equipo | Baja |

**Pros:** composición declarativa entre contextos.
**Contras:** es prematuro para un monolito modular con un solo frontend. Puede revisarse si aparecen varios clientes (móvil, terceros) con necesidades de composición distintas. La Opción B no lo impide, porque los límites por contexto son los mismos que usaría una federación.

## Trade-off Analysis

La decisión cambia la comodidad de "una llamada para todo" por **aislamiento**: de caché, de fallos y de propiedad. En finanzas los datos de referencia tienen volatilidades muy distintas:

- una etiqueta cambia en meses;
- un calendario, en días;
- un precio, en segundos.

Un agregador obliga a cachear todo con la política del dato más volátil, o a servir datos viejos del más estable. Las rutas por contexto lo evitan, y su costo (varias llamadas en paralelo desde el servidor) es bajo con React Server Components.

## Consequences

**Más fácil**

- Saber dónde va un texto nuevo: D1 lo responde con una sola pregunta.
- Agregar un contexto nuevo (`filings`) sin tocar los existentes.
- Revisar PRs: las funciones de aptitud de D4 marcan el diff exacto que amplía un límite.

**Más difícil**

- Mostrar un código nuevo pide su concepto en `terminology` y su `*ConceptId` en el DTO del dueño (D3). Es deliberado: hay una sola fuente.
- Migrar etiquetas financieras del catálogo al paquete se hace por familia de pantallas, y cada PR borra sus claves.

**A revisar**

- Opción C, si aparecen varios clientes.
- La extracción de `cached-upstream` (D5), cuando haya un segundo consumidor.

## Action Items

1. [x] F1: regla `no-restricted-imports` de D4.1 + `boundaries.test.ts` (terminología no importa otras features) + `react/no-danger`.
2. [x] F1: API pública: `useTerminology` (cliente), `server/get-terminology` (server components), `createTermLookup`, `isConceptId`, tipo `ConceptId`; transporte sin credenciales (S3) y presupuesto en el snapshot (C3).
3. [x] F2: contrato 1.1.0 vendorizado con `terminology-concepts.v1.json` + `SHA256SUMS`.
   - El sync verifica las sumas del origen antes de copiar y vuelve a verificarlas después.
   - El sync genera `generated/concept-ids.ts`: la unión `ConceptId` de los conceptos approved y deprecated, los mapas de deprecated y retired, y `TERMINOLOGY_CONTRACT_VERSION`.
   - `contract-integrity.test.ts` lo verifica en CI.
   - `.gitattributes` (`eol=lf`) y `.prettierignore` protegen los bytes.
   - `isConceptIdFormat` valida el patrón (S4) e `isConceptId` valida que el concepto sea servible (C2).
   - Se absorben los errorCode `TERMINOLOGY_INVALID_CONCEPT_ID` y `TERMINOLOGY_INTERNAL_ERROR`.
4. [x] F2: snapshot real, 6 contextos 1.1.0, generado desde el backend reconstruido.
5. [x] F2: primera migración: los resúmenes del dashboard y de `holdings-chart`.
   - El layout `(protected)` lee el paquete `portfolio` en el servidor y lo hidrata con `TerminologyProvider`; `useTerms("portfolio")` lo usa como `initialData`, sin petición ni parpadeo.
   - Los campos fijos usan su `ConceptId` estático, verificado por el compilador. `*ConceptId` en los DTO solo hace falta para enums (D3).
   - Se borraron 8 claves de `holdings.*`. "Método: costo promedio" pasa a `holdings.methodHint` con el concepto interpolado (`inSentence`).
   - Ningún texto visible cambió, porque las etiquetas del servicio coinciden con las anteriores.
6. [x] F2b (aprobado por el PO el 2026-12-05): cada etiqueta nombra la cifra que muestra.
   - "Invertido:" → `fin.costBasis.open` (corto: "Costo abierto:").
   - "Rendimiento:" → `fin.pnl.unrealized` ("Ganancia no realizada:").
   - "P&L" del historial → `fin.pnl.unrealized`.
   - "Total invertido" del detalle de un activo → `fin.costBasis.open`.
   - Se borraron `portfolio.invested`, `portfolio.performance`, `portfolio.pnl` y `holdings.totalInvested`.
   - Cubierto por `portfolio.spec.ts` › "Portfolio terminology (desktop pills)" (`data-testid="portfolio-open-cost-pill"` / `portfolio-unrealized-pill`).
   - Las baselines de `visual-regression.spec.ts` ya estaban desactualizadas desde antes (i18n `eaba9d0` y build de producción `458b6b0`). Regenerarlas exige la firma del revisor en el PR.
7. [ ] Regla de `i18n:check` de D4.3 y subir a Tolgee el borrado de claves (`i18n:push`).
8. [ ] F3: extraer `@/lib/http/cached-upstream.ts` cuando un segundo contexto lo necesite.
9. [ ] F4: feature `filings` solo cuando el backend cree su módulo (ADR-0050 F4).
