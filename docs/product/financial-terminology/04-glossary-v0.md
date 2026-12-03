# Glosario financiero — lote inicial (FT-03) · v0.1

**Estado:** 9 conceptos en uso aprobados por el PO el 2026-12-03 (§3); 6 siguen en borrador · **Fecha:** 2026-12-03
**Consumidores:** Backend (seed Flyway del Terminology Service, FDR-01/03) · Frontend (catálogos)
**Relaciona:** [Epic](./00-epic.md) · [PRD §7.1](./02-prd-mvp.md) · [FDRS §6](./03-fdrs-terminology.md)

> **Reglas de este documento**
> - Es la fuente para el seed inicial; el backend no debe inventar términos fuera de él.
> - **Estado por concepto:** `en uso` = ya mostrado en producción tras `81d70f9` y propuesto como
>   definitivo; `borrador` = propuesta, puede cambiar antes de aprobar FT-03. Nada pasa a
>   `approved` en la base de datos sin la firma del PO en este archivo.
> - Contexto: `locale` (`es` | `en`) y `region` (ISO-3166 alfa-2) son ejes separados.
>   `es` sin región = variante base del español (neutral, válida para MX hoy).
> - Prohibidos: aplican a `label`, `short` y `definition` de la variante y a los catálogos de UI.
> - Las mayúsculas visuales se hacen con CSS; los términos se escriben en minúscula de oración.

---

## 1. Conceptos

### 1.1 Portafolio y monedero

| ID | Estado | Variante | label | short | definition |
|---|---|---|---|---|---|
| `fin.portfolio` | en uso | es | Portafolio | Portafolio | Conjunto de todas tus inversiones registradas en la app: cripto, acciones, ETFs y renta fija. |
| | | en | Portfolio | Portfolio | All the investments you track in the app: crypto, stocks, ETFs and fixed income. |
| `fin.cryptoWallet` | borrador | es | Monedero cripto | Monedero | Dirección o cuenta de cripto que conectas para importar tus movimientos. No es tu portafolio. |
| | | en | Crypto wallet | Wallet | A crypto address or account you connect to import your activity. It is not your portfolio. |

- **Prohibidos `es` (todas las regiones):** "cartera", "wallet", "portfolio" (para `fin.portfolio`).
- `fin.cryptoWallet` solo se usa en el flujo de conectar un monedero (assetClass `crypto`).

### 1.2 Inversión y costo

| ID | Estado | Variante | label | short | definition |
|---|---|---|---|---|---|
| `fin.invested.cumulative` | en uso | es | Total invertido | Invertido | Suma de lo que pagaste en todas tus compras, comisiones incluidas, incluso de posiciones que ya vendiste. No se ajusta por inflación. |
| | | en | Total invested | Invested | Sum of what you paid across all your purchases, fees included, even for positions you have since sold. Not adjusted for inflation. |
| `fin.costBasis.open` | en uso | es | Costo de posiciones abiertas | Costo abierto | Lo que pagaste por las unidades que todavía tienes, calculado con costo promedio ponderado y comisiones incluidas. |
| | | en | Cost of open positions | Open cost | What you paid for the units you still hold, using weighted average cost and including fees. |
| `fin.method.averageCost` | en uso | es | Costo promedio | Costo prom. | Método que reparte el costo de tus compras de forma ponderada entre todas las unidades. Es el nombre del método, no de una cifra. |
| | | en | Average cost | Avg. cost | Method that spreads the cost of your purchases evenly, weighted across all units. Names the method, not a figure. |
| `fin.method.fifo` | borrador | es | PEPS (primeras entradas, primeras salidas) | PEPS | Método que asigna a cada venta el costo de las unidades compradas primero. |
| | | en | FIFO (first in, first out) | FIFO | Method that assigns each sale the cost of the units bought first. |

- **Prohibidos `es` + `MX`** en `fin.invested.cumulative` y `fin.costBasis.open`: "costo fiscal", "costo base",
  "costo comprobado de adquisición" (el costo fiscal en MX se actualiza por inflación; estas cifras no).
- **Prohibido** usar "costo promedio" como etiqueta de una cifra: solo nombra `fin.method.averageCost`.

### 1.3 Ganancias y rendimiento

| ID | Estado | Variante | label | short | definition |
|---|---|---|---|---|---|
| `fin.pnl.unrealized` | en uso | es | Ganancia no realizada | No realizada | Diferencia entre el valor actual de lo que tienes y lo que pagaste por ello. Puede ser negativa. |
| | | en | Unrealized gain | Unrealized | Difference between the current value of what you hold and what you paid for it. Can be negative. |
| `fin.pnl.realized` | en uso | es | Ganancia realizada | Realizada | Ganancia o pérdida que ya concretaste al vender, calculada con costo promedio. |
| | | en | Realized gain | Realized | Gain or loss you locked in by selling, calculated with average cost. |
| `fin.pnl.allTime` | en uso | es | Ganancia total | Ganancia total | Ganancia realizada más no realizada. No incluye dividendos. |
| | | en | All-time profit | All-time | Realized plus unrealized gain. Excludes dividends. |
| `fin.income.dividendsNet` | en uso | es | Dividendos netos | Dividendos | Dividendos recibidos después de la retención de impuestos. |
| | | en | Net dividends | Dividends | Dividends received after tax withholding. |
| `fin.income.stakingReward` | borrador | es | Recompensa de staking | Staking | Cripto que recibes por bloquear tus monedas para validar una red. |
| | | en | Staking reward | Staking | Crypto you receive for locking your coins to help validate a network. |
| `fin.return.total` | en uso | es | Rendimiento total | Rendimiento | Ganancia total más dividendos netos, sobre el total invertido. |
| | | en | Total return | Return | All-time profit plus net dividends, relative to total invested. |

- Variante por `assetClass`: para ingresos, `equity`/`etf` → `fin.income.dividendsNet`; `crypto` → `fin.income.stakingReward`.
  Nunca mostrar "dividendos" para cripto.
- Pregunta abierta (no bloquea el seed): si la cifra es negativa, ¿se mantiene "Ganancia…" con signo,
  o se usa "Ganancia/pérdida…"? Hoy la UI usa "Ganancia…" con signo.

### 1.4 Instrumentos y eventos

| ID | Estado | Variante | label | short | definition |
|---|---|---|---|---|---|
| `fin.shares` | borrador | es | Títulos | Títulos | Unidades de una acción o ETF que posees. |
| | | es · assetClass `crypto` | Unidades | Unidades | Cantidad de una criptomoneda que posees. |
| | | en | Shares | Shares | Units of a stock or ETF you own. |
| | | en · assetClass `crypto` | Units | Units | Amount of a cryptocurrency you own. |
| `fin.corporateAction.split` | borrador | es | Split (división de títulos) | Split | Cambio en el número de títulos que tienes sin cambiar el valor total de tu inversión. |
| | | en | Stock split | Split | A change in the number of shares you hold that does not change your investment's total value. |
| `fin.fixedIncome.government` | borrador | es · region `MX` | CETES | CETES | Certificados de la Tesorería de la Federación: deuda del gobierno de México a corto plazo. |
| | | es | Bonos gubernamentales | Bonos | Deuda emitida por un gobierno que paga un rendimiento. |
| | | en | Government bonds | Bonds | Debt issued by a government that pays a yield. |

- `fin.corporateAction.split` y `fin.shares` (títulos) solo aplican a `equity`/`etf` (ADR-0011).
- `fin.fixedIncome.government` en `MX` es contenido de **mercado**: CETES solo en región MX (ADR-0048 #5).
  Término fuera de MX = PRD Q6, borrador.

---

## 2. Textos de UI que usan términos (NO van al servicio)

Las frases viven en `messages/{locale}.json` (next-intl/Tolgee) y reciben términos como variables ICU:

```json
"split.description": "Tu inversión no cambió de valor; únicamente se ajustó la cantidad de {shares} como resultado del {split}."
```

El backend entrega `fin.shares` y `fin.corporateAction.split`; el frontend arma la frase.

## 3. Firma

| Rol | Nombre | Fecha | Conceptos aprobados |
|---|---|---|---|
| PO | Aristeo Ortiz | 2026-12-03 | Los 9 en uso: `fin.portfolio`, `fin.invested.cumulative`, `fin.costBasis.open`, `fin.method.averageCost`, `fin.pnl.unrealized`, `fin.pnl.realized`, `fin.pnl.allTime`, `fin.income.dividendsNet`, `fin.return.total` |

- **Constancia:** "Sí, firmo los 9", escrito por el PO en la sesión del backend del Terminology Service.
  En el backend la aplica la migración `V2026_12_03_02__terminology_approve_in_use.sql` (paquete `1.1.0`, conceptos en `1.0.0`).
- **Siguen en borrador, sin firma:** `fin.cryptoWallet`, `fin.method.fifo`, `fin.income.stakingReward`, `fin.shares`,
  `fin.corporateAction.split`, `fin.fixedIncome.government`. Aprobar cualquiera de ellos requiere una fila nueva en esta tabla.
