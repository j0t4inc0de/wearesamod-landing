import express from 'express'
import { generateOpaqueToken } from '../lib/auth.js'
import { PAYMENT_WINDOW_DAYS, chileToday, standardLatePolicy } from '../lib/calendar.js'
import { createRateLimiter } from '../lib/rateLimit.js'
import { normalizeRut } from '../lib/rut.js'
import { validateTransferPayload } from '../lib/validation.js'

const dayMs = 86400000

function chileDayStart(day) {
  const utc = Date.parse(day)
  let lower = utc - dayMs
  let upper = utc + dayMs
  while (upper - lower > 1) {
    const midpoint = Math.floor((lower + upper) / 2)
    if (chileToday(new Date(midpoint)) < day) lower = midpoint
    else upper = midpoint
  }
  return upper
}

function formatReport(row) {
  return {
    id: row.id, clientId: row.client_id, rut: row.rut, period: row.period, systemName: row.system_name,
    amount: row.amount, expectedAmount: row.expected_amount, paidOn: row.paid_on, submittedAt: row.submitted_at,
    suspensionAt: row.suspension_at, protectedUntil: row.protected_until,
    serviceSuspended: Boolean(row.service_suspended), status: row.status,
    ...(row.reason ? { reason: row.reason } : {}),
    ...(row.decided_at ? { decidedAt: row.decided_at } : {}),
  }
}

export function createTransferReportsRouter({ db, auth, billing }) {
  const router = express.Router()
  const limit = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 10 })
  const clientByRut = db.prepare('SELECT * FROM clients WHERE rut = ? AND active = 1')
  const reportById = db.prepare('SELECT * FROM transfer_reports WHERE id = ?')
  const list = db.prepare('SELECT * FROM transfer_reports ORDER BY submitted_at DESC')
  const byPeriod = db.prepare('SELECT id, status FROM transfer_reports WHERE client_id = ? AND period = ?')
  const deleteOutboxByReport = db.prepare('DELETE FROM transfer_notification_outbox WHERE report_id = ?')
  const deleteReportById = db.prepare('DELETE FROM transfer_reports WHERE id = ?')
  const paid = db.prepare("SELECT id FROM payments WHERE client_id = ? AND period = ? AND status = 'paid'")
  const active = db.prepare('SELECT active FROM clients WHERE id = ?')
  const insert = db.prepare(`INSERT INTO transfer_reports (
    id, client_id, period, rut, system_name, amount, expected_amount, paid_on, submitted_at,
    suspension_at, protected_until, service_suspended
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  const notice = db.prepare('INSERT INTO transfer_notification_outbox (report_id) VALUES (?)')
  const update = db.prepare(`UPDATE transfer_reports
    SET status = ?, reason = ?, decided_at = ?, decided_by = ?,
        protected_until = NULL, service_suspended = ?
    WHERE id = ? AND status = 'pending'`)
  const insertPayment = db.prepare(`INSERT INTO payments
    (id, client_id, period, amount, paid_on, reference, method, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'transfer', 'paid', ?)`)

  function transaction(action) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = action()
      db.exec('COMMIT')
      return result
    } catch (cause) {
      db.exec('ROLLBACK')
      throw cause
    }
  }

  router.post('/transfer-reports', limit, (req, res) => {
    const now = new Date()
    const today = chileToday(now)
    const rut = normalizeRut(req.body?.rut)
    const period = typeof req.body?.period === 'string' ? req.body.period.trim() : ''
    const paidOn = typeof req.body?.paidOn === 'string' && req.body.paidOn.trim() ? req.body.paidOn.trim() : today
    const { error, values } = validateTransferPayload({ period, paidOn, reference: '' }, today)
    const rawSystemName = typeof req.body?.systemName === 'string' ? req.body.systemName.trim() : ''
    const rawAmount = req.body?.amount
    if (error || !rut
      || (rawSystemName && (!/[\p{L}\p{N}]/u.test(rawSystemName) || /\p{Cc}/u.test(rawSystemName) || rawSystemName.length > 160))
      || (rawAmount !== undefined && rawAmount !== null && (!Number.isSafeInteger(rawAmount) || rawAmount < 1))) {
      return res.status(422).json({ error: error || 'invalid_transfer_report' })
    }

    const result = transaction(() => {
      const client = clientByRut.get(rut)
      if (!client) return { status: 404, body: { error: 'client_not_found' } }
      const bill = billing.getCurrentBill(client, now)
      if (!bill || bill.period !== values.period || bill.status !== 'due') {
        return { status: 409, body: { error: 'bill_state_changed' } }
      }
      if (bill.daysUntilDue > PAYMENT_WINDOW_DAYS) {
        return { status: 409, body: { error: 'payment_window_closed' } }
      }
      const existingReport = byPeriod.get(client.id, bill.period)
      if (existingReport) {
        if (existingReport.status !== 'rejected') {
          return { status: 409, body: { error: 'bill_state_changed' } }
        }
        deleteOutboxByReport.run(existingReport.id)
        deleteReportById.run(existingReport.id)
      }
      const systemName = rawSystemName || client.name
      const amount = rawAmount ?? bill.amount
      const id = generateOpaqueToken('tr')
      const suspensionAt = chileDayStart(standardLatePolicy(bill.dueDate).effectiveDate)
      const suspended = now.getTime() >= suspensionAt
      const protectedUntil = suspended ? null : new Date(Math.max(suspensionAt, now.getTime() + dayMs)).toISOString()
      insert.run(id, client.id, bill.period, rut, systemName, amount, bill.amount, values.paidOn, now.toISOString(),
        new Date(suspensionAt).toISOString(), protectedUntil, Number(suspended))
      notice.run(id)
      return { status: 201, body: billing.buildPublicConsulta(client, now) }
    })
    return res.status(result.status).json(result.body)
  })

  router.get('/staff/transfer-reports', auth.requireStaff, (_req, res) => {
    return res.json(list.all().map(formatReport))
  })

  router.patch('/staff/transfer-reports/:id', auth.requireStaff, (req, res) => {
    const { decision } = req.body ?? {}
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (!['approve', 'reject'].includes(decision) || reason.length > 250) {
      return res.status(422).json({ error: 'invalid_decision' })
    }

    const result = transaction(() => {
      const row = reportById.get(req.params.id)
      if (!row || row.status !== 'pending' || (decision === 'approve'
        && (!active.get(row.client_id)?.active || paid.get(row.client_id, row.period)))) {
        return { status: 409, body: { error: 'report_state_changed' } }
      }
      if (decision === 'approve' && row.amount !== row.expected_amount) {
        return { status: 422, body: { error: 'amount_mismatch' } }
      }
      const now = new Date().toISOString()
      const approved = decision === 'approve'
      if (approved) {
        insertPayment.run(generateOpaqueToken('pay'), row.client_id, row.period, row.expected_amount,
          row.paid_on, row.id, now)
      }
      const suspensionDeadline = row.protected_until ?? row.suspension_at
      const needsManualEnable = row.service_suspended || (approved && now >= suspensionDeadline)
      update.run(approved ? 'approved' : 'rejected', approved ? null : reason, now, req.staffSession.email,
        Number(Boolean(needsManualEnable)), row.id)
      return { status: 200, body: formatReport(reportById.get(row.id)) }
    })
    return res.status(result.status).json(result.body)
  })

  return router
}
