import cors from 'cors'
import express from 'express'
import { loadConfig } from './config.js'
import { openDatabase } from './db.js'
import { createAuthHelpers } from './lib/auth.js'
import { createBillingService } from './lib/billing.js'
import { createMercadoPagoClient } from './lib/mercadopago.js'
import { createPublicRouter } from './routes/public.js'
import { createStaffRouter } from './routes/staff.js'
import { createTransferReportsRouter } from './routes/transferReports.js'
import { createTransferNotifications } from './lib/transferNotifications.js'

export function createApp(overrides = {}) {
  const config = { ...loadConfig(), ...overrides }
  const db = overrides.db || openDatabase(config.dbPath)
  const auth = createAuthHelpers(db, config)
  const billing = createBillingService(db, config)
  const mercadoPago = createMercadoPagoClient(config)
  const deliverTransferNotification = createTransferNotifications(db, config)

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', true)

  if (config.corsOrigin.length > 0) {
    app.use(
      cors({
        origin: config.corsOrigin,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
      }),
    )
  }

  app.use(express.json({ limit: '64kb' }))

  app.use('/api/pago-facil', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })

  app.get('/health', (_req, res) => {
    res.status(200).json({ ok: true })
  })

  app.use('/api/pago-facil', createPublicRouter({ db, config, billing, mercadoPago }))
  app.use('/api/pago-facil', createTransferReportsRouter({ db, auth, billing }))
  app.use('/api/pago-facil/staff', createStaffRouter({ db, config, auth, billing }))

  app.use('/api/pago-facil', (_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })

  // Handle malformed JSON bodies cleanly
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(422).json({ error: 'invalid_json' })
    }
    return res.status(500).json({ error: 'internal_error' })
  })

  return { app, db, config, deliverTransferNotification }
}
