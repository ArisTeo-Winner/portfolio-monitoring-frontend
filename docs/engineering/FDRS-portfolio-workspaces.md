# FDRS: Integración de Portfolio Workspaces (requisitos de datos del frontend para el backend)

- **Estado:** Contrato recibido del backend el 2026-12-10 (`docs/contracts/portfolio-workspaces.openapi.yaml` en el repositorio del backend); el frontend ya alineó sus tipos y mocks con él
- **Fecha:** 2026-12-07
- **Audiencia:** sesión de backend (Spring Boot), QA de contrato
- **Relacionados:** ADR-0052 (portafolios como espacios de trabajo), ADR-0010 (moneda de presentación), ADR-0014 (rendimiento total), ADR-0051 (fronteras de dominio)
- **Estado del frontend:** F2 terminado detrás de `NEXT_PUBLIC_FF_PORTFOLIO_WORKSPACES`: lista, crear, editar, eliminar/deshacer, reordenar y contexto activo en la URL. Todas las cifras siguen siendo consolidadas, porque ninguna consulta acepta todavía un portafolio. Este documento define lo que el frontend necesita para F3.

---

## 1. Propósito y alcance

ADR-0052 decide el modelo: un portafolio es un agregado con nombre libre, toda transacción pertenece a uno solo y Overview es virtual. Este documento traduce esa decisión en **qué datos necesita cada pantalla, con qué forma y con qué garantías**, para que el backend pueda cerrar el contrato OpenAPI sin adivinar el uso.

**Dentro del alcance:**
- el alcance por portafolio de todas las consultas que hoy alimentan Portfolio, Detalle de posición, Dashboard y Transacciones;
- los campos nuevos que la interfaz muestra;
- el alta de transacciones e importaciones con portafolio destino;
- los códigos de error y las invariantes de consistencia.

**Fuera del alcance:**
- el CRUD de `/me/portfolios` en sí, ya especificado en ADR-0052 §3.1 (aquí solo se piden campos adicionales);
- mover transacciones entre portafolios (P1, ADR-0052 R9);
- las cotizaciones de mercado, que no dependen del portafolio.

Los requisitos llevan el identificador **FDR-nn** y una prioridad: **P0** bloquea F3, **P1** puede llegar después.

---

## 2. Convenciones comunes (aplican a todo FDR)

### 2.1 Parámetro de alcance

| Regla | Detalle |
|---|---|
| Nombre | `portfolioId` en el query string. El frontend usa `?portfolio=` en sus propias URLs; hacia la API siempre envía `portfolioId`. |
| Valores | Un UUID de un portafolio del usuario, o el literal `overview`. |
| Omitido | Equivale a `overview` **durante la transición** (hasta F4), para no romper clientes viejos. En F4 se puede volver obligatorio. |
| Valor inválido | Ni UUID ni `overview` (por ejemplo `STOCK`, que hoy se interpreta como tipo de activo): `400 PORTFOLIO_SCOPE_INVALID`. **Se deja de interpretar un tipo de activo como alcance.** |
| Ajeno o eliminado | Portafolio de otro usuario, inexistente o en borrado lógico: `404 PORTFOLIO_NOT_FOUND` (nunca 403, R10). El frontend redirige a Overview con un aviso. |
| Filtros por tipo de activo | `assetTypes` y `assetSymbol` siguen existiendo como **filtros dentro del alcance**, nunca como alcance. |

### 2.2 Eco del alcance en la respuesta (P0)

Toda respuesta acotada incluye el alcance que el servidor resolvió:

```json
"scope": { "kind": "PORTFOLIO", "portfolioId": "6f1c…" }
"scope": { "kind": "OVERVIEW", "portfolioId": null }
```

**Por qué:** el usuario cambia de portafolio más rápido de lo que llegan las respuestas. React Query guarda cada respuesta bajo la clave de su alcance, y el eco permite descartar una respuesta que no corresponde, sin depender del orden de llegada. También deja en evidencia en las pruebas de contrato si el servidor ignoró el parámetro.

Para los endpoints que hoy responden un arreglo desnudo (`/me/portfolio`, `/me/transactions`, `/me/dividends`) se acepta cualquiera de dos opciones; el backend elige una y la fija en el OpenAPI:
- **(a)** el encabezado `X-Portfolio-Scope: overview | <uuid>`, expuesto en `Access-Control-Expose-Headers`;
- **(b)** envolver la respuesta en `{ scope, items }` bajo `/v2` o con un parámetro de versión.

El frontend recomienda **(a)**, porque no rompe la forma actual.

### 2.3 Moneda (ADR-0010)

Toda respuesta con montos incluye el sobre `presentation` (`baseCurrency`, `displayCurrency`, `fxRate`, `rateProvider`, `rateAsOf`), igual que hoy. Dentro de una misma respuesta **todos los montos están en `displayCurrency`**. Esto también aplica a las series de los gráficos (ver FDR-08).

### 2.4 Errores

ProblemDetails con un `errorCode` estable. El frontend traduce el código a un mensaje controlado y nunca muestra `detail` ni trazas. Códigos que este documento introduce o reutiliza:

| HTTP | `errorCode` | Cuándo | Qué hace la interfaz |
|---|---|---|---|
| 400 | `PORTFOLIO_SCOPE_INVALID` | `portfolioId` mal formado o un tipo de activo | No debería ocurrir; se registra como error del cliente |
| 400 | `PORTFOLIO_REQUIRED` | Alta de transacción o importación sin `portfolioId` | Pide el destino en el modal |
| 404 | `PORTFOLIO_NOT_FOUND` | Portafolio ajeno, inexistente o eliminado | Redirige a Overview con aviso |
| 404 | `PORTFOLIO_ENTRY_NOT_FOUND` | El instrumento no tiene posición **en ese alcance** | "No tienes BIMBOA en «Crypto»", con enlace a Overview |
| 422 | `INSUFFICIENT_POSITION` | Venta o transferencia de salida mayor a lo que hay **en ese portafolio** (aunque Overview tenga suficiente) | Error en línea en el campo cantidad, con el disponible del portafolio |
| 409 | `PORTFOLIO_NAME_TAKEN`, `PORTFOLIO_LIMIT_REACHED`, `PORTFOLIO_LAST_ONE` | Ya definidos en ADR-0052 | Ya implementado en F2 |

`PORTFOLIO_ENTRY_NOT_FOUND` debe ser distinto de `PORTFOLIO_NOT_FOUND`: uno significa "el portafolio no existe" (redirigir) y el otro "existe, pero no contiene ese activo" (quedarse y explicar).

### 2.5 Seguridad y caché

- Todas las consultas filtran por el `user_id` del token (R10). Las pruebas IDOR se agregan a `security.spec.ts`.
- `Cache-Control: private` en todas. Un `ETag` por alcance es bienvenido (P1).
- No se exponen identificadores internos innecesarios: el `userId` que hoy viaja en `PortfolioEntry` no lo usa la interfaz y puede retirarse.

---

## 3. Mapa de pantallas a datos

| Pantalla | Qué muestra | Requisitos |
|---|---|---|
| Panel de portafolios (todas las páginas de Portfolio) | Overview y cada portafolio con su valor | FDR-01, FDR-02, FDR-03 |
| Portfolio: lista de posiciones | Posiciones, distribución, gráfico de valor, rendimiento total | FDR-04, FDR-05, FDR-06, FDR-07 |
| Portfolio: pestañas Dividendos e Historial | Dividendos y transacciones del alcance | FDR-07, FDR-09 |
| Detalle de posición `/portfolio/[symbol]` | Posición, gráfico de la posición, marcadores, transacciones del activo | FDR-08, FDR-09 |
| Modal "Agregar transacción" | Destino, disponible para vender, edición | FDR-10, FDR-11, FDR-12, FDR-13 |
| Importar estado de cuenta (GBM, DriveWealth) | Destino del job | FDR-14 |
| Diálogo "Eliminar portafolio" | Impacto: número de transacciones | FDR-02 |
| Dashboard | Resumen y gráfico del alcance activo | FDR-05, FDR-06 |
| Encabezado global "Total balance" | Valor consolidado | FDR-03 (ver §6, decisión D1) |

---

## 4. Requisitos

### FDR-01 · Totales por portafolio en la lista (P0)

`GET /me/portfolios` ya está definido. Hoy `summary` viaja en `null` y el panel muestra "Sin totales aún". Se pide llenarlo:

```json
{
  "id": "6f1c…", "name": "Crypto", "…": "…",
  "summary": {
    "marketValue": 981.09,
    "currency": "USD",
    "change24hPercent": 1.42,
    "unrealizedPnlPercent": 42.58
  }
}
```

| Campo | Tipo | Requerido | Uso |
|---|---|---|---|
| `marketValue` | number | Sí | Valor bajo el nombre en el panel |
| `currency` | string ISO 4217 | Sí | Igual a `presentation.displayCurrency` |
| `change24hPercent` | number \| null | P1 | Cambio del día (null si no hay precio previo) |
| `unrealizedPnlPercent` | number \| null | P1 | G/P no realizada en %, la que hoy muestra el panel viejo |

- Un portafolio **excluido** de Overview también trae su `summary`: sigue visible y navegable.
- Un portafolio sin posiciones trae `marketValue: 0`, no `null`. El `null` queda reservado para "el backend no puede calcularlo".
- Los porcentajes vienen en unidades de porcentaje (`42.58` = 42.58 %), como en ADR-0014.

### FDR-02 · Campos adicionales del portafolio (P0)

| Campo | Tipo | Uso |
|---|---|---|
| `transactionCount` | integer | Diálogo de eliminación: "Se eliminarán 12 transacciones" (ADR-0052 §6.4). Con 0 no se pide escribir el nombre. |
| `positionCount` | integer | Texto secundario opcional ("3 activos") |

Pueden venir en la lista o solo en `GET /me/portfolios/{id}`; lo que importa es que el diálogo los tenga antes de confirmar.

### FDR-03 · Total de Overview en la misma llamada (P0)

La lista debe traer también el total de Overview, para que el panel se dibuje con una sola llamada:

```json
{
  "items": [ … ],
  "overview": { "marketValue": 344.95, "currency": "USD", "includedCount": 2, "totalCount": 3 },
  "presentation": { … }
}
```

`overview.marketValue` cumple la invariante I1 (§5). El frontend deja de sumar en el cliente: hoy calcula el total de Overview con su propio tipo de cambio (`computePortfolioTotals`), y por eso puede diferir del servidor.

### FDR-04 · Posiciones por alcance (P0)

`GET /me/portfolio?portfolioId=<uuid|overview>`

- **En un portafolio:** las posiciones de ese portafolio, con su costo promedio propio (R6).
- **En Overview:** **una fila por instrumento** que agrega los portafolios incluidos, con costo promedio ponderado (R7). No una fila por portafolio.
- **Campo nuevo, solo en Overview:** `portfolios[]`, el desglose por portafolio de esa posición:

```json
{
  "assetSymbol": "BTC", "assetType": "CRYPTO",
  "totalQuantity": "0.012", "averagePricePerUnit": "64000.00", "currentValue": "1095.00", "…": "…",
  "portfolios": [
    { "portfolioId": "6f1c…", "quantity": "0.007", "marketValue": "638.75" },
    { "portfolioId": "a913…", "quantity": "0.005", "marketValue": "456.25" }
  ]
}
```

Uso: la tarjeta móvil de Overview muestra en qué portafolios está la posición (ADR-0052 §4.6), y el detalle muestra "En tus portafolios" cuando hay 2 o más. El frontend resuelve el nombre con la lista de FDR-01: el backend envía solo `portfolioId`. En un portafolio concreto, `portfolios` se omite o va vacío.

Montos y cantidades viajan como número JSON (el backend serializa `BigDecimal` como número, y así ha sido siempre). La versión anterior de este documento decía que viajaban como string: era un error, tomado del tipo del frontend, que ya se corrigió. El desglose `portfolios[]` debe usar el mismo tipo numérico que el resto de la posición.

### FDR-05 · Resumen y rendimiento total por alcance (P0)

`GET /me/portfolio/summary?portfolioId=…`: misma forma que hoy (`PortfolioSummaryResponse`), acotada.

- `realizedPnl` y `unrealizedPnl` pasan a ser **requeridos** (hoy son opcionales y el frontend deriva el realizado restando). Con alcance por portafolio, derivar en el cliente da resultados incorrectos si una venta ocurrió en otro portafolio.
- En Overview: suma de los portafolios incluidos. Los dividendos y el P&L realizado de un portafolio excluido no cuentan.

### FDR-06 · Series de valor por alcance (P0)

| Endpoint | Cambio |
|---|---|
| `GET /me/portfolio/history?range=…&portfolioId=…` | Acotado. `assetTypes` sigue como filtro dentro del alcance. |
| `GET /me/portfolio/{scope}/holdings-performance` | `{scope}` acepta un UUID o `overview`. `STOCK`, `CRYPTO`, etc. responden `400 PORTFOLIO_SCOPE_INVALID`. |

- En Overview, la serie es la suma punto a punto de las series de los portafolios incluidos, con los mismos timestamps.
- El último punto de la serie coincide con `marketValue` del alcance (I2).

### FDR-07 · Dividendos y P&L realizado por alcance (P0)

`GET /me/dividends?portfolioId=…` y el endpoint de P&L realizado: acotados. Cada dividendo incluye `portfolioId`, para mostrar el portafolio en Overview.

### FDR-08 · Detalle de posición por alcance (P0)

**Posición:** `GET /me/portfolio/{symbol}?portfolioId=…`

| Alcance | Respuesta |
|---|---|
| Portafolio con esa posición | La posición en ese portafolio |
| Portafolio sin esa posición | `404 PORTFOLIO_ENTRY_NOT_FOUND` |
| Overview | La posición consolidada, con `portfolios[]` como en FDR-04 |

**Gráfico y marcadores de la posición:** `GET /me/portfolio/assets/{symbol}/history?range=…&portfolioId=…` y `…/markers?range=…&portfolioId=…`

- El valor de la posición en el tiempo y los marcadores de compra/venta dependen del portafolio: en "Crypto" solo aparecen las compras hechas en "Crypto".
- **Defecto observado que este requisito debe cerrar:** en el detalle de BIMBOA el eje del gráfico muestra valores de ~$920 a ~$1,160 mientras el precio actual es $3.82 USD. La respuesta de la serie debe declarar su moneda y qué representa (precio por unidad o valor de la posición) en `meta`:

```json
"meta": { "measure": "POSITION_VALUE", "currency": "USD", "scope": { "kind": "PORTFOLIO", "portfolioId": "6f1c…" } }
```

`measure` ∈ `POSITION_VALUE | UNIT_PRICE`. Todos los puntos están en `meta.currency`, que es la misma moneda de presentación que el resto de la pantalla.

**Precio de referencia (P1):** `lastPrice`, `lastPriceAsOf` y `change24hPercent` del instrumento en la respuesta de la posición. Hoy el frontend calcula el precio como `currentValue / totalQuantity`, que no es el precio de mercado cuando hay redondeo o la posición está cerrada.

### FDR-09 · Transacciones por alcance (P0)

`GET /me/transactions?portfolioId=…&assetSymbol=…&transactionType=…`

- Acotado. `assetSymbol` y `transactionType` siguen como filtros.
- Cada transacción incluye `portfolioId` (en todos los alcances), para mostrar el portafolio en Overview y para editarla en su portafolio.
- Las transacciones de un portafolio en borrado lógico no aparecen en ningún alcance.
- El proxy del BFF (`/api/me/transactions`) reenvía el parámetro sin cambios. Ese ajuste lo hace el frontend.

### FDR-10 · Disponible para vender (P1)

Para el modal de venta en un portafolio: la cantidad disponible de ese instrumento **en ese portafolio**. Puede salir de FDR-08 (`totalQuantity` de la posición acotada) sin un endpoint nuevo. El requisito es que `INSUFFICIENT_POSITION` (§2.4) se evalúe contra el portafolio y traiga el disponible en `extensions.available`.

### FDR-11 · Alta de transacciones con destino (P0)

`POST /me/transactions/{buy|sell|transfer|dividend}`: el cuerpo agrega `portfolioId` (UUID, **requerido**).

| Caso | Respuesta |
|---|---|
| Falta `portfolioId` | `400 PORTFOLIO_REQUIRED` |
| `portfolioId` = `overview` | `400 PORTFOLIO_SCOPE_INVALID` (R5: Overview no recibe transacciones) |
| Ajeno o eliminado | `404 PORTFOLIO_NOT_FOUND` |
| Venta sin posición suficiente en ese portafolio | `422 INSUFFICIENT_POSITION` |
| Éxito | `201`; la respuesta incluye `portfolioId` |

Durante la transición (flag apagado) el frontend no envía `portfolioId`. El backend puede asignar el predeterminado mientras el campo sea opcional, pero debe ser una regla temporal explícita en el OpenAPI, con fecha de retiro en F4.

### FDR-12 · Edición de transacciones (P0)

`PUT /me/transactions/{id}` **no cambia** el portafolio: si el cuerpo trae un `portfolioId` distinto del actual, responde `400`. Cambiar de portafolio es "mover" (P1, R9), con su propio endpoint y su recálculo.

### FDR-13 · Recalcular después de escribir (P0)

Una alta, edición o eliminación de transacción cambia el portafolio afectado **y** Overview. El frontend invalida esas dos claves (no todas). Para eso, la respuesta de escritura debe incluir el `portfolioId` afectado (FDR-11), y las lecturas inmediatamente posteriores ya deben reflejar el cambio (consistencia de lectura tras escritura, sin colas asíncronas que dejen el total viejo).

### FDR-14 · Importaciones con destino (P0)

- `POST /me/broker/gbm/import`, `…/statements` y `…/drivewealth-confirmations`: agregan el campo multipart `portfolioId` (requerido).
- La respuesta del job y `GET …/import-jobs/{id}` incluyen `portfolioId`.
- Un job no puede cambiar de destino a mitad de camino. Si el portafolio se elimina mientras el job corre, el job termina en `FAILED` con `PORTFOLIO_NOT_FOUND`.

### FDR-15 · Último portafolio activo (P1)

ADR-0052 §8.2 pide recordar el último contexto en el servidor.

- Lectura: `lastActivePortfolioId` (UUID \| `"overview"` \| null) en `GET /users/me`.
- Escritura: `PUT /me/portfolios/last-active` `{ "portfolioId": "<uuid|overview>" }` → `204`. Es una escritura en segundo plano: el frontend no espera la respuesta para cambiar de contexto, y un fallo no se muestra.
- Si apunta a un portafolio eliminado, `GET /users/me` devuelve `null` en ese campo.

---

## 5. Invariantes de consistencia (criterios de aceptación)

Hoy la misma pantalla muestra rendimientos distintos para el mismo dinero (+48.33 % en el encabezado y +47.53 % en el panel). Estas invariantes evitan que pase con varios portafolios. Todas se verifican con pruebas de contrato, con una tolerancia de 0.01 en la moneda de presentación:

| # | Invariante |
|---|---|
| I1 | `overview.marketValue` (FDR-03) = Σ `summary.marketValue` de los portafolios con `includeInOverview = true`. |
| I2 | Para cada alcance: Σ `currentValue` de FDR-04 = `marketValue` del alcance = último punto de FDR-06. |
| I3 | Para cada posición de Overview: Σ `portfolios[].quantity` = `totalQuantity`, y Σ `portfolios[].marketValue` = `currentValue`. |
| I4 | Un mismo porcentaje se calcula con **una sola fórmula** en todos los endpoints (summary, holdings-performance, lista). Si son conceptos distintos (G/P no realizada contra rendimiento total), llevan nombres distintos. |
| I5 | Excluir un portafolio de Overview cambia solo los totales de Overview; los del portafolio quedan igual. |
| I6 | Una respuesta acotada a un portafolio nunca contiene datos de otro portafolio (prueba con dos portafolios que tienen el mismo instrumento a costos distintos, ADR-0052 CU-05). |
| I7 | Todos los montos de una respuesta están en `presentation.displayCurrency`. |

---

## 6. Decisiones del frontend que el backend debe conocer

| # | Decisión | Consecuencia para el backend |
|---|---|---|
| D1 | El "Total balance" del encabezado global siempre muestra **Overview**, sin importar el portafolio activo: es el patrimonio del usuario, no el del contexto. | Ninguna, si FDR-03 existe. |
| D2 | El frontend resuelve los nombres de portafolio con la lista (FDR-01); los demás endpoints solo envían `portfolioId`. | No hace falta agregar `portfolioName` en transacciones, dividendos ni posiciones. |
| D3 | Al cambiar de portafolio, la página mantiene los datos anteriores en pantalla mientras llegan los nuevos (`keepPreviousData`) y descarta las respuestas cuyo alcance no coincide (§2.2). | El eco del alcance es P0. |
| D4 | El detalle de una posición se abre dentro del portafolio activo y conserva `?portfolio=` (ya implementado detrás del flag). | FDR-08 debe aceptar el alcance desde el principio. |

---

## 7. Transición y compatibilidad

1. **F1 (backend):** el parámetro `portfolioId` es opcional y su ausencia equivale a Overview, así que el frontend actual (flag apagado) sigue funcionando sin cambios.
2. **F3 (frontend):** con el flag encendido, toda consulta envía `portfolioId` y toda alta envía el destino.
3. **Retiro del alcance por tipo:** desde que F1 llega a producción, `holdings-performance/STOCK` y similares responden `400 PORTFOLIO_SCOPE_INVALID`. El frontend con el flag apagado aún llama a `/{assetType}/holdings-performance`, así que este retiro se coordina con F4, o el backend mantiene el comportamiento viejo **solo** en esa ruta hasta F4.
4. **F4:** `portfolioId` pasa a ser obligatorio en las lecturas, se retira `?type=`, y la regla temporal de FDR-11 desaparece.

---

## 8. Contrato y pruebas

- **OpenAPI:** el backend publica el contrato de `/me/portfolios` y los cambios de este documento antes de implementar (F0). El frontend tiene un mock con la forma propuesta en `src/features/portfolios/mock/mock-portfolios-api.ts` y en `tests/e2e/portfolio-workspaces.spec.ts` (`mockPortfoliosBackend`). Si el contrato cambia un campo, se cambian los tres juntos.
- **Pruebas de contrato (backend):** las invariantes I1–I7, IDOR (R10), y los códigos de §2.4.
- **Pruebas del frontend (F3):** integración con MSW por alcance, E2E "BTC en dos portafolios con costos distintos" y "cambiar de portafolio acota Holdings y Transactions" (ADR-0052 §12).

---

## 9. Preguntas abiertas para backend

| # | Pregunta | ¿Bloquea? |
|---|---|---|
| B1 | Eco del alcance (§2.2) en los endpoints que hoy devuelven arreglos: ¿encabezado (recomendado) o envoltura? | Sí (F3) |
| B2 | ¿`change24hPercent` por portafolio es viable en F1, o queda P1? Requiere el precio de cierre previo de cada instrumento. | No |
| B3 | ¿El gráfico del detalle de posición (FDR-08) hoy grafica precio por unidad, valor de la posición, o otra moneda? Explica el desajuste de BIMBOA. | Sí (FDR-08) |
| B4 | La regla temporal "sin `portfolioId` → predeterminado" en altas (FDR-11): ¿se acepta, o el backend prefiere rechazar desde F1 y que el frontend envíe el destino aunque el flag esté apagado? | No |
| B5 | Retiro del alcance por tipo de activo (§7.3): ¿se mantiene el comportamiento viejo en `holdings-performance` hasta F4? | Sí (F1) |
