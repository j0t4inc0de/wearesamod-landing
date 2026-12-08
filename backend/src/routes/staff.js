import express from 'express'
import { formatSessionCookie, generateOpaqueToken, safeEqual, shouldUseSecureCookie } from '../lib/auth.js'
import { chileToday } from '../lib/calendar.js'
import { createRateLimiter } from '../lib/rateLimit.js'
import { validateClientPayload, validateCredentials, validateTransferPayload } from '../lib/validation.js'

export function createStaffRouter({ db, config, auth, billing }) {
  const router = express.Router()
  const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 20 })

  const listClientsStmt = db.prepare('SELECT * FROM clients ORDER BY created_at DESC, name ASC')
  const findClientByIdStmt = db.prepare('SELECT * FROM clients WHERE id = ? LIMIT 1')
  const findClientByRutStmt = db.prepare('SELECT id FROM clients WHERE rut = ? LIMIT 1')
  const insertClientStmt = db.prepare(
    `INSERT INTO clients (id, rut, name, service, amount, due_day, billing_start_period, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  )
  const updateClientStmt = db.prepare(
    `UPDATE clients
     SET rut = ?, name = ?, service = ?, amount = ?, due_day = ?, billing_start_period = ?, updated_at = ?
     WHERE id = ?`,
  )
  const updateClientStatusStmt = db.prepare(
    'UPDATE clients SET active = ?, updated_at = ? WHERE id = ?',
  )
  const listPaymentsStmt = db.prepare(
    `SELECT id, period, amount, paid_on, reference, method
     FROM payments
     WHERE client_id = ?
     ORDER BY paid_on DESC, created_at DESC`,
  )
  const insertTransferStmt = db.prepare(
    `INSERT INTO payments (id, client_id, period, amount, paid_on, reference, method, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'transfer', 'paid', ?)`,
  )

  router.get('/session', (req, res) => {
    const session = auth.readSession(req)
    if (!session) {
      return res.status(401).json({ error: 'unauthorized' })
    }
    return res.status(200).json({ name: session.name })
  })

  router.post('/login', loginLimiter, (req, res) => {
    const { error, values } = validateCredentials(req.body)
    if (error) {
      return res.status(422).json({ error })
    }

    const emailMatches = safeEqual(values.email, config.staffEmail)
    const passwordMatches = safeEqual(values.password, config.staffPassword)
    if (!emailMatches || !passwordMatches) {
      return res.status(401).json({ error: 'invalid_credentials' })
    }

    const session = auth.createSession(config.staffEmail, config.staffName)
    const secure = shouldUseSecureCookie(req, config.cookieSecure)
    res.setHeader(
      'Set-Cookie',
      formatSessionCookie(config.sessionCookieName, session.token, {
        secure,
        maxAgeSeconds: Math.floor(config.sessionTtlMs / 1000),
      }),
    )
    return res.status(200).json({ name: session.name })
  })

  router.post('/logout', auth.requireStaff, (req, res) => {
    auth.destroySession(req)
    const secure = shouldUseSecureCookie(req, config.cookieSecure)
    res.setHeader(
      'Set-Cookie',
      formatSessionCookie(config.sessionCookieName, '', { secure, maxAgeSeconds: 0 }),
    )
    return res.status(204).end()
  })

  router.get('/clients', auth.requireStaff, (_req, res) => {
    const now = new Date()
    const rows = listClientsStmt.all()
    return res.status(200).json(rows.map(row => billing.formatClientResponse(row, now)))
  })

  router.post('/clients', auth.requireStaff, (req, res) => {
    const { error, values } = validateClientPayload(req.body)
    if (error) {
      return res.status(422).json({ error })
    }

    if (findClientByRutStmt.get(values.rut)) {
      return res.status(409).json({ error: 'duplicate_rut' })
    }

    const now = new Date()
    const isoNow = now.toISOString()
    const id = generateOpaqueToken('cli')
    insertClientStmt.run(id, values.rut, values.name, values.service, values.amount, values.dueDay, values.billingStartPeriod, isoNow, isoNow)
    const created = findClientByIdStmt.get(id)
    return res.status(201).json(billing.formatClientResponse(created, now))
  })

  router.put('/clients/:id', auth.requireStaff, (req, res) => {
    const existing = findClientByIdStmt.get(req.params.id)
    if (!existing) {
      return res.status(404).json({ error: 'client_not_found' })
    }

    const { error, values } = validateClientPayload(req.body)
    if (error) {
      return res.status(422).json({ error })
    }

    const conflicting = findClientByRutStmt.get(values.rut)
    if (conflicting && conflicting.id !== existing.id) {
      return res.status(409).json({ error: 'duplicate_rut' })
    }

    const now = new Date()
    updateClientStmt.run(values.rut, values.name, values.service, values.amount, values.dueDay, values.billingStartPeriod, now.toISOString(), existing.id)
    const updated = findClientByIdStmt.get(existing.id)
    return res.status(200).json(billing.formatClientResponse(updated, now))
  })

  router.patch('/clients/:id/status', auth.requireStaff, (req, res) => {
    if (typeof req.body?.active !== 'boolean') {
      return res.status(422).json({ error: 'invalid_active_flag' })
    }

    const existing = findClientByIdStmt.get(req.params.id)
    if (!existing) {
      return res.status(404).json({ error: 'client_not_found' })
    }

    const now = new Date()
    updateClientStatusStmt.run(req.body.active ? 1 : 0, now.toISOString(), existing.id)
    const updated = findClientByIdStmt.get(existing.id)
    return res.status(200).json(billing.formatClientResponse(updated, now))
  })

  router.get('/clients/:id/payments', auth.requireStaff, (req, res) => {
    const client = findClientByIdStmt.get(req.params.id)
    if (!client) {
      return res.status(404).json({ error: 'client_not_found' })
    }

    const payments = listPaymentsStmt.all(client.id).map(row => ({
      id: row.id,
      period: row.period,
      amount: row.amount,
      paidOn: row.paid_on,
      reference: row.reference,
      method: row.method,
    }))
    return res.status(200).json(payments)
  })

  router.post('/clients/:id/payments', auth.requireStaff, (req, res) => {
    const client = findClientByIdStmt.get(req.params.id)
    if (!client) {
      return res.status(404).json({ error: 'client_not_found' })
    }
    if (!client.active) {
      return res.status(409).json({ error: 'client_archived' })
    }

    const now = new Date()
    const { error, values } = validateTransferPayload(req.body, chileToday(now))
    if (error) {
      return res.status(422).json({ error })
    }

    const currentBill = billing.getCurrentBill(client, now)
    if (!currentBill || currentBill.period !== values.period || currentBill.status !== 'due') {
      return res.status(409).json({ error: 'bill_not_payable' })
    }

    const paymentId = generateOpaqueToken('pay')
    try {
      insertTransferStmt.run(
        paymentId,
        client.id,
        currentBill.period,
        currentBill.amount,
        values.paidOn,
        values.reference,
        now.toISOString(),
      )
    } catch (cause) {
      if (String(cause?.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'bill_already_paid' })
      }
      throw cause
    }

    return res.status(201).json({
      id: paymentId,
      period: currentBill.period,
      amount: currentBill.amount,
      paidOn: values.paidOn,
      reference: values.reference,
      method: 'transfer',
    })
  })

  return router
}
