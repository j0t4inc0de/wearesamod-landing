# Backend de Pago Fácil

Servicio HTTP en Node.js (`>=22`, `node:sqlite`) y Express bajo el prefijo `/api/pago-facil`.

## Arquitectura y persistencia

- Entrada: `backend/src/server.js` inicializa `createApp()` desde `backend/src/app.js`.
- Base de datos: SQLite (`WAL` y `foreign_keys = ON`) en `backend/src/db.js`.
  - `clients`: `id`, `rut` (único, normalizado `12345678-K`), `name`, `service`, `amount` (entero CLP), `due_day` (1-31), `active` (`1`/`0`), `created_at`, `updated_at`.
  - `payments`: `id`, `client_id`, `period` (`YYYY-MM`), `amount`, `paid_on` (`YYYY-MM-DD`), `reference`, `method` (`transfer` | `mercadopago`), `status` (`paid`), `provider_ref`, `created_at`. Índice único parcial en `(client_id, period)` donde `status = 'paid'`.
  - `checkout_attempts`: tokens opacos `checkout_token` (15 min) y `return_token` (24 h), `provider_order_id`, `checkout_url`, `status` (`created` | `pending` | `paid` | `failed` | `expired`).
  - `staff_sessions`: `token`, `name`, `email`, `expires_at`, `created_at`.

## Reglas de negocio

- Calendario (`backend/src/lib/calendar.js`): opera en zona horaria `America/Santiago`. Si `due_day` excede los días del mes vigente, vence el último día del mes. Gracia fija de 5 días corridos (`effectiveDate = dueDate + 6 días`).
- Cálculo de cobro (`backend/src/lib/billing.js`):
  - Cliente archivado (`active = 0`): `currentBill = null` y `/consulta` responde `{ "status": "none" }`.
  - Si existe pago `paid` en el período actual: `status = "paid"` conservando el `amount` registrado en el pago aunque se edite el acuerdo.
  - Si existe intento `pending` vigente: `status = "processing"`.
  - En otro caso: `status = "due"`.

## Seguridad

- Sesiones del panel (`backend/src/lib/auth.js`): cookie `samod_staff_session` (`HttpOnly`, `SameSite=Lax`, `Secure` según `COOKIE_SECURE` o `X-Forwarded-Proto: https`).
- Validación de `Origin` en métodos de escritura (`POST`, `PUT`, `PATCH`) cuando el navegador envía cabecera `Origin`.
- Comparación en tiempo constante (`crypto.timingSafeEqual`) para correo y contraseña en `/staff/login`.
- Rate limiting en memoria (`backend/src/lib/rateLimit.js`): 30 req/min en `POST /consulta` y 20 req/15 min en `POST /staff/login` (responde `429`).
- Producción (`NODE_ENV=production`): `backend/src/config.js` aborta el arranque si `STAFF_PASSWORD` falta o usa valores por defecto.
- Cabeceras: `Cache-Control: no-store` en todo `/api/pago-facil` y `x-powered-by` deshabilitado.

## Endpoints

### Públicos (`/api/pago-facil`)

- `POST /consulta`: recibe `{ rut }`. Valida módulo 11 (`422` si es inválido). Devuelve `{ status: "none" }` si no existe o está archivado, o `{ status, period, amount, dueDate, daysUntilDue, checkoutToken, latePolicy }`.
- `POST /checkout`: recibe `{ token }`. Verifica vigencia, estado `due` y cliente activo (`409` si cambió). Reutiliza preferencia `pending` si existe o crea una en Mercado Pago (`503` si falta `MERCADOPAGO_ACCESS_TOKEN`).
- `POST /estado`: recibe `{ token }` (`return_token`). Devuelve `{ status: "paid" | "pending" | "failed" | "expired" }`, o `404`/`410` si no existe o expiró.
- `POST /webhooks/mercadopago`: consulta `GET /v1/payments/:id` en Mercado Pago con `MERCADOPAGO_ACCESS_TOKEN` y actualiza `checkout_attempts` y `payments` de forma idempotente.
- `GET /health`: responde `200 { "ok": true }`.

### Panel interno (`/api/pago-facil/staff`)

- `GET /session`: devuelve `200 { name }` o `401`.
- `POST /login`: recibe `{ email, password }`, emite cookie y devuelve `{ name }` (`401` o `422` si falla).
- `POST /logout`: requiere sesión, elimina la sesión en SQLite, expira la cookie y devuelve `204`.
- `GET /clients`: lista clientes activos y archivados con `currentBill`.
- `POST /clients`: crea cliente (`201`). Valida RUT (`422`) y unicidad (`409`).
- `PUT /clients/:id`: edita acuerdo (`200`), valida existencia (`404`), campos (`422`) y unicidad de RUT (`409`).
- `PATCH /clients/:id/status`: recibe `{ active: boolean }`, archiva o reactiva (`200`, `404`, `422`).
- `GET /clients/:id/payments`: historial de pagos ordenado de más reciente a más antiguo.
- `POST /clients/:id/payments`: recibe `{ period, paidOn, reference }`. Registra transferencia (`method: "transfer"`) para el período actual (`201`). Responde `409` si el cliente está archivado, el período no coincide o ya está pagado.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto HTTP (por defecto `3000`) |
| `DB_PATH` | Ruta del archivo SQLite (en Docker `/app/data/pago-facil.sqlite`) |
| `STAFF_EMAIL` | Correo del panel interno |
| `STAFF_PASSWORD` | Contraseña del panel interno (obligatoria en producción) |
| `STAFF_NAME` | Nombre devuelto por `/staff/session` y `/staff/login` |
| `SESSION_TTL_HOURS` | Duración de sesión en horas (por defecto `12`) |
| `COOKIE_SECURE` | `true`, `false` o `auto` |
| `CORS_ORIGIN` | Orígenes permitidos separados por coma (si no hay proxy en el mismo origen) |
| `PUBLIC_BASE_URL` | URL pública base para `notification_url` de Mercado Pago |
| `MERCADOPAGO_ACCESS_TOKEN` | Token privado de Mercado Pago (opcional si solo se usan transferencias) |
| `MERCADOPAGO_SANDBOX` | `true` para usar `sandbox_init_point` |

## Ejecución y pruebas

- Desarrollo local: `cd backend && npm run dev` (carga `backend/.env` con `--env-file-if-exists=.env`).
- Pruebas: `cd backend && npm test` (`node --test tests/*.test.js` sobre SQLite `:memory:`).
- Contenedor: `docker-compose.yml` levanta `pago-facil-backend` con volumen `pago_facil_data` conectado a `proxy_network` y enrutado desde Nginx mediante `PAGO_FACIL_UPSTREAM=http://pago-facil-backend:3000`.
