# Pago Fácil

Abre `/pago-facil` con `npm run dev`. La demo local ofrece estos escenarios.

| RUT de ejemplo | Resultado |
| --- | --- |
| `11.111.111-1` | Mensualidad por vencer |
| `22.222.222-2` | Mensualidad vencida |
| `33.333.333-3` | Mensualidad pagada |

## Configuración

| Variable de compilación | Uso |
| --- | --- |
| `VITE_PAGO_FACIL_DEMO=false` | Usa la API en desarrollo. El build de producción excluye la demo. |
| `VITE_PAGO_FACIL_API_URL` | URL base. Por defecto es `/api/pago-facil`. Enruta ese prefijo al backend desde el proxy del sitio o usa la URL HTTPS del backend con CORS para el origen del sitio. |
| `VITE_PAGO_FACIL_CHECKOUT_ENABLED=true` | Habilita el botón de pago. Por defecto está deshabilitado. Con datos de demo, habilita una simulación local. |

Define las variables en `.env.local` para Vite. En Docker Compose, configura la URL y la opción de checkout antes de construir la imagen. Las variables `VITE_` son públicas.

Para conectar Vite a un backend local en el mismo origen, configura `VITE_PAGO_FACIL_DEMO=false` y `PAGO_FACIL_DEV_UPSTREAM=http://127.0.0.1:3000` en `.env.local`. Vite conserva el prefijo `/api/pago-facil/` al proxy.

## Contrato de la API

Los endpoints con cuerpo reciben JSON. Las respuestas se sirven con `Cache-Control: no-store`.

### POST /consulta

Recibe `{ "rut": "11111111-1" }`. Devuelve `{ "status": "none" }` cuando el RUT es desconocido o no hay mensualidad disponible. Para un cargo encontrado, devuelve este objeto.

```json
{
  "status": "due",
  "period": "2026-12",
  "amount": 85000,
  "dueDate": "2026-12-10",
  "daysUntilDue": 5,
  "checkoutToken": "token-opaco-de-vida-corta",
  "latePolicy": {
    "effectiveDate": "2026-12-16",
    "description": "Tienes 5 días corridos después del vencimiento para pagar. Si el pago sigue pendiente al finalizar ese plazo, tus servicios se suspenden hasta que el pago se confirme."
  }
}
```

- `status` puede ser `due`, `processing`, `paid` o `none`. `amount` es un entero en pesos chilenos. Calcula `daysUntilDue` por día calendario en `America/Santiago`. El valor es negativo después del vencimiento.
- Obtén el monto y el vencimiento desde el acuerdo de cada cliente. La política de atraso es la misma para todos y usa cinco días corridos de gracia. Para un cargo pendiente, la fecha de suspensión se calcula a partir del vencimiento. Usa `null` en `checkoutToken` si el cobro no se puede iniciar.
- Valida el dígito verificador en el servidor, limita las consultas repetidas con HTTP 429 y excluye el RUT de los registros de solicitudes. La búsqueda por RUT es pública y solo devuelve los datos necesarios para pagar.

### POST /checkout

Recibe `{ "token": "token-opaco-de-vida-corta" }` y devuelve `{ "checkoutUrl": "https://www.mercadopago.cl/checkout/..." }`. Vincula el token al cargo y valida el importe y la disponibilidad en el servidor antes de crear o reutilizar la orden. Usa idempotencia para reintentos y devuelve HTTP 409 si el estado del cargo cambió. Conserva las credenciales de Mercado Pago exclusivamente en el servidor.

### POST /estado

Recibe `{ "token": "referencia-opaca-del-retorno" }` y devuelve `{ "status": "paid" }`. Los estados válidos son `paid`, `pending`, `failed` y `expired`. Usa un token de solo consulta vinculado al intento de pago, distinto al token de checkout. Devuelve HTTP 404 o 410 para referencias inválidas o expiradas.

La integración prevista usa [Checkout Pro mediante Orders API](https://www.mercadopago.cl/developers/es/reference/online-payments/checkout-pro-orders/overview). Configura las URL de retorno hacia `/pago-facil?checkout=<referencia-opaca>`. Confirma el estado con la información verificada por el servidor y procesa las notificaciones de Mercado Pago de forma idempotente. Los parámetros añadidos al retorno son informativos. [URLs de retorno de Checkout Pro](https://www.mercadopago.cl/developers/es/docs/checkout-pro-orders/web-integration/configure-back-urls)

## Panel del equipo

Abre `/login` directamente. La misma ruta muestra el panel después de iniciar sesión. La demo de Vite muestra sus credenciales ficticias en pantalla y permite consultar en `/pago-facil` el RUT de ejemplo del panel, `44.444.444-4`, junto con los clientes agregados en ese navegador. En producción, las cuentas y la sesión se administran en el backend.

### Contrato del panel

Usa el mismo prefijo que Pago Fácil más `/staff`. Todos los endpoints internos, salvo el inicio de sesión, verifican la sesión en el servidor. Emite la sesión en una cookie de seguridad `HttpOnly`, `Secure` y `SameSite` cuando corresponda. Verifica el origen en operaciones de escritura, invalida la sesión al cerrar y devuelve HTTP 401 si falta o expiró. La configuración de origen compartido permite usar la cookie desde la landing y la API. Responde con `Cache-Control: no-store`.

| Método y ruta | Cuerpo | Respuesta |
| --- | --- | --- |
| `GET /staff/session` | — | `{ "name": "Equipo Samod" }` o 401 |
| `POST /staff/login` | `{ "email": "...", "password": "..." }` | Cookie de sesión y `{ "name": "Equipo Samod" }` |
| `POST /staff/logout` | `{}` | HTTP 204 y cookie invalidada |
| `GET /staff/clients` | — | Array de clientes con su mensualidad actual |
| `POST /staff/clients` | Campos del acuerdo | Cliente creado con su mensualidad actual |
| `PUT /staff/clients/:id` | Campos del acuerdo | Cliente actualizado con su mensualidad actual |
| `PATCH /staff/clients/:id/status` | `{ "active": false }` para archivar o `{ "active": true }` para reactivar | Cliente actualizado, con `active` y `currentBill` |
| `GET /staff/clients/:id/payments` | — | Array de pagos ordenado del más reciente al más antiguo |
| `POST /staff/clients/:id/payments` | `{ "period": "2026-12", "paidOn": "2026-12-05", "reference": "" }` | Pago por transferencia registrado |

En el inicio de sesión, devuelve 401 para credenciales inválidas y 429 para intentos repetidos. El cuerpo para crear y editar clientes tiene este formato.

```json
{
  "rut": "44444444-4",
  "name": "Empresa de ejemplo",
  "service": "Soporte y mantenimiento web",
  "amount": 85000,
  "dueDay": 20,
  "graceDays": 5,
  "latePolicy": "Tienes 5 días corridos después del vencimiento para pagar. Si el pago sigue pendiente al finalizar ese plazo, tus servicios se suspenden hasta que el pago se confirme."
}
```

El objeto devuelto incluye esos mismos campos, el `id` opaco del cliente, `active` y `currentBill`. Este último contiene `period`, `amount`, `dueDate`, `daysUntilDue` y `status` con los tipos de la consulta pública. Puede ser `null` si no hay cobro activo. Devuelve 409 ante un RUT duplicado y 422 ante valores inválidos. Normaliza y valida el RUT en el servidor y mantén la unicidad también al editarlo.

`GET /staff/clients` incluye activos y archivados. Los registros existentes pueden inicializarse con `active: true`. Archivar conserva el mismo ID, el RUT y el historial. La consulta pública devuelve `{ "status": "none" }` y el panel recibe `currentBill: null` mientras el cliente esté archivado. Rechaza nuevos cobros, intentos de checkout y transferencias para ese cliente, incluyendo intentos hechos con tokens emitidos antes de archivarlo. Conserva el historial y procesa los resultados de intentos ya enviados al proveedor para reconciliar pagos. Reactivar vuelve a habilitar la consulta y el cobro aplicable bajo el mismo acuerdo. La operación de estado acepta reintentos con el mismo valor y devuelve 404 si el cliente no existe.

El cobro toma el mes calendario vigente en `America/Santiago`. Si el mes tiene menos días que `dueDay`, vence el último día del mes. `graceDays` y `latePolicy` se mantienen en el contrato con valores fijos y no se configuran por cliente. El backend aplica esta regla también a los acuerdos anteriores. Si la mensualidad vence el 20, la gracia incluye del 21 al 25 y la suspensión aplica desde el 26 si sigue impaga. La suspensión y la reactivación del servicio corresponden al backend. La reactivación ocurre tras confirmar el pago. Un cobro pagado conserva el monto y la fecha registrados aunque se edite el acuerdo.

Cada transferencia devuelve `id`, `period`, `amount`, `paidOn`, `reference` y `method: "transfer"`. El historial usa esa misma estructura y admite también `"mercadopago"` como método. El panel registra transferencias de la mensualidad vigente. El backend obtiene el monto desde el cobro, valida la fecha y persiste la transferencia como pago confirmado. Devuelve 409 si el período o estado cambió o si ya existe un pago confirmado. La consulta pública debe reflejar ese mismo estado y devolver únicamente los campos de la mensualidad pública.

## Integración en servidor

1. Levanta el backend en la red Docker externa `proxy_network` con un nombre alcanzable desde Nginx. El servicio debe atender las rutas completas bajo `/api/pago-facil/`. Aprovisiona la cuenta del equipo y las credenciales del proveedor en el entorno del backend.
2. En el `.env` de Docker Compose, deja `VITE_PAGO_FACIL_API_URL=/api/pago-facil`, define `PAGO_FACIL_UPSTREAM=http://nombre-del-backend:3000` usando el nombre y puerto reales, y deja `VITE_PAGO_FACIL_CHECKOUT_ENABLED=false` durante la integración. El upstream se escribe como origen, sin ruta ni barra final. Docker configura el proxy a partir de esa variable al iniciar Nginx. Si queda vacía, la API del mismo origen responde 503 en JSON y la landing sigue disponible. [Plantillas de Nginx en Docker](https://github.com/nginx/docker-nginx/blob/master/entrypoint/20-envsubst-on-templates.sh) · [Proxy de Nginx](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)
3. Valida con `docker compose config --quiet`. En el servidor de pruebas, ejecuta `docker compose up -d --build` y luego `docker compose exec wearesamod-landing nginx -t`. Usa el dominio HTTPS del entorno para verificar `/`, `/pago-facil` y `/login`, y confirma que `GET /api/pago-facil/staff/session` responde 401 en JSON sin una sesión.
4. Con un cliente ficticio, comprueba el alta, la consulta por RUT, la transferencia, el archivo, la consulta sin cobro y la reactivación con su historial. Verifica que el dominio HTTPS permita iniciar y cerrar la sesión. Si un proxy externo ya enruta `/api/pago-facil/`, puede apuntar directamente al backend y dejar vacío el upstream de Nginx.
5. Cuando checkout, retorno y notificaciones ya estén verificados en el entorno de pruebas, activa `VITE_PAGO_FACIL_CHECKOUT_ENABLED=true` al construir la imagen que vaya a usar pagos reales.
