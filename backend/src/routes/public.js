import express from 'express'
import { generateOpaqueToken } from '../lib/auth.js'
import { PAYMENT_WINDOW_DAYS, chileToday, currentChilePeriod } from '../lib/calendar.js'
import { createRateLimiter } from '../lib/rateLimit.js'
import { normalizeRut } from '../lib/rut.js'

export function createPublicRouter({ db, config, billing, mercadoPago }) {
  const router = express.Router()

  const consultaLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 30 })

  const findClientByRutStmt = db.prepare('SELECT * FROM clients WHERE rut = ? LIMIT 1')
  const findClientByIdStmt = db.prepare('SELECT * FROM clients WHERE id = ? LIMIT 1')
  const findAttemptByCheckoutTokenStmt = db.prepare('SELECT * FROM checkout_attempts WHERE checkout_token = ? LIMIT 1')
  const findAttemptByReturnTokenStmt = db.prepare('SELECT * FROM checkout_attempts WHERE return_token = ? LIMIT 1')
  const findPendingAttemptStmt = db.prepare(
    `SELECT * FROM checkout_attempts
     WHERE client_id = ? AND period = ? AND amount = ? AND status = 'pending' AND checkout_url IS NOT NULL AND expires_at > ?
     ORDER BY created_at DESC LIMIT 1`,
  )
  const updateAttemptPendingStmt = db.prepare(
    `UPDATE checkout_attempts
     SET status = 'pending', provider_order_id = ?, checkout_url = ?, updated_at = ?
     WHERE id = ?`,
  )
  const updateAttemptStatusStmt = db.prepare(
    'UPDATE checkout_attempts SET status = ?, updated_at = ? WHERE id = ?',
  )
  const insertMpPaymentStmt = db.prepare(
    `INSERT OR IGNORE INTO payments (
       id, client_id, period, amount, paid_on, reference, method, status, provider_ref, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, 'mercadopago', 'paid', ?, ?)`,
  )

  router.post('/consulta', consultaLimiter, (req, res) => {
    const rut = normalizeRut(req.body?.rut)
    if (!rut) {
      return res.status(422).json({ error: 'invalid_rut' })
    }

    const client = findClientByRutStmt.get(rut)
    if (!client || !client.active) {
      return res.status(200).json({ status: 'none' })
    }

    return res.status(200).json(billing.buildPublicConsulta(client))
  })

  router.post('/checkout', async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : ''
    if (!token) {
      return res.status(422).json({ error: 'invalid_token' })
    }

    const attempt = findAttemptByCheckoutTokenStmt.get(token)
    if (!attempt) {
      return res.status(404).json({ error: 'checkout_token_not_found' })
    }

    const now = new Date()
    const nowMs = now.getTime()
    if (attempt.expires_at <= nowMs) {
      return res.status(409).json({ error: 'checkout_token_expired' })
    }

    const client = findClientByIdStmt.get(attempt.client_id)
    if (!client || !client.active) {
      return res.status(409).json({ error: 'client_inactive' })
    }

    const currentBill = billing.getCurrentBill(client, now)
    if (!currentBill || currentBill.period !== attempt.period || currentBill.status !== 'due'
      || currentBill.amount !== attempt.amount || currentBill.daysUntilDue > PAYMENT_WINDOW_DAYS) {
      return res.status(409).json({ error: 'bill_state_changed' })
    }

    // Reuse an existing active pending preference for idempotency
    if (attempt.status === 'pending' && attempt.checkout_url) {
      return res.status(200).json({ checkoutUrl: attempt.checkout_url })
    }

    const existingPending = findPendingAttemptStmt.get(client.id, attempt.period, attempt.amount, nowMs)
    if (existingPending?.checkout_url) {
      return res.status(200).json({ checkoutUrl: existingPending.checkout_url })
    }

    if (!mercadoPago.isConfigured) {
      return res.status(503).json({ error: 'checkout_unavailable' })
    }

    try {
      const forwardedProto = req.get('x-forwarded-proto') || req.protocol || 'https'
      const host = req.get('x-forwarded-host') || req.get('host')
      const baseUrl = config.publicBaseUrl || `${forwardedProto}://${host}`
      const { providerOrderId, checkoutUrl } = await mercadoPago.createPreference({ attempt, client, baseUrl })
      updateAttemptPendingStmt.run(providerOrderId, checkoutUrl, now.toISOString(), attempt.id)
      return res.status(200).json({ checkoutUrl })
    } catch (error) {
      return res.status(error.status || 502).json({ error: 'checkout_provider_error' })
    }
  })

  router.post('/estado', (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : ''
    if (!token) {
      return res.status(422).json({ error: 'invalid_token' })
    }

    const attempt = findAttemptByReturnTokenStmt.get(token)
    if (!attempt) {
      return res.status(404).json({ error: 'return_token_not_found' })
    }

    if (attempt.return_expires_at <= Date.now() && attempt.status !== 'paid') {
      return res.status(410).json({ error: 'return_token_expired' })
    }

    if (attempt.status === 'paid') return res.status(200).json({ status: 'paid' })
    if (attempt.status === 'failed') return res.status(200).json({ status: 'failed' })
    if (attempt.status === 'expired') return res.status(200).json({ status: 'expired' })
    return res.status(200).json({ status: 'pending' })
  })

  router.post('/webhooks/mercadopago', async (req, res) => {
    const paymentId = req.body?.data?.id || req.query?.['data.id'] || req.query?.id
    if (!paymentId || !mercadoPago.isConfigured) {
      return res.status(200).json({ received: true })
    }

    const mpPayment = await mercadoPago.getPayment(paymentId)
    if (!mpPayment?.external_reference) {
      return res.status(200).json({ received: true })
    }

    const attempt = findAttemptByReturnTokenStmt.get(mpPayment.external_reference)
    if (!attempt) {
      return res.status(200).json({ received: true })
    }

    const now = new Date()
    const isoNow = now.toISOString()
    if (mpPayment.status === 'approved') {
      const paidOn = chileToday(now)
      const period = attempt.period || currentChilePeriod(now)
      updateAttemptStatusStmt.run('paid', isoNow, attempt.id)
      insertMpPaymentStmt.run(
        generateOpaqueToken('pay'),
        attempt.client_id,
        period,
        attempt.amount,
        paidOn,
        `MP-${mpPayment.id}`,
        String(mpPayment.id),
        isoNow,
      )
    } else if (mpPayment.status === 'rejected' || mpPayment.status === 'cancelled') {
      if (attempt.status !== 'paid') {
        updateAttemptStatusStmt.run('failed', isoNow, attempt.id)
      }
    }

    return res.status(200).json({ received: true })
  })

  return router
}
