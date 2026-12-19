# ADR-0060: Contrato de frontend para la eliminación segura de la cuenta (frase + OTP + gracia de 14 días)

**Status:** Proposed
**Date:** 2026-12-18
**Deciders:** Dueño del producto · Frontend
**Relacionado:** **backend ADR-0058** / `docs/contracts/account-deletion.v1.openapi.yaml` (fuente de verdad; commit `a68759e`, rama `fix/account-deletion-f0`, sin push aún), [[ADR-0051]] (límites de dominio del frontend), [[ADR-0048]] (i18n), [[ADR-0038]] (credencial firmada BFF), [[ADR-0052]] (workspaces — su borrado en cascada depende de este flujo), `project_email_verification_otp` (patrón OTP + enlace mágico ya implementado). Referencia de UX: *Account Deletion* de CoinMarketCap (capturas del PO). **Reemplaza** el borrador ADR-0053 (eliminado), que asumía el legado `DELETE /users/me`.

> **Alcance: solo contrato de frontend.** El endpoint es del backend y no se toca; cambios de contrato se piden por la sesión GBM ([[feedback_backend_handoff_gbm]]). Este ADR fija cómo el frontend consume el contrato `account-deletion.v1` de forma segura, con sus límites de módulo y sus funciones de aptitud —el equivalente en el cliente a las reglas ArchUnit del backend—.
>
> Numeración compartida con el backend ([[ADR-0051]]): el backend tomó 0058 para este flujo y 0059 ya existe allá (plantillas de correo React Email, commit `5f59be0`). Confirmado con GBM el 2026-12-18 que el primer libre es **0060**, por eso este ADR es 0060. El frontend sigue la serie única `ADR-NNNN` (sin prefijo propio), como 0048/0051/0052.

## Context

El backend sustituyó el borrado inmediato por un flujo **multi-paso con doble factor y ventana de gracia**, muy cercano a la referencia de CoinMarketCap. Resumen del contrato `account-deletion.v1` (la verdad está en el OpenAPI del backend; base `/api/v1`, errores RFC 9457, **decidir por `status` HTTP + `errorCode`, nunca por `detail`**):

1. **Iniciar** — `POST /me/account/deletion` (Bearer, correo verificado), body `{confirmation, locale}`. Frase exacta: es `ELIMINAR MI CUENTA`, en `DELETE MY ACCOUNT`.
   - `202 {status:"CHALLENGE_SENT", maskedEmail, expiresInSeconds:900, resendAvailableInSeconds:60, resendsRemaining:0–3}`.
   - `400` `ACCOUNT_DELETION_CONFIRMATION_MISMATCH` | `VALIDATION_FAILED`; `409` `EMAIL_NOT_VERIFIED` | `ACCOUNT_DELETION_INVALID_STATE`; `429` + `Retry-After`.
2. **Retomar** — `GET /me/account/deletion` → `200 ChallengeSent` (volver a la pantalla del código) | `204` sin solicitud activa.
3. **Reenviar** — `POST /me/account/deletion/resend` → `202 ChallengeSent`; `409` `ACCOUNT_DELETION_NO_ACTIVE_CHALLENGE` (volver al paso 1); `429` + `Retry-After` (mín 60 s, creciente, máx 3).
4. **Confirmar con código** — `POST /me/account/deletion/confirm` body `{code}` (6 dígitos) → `202 {status:"DELETION_PENDING", scheduledFor (UTC), gracePeriodDays:14}`. `400` `ACCOUNT_DELETION_CODE_INVALID` con `errors:["attemptsRemaining=N"]` (0 ⇒ volver al paso 1); `409` `NO_ACTIVE_CHALLENGE`.
5. **Confirmar por enlace (público)** — `POST /auth/account-deletion/confirm-link` body `{token}` (43 chars base64url) → `202` igual que confirm; `400` `ACCOUNT_DELETION_LINK_INVALID`.
6. **Cancelar por enlace (público)** — `POST /auth/account-deletion/cancel` body `{token}` → `204` (la cuenta vuelve a `ACTIVE`, **no** inicia sesión); `400` `ACCOUNT_DELETION_CANCEL_LINK_INVALID`.
7. **Login con cuenta en gracia** — `403` `ACCOUNT_DELETION_PENDING` ("Tu cuenta está programada para eliminarse; revisa tu correo para cancelar"). Google OAuth redirige con `oauth_error=ACCOUNT_DELETION_PENDING`.

Reglas obligatorias del contrato:

- Tras `confirm`/`confirm-link` con éxito, **todas** las sesiones quedan revocadas: borrar tokens/cookies (incluida la del BFF) y llevar a pantalla pública con `scheduledFor`.
- Las páginas de los enlaces de correo **no** llaman al backend al cargar, solo al hacer clic en el botón (los antivirus de correo abren los enlaces) — misma lección del enlace mágico de verificación (Part B).
- Nunca registrar ni mandar a analítica el código ni los tokens.

**Legado:** `DELETE /users/me` se retira (F3 del backend: `409 ACCOUNT_DELETION_REQUIRES_VERIFICATION` + `Deprecation`), pero F3 **aún no está implementada**; hoy borra, o responde `409 ACCOUNT_DELETION_BLOCKED` si el usuario tiene portafolio. El frontend **no debe usarlo**: migra al flujo nuevo desde el principio.

Hoy el frontend **no tiene** ninguna superficie de borrado (`settings/account` solo edita el perfil; no hay zona de peligro). Es el momento de fijar el contrato antes del primer consumidor, como en [[ADR-0051]].

Fuerzas en juego:

1. Acción **irreversible** (tras la gracia) con doble factor: el gesto de frase + el OTP de correo son la seguridad; mal implementados no hay red en el cliente.
2. El teardown de sesión toca **dos custodios**: access token en memoria (frontend) y cookie `cpm.rt` HttpOnly (solo el BFF). Debe ser atómico desde la vista del usuario, y ocurre en **dos orígenes de disparo** (la pantalla autenticada y la página pública del enlace).
3. Las páginas de enlace son **públicas** y pueden abrirse en un dispositivo sin sesión, y los antivirus de correo las prefetchean.
4. Nada de JWT, código OTP, `token`, `traceId` ni traza cruda en DOM, logs, URL o analítica (DevSecOps, `CLAUDE.md` §6).

## Decision

### D1. Un módulo de feature, puertos por paso, límites de una sola dirección

`src/features/account-deletion/` (hexagonal en el cliente), consumido desde `settings/account` (tarjeta de peligro) y desde dos páginas públicas de enlace:

```text
features/account-deletion/
  api/
    request-deletion.ts     ← PUERTO paso 1 (iniciar: frase + locale)
    get-deletion-status.ts  ← PUERTO paso 2 (retomar)
    resend-deletion.ts      ← PUERTO paso 3 (reenviar código)
    confirm-deletion.ts     ← PUERTO paso 4 (código 6 dígitos)
    confirm-deletion-link.ts← PUERTO paso 5 (público, token)
    cancel-deletion.ts      ← PUERTO paso 6 (público, token)
  components/
    DangerZoneCard.tsx      ← abre el modal de frase
    ConfirmPhraseDialog.tsx ← gesto "ELIMINAR MI CUENTA"
    DeletionCodeScreen.tsx  ← OTP + reenvío con contador + expiración
    DeletionScheduledNotice.tsx ← estado público "programada para {scheduledFor}"
  lib/teardown.ts           ← cierre de sesión local tras DELETION_PENDING
  messages                  ← namespace settings.dangerZone.* (ADR-0048)
app/[locale]/(public)/account/delete/confirm/page.tsx ← página del enlace confirmar
app/[locale]/(public)/account/delete/cancel/page.tsx  ← página del enlace cancelar
```

- Los **adaptadores** de los puertos son rutas BFF (D2); ningún componente hace `fetch` al endpoint de borrado directamente.
- Dependencia de un solo sentido (regla `no-restricted-imports`, como [[ADR-0051]] D4.1): `features/account-deletion/**` importa solo de `@/lib/**`, `@/features/auth` (para `clearSession`) y de sí mismo.

### D2. Adaptadores BFF: autenticados para los pasos con sesión, públicos para los enlaces; la cookie se derriba donde el contrato revoca sesiones

Rutas BFF nuevas (añadir a `endpoints.bff`; destino = los `/api/v1/...` del contrato):

| Paso | Ruta BFF | Backend | Auth | Cookie |
|---|---|---|---|---|
| 1 iniciar | `POST /api/me/account/deletion` | `/me/account/deletion` | Bearer reenviado | — |
| 2 retomar | `GET /api/me/account/deletion` | `/me/account/deletion` | Bearer reenviado | — |
| 3 reenviar | `POST /api/me/account/deletion/resend` | `.../resend` | Bearer reenviado | — |
| 4 confirmar | `POST /api/me/account/deletion/confirm` | `.../confirm` | Bearer reenviado | **drop `cpm.rt` en 202** |
| 5 enlace confirmar | `POST /api/auth/account-deletion/confirm-link` | `/auth/account-deletion/confirm-link` | **público** | **drop `cpm.rt` en 202** |
| 6 enlace cancelar | `POST /api/auth/account-deletion/cancel` | `/auth/account-deletion/cancel` | **público** | — |

- **Por qué BFF y no `apiRequest` directo:** los pasos que revocan todas las sesiones (4 y 5) deben derribar la cookie `cpm.rt` HttpOnly, que **solo el BFF puede tocar**; hacerlo en el mismo adaptador vuelve el teardown atómico (un `Set-Cookie: cpm.rt=; Max-Age=0` en el `202`). Los pasos 1–3 también pasan por BFF por consistencia de la capa HTTP (`CLAUDE.md` §7) y para leer `Retry-After` del `429` del lado servidor (`apiRequest` no expone encabezados).
- **Pasos públicos (5 y 6):** mismo patrón que el proxy del enlace mágico de verificación (`src/app/api/auth/email/verify-link/route.ts`): reenvían **solo** `{token}` (allowlist estricta), **nunca** lo registran, propagan `Retry-After`, y toleran respuestas que no son problem+json. El paso 5 además derriba `cpm.rt` por si el enlace se abre en el mismo navegador con sesión.
- Ninguna ruta reenvía el `traceId` ni el `detail` crudo al cliente. `catch` → `503` controlado.
- Si el servicio deja de aceptar el bearer directo, el salto BFF→backend usa la credencial firmada de [[ADR-0038]]; `X-Client-IP`/`UA` nunca se reenvían sin firmar.

### D3. Paso 1 — frase de confirmación exacta por idioma

- El modal exige teclear exactamente `ELIMINAR MI CUENTA` (es) o `DELETE MY ACCOUNT` (en), según el `locale` activo; comparación exacta, sin recortar. Botón destructivo **deshabilitado** hasta coincidencia.
- Se envía `{confirmation, locale}` con el `locale` del segmento de URL (ADR-0048), no uno inferido del navegador.
- `409 EMAIL_NOT_VERIFIED` → en vez de un error seco, se encamina al banner/flujo de verificación ya existente (`project_email_verification_otp`), porque el correo verificado es prerrequisito del contrato.
- Guard de doble envío; accesibilidad (foco atrapado, `Escape`, `aria-describedby`, objetivo táctil ≥ 44×44).

### D4. Pasos 2–4 — pantalla del código OTP

- Tras el `202 CHALLENGE_SENT`, se muestra `DeletionCodeScreen`: input de 6 dígitos, `maskedEmail`, cuenta regresiva de expiración (`expiresInSeconds`, 15 min) y botón **Reenviar** habilitado según `resendAvailableInSeconds` y `resendsRemaining`.
- **Retomar (paso 2):** al montar una pantalla que podría tener un reto activo (p. ej. volver a `settings/account`), se consulta `GET` una vez; `200` restaura la pantalla del código con los contadores; `204` no hace nada. Esto evita dejar al usuario atrapado si recarga.
- **Confirmar (paso 4):** `400 ACCOUNT_DELETION_CODE_INVALID` lee `attemptsRemaining=N` de `errors`; si `N>0` se muestra "Código incorrecto, te quedan N intentos"; si `N=0` se vuelve al paso 1 (reto consumido). `409 NO_ACTIVE_CHALLENGE` también vuelve al paso 1.
- `429` en reenviar respeta `Retry-After`; el botón queda deshabilitado con la cuenta regresiva.
- Minimalismo ([[feedback_minimal_ui_messages]]): se muestran los contadores que el contrato entrega (son datos de estado, no pre-avisos inventados), sin alarmas extra.

### D5. Páginas de enlace de correo (pasos 5 y 6) — nunca llamar al backend en la carga

- Rutas `/{locale}/account/delete/confirm?token=` y `/{locale}/account/delete/cancel?token=`.
- Patrón idéntico al enlace mágico de verificación (Part B): **no** se verifica/confirma/cancela al cargar; se lee el `token` de la URL, se **borra de la URL** (`history.replaceState`), `metadata` con `referrer: "no-referrer"`, y la acción solo se dispara al **hacer clic** en el botón. Razón: los antivirus de correo prefetchean los enlaces y quemarían el token de un solo uso.
- `confirm`: al pulsar → `confirmDeletionLink(token)`; `202` → aviso "programada para {scheduledFor}" + teardown D6 (puede estar anónimo en otro dispositivo; si hay sesión local, se limpia). `400 ACCOUNT_DELETION_LINK_INVALID` → estado "enlace no válido".
- `cancel`: al pulsar → `cancelDeletion(token)`; `204` → "Tu eliminación fue cancelada; tu cuenta sigue activa" con CTA a `/login` (el contrato **no** inicia sesión). `400 ACCOUNT_DELETION_CANCEL_LINK_INVALID` → "enlace no válido".

### D6. Estado "programada" + teardown tras `DELETION_PENDING`

- `scheduledFor` llega en UTC: se muestra en la **zona local** del navegador (`Intl.DateTimeFormat`), junto con la gracia de 14 días y cómo cancelar (revisar el correo). Componente `DeletionScheduledNotice`, usable tanto tras el código (paso 4) como tras el enlace (paso 5).
- `lib/teardown.ts` (disparado por cualquier `DELETION_PENDING`, o por un `401` recibido durante el flujo autenticado = sesión ya revocada):
  1. `clearSession()` — borra el access token en memoria.
  2. Purga el estado cacheado de perfil, portafolio y transacciones (como el interceptor en un 401, `CLAUDE.md` §7).
  3. La cookie `cpm.rt` ya viene borrada por el BFF (D2) en los pasos 4/5.
  4. `router.replace()` a la pantalla pública con el aviso de `scheduledFor`. **No** se espera ninguna llamada protegida ni el 401.
  5. El "atrás" no reexpone pantallas protegidas (misma propiedad que el logout, `CLAUDE.md` §8).

### D7. Login y OAuth con cuenta en gracia

- El formulario de login mapea `403 ACCOUNT_DELETION_PENDING` a un mensaje controlado: "Tu cuenta está programada para eliminarse. Revisa tu correo para cancelar." con pista de dónde está el enlace de cancelar. No se trata como credenciales inválidas.
- El callback de Google OAuth mapea `oauth_error=ACCOUNT_DELETION_PENDING` al mismo mensaje, en la pantalla de callback controlada (nunca una página en blanco, `CLAUDE.md` §9).
- **Refresh en gracia (aprobado por el usuario 2026-12-18; backend sin commit aún):** `POST /api/v1/tokens/refresh` responde `403 ACCOUNT_DELETION_PENDING` si la cuenta está en `DELETION_PENDING`, y `401` si la sesión ya está cerrada; en ambos casos el refresh token queda revocado. La ruta BFF de refresh (`src/app/api/auth/refresh/route.ts`) debe tratar ese `403` **igual que el login**: borrar `cpm.rt` y las demás cookies, limpiar el access token en memoria y llevar al aviso de eliminación pendiente, **sin** bucle de reintento. El `401` sigue su camino actual (sesión expirada → `/login`, `CLAUDE.md` §7/§8). Esto cubre el caso límite en que una pestaña abierta intenta renovar el token tras programarse la eliminación.

### D8. Mapa de errores a mensajes controlados

| `errorCode` / situación | Paso | Qué ve el usuario | Acción |
|---|---|---|---|
| `ACCOUNT_DELETION_CONFIRMATION_MISMATCH` / `VALIDATION_FAILED` | 1 | "La frase no coincide." | Mantener en el modal |
| `EMAIL_NOT_VERIFIED` (409) | 1 | Encaminar al flujo de verificación de correo | Verificar primero |
| `ACCOUNT_DELETION_INVALID_STATE` (409) | 1 | Mensaje genérico | No reintentar |
| `ACCOUNT_DELETION_NO_ACTIVE_CHALLENGE` / `NO_ACTIVE_CHALLENGE` (409) | 3/4 | "La solicitud expiró, vuelve a empezar." | Volver al paso 1 |
| `ACCOUNT_DELETION_CODE_INVALID` (400) | 4 | "Código incorrecto, te quedan N intentos" (N>0) / volver al paso 1 (N=0) | Según `attemptsRemaining` |
| `ACCOUNT_DELETION_LINK_INVALID` (400) | 5 | "Este enlace ya no es válido." | CTA a reintentar desde ajustes |
| `ACCOUNT_DELETION_CANCEL_LINK_INVALID` (400) | 6 | "Este enlace de cancelación ya no es válido." | CTA a soporte/login |
| `ACCOUNT_DELETION_PENDING` (403) | login/OAuth | Mensaje con pista de cancelar | — |
| `429` (cualquiera) | 1/3/4 | "Demasiados intentos, espera N." (de `Retry-After`) | Botón con cuenta regresiva |
| `401` durante el flujo | 1–4 | — (éxito: ya revocada) | Teardown D6 |
| `500`/`503`/red | cualquiera | "El servicio no está disponible ahora." | Reintento manual |

Nunca se renderiza `traceId`, `detail` crudo ni traza. Todas las cadenas salen de `messages/*.json` bajo `settings.dangerZone.*` con paridad es/en (ADR-0048) y tipos en `es.d.json.ts`.

### D9. Seguridad del consumo

| # | Regla | Dónde |
|---|---|---|
| S1 | El borrado solo avanza con gesto de frase + OTP (o enlace de un solo uso). Ninguna página de enlace llama al backend en la carga ni en `mount`; solo al clic. | Páginas D5; rutas BFF solo aceptan sus métodos |
| S2 | Ningún JWT, código OTP, `token`, `Authorization`, `traceId` ni payload aparece en DOM, `localStorage`, `sessionStorage`, URL, consola ni analítica. El `token` del enlace se borra de la URL al cargar. | Rutas BFF no registran; páginas hacen `replaceState`; `security.spec.ts` revisa tras el flujo |
| S3 | El access token va en el encabezado `Authorization` al BFF, nunca en URL/query. El `token`/`code` van en el body, nunca en query. | puertos D2 |
| S4 | Se respeta `Retry-After`; guards de doble envío; reenvío limitado por `resendsRemaining`/`resendAvailableInSeconds`. | puertos + pantallas |
| S5 | Solo se propagan `errorCode` conocidos; problem+json desconocido o 400 en HTML del contenedor se tolera sin parsear ni registrar. | rutas BFF + puertos |
| S6 | Si el servicio deja de aceptar el bearer directo, el BFF usa la credencial firmada de [[ADR-0038]]; el JWT del usuario nunca se filtra a un tercero. | rutas BFF |
| S7 | Teardown a prueba de fallos: aunque la purga de caché o la cookie fallen, `clearSession()` + redirección se ejecutan igual (patrón `finally`). | `lib/teardown.ts` |

### D10. Funciones de aptitud (el ArchUnit del cliente)

1. **Límite de módulo:** `no-restricted-imports` + `boundaries.test.ts` — `features/account-deletion` solo importa de `@/lib`, `@/features/auth` y de sí mismo.
2. **Forma de cada petición:** pruebas que fijan método, ruta y body de cada puerto (p. ej. iniciar envía `{confirmation, locale}`; confirm envía `{code}`; enlaces envían solo `{token}`), y que el `Authorization` va presente solo en los pasos autenticados.
3. **Gesto obligatorio:** el botón del paso 1 está deshabilitado hasta la frase exacta por idioma; no se dispara ninguna petición antes.
4. **Nada en la carga de los enlaces:** pruebas de que montar las páginas `confirm`/`cancel` **no** hace ninguna petición; solo el clic la dispara; el `token` se borra de la URL al cargar.
5. **Allowlist del BFF:** `route.test.ts` por ruta — método correcto; bearer reenviado solo en los pasos autenticados; `token`/`code` nunca registrados; `traceId` no sale; `Retry-After` propagado; `Set-Cookie cpm.rt Max-Age=0` en los pasos 4 y 5.
6. **Seguridad end-to-end:** `security.spec.ts` — tras recorrer el flujo no hay JWT/OTP/token en DOM/almacenamiento, y la consola no registró nada sensible.
7. **i18n:** `i18n:check` exige paridad es/en de `settings.dangerZone.*`, incluidas las dos frases exactas.
8. **Zona horaria:** prueba de que `scheduledFor` (UTC) se formatea en la zona local y no se muestra crudo.

## Options Considered

### Opción A: pasos autenticados directos (`apiRequest`) + `logout` aparte; enlaces por BFF

| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja |
| Costo | Bajo |
| Escalabilidad | Media |
| Familiaridad | Alta |

**Pros:** menos rutas BFF.
**Contras:** el teardown de la cookie en los pasos 4/5 queda en un segundo paso no atómico; `apiRequest` no expone `Retry-After`, obligando a `fetch` crudo en varios puertos. Inconsistente con "todo el HTTP por la capa centralizada".

### Opción B: adaptadores BFF para todos los pasos; la cookie se derriba donde el contrato revoca sesiones (elegida)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Media (rutas pequeñas, plantilla existente) |
| Costo | Bajo (misma forma que `password/reset` y `email/verify-link`) |
| Escalabilidad | Buena: teardown atómico, un custodio de la cookie |
| Familiaridad | Alta: patrón actual de `src/app/api/*` |

**Pros:** teardown atómico; `Retry-After` leído en el servidor; patrón público ya probado para los enlaces; coincide con la propiedad de la cookie del BFF.
**Contras:** seis rutas que mantener; el navegador adjunta el bearer en los pasos autenticados.

### Opción C: zona de peligro embebida sin módulo ni doble factor en el cliente

Rechazada: sin módulo se acopla al formulario de perfil y se pierden los límites de [[ADR-0051]]; omitir el gesto/estado del OTP en el cliente deja una UX rota aunque el backend exija el código.

## Trade-off Analysis

La decisión cambia seis rutas BFF pequeñas por **atomicidad del teardown, un solo custodio de la cookie y lectura de `Retry-After` del lado servidor**. En una acción con doble factor y revocación total de sesiones, la ventana de la Opción A (sesiones revocadas en backend pero cookie viva en el cliente) es justo el estado inconsistente a evitar. El costo —adjuntar el bearer a un salto de mismo origen— es trivial y ya es como el cliente autentica el resto.

La ventana de gracia de 14 días y el OTP, que en el borrador ADR-0053 quedaban como "a revisar" del backend, **ya existen en el contrato**: el frontend las consume, no las inventa. Eso resuelve la divergencia con la referencia (CoinMarketCap) sin poner seguridad solo en el navegador.

## Consequences

**Más fácil**

- Revisar PRs: las funciones de aptitud de D10 marcan el diff exacto de cada paso.
- Razonar sobre la sesión tras el borrado: los adaptadores la derriban donde el contrato la revoca.
- Reaprovechar patrones ya probados: OTP (verificación de correo) y enlace mágico que no llama en la carga (Part B).

**Más difícil**

- Seis puertos + seis rutas BFF + dos páginas públicas + pantalla de código: más superficie que el borrado inmediato del borrador anterior, a cambio de la seguridad que pide el contrato.
- Dos frases exactas localizadas que mantener en paridad i18n.

**A revisar / pedir al backend por la sesión GBM (no editar el backend aquí)**

- Retiro del legado `DELETE /users/me` (F3): pendiente en el backend; hoy aún borra o responde `409 ACCOUNT_DELETION_BLOCKED`. El frontend ya no lo usa; GBM avisa cuando F3 esté lista.
- El `403 ACCOUNT_DELETION_PENDING` en `/tokens/refresh` está aprobado pero sin commit en el backend (D7); verificar contra el YAML al implementar y no desplegar el manejo del frontend antes de que el backend lo emita.
- Reconfirmar nombres/campos finales contra el YAML al implementar (fuente de verdad), por si cambian antes del push.

## Action Items

1. [x] Numeración resuelta con GBM (2026-12-18): 0060 (0058/0059 ya usados en el backend).
2. [ ] F1: añadir a `endpoints` las 6 rutas BFF + sus destinos backend; rutas en `src/app/api/me/account/deletion/**` y `src/app/api/auth/account-deletion/**` con sus `route.test.ts` (D10.5).
3. [ ] F1: puertos `request/get/resend/confirm/confirm-link/cancel-deletion.ts` (fetch crudo donde haga falta leer `Retry-After`; mapeo de `errorCode` de D8; `401`→éxito) + pruebas de forma (D10.2).
4. [ ] F1: `DangerZoneCard` + `ConfirmPhraseDialog` (frase exacta por idioma, D3) + `DeletionCodeScreen` (OTP, reenvío, expiración, retomar, D4) + pruebas D10.3/D10.4.
5. [ ] F1: páginas públicas `account/delete/confirm` y `account/delete/cancel` (no llaman al backend en la carga, `replaceState`, `referrer:no-referrer`, D5).
6. [ ] F1: `DeletionScheduledNotice` (UTC→local, D6/D10.8) + `lib/teardown.ts` (D6).
7. [ ] F1: mapeo de `403 ACCOUNT_DELETION_PENDING` en login, en el callback de Google (`oauth_error=...`) y en la ruta BFF de refresh (`src/app/api/auth/refresh/route.ts`: 403→borrar cookies + aviso pendiente sin reintento; 401 sin cambios) (D7). Desplegar el manejo de refresh solo cuando el backend emita ese 403.
8. [ ] F1: claves `settings.dangerZone.*` (incluidas las dos frases) en `messages/{es,en}.json` + `es.d.json.ts`; `i18n:check` verde (D10.7); `security.spec.ts` del flujo + boundary lint (D10.1/D10.6).
