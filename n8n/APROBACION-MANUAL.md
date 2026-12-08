# Avisos de transferencia y aprobación manual

Para instalar y comprobar el flujo en el servidor, sigue la [guía de despliegue de n8n y Pago Fácil](../docs/DESPLIEGUE-N8N-PAGO-FACIL.md).

El cliente consulta su RUT en `/pago-facil`. **Pago realizado** muestra el formulario con nombre del local, monto, RUT consultado y fecha de transferencia. El equipo revisa los avisos y el abono en Mercado Pago desde `/login`. La aprobación registra el pago. El rechazo guarda un motivo visible en Pago Fácil. El campo `systemName` del contrato conserva el nombre declarado del local.

En Vite, consulta el RUT ficticio `44.444.444-4` y envía un aviso. Abre `/login` en el mismo navegador y usa las credenciales de demostración. Puedes confirmar o rechazar el aviso desde **Transferencias por revisar**. La demo guarda datos en el navegador. El envío de correo se prueba en n8n con su credencial Gmail.

## API que consume el frontend

Las rutas usan el prefijo `/api/pago-facil`. Las rutas de equipo usan la sesión existente en el backend de `main`.

| Ruta | Cuerpo | Respuesta de éxito |
| --- | --- | --- |
| `POST /transfer-reports` | `{ "rut": "44444444-4", "period": "2026-12", "systemName": "Soporte web", "amount": 85000, "paidOn": "2026-12-08" }` | La misma estructura que `POST /consulta`, con `status: "processing"` y el resumen `transferReport`. |
| `GET /staff/transfer-reports` | — | Array de avisos ordenado del más reciente al más antiguo. |
| `PATCH /staff/transfer-reports/:id` | `{ "decision": "approve" }` o `{ "decision": "reject", "reason": "El monto abonado es inferior al cobro." }` | Aviso actualizado con los mismos campos del listado. |

Devuelve fechas de calendario en `YYYY-MM-DD` y marcas de tiempo como instantes ISO 8601 con zona. El listado usa `id`, `clientId`, `rut`, `period`, `systemName`, `amount`, `expectedAmount`, `paidOn`, `submittedAt`, `suspensionAt`, `protectedUntil`, `serviceSuspended`, `status`, y para avisos resueltos `decidedAt` y el motivo si corresponde. El estado del aviso es `pending`, `approved` o `rejected`.

En la consulta pública, adjunta solo `transferReport: { status, protectedUntil, serviceSuspended, reason }`. Elimina el motivo del objeto si aún no hay rechazo. La aprobación publica la mensualidad como `paid`. El rechazo devuelve la mensualidad a `due` con sus fechas originales. Mantén el estado real del servicio actualizado de forma independiente.

Valida RUT, cliente activo, período pendiente, nombre del sistema de hasta 160 caracteres, monto entero positivo en CLP y fecha real hasta hoy en Chile. Aplica el límite existente de consultas públicas a esta ruta. Usa una restricción de unicidad por cliente y período para el aviso. Un reintento no renueva protección ni envía otro correo. Devuelve `409` ante un aviso ya existente, una decisión ya resuelta o un cobro que cambió. Las acciones de equipo requieren sesión válida.

Para un servicio activo y dentro del plazo original, calcula `protectedUntil = max(suspensionAt, submittedAt + 24 horas)`. Usa la hora del servidor para `submittedAt` y la regla de cinco días corridos para `suspensionAt`. La fecha informada por el cliente se usa para revisión. Si el servicio ya estaba suspendido o el plazo ya transcurrió, deja `protectedUntil` en `null` y deja la habilitación en manos del equipo. Al rechazar, expira la protección y aplica el plazo original. La aprobación y el registro del pago deben hacerse en una transacción. El backend conserva el responsable de sesión y la hora de la decisión, y coordina la suspensión y la habilitación según el mecanismo de cada servicio.

## Notificación en n8n

El backend incluido en esta rama implementa las tres rutas y guarda los correos pendientes en SQLite. En producción, configura `PAGO_FACIL_N8N_WEBHOOK_URL` con la **Production URL** y `PAGO_FACIL_N8N_WEBHOOK_KEY` con el valor de **Header Auth** en el entorno del servicio `pago-facil-backend`. Docker Compose pasa ambos valores al contenedor. El trabajador reintenta envíos fallidos sin perder el aviso. La clave queda en n8n y en el servidor.

1. Importa [pago-facil-aviso-manual.json](./pago-facil-aviso-manual.json). En **Aviso del backend**, asigna una credencial de autenticación por cabecera y configura el valor solo en n8n y en el backend. En **Enviar correo a Samod**, selecciona la credencial Gmail de salida. El destinatario es `wearesamod@gmail.com`. [Webhook de n8n](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) · [Operación de envío de Gmail](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.gmail/message-operations/)
2. Tras guardar un aviso nuevo, el backend llama por POST a la URL de producción del webhook con `{ "reportId": "prueba-001", "localName": "Cafetería Demo", "amount": 85000, "paidOn": "2026-12-08" }` y la cabecera configurada. El correo incluye la referencia, el nombre del local, el monto en pesos chilenos, la fecha de transferencia y el enlace al panel `https://wearesamod.com/login`. Ajusta el enlace si el dominio desplegado es distinto.
3. Conserva el aviso aunque el correo falle. Envía la notificación desde un registro de salida asociado al ID del aviso y reintenta los fallos de entrega desde el backend. La cola del panel permite revisar los avisos durante una caída del correo.
4. Antes de publicar el workflow, configura las credenciales y prueba con un ID ficticio en la URL de prueba. En la integración completa, prueba envío, aprobación, rechazo dentro y fuera del plazo, reintento del aviso y una mensualidad con el servicio ya suspendido.
