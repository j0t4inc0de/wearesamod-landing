/**
 * Cloudflare Worker — Automatic Failover for We Are Samod
 *
 * Behavior:
 * 1. Normal mode: ALWAYS prioritizes jota-server via the existing Cloudflare Tunnel.
 * 2. Failover mode (jota-server offline / power outage -> HTTP 502/503/504/520-530 or timeout):
 *    - Landing page (/) and all static assets are served automatically from Cloudflare env.ASSETS.
 *    - /pago-facil (and /login) renders a branded maintenance page reading bank transfer &
 *      WhatsApp details from Cloudflare Worker Secrets/Variables (zero personal data in Git).
 *    - /api/pago-facil/* returns a clean 503 JSON response.
 *    - Uses a 20s in-isolate circuit breaker so assets load instantly during an outage,
 *      then automatically re-probes jota-server and restores full mode when power returns.
 *
 * Testing tip: append ?failover_preview=1 to any URL (e.g. /pago-facil?failover_preview=1)
 * or open the *.workers.dev URL to preview failover mode even while jota-server is online.
 */

let originDownUntil = 0

function isOriginDownStatus(status) {
  return status === 502 || status === 503 || status === 504 || (status >= 520 && status <= 530)
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getTransferConfig(env) {
  const holder = (env.BANK_HOLDER || '').trim()
  const rut = (env.BANK_RUT || '').trim()
  const bank = (env.BANK_NAME || '').trim()
  const accountType = (env.BANK_ACCOUNT_TYPE || '').trim()
  const accountNumber = (env.BANK_ACCOUNT_NUMBER || '').trim()
  const email = (env.BANK_EMAIL || 'wearesamod@gmail.com').trim()
  const whatsappDigits = String(env.WHATSAPP_NUMBER || '').replace(/[^\d]/g, '')
  const whatsappDisplay = (env.WHATSAPP_DISPLAY || (whatsappDigits ? `+${whatsappDigits}` : '')).trim()

  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        'Hola, adjunto comprobante de transferencia de mi mensualidad en We Are Samod.'
      )}`
    : ''

  const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
    'Comprobante de mensualidad - We Are Samod'
  )}`

  return {
    holder,
    rut,
    bank,
    accountType,
    accountNumber,
    email,
    whatsappDisplay,
    whatsappUrl,
    mailtoUrl,
  }
}

function renderPagoFacilMaintenanceHtml(env) {
  const cfg = getTransferConfig(env)

  const rows = [
    ['Nombre', cfg.holder],
    ['RUT', cfg.rut],
    ['Banco', cfg.bank],
    ['Tipo de cuenta', cfg.accountType],
    ['Número de cuenta', cfg.accountNumber],
    ['Correo', cfg.email],
  ].filter(([, val]) => Boolean(val))

  const rowsHtml = rows
    .map(
      ([label, val]) =>
        `<div class="row"><span class="label">${escapeHtml(label)}</span><span class="val">${escapeHtml(val)}</span></div>`
    )
    .join('\n          ')

  const copyPayloadJson = JSON.stringify(rows.map(([label, val]) => `${label}: ${val}`).join('\n')).replace(
    /</g,
    '\\u003c'
  )

  const whatsappBtnHtml = cfg.whatsappUrl
    ? `<a class="btn btn-wsp" href="${escapeHtml(cfg.whatsappUrl)}" target="_blank" rel="noopener noreferrer">
            WhatsApp${cfg.whatsappDisplay ? ` (${escapeHtml(cfg.whatsappDisplay)})` : ''}
          </a>`
    : ''

  return `<!doctype html>
<html lang="es-CL">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
  <title>Pago Fácil en mantenimiento | We Are Samod</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background: #05070C;
      color: #F3F4F6;
      font-family: 'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      display: flex;
      flex-direction: column;
      -webkit-font-smoothing: antialiased;
    }
    .glow-a, .glow-b {
      position: fixed;
      border-radius: 50%;
      filter: blur(110px);
      pointer-events: none;
      opacity: 0.22;
      z-index: 0;
    }
    .glow-a { width: 340px; height: 340px; background: #8B5CF6; top: -110px; left: -90px; }
    .glow-b { width: 300px; height: 300px; background: #3B82F6; bottom: -100px; right: -80px; }
    header {
      position: relative;
      z-index: 2;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      padding: 18px 24px;
    }
    .header-inner {
      max-width: 920px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: #fff;
      text-decoration: none;
      font-weight: 800;
      font-size: 19px;
      letter-spacing: -0.02em;
    }
    .brand img { width: 30px; height: 30px; display: block; }
    .brand span { color: #A78BFA; }
    .back-link {
      color: #CBD5E1;
      text-decoration: none;
      font-size: 14px;
      font-weight: 500;
    }
    .back-link:hover { color: #fff; }
    main {
      position: relative;
      z-index: 2;
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 36px 20px 56px;
    }
    .card {
      width: 100%;
      max-width: 560px;
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 24px;
      padding: 30px 26px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.45);
    }
    h1 {
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: #fff;
      line-height: 1.15;
      margin-bottom: 12px;
    }
    .lead {
      font-size: 15px;
      line-height: 1.6;
      color: #CBD5E1;
      margin-bottom: 10px;
    }
    .thanks {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.03em;
      color: #C4B5FD;
      margin-bottom: 22px;
    }
    .bank-box {
      background: rgba(2, 6, 23, 0.72);
      border: 1px solid rgba(255,255,255,0.09);
      border-radius: 16px;
      padding: 18px;
      margin-bottom: 18px;
    }
    .bank-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #94A3B8;
      margin-bottom: 12px;
    }
    .rows {
      display: grid;
      gap: 10px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      font-size: 14px;
      border-bottom: 1px solid rgba(255,255,255,0.06);
      padding-bottom: 8px;
    }
    .row:last-child { border-bottom: none; padding-bottom: 0; }
    .label { color: #94A3B8; font-weight: 500; }
    .val { color: #FFFFFF; font-weight: 700; text-align: right; word-break: break-word; }
    .actions {
      display: grid;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      min-height: 46px;
      padding: 12px 16px;
      border-radius: 12px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
      border: none;
      transition: opacity 0.2s, transform 0.15s, border-color 0.2s;
    }
    .btn:active { transform: scale(0.985); }
    .btn-copy {
      background: #8B5CF6;
      color: #fff;
    }
    .btn-copy:hover { opacity: 0.92; }
    .btn-wsp {
      background: #10B981;
      color: #022C22;
    }
    .btn-wsp:hover { opacity: 0.92; }
    .btn-mail {
      background: rgba(255,255,255,0.06);
      color: #F8FAFC;
      border: 1px solid rgba(255,255,255,0.14);
    }
    .btn-mail:hover { border-color: rgba(139, 92, 246, 0.55); }
    footer {
      position: relative;
      z-index: 2;
      border-top: 1px solid rgba(255,255,255,0.08);
      text-align: center;
      padding: 18px;
      font-size: 12px;
      color: #94A3B8;
    }
    @media (min-width: 560px) {
      .card { padding: 36px 34px; }
      h1 { font-size: 32px; }
      .actions-row { display: grid; grid-template-columns: ${cfg.whatsappUrl ? '1fr 1fr' : '1fr'}; gap: 10px; }
    }
  </style>
</head>
<body>
  <div class="glow-a"></div>
  <div class="glow-b"></div>

  <header>
    <div class="header-inner">
      <a class="brand" href="/">
        <img src="/favicon-96x96.png" alt="We Are Samod" />
        <div>we are <span>samod</span></div>
      </a>
      <a class="back-link" href="/">Volver al inicio</a>
    </div>
  </header>

  <main>
    <section class="card" aria-labelledby="maint-title">
      <h1 id="maint-title">Pago Fácil en mantenimiento.</h1>
      <p class="lead">
        Si hoy debe pagar su mensualidad haga la transferencia a los datos de abajo y mande el comprobante a nuestro WhatsApp o correo.
      </p>
      <p class="thanks">MUCHAS GRACIAS POR ELEGIRNOS &lt;3</p>

      <div class="bank-box">
        <div class="bank-title">Datos para transferencia bancaria</div>
        <div class="rows">
          ${rowsHtml}
        </div>
      </div>

      <div class="actions">
        <button id="copy-btn" type="button" class="btn btn-copy">Copiar datos de transferencia</button>
        <div class="actions-row">
          ${whatsappBtnHtml}
          <a class="btn btn-mail" href="${escapeHtml(cfg.mailtoUrl)}">
            Enviar al correo (${escapeHtml(cfg.email)})
          </a>
        </div>
      </div>
    </section>
  </main>

  <footer>© 2026 We Are Samod. Todos los derechos reservados.</footer>

  <script>
    (function () {
      var btn = document.getElementById('copy-btn');
      var text = ${copyPayloadJson};
      if (!btn) return;
      btn.addEventListener('click', function () {
        function done() {
          btn.textContent = '¡Datos copiados!';
          setTimeout(function () { btn.textContent = 'Copiar datos de transferencia'; }, 2400);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () {});
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); done(); } catch (e) {}
          document.body.removeChild(ta);
        }
      });
    })();
  </script>
</body>
</html>`
}

async function handleFailover(request, env, url) {
  const cleanPath = url.pathname.replace(/\/+$/, '') || '/'

  if (cleanPath.startsWith('/api/pago-facil')) {
    return new Response(
      JSON.stringify({
        ok: false,
        maintenance: true,
        error: 'Pago Fácil en mantenimiento temporal. Realiza la transferencia directa y envía tu comprobante por WhatsApp o correo.',
      }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': '1800',
          'X-Samod-Failover': 'active',
        },
      }
    )
  }

  if (cleanPath === '/pago-facil' || cleanPath === '/login') {
    return new Response(renderPagoFacilMaintenanceHtml(env), {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '1800',
        'X-Samod-Failover': 'active',
      },
    })
  }

  if (env.ASSETS) {
    const assetRes = await env.ASSETS.fetch(request)
    const headers = new Headers(assetRes.headers)
    headers.set('X-Samod-Failover', 'active')
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    })
  }

  return new Response('Servicio en mantenimiento temporal.', { status: 503 })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    // Public contact fallback config (reuses Cloudflare Worker env without exposing secrets in Git)
    if (url.pathname === '/api/contact-config') {
      const cfg = getTransferConfig(env)
      const whatsappDigits = String(env.WHATSAPP_NUMBER || '').replace(/[^\d]/g, '')
      return new Response(
        JSON.stringify({
          whatsappNumber: whatsappDigits,
          whatsappDisplay: cfg.whatsappDisplay,
          email: 'contacto@wearesamod.com',
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
          },
        }
      )
    }

    const isPreviewFailover =
      url.searchParams.get('failover_preview') === '1' ||
      url.hostname.endsWith('.workers.dev')

    if (isPreviewFailover) {
      return handleFailover(request, env, url)
    }

    const now = Date.now()
    const timeoutMs = Number(env.ORIGIN_TIMEOUT_MS) || 3200
    const cooldownMs = Number(env.FAILOVER_COOLDOWN_MS) || 20000

    if (now < originDownUntil) {
      return handleFailover(request, env, url)
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const originRes = await fetch(request, { signal: controller.signal })
      clearTimeout(timer)

      if (!isOriginDownStatus(originRes.status)) {
        originDownUntil = 0
        return originRes
      }

      originDownUntil = Date.now() + cooldownMs
      return handleFailover(request, env, url)
    } catch {
      clearTimeout(timer)
      originDownUntil = Date.now() + cooldownMs
      return handleFailover(request, env, url)
    }
  },
}
