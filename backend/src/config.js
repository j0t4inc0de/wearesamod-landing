import path from 'node:path'

export function loadConfig(env = process.env) {
  const isProd = env.NODE_ENV === 'production'
  const staffPassword = env.STAFF_PASSWORD || (isProd ? '' : 'dev-password-change-me')
  if (isProd && (!staffPassword || staffPassword === 'cambia-esta-clave-segura' || staffPassword === 'dev-password-change-me')) {
    throw new Error('STAFF_PASSWORD must be set to a secure value in production')
  }

  return {
    port: Number(env.PORT || 3000),
    dbPath: env.DB_PATH || path.resolve(process.cwd(), 'data', 'pago-facil.sqlite'),
    staffEmail: (env.STAFF_EMAIL || 'equipo@wearesamod.com').trim().toLowerCase(),
    staffPassword,
    staffName: (env.STAFF_NAME || 'Equipo Samod').trim(),
    sessionCookieName: 'samod_staff_session',
    sessionTtlMs: Number(env.SESSION_TTL_HOURS || 12) * 3600 * 1000,
    cookieSecure: env.COOKIE_SECURE === 'true' ? true : env.COOKIE_SECURE === 'false' ? false : 'auto',
    corsOrigin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(',').map(v => v.trim()).filter(Boolean) : [],
    publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
    mercadoPagoAccessToken: env.MERCADOPAGO_ACCESS_TOKEN || '',
    mercadoPagoSandbox: env.MERCADOPAGO_SANDBOX === 'true',
    transferWebhookUrl: env.PAGO_FACIL_N8N_WEBHOOK_URL || '',
    transferWebhookKey: env.PAGO_FACIL_N8N_WEBHOOK_KEY || '',
    checkoutTokenTtlMs: 15 * 60 * 1000,
    returnTokenTtlMs: 24 * 60 * 60 * 1000,
  }
}
