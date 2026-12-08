# Despliegue de Pago Fácil y n8n

**Pago realizado** guarda un aviso de transferencia y lo muestra en **Transferencias por revisar** en `/login`. El backend envía el aviso a n8n y reintenta el correo si falla el envío. El correo a `wearesamod@gmail.com` incluye el nombre del local, monto, fecha y enlace al panel. La aprobación en el panel registra el pago.

## 1. Revisar el workflow publicado

1. Abre el workflow **Pago Fácil · aviso de transferencia recibida** en la instancia de Samod. La versión publicada se llama **Pago Fácil · datos de transferencia**. Si necesitas reinstalar el flujo, importa [pago-facil-aviso-manual.json](../n8n/pago-facil-aviso-manual.json), selecciona la credencial de Gmail del remitente y la credencial **Header Auth** del webhook y publícalo.
2. En **Aviso del backend**, selecciona **Production URL**. La URL verificada es `https://n8n.wearesamod.com/webhook/pago-facil-transferencia-recibida`. Confirma que la credencial usa la cabecera `X-Samod-Webhook-Key`.
3. Usa la misma clave en n8n y en el servidor. Si el valor se perdió, genera uno nuevo, actualiza la credencial en n8n y guarda ese mismo valor en el servidor antes de desplegar el backend.

## 2. Configurar y desplegar el servidor

1. Integra `feature/pago-facil` en `main` y actualiza el checkout que usa el servidor. Conserva sus credenciales de acceso y el volumen de SQLite `pago_facil_data`.
2. Agrega estas variables al `.env` que lee Docker Compose en el servidor. Sustituye el marcador por el valor de **Header Auth**.

   ```dotenv
   PAGO_FACIL_N8N_WEBHOOK_URL=https://n8n.wearesamod.com/webhook/pago-facil-transferencia-recibida
   PAGO_FACIL_N8N_WEBHOOK_KEY=VALOR_DE_HEADER_AUTH
   ```

3. Desde la carpeta del proyecto en el servidor, ejecuta estos comandos.

   ```sh
   docker compose config --quiet
   docker compose up -d --build pago-facil-backend wearesamod-landing
   docker compose ps
   docker compose exec wearesamod-landing nginx -t
   ```

## 3. Probar de punta a punta

1. Crea un cliente ficticio en `/login`. En la landing pública, entra a `/pago-facil`, consulta su RUT y registra una transferencia ficticia con **Pago realizado**.
2. Comprueba que la consulta muestre **Transferencia en revisión** y que el aviso aparezca en la cola del panel con la misma referencia que el correo. Revisa que el correo llegue a `wearesamod@gmail.com` con el nombre del local, el monto en CLP y la fecha de transferencia.
3. Aprueba el aviso ficticio desde el panel. Vuelve a consultar el RUT y comprueba que la mensualidad muestre **Pagada**. Para probar el rechazo, usa otro cliente ficticio y verifica que el aviso muestre el motivo en Pago Fácil.
4. Repite la solicitud del mismo cliente y período para comprobar que el sistema conserva un solo aviso.

La aprobación registra la mensualidad como pagada. La suspensión y la habilitación efectivas siguen a cargo del equipo hasta conectar el mecanismo de cada servicio.

## Si no llega el correo

| Síntoma | Revisión |
| --- | --- |
| El aviso sí aparece en el panel | Revisa las ejecuciones de n8n y la credencial del nodo **Enviar correo a Samod**. El aviso queda guardado y el backend reintenta. |
| n8n devuelve `401` o `403` | Comprueba que el backend use el mismo valor de **Header Auth** que n8n. |
| n8n devuelve `404` | Comprueba que el workflow esté publicado y que el backend use la ruta `/webhook/`, que corresponde a producción. |
| El aviso tampoco aparece en el panel | Comprueba que la landing y el backend se desplegaron desde la misma versión y revisa los logs del contenedor. |

```sh
docker compose logs --tail=80 pago-facil-backend
```

Para consultar las rutas y los formatos de la API, abre el [contrato de aprobación manual](../n8n/APROBACION-MANUAL.md).
