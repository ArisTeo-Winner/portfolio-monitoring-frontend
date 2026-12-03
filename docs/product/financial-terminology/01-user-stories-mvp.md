# Financial Terminology Service (FTS) — Historias de usuario del MVP

**Estado:** Borrador v0.1 · **Fecha:** 2026-12-02 · **Tipo:** primera definición de producto (no existe PRD previo)
**Relaciona:** ADR-0048 (i18n next-intl) · ADR-0010 (moneda de presentación)

> Este documento es la primera pieza del PRD. Las secciones de objetivos, métricas,
> requisitos y timeline se completan después de validar estas historias.

---

## 1. Problema en una frase

La misma idea financiera aparece con nombres distintos, en idiomas mezclados o con
términos que en el país del usuario significan otra cosa (p. ej. "Costo base" vs "Costo
fiscal"). El usuario no puede confiar en lo que lee, y una etiqueta incorrecta sobre un
número financiero es un riesgo de información engañosa, no solo de traducción.

## 2. Alcance del MVP (opinión explícita)

| Eje de contexto | En el MVP | Después |
|---|---|---|
| Idioma | `es`, `en` | más idiomas |
| Región | `MX`, `US` (resto cae a variante base del idioma) | `ES`, `AR`, `CO`… |
| Tipo de activo | `crypto`, `equity`, `etf`, `fixedIncome` | derivados, fondos |
| Dominio | `portfolio`, `transactions`, `reporting` | `tax` (requiere validación fiscal) |
| Nivel del inversor | **contrato lo soporta**, contenido solo `default` | `beginner` / `advanced` (P1) |

Superficies del MVP: frontend web (portafolio, transacciones, gráficas, ajustes).
Correos, PDFs, CSV y backend quedan fuera (ver §5).

Lote inicial de conceptos (≈11, ver PRD §7.1 para el cálculo real de cada uno): portafolio,
monedero cripto, total invertido histórico, costo de posiciones abiertas, método de costo
promedio, ganancia/pérdida no realizada, ganancia/pérdida realizada, plusvalía total
(realizada + no realizada), dividendos netos, rendimiento total, recompensa de staking,
rendimiento de renta fija (CETES/Bonos).

## 3. Personas

| ID | Persona | Contexto |
|---|---|---|
| P1 | **Inversionista mexicano** (acciones/ETF/CETES, opera vía broker MX) | Español, región MX, poco tolerante a anglicismos y a términos fiscales mal usados |
| P2 | **Inversionista multi-activo** (cripto + bolsa) | Mezcla activos; necesita que "dividendo" y "staking" no se confundan |
| P3 | **Inversionista internacional** | Inglés, región US u otra |
| P4 | **Responsable de terminología financiera** (producto/finanzas) | Define y aprueba conceptos; no necesariamente programa |
| P5 | **Desarrollador frontend** | Consume el servicio; no debe escribir textos financieros |
| P6 | **Traductor / localizador** (Tolgee) | Traduce textos de UI que contienen términos |

---

## 4. Historias del MVP (ordenadas por prioridad)

### P1 · P2 · P3 — Inversionistas

#### US-01 · Terminología consistente en todo el producto · **P0**
Como **inversionista mexicano**, quiero que cada concepto financiero se llame igual en
portafolio, transacciones, gráficas y ajustes, para no dudar si dos cifras miden lo mismo.

- **Dado** que uso la app en español
  **Cuando** veo el costo de mis posiciones en el portafolio y en la gráfica de holdings
  **Entonces** ambas pantallas muestran exactamente la misma etiqueta para el mismo concepto.
- [ ] Ninguna etiqueta financiera aparece en inglés en modo español (y viceversa).
- [ ] No se usa "wallet"/"cartera" para referirse al portafolio de inversión.
- [ ] Negativo: dos conceptos distintos (p. ej. ganancia total vs ganancia realizada) nunca comparten etiqueta.

#### US-02 · Términos correctos para mi país · **P0**
Como **inversionista mexicano**, quiero ver los términos que se usan en el mercado
financiero de México, para interpretar las cifras como lo haría con mi broker o el SAT.

- **Dado** que mi región es MX y mi idioma es español
  **Cuando** veo el costo de adquisición de mis posiciones
  **Entonces** veo el término aprobado para es-MX del concepto que realmente se calcula.
- [ ] Un término marcado como prohibido para MX nunca se muestra (p. ej. "Costo fiscal" para un costo no ajustado por inflación).
- [ ] Si mi región no tiene variante propia, veo la variante base del idioma, no la de otro país.

#### US-03 · Términos según el tipo de activo · **P0**
Como **inversionista multi-activo**, quiero que los ingresos y rendimientos se nombren
según el tipo de activo, para distinguir un dividendo de una recompensa de staking o del
rendimiento de un CETE.

- **Dado** que tengo acciones y cripto en mi portafolio
  **Cuando** veo los ingresos de cada posición
  **Entonces** las acciones muestran "Dividendo" y la cripto "Recompensa de staking" (o su equivalente aprobado).
- [ ] Renta fija MX muestra "CETES" en es-MX y el término aprobado ("Bonds"/equivalente) en inglés o fuera de MX.

#### US-04 · Entender qué significa un número · **P0**
Como **inversionista**, quiero consultar la definición de un término financiero junto a
la cifra, para saber qué incluye y cómo se calcula sin salir de la pantalla.

- **Dado** que veo el total invertido de mi portafolio
  **Cuando** solicito su definición (hover, foco de teclado o toque en móvil)
  **Entonces** veo una definición breve en mi idioma, coherente con el cálculo real.
- [ ] Accesible por teclado y lector de pantalla; usable en 375×812.
- [ ] Negativo: la definición no promete un tratamiento fiscal que el sistema no aplica.

#### US-05 · Cambiar de idioma sin inconsistencias · **P0**
Como **inversionista internacional**, quiero cambiar el idioma con el selector y que todos
los términos financieros cambien a la vez, para no ver pantallas mitad en un idioma y mitad en otro.

- **Dado** que estoy en `/es/portfolio`
  **Cuando** cambio a inglés con el selector de idioma (escritorio o móvil)
  **Entonces** todos los términos financieros visibles cambian a su variante en inglés.
- [ ] No hay parpadeo de etiquetas ni salto de layout visible al cambiar.

#### US-06 · Nunca ver un término roto · **P0** (caso borde)
Como **inversionista**, quiero ver siempre un término legible aunque falte la traducción
para mi contexto, para que la pantalla no muestre claves técnicas ni quede vacía.

- **Dado** que un concepto no tiene variante para mi idioma o región
  **Cuando** se muestra en pantalla
  **Entonces** veo la variante de respaldo más cercana, nunca un ID interno ni un texto vacío.
- [ ] Si el servicio no responde, la pantalla usa la última versión disponible en caché y no se rompe.

#### US-07 · Etiquetas simplificadas por nivel · **P1**
Como **inversionista principiante**, quiero que los términos técnicos se presenten de
forma sencilla, para entender mi portafolio sin conocimientos financieros previos.
- [ ] Puedo elegir mi nivel en ajustes; el valor por defecto mantiene los términos estándar.
- *Depende de un campo de perfil "nivel del inversor" (backend).*

### P4 — Responsable de terminología financiera

#### US-08 · Definir un concepto una sola vez · **P0**
Como **responsable de terminología**, quiero registrar cada concepto con su definición,
cálculo y términos por idioma/región/tipo de activo, para que exista una única fuente de verdad.

- [ ] Cada concepto tiene ID estable, definición por idioma, descripción del cálculo y el campo de datos al que corresponde.
- [ ] Puedo declarar con qué conceptos **no** es equivalente (p. ej. costo promedio ≠ costo fiscal).
- [ ] Un concepto aprobado sin término para algún idioma soportado no puede publicarse.

#### US-09 · Bloquear términos prohibidos · **P0**
Como **responsable de terminología**, quiero marcar términos prohibidos por región, para
que nunca lleguen a producción aunque alguien los escriba en un componente o traducción.
- [ ] Un término prohibido en una variante o en los textos de UI impide publicar el cambio.

#### US-10 · Revisar cambios antes de publicarlos · **P0**
Como **responsable de terminología**, quiero ver qué términos cambian entre versiones antes
de publicarlos, para aprobar o rechazar cada cambio con contexto.
- [ ] Cada publicación tiene número de versión y lista de cambios legible (concepto, antes, después).

#### US-11 · Retirar un concepto sin romper pantallas · **P1**
Como **responsable de terminología**, quiero marcar un concepto como obsoleto indicando
su reemplazo, para evolucionar el vocabulario sin dejar pantallas con términos huérfanos.

### P5 — Desarrollador frontend

#### US-12 · Mostrar un término por su concepto · **P0**
Como **desarrollador frontend**, quiero mostrar un término financiero indicando el concepto
y dejando que el servicio resuelva el texto según el contexto del usuario, para no escribir
ni decidir textos financieros en los componentes.
- [ ] Un ID de concepto inexistente es un error de compilación/tipado, no un fallo en producción.
- [ ] El contexto (idioma, región, tipo de activo, dominio) se obtiene del usuario y la pantalla; no lo calcula cada componente.

#### US-13 · Impedir textos financieros hardcodeados · **P0**
Como **desarrollador frontend**, quiero que el lint me avise si escribo un término financiero
directo en JSX o en los catálogos de mensajes, para corregirlo antes de abrir el PR.
- [ ] El error indica qué concepto usar en su lugar.

#### US-14 · Términos sin costo de rendimiento · **P0**
Como **desarrollador frontend**, quiero que los términos lleguen ya resueltos y cacheados,
para que mostrarlos no añada peticiones por término ni retrase el render.
- [ ] Una página no hace más de una petición de terminología por versión y contexto.
- [ ] Los términos se renderizan en el servidor; no hay texto que aparezca después de cargar.

### P6 — Traductor / localizador

#### US-15 · Ver el glosario al traducir · **P1**
Como **traductor en Tolgee**, quiero ver la definición y los términos aprobados/prohibidos
de cada concepto mientras traduzco textos de UI, para no introducir traducciones literales incorrectas.

---

## 5. Fuera del MVP (parking lot)

| Idea | Motivo |
|---|---|
| Correos, PDFs, exportaciones CSV, mensajes del backend | Requieren que el servicio viva o se replique en el backend (decisión pendiente) |
| Dominio `tax` y términos fiscales | Requiere validación de un especialista fiscal por país |
| Editor visual de conceptos para no-desarrolladores | En el MVP los cambios pasan por PR revisado |
| Trazabilidad de qué versión de término vio un usuario en una fecha (auditoría) | Útil para cumplimiento; no bloquea el valor inicial |
| Más idiomas y regiones | El modelo los soporta; se agregan como datos |

## 6. Preguntas abiertas

| # | Pregunta | Quién responde | ¿Bloquea? |
|---|---|---|---|
| Q1 | ~~¿Qué calcula el backend en `costBasis` y P&L?~~ Resuelta en PRD §7.1 | Backend | — |
| Q2 | ~~¿"Ganancia histórica" y "Ganancia total" son el mismo concepto?~~ No; resuelta en PRD §7.1 | Producto / Backend | — |
| Q3 | ¿Dónde vive el servicio: este repo (BFF) o Spring Boot? | Dueño del producto / Backend | Sí, para US-12/US-14 |
| Q4 | ¿Quién es el responsable de terminología que aprueba conceptos? | Dueño del producto | No |
| Q5 | ¿Se agrega "nivel del inversor" al perfil del usuario? ¿Cuántos niveles? | Producto / Backend | No (P1) |
| Q6 | ¿Qué término usar para renta fija fuera de MX ("Bonds", "Government bonds"…)? | Producto / Finanzas | No |
