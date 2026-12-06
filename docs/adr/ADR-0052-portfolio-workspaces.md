# ADR-0052: Portafolios como espacios de trabajo del usuario (Portfolio Workspaces)

- **Estado:** Propuesto
- **Fecha:** 2026-12-05
- **Alcance:** frontend + backend (requiere un agregado nuevo en el backend)
- **Relacionados:** ADR-0010 (moneda de presentación), ADR-0014 (rendimiento total), ADR-0048 (i18n), ADR-0051 (fronteras de dominio, D1)
- **Referencias de producto:** CoinMarketCap Portfolio, Google Finance Portfolios, Finviz Portfolios
- **Prototipo:** artifact interactivo "Portfolio Workspaces" (privado, v3). Incluye la crítica heurística y la auditoría WCAG 2.1 AA del 2026-12-05, cuyos resultados se incorporan en §4.4, §4.6, §5.1, §6.4 y §7 (R8).

---

## 1. Contexto y problema

El componente "Mis portafolios" no es una lista de categorías ni de tipos de activo. Es un **gestor de espacios de trabajo**: cada portafolio es un contenedor independiente que el usuario crea, nombra y organiza a su criterio (estrategia, objetivo, cuenta, broker, horizonte).

### Lo que existe hoy (auditoría, diciembre 2026)

| Capa | Comportamiento actual | Problema |
|---|---|---|
| Backend `PortfolioService` | `portfolioId` en `/me/portfolio/{portfolioId}/holdings-performance` se normaliza a un **assetType** (`normalizePortfolioScope`: `STOCKS→STOCK`, `OVERVIEW→null`). | El "portafolio" es un filtro por tipo de activo, no una entidad. |
| Backend esquema | No hay tabla `portfolios`. `transactions` y `portfolio_entries` cuelgan solo de `user_id` (una posición por usuario + activo). | Imposible que BTC viva en dos portafolios distintos. |
| Front `portfolio-sidebar-data.ts` | `buildSidebarGroups` agrupa posiciones por `assetType` y deriva el nombre del código (`STOCK → "Stock"`). | El sistema **impone significado**: el grupo existe porque existe el tipo. |
| Front `local-portfolios.ts` | Preferencias (avatar, `countAsTotal`, predeterminado) en `localStorage` con clave `assetType`. | No sincroniza entre dispositivos; se pierde al limpiar el navegador; atado al tipo. |
| Front `/portfolio?type=STOCK` | El contexto activo es un tipo de activo, solo en `/portfolio`. | Dashboard, Transacciones y Reportes no conocen el portafolio activo. |

> Nota: el commit `67457fa` tradujo el nombre del grupo desde el catálogo. Es correcto para el modelo actual, pero bajo este ADR el nombre del portafolio pasa a ser **dato del usuario** y no se traduce. `useAssetTypeLabel` se conserva para lo que sí es un tipo de activo (filtros, distribución por clase de activo).

## 2. Decisión

1. **El portafolio es un agregado del backend** (`Portfolio`), propiedad de un usuario, con nombre libre. El sistema nunca interpreta el nombre.
2. **Toda transacción pertenece a exactamente un portafolio** (`transactions.portfolio_id NOT NULL`). Las posiciones y métricas se calculan **por portafolio**.
3. **Overview es una vista virtual**, no un registro: la consolidación de los portafolios con `includeInOverview = true`.
4. **El tipo de activo sigue siendo un atributo del instrumento**, útil para distribución y filtros, pero nunca un contenedor.
5. **Existe siempre un contexto activo** (`overview` o un portafolio). La URL es la fuente de verdad, y toda la app (Dashboard, Holdings, Transactions, Performance, Analytics, Reports) se acota a ese contexto.
6. Las preferencias de `localStorage` (`cpm.portfolios`, `cpm.defaultPortfolio`) se **retiran**: se importan una sola vez al backend y se borran.

```
Usuario
 └─ Overview (virtual: suma de portafolios incluidos)
     ├─ Portafolio "Crypto"        ← nombre libre; puede contener GOOG
     ├─ Portafolio "Largo Plazo"
     ├─ Portafolio "GBM"
     └─ Portafolio "Dividendos"
          └─ Transacciones → Posiciones (por portafolio + instrumento)
```

---

## 3. Arquitectura funcional

### 3.1 Backend (bounded context `portfolio`)

| Elemento | Responsabilidad |
|---|---|
| `Portfolio` (agregado) | Identidad, nombre, apariencia, orden, predeterminado, inclusión en Overview y ciclo de vida. Hace cumplir las invariantes (§7). |
| `PortfolioRepository` | Persistencia; las consultas siempre van filtradas por `user_id` (nunca por id suelto). |
| `PortfolioCommandService` | Crear, renombrar, cambiar apariencia, reordenar, marcar predeterminado, eliminar y mover transacciones. |
| `PortfolioScope` (value object) | `Overview` o `PortfolioId(uuid)`. Reemplaza el `String portfolioId` interpretado como tipo de activo. |
| Proyecciones existentes | Holdings, history, summary, realized P&L, dividends y holdings-performance reciben un `PortfolioScope`. |

**API REST (v1, bajo `/api/v1/me/portfolios`)**

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/me/portfolios` | Lista ordenada con totales ligeros (valor y cambio %) para el sidebar, en una sola llamada. |
| `POST` | `/me/portfolios` | Crear. Requiere `Idempotency-Key` (patrón V3 ya existente). |
| `PATCH` | `/me/portfolios/{id}` | Nombre, icono, color, `includeInOverview`. |
| `PUT` | `/me/portfolios/order` | Orden completo (`[id…]`). |
| `PUT` | `/me/portfolios/default` | `{ portfolioId }`. |
| `DELETE` | `/me/portfolios/{id}` | Borrado lógico del portafolio y sus transacciones (§7, R8). Responde `deletedAt`. |
| `POST` | `/me/portfolios/{id}/restore` | Deshace el borrado lógico (acción "Deshacer" del aviso, §4.4). Restaura orden, predeterminado y transacciones; Responde `409 PORTFOLIO_NAME_TAKEN` si mientras tanto se creó otro con el mismo nombre (R1), y `409 PORTFOLIO_LIMIT_REACHED` si restaurarlo supera el máximo (R2). |
| `POST` | `/me/portfolios/{id}/transactions:move` | P1: mover transacciones a otro portafolio. |

**Alcance de las consultas existentes:** se añade `?portfolioId=<uuid|overview>` a `/me/portfolio`, `/summary`, `/history`, `/me/transactions`, `/me/dividends` y `/realized-pnl`. La ruta `/{portfolioId}/holdings-performance` acepta un UUID y `overview`. Durante la transición, un valor que no sea UUID ni `overview` responde `400 PORTFOLIO_SCOPE_INVALID`. Se deja de interpretar un `assetType` como alcance.

**Alta de transacciones:** `portfolioId` pasa a ser **obligatorio** en `buy`, `sell`, `transfer` y `dividend`, y en las importaciones (GBM, DriveWealth): el job de importación recibe el portafolio destino.

### 3.2 Frontend

```
src/features/portfolios/            ← feature nuevo (workspace manager)
  api/        portfolios.api.ts, use-portfolios.ts, use-portfolio-mutations.ts
  model/      portfolio.types.ts, portfolio.schema.ts (Zod), scope.ts
  context/    active-portfolio.tsx  (ActivePortfolioProvider, useActivePortfolio)
  components/ (ver §5)
  lib/        legacy-preferences-import.ts (migración única de localStorage)
  index.ts    API pública (ADR-0051 D4: otros features importan solo de aquí)
```

- **Fuente de verdad del contexto:** el parámetro `?portfolio=<uuid|overview>` en la URL (permite enlaces directos, atrás/adelante y pestañas independientes).
- **`ActivePortfolioProvider`** (en el layout `(protected)`) resuelve el alcance en este orden: URL → último portafolio activo del servidor (`users.last_active_portfolio_id`) → portafolio predeterminado → `overview`. Expone `{ scope, portfolio, setScope }`.
- **React Query:** toda clave incluye el alcance (`["holdings", scope]`, `["transactions", scope, filters]`…). Cambiar de portafolio no borra la caché; vuelve a una que ya está caliente, lo que da el cambio instantáneo.
- **Mutaciones:** crear, editar y eliminar actualizan `["portfolios"]` de forma optimista e invalidan solo el alcance afectado más `overview`.

---

## 4. Flujo UX

### 4.1 Navegación lateral (escritorio, ≥ lg)

```
┌──────────────────────────┐
│ ▦ Overview      $981.12  │  ← siempre primero; no editable
│ Mis portafolios (5)  ✎   │  ← ✎ entra en modo edición (reordenar / editar / eliminar)
│ ▣ Crypto  ★     $981.09  │  ← activo: fondo elevado + barra de acento + aria-current
│ ▣ Stocks        $0.03    │
│ ▣ ETFs          $0       │
│ ▣ Largo Plazo   $0       │
│ ▣ Corto Plazo   $0       │
│ ＋ Crear portafolio       │
└──────────────────────────┘
```

- Con más de 8 portafolios aparece un campo **"Buscar portafolio"** sobre la lista; la lista tiene scroll propio y la cabecera y "Crear" quedan fijas.
- ★ indica el predeterminado (también como texto accesible, "Predeterminado").
- En **móvil** (375×812), el sidebar se convierte en un **selector de contexto** en la cabecera de la página (nombre + valor + ▾) que abre una hoja inferior con la misma lista.

### 4.2 Crear portafolio (diálogo en 2 pasos)

```
[＋ Crear portafolio]
      │
      ▼
Paso 1 · Método de creación
  ┌ Agregar transacciones manualmente  (principal, enfocado por defecto) ┐
  ├ Conectar exchange          [Próximamente]  deshabilitado             ┤
  └ Importar CSV               [Próximamente]  deshabilitado             ┘
      │ elegir "Manualmente"
      ▼
Paso 2 · Crear portafolio   (← volver · ✕ cerrar)
  Nombre del portafolio  [ Portafolio manual 6     ]  (sugerido, seleccionado)
  Icono (opcional)       [avatar generado ✎]          → selector: generado / emoji
  Color (opcional)       ○○○○○○○○○○○○                 → 12 tokens de la paleta
  [ Crear portafolio ]
      │ éxito
      ▼
Se cierra el diálogo → el portafolio aparece en la lista (sin recargar)
→ se vuelve el activo → estado vacío con CTA "Agregar transacción"
→ toast "Portafolio creado"
```

### 4.3 Cambiar de portafolio

Clic en el elemento → `router.replace(?portfolio=id)` → el contexto cambia sin desmontar el shell → las secciones muestran datos en caché al instante (o un skeleton propio, nunca una página en blanco) → `PATCH` asíncrono de `last_active_portfolio_id`.

### 4.4 Editar y eliminar

- **Modo edición (✎ Editar → ✓ Listo):** cada fila muestra **un solo botón ⋮ de 44×44 px** que abre sus acciones: Subir, Bajar, Editar nombre, icono y color, Eliminar. Se descartó la fila de cuatro iconos de 32 px (en el prototipo, "Eliminar" quedaba pegado a "Editar" y era fácil tocarlo por error). Las asas de arrastre quedan como P1, siempre con Subir/Bajar como alternativa de teclado.
- **Acciones no disponibles:** se muestran deshabilitadas **con el motivo** ("Ya es el primero", "Borra la búsqueda para reordenar", "Necesitas al menos un portafolio"). Usan `aria-disabled` (no `disabled`) para que sigan siendo enfocables y el lector de pantalla las anuncie.
- **El menú ⋯ de la cabecera** (portafolio activo) ofrece Editar, Marcar como predeterminado, Incluir/Excluir de Overview y Eliminar, con las mismas reglas.
- **Eliminar:**
  1. Un diálogo destructivo muestra cuántas transacciones se borran y pide escribir el nombre si el portafolio tiene transacciones.
  2. Al confirmar, el contexto pasa al predeterminado (R4) y aparece el aviso **"«{nombre}» eliminado · [Deshacer]"**.
  3. **Deshacer** llama a `POST /restore` y devuelve el portafolio a su lugar, con sus transacciones y su estrella de predeterminado. Si el usuario estaba dentro de ese portafolio, vuelve a él. Lo creado entre eliminar y deshacer se conserva: es una restauración, no un rollback del estado.
  4. El texto del diálogo solo promete lo que la interfaz permite: "Podrás deshacerlo desde el aviso que aparece justo después". Si además se ofrece recuperación posterior (Q2), el texto la menciona y enlaza a "Eliminados recientemente".

### 4.5 Agregar transacción según el contexto

- Con un portafolio activo, la transacción va a ese portafolio (se muestra "en: Crypto" con opción de cambiarlo).
- En Overview, el modal pide elegir el portafolio destino (preseleccionado: el predeterminado).

### 4.6 Posiciones y transacciones en móvil (< sm, 640 px)

Las tablas de Holdings y Transactions se convierten en **tarjetas de dos líneas** (≤ 60 px, CLAUDE.md §5). Así ningún dato queda oculto tras un desplazamiento horizontal; en el prototipo, a 375 px la tabla escondía Valor y G/P.

```
┌──────────────────────────────────────────────┐
│ BTC  Cripto                   $1,095.00 USD  │  ← text-sm: símbolo · clase (en Overview: portafolios) | valor
│ 0.012 · prom. $64,000.00   +$327.00 ▲ 42.58% │  ← text-xs: cantidad · costo prom. | G/P no realizada
└──────────────────────────────────────────────┘
┌──────────────────────────────────────────────┐
│ BTC  Compra                     $490.00 USD  │  ← símbolo · tipo | total
│ 2026-06-05 · 0.005 × $98,000.00  Largo Plazo │  ← fecha · cantidad × precio | portafolio (solo en Overview)
└──────────────────────────────────────────────┘
```

Desde `sm` se mantiene la tabla, dentro de una región enfocable (`tabIndex=0`, `role="region"`, `aria-label`) para poder desplazarla con teclado si no cabe. Medido en el prototipo: 58 px por tarjeta y 14 px de tipografía máxima.

---

## 5. Componentes (Atomic Design)

| Nivel | Componente | Responsabilidad |
|---|---|---|
| Átomo | `PortfolioAvatar` | Icono generado (patrón determinista a partir del id y el color) o emoji; tamaños sm, md y lg; la inicial como respaldo. |
| Átomo | `ComingSoonBadge` | Etiqueta "Próximamente" (texto del catálogo). |
| Átomo | `ColorSwatch` | Muestra de color seleccionable (`role="radio"`): círculo de 36 px dentro de un área táctil de 44 px, con nombre accesible del color ("Verde", "Azul"…, del catálogo). |
| Molécula | `MenuButton` + `MenuItem` | Patrón ARIA de menú: el foco entra al abrir, ↑/↓/Inicio/Fin recorren, Esc devuelve el foco al disparador; ítems de ≥ 44 px; deshabilitados con `aria-disabled` y motivo. Posición `fixed` para no quedar recortado por la lista con scroll. Lo usan el ⋯ de la cabecera y el ⋮ de cada fila. |
| Molécula | `Toast` (con acción) | Aviso con botón opcional ("Deshacer") y botón Cerrar de 44 px. Dura 6 s; 10 s si es un error o lleva acción; se pausa al pasar el cursor o al enfocarlo (WCAG 2.2.1). |
| Molécula | `HoldingCard` / `TransactionCard` | Variante móvil (< sm) de las filas de tabla, ≤ 60 px (§4.6). |
| Molécula | `PortfolioNavItem` | Avatar, nombre, valor y cambio %; variantes `overview` y `portfolio`; estados en §6. |
| Molécula | `CreationMethodCard` | Opción del paso 1; variantes `primary` y `disabled`. |
| Molécula | `ColorPicker` / `IconPicker` | Grupos de radio accesibles sobre la paleta de tokens y emojis. |
| Molécula | `PortfolioNameField` | Input con Zod (§7), contador y error en línea. |
| Organismo | `PortfolioNav` | Sidebar: Overview, cabecera con contador, búsqueda, lista, modo edición y "Crear". |
| Organismo | `PortfolioContextSwitcher` | Equivalente móvil (botón + hoja inferior). |
| Organismo | `CreatePortfolioDialog` | Asistente de 2 pasos (método → formulario). |
| Organismo | `EditPortfolioDialog` | Reutiliza el formulario del paso 2. |
| Organismo | `DeletePortfolioDialog` | Confirmación destructiva con impacto. |
| Organismo | `PortfolioHeader` | Avatar, nombre, insignia "Predeterminado", valor y acciones (Agregar transacción, Exportar, ⋯). |
| Proveedor | `ActivePortfolioProvider` / `useActivePortfolio()` | Contexto global del alcance. |

Componentes que se **retiran**: `portfolio-sidebar-data.ts` (`buildSidebarGroups`, la agrupación por `assetType`), `local-portfolios.ts` y la creación por tipo de activo en `create-portfolio-modal.tsx`.

**Tokens:** solo los del tema Fintech Density. Los colores del portafolio son una **paleta cerrada de 12 tokens** (`--portfolio-1…12`); el usuario no puede introducir hex libres. Fila del sidebar entre 44 y 52 px; nombre en `text-sm`; valor y cambio en `text-xs`.

### 5.1 Accesibilidad (WCAG 2.1 AA)

Requisitos que salen de la auditoría del prototipo (14 hallazgos, todos corregidos en la v3). Se aplican en **ambos temas**.

**Contraste.** Valores que fallaban en el prototipo y su corrección:

| Par | Antes | Después | Requerido |
|---|---|---|---|
| Texto sobre el acento (botón principal), tema claro | 4.37 | **5.16** (acento `#0b7d52`) | 4.5 |
| Texto tenue sobre fondo gris (placeholder, ayudas), tema claro | 3.92 | **4.81** (tenue `#5d6876`) | 4.5 |
| Texto del aviso de error, tema oscuro | 2.52 (blanco sobre `#ff7a7a`) | **7.49** (token `--neg-ink` oscuro) | 4.5 |
| Borde de campos y controles secundarios (1.4.11) | 1.25–1.35 | **≥ 3.0** (token nuevo `--control`) | 3.0 |

- **Separadores y bordes de control usan tokens distintos.** Un separador puede ser tenue; el borde de un campo no.
- **Fila activa:** el fondo elevado no alcanza 3:1, así que el **indicador obligatorio es la barra de acento** (≥ 4:1). No se puede quitar.

**Áreas táctiles.**
- Mínimo **44×44 px** en todo control táctil: filas, ⋮, Editar/Listo, pestañas, Cerrar/Volver, ítems de menú, muestras de color y el botón Deshacer.
- WCAG 2.1 AA no lo exige (2.5.5 es AAA y 2.5.8 de WCAG 2.2 pide 24 px), pero es el objetivo de la política móvil del proyecto.

**Teclado y semántica.**
- **Pestañas** de la página acotada (textos del catálogo): patrón ARIA completo, con `tabpanel` asociado, *roving tabindex* y ←/→/Inicio/Fin.
- **Icono, color y Compra/Venta:** son `radiogroup` con una sola parada de Tab y flechas para elegir.
- **★ y "No suma en Overview":** `role="img"` con `aria-label` y `title`.
- **Diálogos:** el foco queda atrapado dentro, se devuelve al cerrar, y Esc cierra salvo mientras se guarda.

**Pruebas.** No se aprueba la implementación sin pasar `accessibility.spec.ts` (axe) y una prueba manual con NVDA o VoiceOver, que el prototipo no cubrió.

---

## 6. Estados de la interfaz

### 6.1 `PortfolioNav`

| Estado | Visual | Comportamiento |
|---|---|---|
| Cargando | 3 filas skeleton; Overview con skeleton de valor. | Sin interacción en las filas. |
| Error | Mensaje controlado "No pudimos cargar tus portafolios" + Reintentar. | Overview sigue disponible si el resumen cargó. |
| Sin portafolios | No ocurre después de la migración (R3). Si ocurre, CTA "Crear tu primer portafolio". | — |
| Normal | Lista ordenada. | Clic para activar; foco visible. |
| Activo | Fondo elevado, barra de acento a la izquierda, `aria-current="page"`. | — |
| Hover / Foco | Fondo sutil / anillo de foco del token. | — |
| Modo edición | Botón ⋮ de 44 px por fila y "✓ Listo". | Las filas no navegan; las acciones viven en el ⋮ (§4.4). |
| Creación optimista | Fila nueva con opacidad reducida y spinner. | Al fallar se revierte y se muestra un toast de error. |
| Búsqueda sin resultados | "Ningún portafolio coincide con «…»". | — |

### 6.2 `CreatePortfolioDialog`

| Estado | Comportamiento |
|---|---|
| Paso 1: método | Foco en "Manualmente"; las opciones "Próximamente" tienen `aria-disabled` y no avanzan. |
| Paso 2: formulario | Nombre sugerido seleccionado; el botón se habilita con un nombre válido. |
| Validación | Error en línea bajo el campo (vacío, largo, duplicado). |
| Enviando | Botón con spinner; el diálogo no se puede cerrar con Esc mientras tanto. |
| Error del servidor | Mensaje controlado; se conserva lo escrito; Reintentar. |
| Límite alcanzado | Mensaje "Alcanzaste el máximo de 50 portafolios". |
| Éxito | Se cierra, se navega al nuevo portafolio y aparece un toast. |

### 6.3 Páginas acotadas (Dashboard, Holdings, Transactions, Reports)

Además de sus estados actuales (cargando, vacío, error), cada página tiene el estado **"portafolio vacío"**, con CTA "Agregar transacción a «{nombre}»". Si el portafolio de la URL no existe o no pertenece al usuario (404), la app redirige a Overview con el aviso "Ese portafolio ya no existe".

En xs, Holdings y Transactions usan tarjetas (§4.6) en sus estados normal, vacío y error.

### 6.4 Eliminar y deshacer

| Estado | Visual | Comportamiento |
|---|---|---|
| Confirmación | Diálogo destructivo con el impacto (n transacciones) y campo "Escribe «{nombre}»" si n > 0. | El botón se habilita al coincidir el nombre. |
| Eliminado | La fila desaparece y el contexto pasa al predeterminado. Aviso "«{nombre}» eliminado · [Deshacer] · ✕". | El aviso dura 10 s, se pausa al pasar el cursor o al enfocarlo, y se anuncia (`aria-live`). |
| Deshaciendo | El botón Deshacer muestra un spinner. | `POST /restore`; las claves `["portfolios"]` y `overview` se invalidan. |
| Restaurado | La fila vuelve a su posición; aviso "«{nombre}» restaurado". | Si era el activo, el contexto vuelve a él. |
| Error al restaurar | Aviso de error controlado. Si el nombre está ocupado: "Ya existe un portafolio llamado «{nombre}». Renómbralo para restaurar". Si se alcanzó el límite: "Alcanzaste el máximo de 50 portafolios". | No se pierde nada: el portafolio sigue en borrado lógico. |

---

## 7. Reglas de negocio

| # | Regla |
|---|---|
| R1 | El nombre es texto libre: se recorta, mide de 1 a 40 caracteres, no admite caracteres de control ni `<` `>`, y es **único por usuario sin distinguir mayúsculas** entre los portafolios activos. El sistema nunca lo interpreta ni lo traduce. |
| R2 | Máximo 50 portafolios por usuario. |
| R3 | Un usuario siempre tiene al menos **un** portafolio. No se puede eliminar el último. |
| R4 | Siempre hay **exactamente un** predeterminado. Si se elimina el predeterminado, pasa a ser el primero en orden. |
| R5 | Overview es virtual: no se puede renombrar, eliminar ni recibir transacciones directamente. |
| R6 | Cada transacción pertenece a exactamente un portafolio; las posiciones, el costo promedio, el P&L realizado y los dividendos se calculan **dentro** del portafolio. |
| R7 | Overview suma los portafolios con `includeInOverview = true`. Su costo promedio por instrumento es el ponderado de esos portafolios. |
| R8 | Eliminar un portafolio elimina sus transacciones mediante **borrado lógico**, auditado. Antes de confirmar se muestra el impacto. Inmediatamente después se puede **deshacer** (`POST /restore`). Los portafolios en borrado lógico no cuentan para R1 (nombre único) ni R2 (máximo), ni como el portafolio que R3 exige conservar; no aparecen en las consultas y se purgan al vencer la retención (Q2). La interfaz no promete una recuperación que no ofrece. |
| R9 | Mover transacciones (P1) recalcula las posiciones de ambos portafolios en una sola transacción de base de datos; no se permite si deja una venta sin posición suficiente en el origen. |
| R10 | Las consultas filtran por `user_id`. Un `portfolioId` ajeno responde **404** (no 403), para no confirmar que existe. |
| R11 | El icono es un emoji de una lista permitida o un avatar generado; el color es uno de los 12 tokens. No se aceptan URL ni SVG del usuario. |
| R12 | Crear es idempotente (`Idempotency-Key`): un doble clic no crea dos portafolios. |

---

## 8. Estrategia de navegación entre portafolios

1. **URL como fuente de verdad:** `?portfolio=<uuid|overview>` en las rutas acotadas (`/dashboard`, `/portfolio`, `/transactions`, `/reports`…). Los enlaces internos (`<ScopedLink>`) conservan el parámetro. El UUID es necesario para enlazar directamente; no es secreto, y la autorización la hace el servidor (R10).
2. **Recordar el último contexto en el servidor** (`users.last_active_portfolio_id`), no en `localStorage`: así se sigue entre dispositivos.
3. **Cambio instantáneo:** caché por alcance, `prefetch` al pasar el cursor o enfocar un elemento del sidebar, y `keepPreviousData` mientras llega lo nuevo.
4. **Shell persistente:** el sidebar vive en el layout `(protected)` y no se desmonta al cambiar de página ni de portafolio.
5. **Teclado:** el sidebar es navegable con ↑/↓ e Inicio/Fin (patrón de lista de navegación). Las pestañas, los menús y los grupos de radio siguen sus patrones ARIA (§5.1). `Ctrl+K` abre "Cambiar portafolio" (P1).
6. **Escala:** búsqueda a partir de 8 elementos y scroll interno a partir de 12. No hace falta virtualizar con el límite de 50.

---

## 9. Casos de uso

| ID | Actor | Caso | Resultado |
|---|---|---|---|
| CU-01 | Inversionista | Ver Overview | Valor consolidado de los portafolios incluidos. |
| CU-02 | Inversionista | Crear un portafolio manual | Aparece en la lista y queda activo, sin recargar. |
| CU-03 | Inversionista | Cambiar de portafolio | Todas las secciones muestran ese portafolio. |
| CU-04 | Inversionista | Agregar una transacción en un portafolio | La posición se crea **en ese** portafolio. |
| CU-05 | Inversionista | Tener BTC en "Trading" y en "Largo Plazo" | Dos posiciones independientes, cada una con su costo promedio. |
| CU-06 | Inversionista | Renombrar o cambiar el icono o color | Se refleja en el sidebar, el encabezado y los selectores. |
| CU-07 | Inversionista | Reordenar portafolios | El orden persiste entre dispositivos. |
| CU-08 | Inversionista | Marcar un portafolio como predeterminado | Es el contexto al iniciar sesión si no hay uno reciente. |
| CU-09 | Inversionista | Excluir un portafolio de Overview | Overview deja de sumarlo; el portafolio sigue visible. |
| CU-10 | Inversionista | Eliminar un portafolio | Confirmación con impacto; el contexto pasa al predeterminado y se ofrece "Deshacer". |
| CU-10b | Inversionista | Deshacer una eliminación | El portafolio vuelve a su posición, con sus transacciones y su estado de predeterminado. |
| CU-11 | Inversionista | Abrir un enlace a un portafolio ajeno o borrado | Redirección a Overview con un aviso controlado. |
| CU-12 | Inversionista | Importar un estado de cuenta (GBM) | El import pide el portafolio destino. |
| CU-13 (P1) | Inversionista | Mover transacciones entre portafolios | Posiciones recalculadas en origen y destino. |

---

## 10. Migración (sin pérdida de datos)

1. **Backend, Flyway:** se crea `portfolios` y se añade `transactions.portfolio_id` (al principio nullable).
2. **Backfill por usuario:** se crea **un portafolio por cada grupo `assetType` que el usuario ve hoy** (nombres "Crypto", "Acciones"… en el idioma preferido del usuario, guardados como texto propio), y se asignan sus transacciones. Así se respeta lo que el usuario ya conoce, y a partir de ahí son portafolios comunes que puede renombrar o fusionar. Si el usuario no tiene transacciones, se crea uno: "Mi portafolio".
3. Luego `portfolio_id` pasa a `NOT NULL` + FK, y `portfolio_entries` pasa a tener la clave única `(portfolio_id, asset)`.
4. **Frontend, una sola vez:** `legacy-preferences-import` lee `cpm.portfolios` y `cpm.defaultPortfolio`, aplica el avatar, `includeInOverview` y el predeterminado al portafolio correspondiente, y **borra las claves**.
5. Con una bandera (`portfolioWorkspaces`), el sidebar viejo convive con el nuevo hasta validar la paridad de totales: la suma de los portafolios debe ser igual a Overview, y Overview igual al total anterior.

---

## 11. Seguridad (CLAUDE.md §6)

- Los nombres se muestran solo como texto en React (sin `dangerouslySetInnerHTML`; ESLint `react/no-danger` ya está en error). La validación con Zod en el cliente es solo para la UX; la autoridad es el backend.
- Autorización por propiedad en cada consulta (R10). Las pruebas IDOR forman parte de `security.spec.ts`.
- No se registran en consola nombres ni montos de portafolios. Los errores del backend se convierten en mensajes controlados.
- La actividad de creación y eliminación queda en la auditoría del backend.

## 12. Pruebas (CLAUDE.md §10–12)

- **Unitarias:** esquema Zod del nombre, resolución del alcance (URL → servidor → predeterminado → overview), claves de React Query por alcance, importación del legado.
- **Integración (MSW):** crear (optimista + rollback), eliminar el activo → redirección al predeterminado, deshacer → `POST /restore` y restauración de posición y predeterminado, `409` al restaurar, 404 de un portafolio ajeno.
- **E2E (xs-mobile + escritorio con viewport propio):**
  - el flujo de creación de 2 pasos y las opciones "Próximamente" deshabilitadas;
  - el cambio de contexto acota Holdings y Transactions;
  - BTC en dos portafolios con costos distintos;
  - el selector móvil a 375×812;
  - densidad de las filas del sidebar;
  - tarjetas de Holdings y Transactions en xs ≤ 60 px, tipografía ≤ 14 px y sin desplazamiento horizontal;
  - eliminar → Deshacer;
  - áreas táctiles ≥ 44 px en xs;
  - teclado: pestañas con ←/→, menú con ↑/↓/Esc y radios con flechas.
- **Accesibilidad:** `accessibility.spec.ts` (axe) en sidebar, diálogos, menús y tarjetas, en ambos temas.
- **Visual:** sidebar normal, activo y en modo edición (con el ⋮ abierto); los dos pasos del diálogo; estado de portafolio vacío; tarjetas xs; aviso con Deshacer.

## 13. Fases

| Fase | Entregable | Depende de |
|---|---|---|
| F0 | Aprobar este ADR y el contrato OpenAPI de `/me/portfolios` con la sesión de backend. | — |
| F1 | Backend: agregado, CRUD, migración y backfill, `portfolioId` obligatorio en altas, alcance en las consultas. | F0 |
| F2 | Front: `features/portfolios`, `PortfolioNav`, `CreatePortfolioDialog` y `ActivePortfolioProvider` detrás de la bandera. | F1 (o mocks del contrato) |
| F3 | Front: acotar Dashboard, Transactions, Reports y Analytics; modal de transacción con destino. | F2 |
| F4 | Retirar `buildSidebarGroups`, `local-portfolios`, el alcance por `?type=` y la bandera. | Paridad validada |

## 14. Preguntas abiertas

| # | Pregunta | Quién | ¿Bloquea? |
|---|---|---|---|
| Q1 | El backfill (§10.2): ¿un portafolio por grupo `assetType` (recomendado, continuidad) o uno único "Mi portafolio"? | PO | Sí (F1) |
| Q2 | Deshacer (§4.4) ya exige borrado lógico. Queda por decidir la **retención**: ¿30 días con una vista "Eliminados recientemente" (P1, recomendado), o purga a las 24 h, solo con Deshacer? | PO / Legal | Sí (F1) |
| Q3 | ¿"Importar CSV" queda "Próximamente", o se conecta ya al import existente (GBM/DriveWealth) con portafolio destino? | PO | No |
| Q4 | Límite de 50 portafolios: ¿se confirma? | PO | No |
