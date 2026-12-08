import {
  GRACE_DAYS,
  LATE_POLICY_MESSAGE,
  chileToday,
  currentChilePeriod,
  daysBetween,
  monthlyDueDate,
  standardLatePolicy,
} from './calendar.js'
import { generateOpaqueToken } from './auth.js'

export function createBillingService(db, config) {
  const findTransferReport = db.prepare('SELECT status, protected_until, service_suspended, reason FROM transfer_reports WHERE client_id = ? AND period = ?')
  const findPaidStmt = db.prepare(
    `SELECT id, period, amount, paid_on, reference, method
     FROM payments
     WHERE client_id = ? AND period = ? AND status = 'paid'
     LIMIT 1`,
  )

  const findProcessingStmt = db.prepare(
    `SELECT id, amount, status
     FROM checkout_attempts
     WHERE client_id = ? AND period = ? AND status = 'pending' AND return_expires_at > ?
     ORDER BY created_at DESC
     LIMIT 1`,
  )

  const insertCheckoutStmt = db.prepare(
    `INSERT INTO checkout_attempts (
       id, client_id, period, amount, checkout_token, return_token,
       status, expires_at, return_expires_at, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?, ?, ?)`,
  )

  function getCurrentBill(client, now = new Date()) {
    if (!client.active) return null

    const today = chileToday(now)
    const period = currentChilePeriod(now)
    const dueDate = monthlyDueDate(period, client.due_day)
    const daysUntilDue = daysBetween(today, dueDate)

    const paid = findPaidStmt.get(client.id, period)
    if (paid) {
      return {
        period,
        amount: paid.amount,
        dueDate,
        daysUntilDue,
        status: 'paid',
      }
    }

    const processing = findProcessingStmt.get(client.id, period, now.getTime())
    const report = findTransferReport.get(client.id, period)
    if (processing || report?.status === 'pending') {
      return {
        period,
        amount: processing?.amount ?? client.amount,
        dueDate,
        daysUntilDue,
        status: 'processing',
      }
    }

    return {
      period,
      amount: client.amount,
      dueDate,
      daysUntilDue,
      status: 'due',
    }
  }

  function formatClientResponse(client, now = new Date()) {
    return {
      id: client.id,
      rut: client.rut,
      name: client.name,
      service: client.service,
      amount: client.amount,
      dueDay: client.due_day,
      graceDays: GRACE_DAYS,
      latePolicy: LATE_POLICY_MESSAGE,
      active: Boolean(client.active),
      currentBill: getCurrentBill(client, now),
    }
  }

  function buildPublicConsulta(client, now = new Date()) {
    const bill = getCurrentBill(client, now)
    if (!bill) return { status: 'none' }
    const report = findTransferReport.get(client.id, bill.period)

    let checkoutToken = null
    if (bill.status === 'due') {
      const nowMs = now.getTime()
      const isoNow = now.toISOString()
      checkoutToken = generateOpaqueToken('chk')
      const returnToken = generateOpaqueToken('ret')
      insertCheckoutStmt.run(
        generateOpaqueToken('att'),
        client.id,
        bill.period,
        bill.amount,
        checkoutToken,
        returnToken,
        nowMs + config.checkoutTokenTtlMs,
        nowMs + config.returnTokenTtlMs,
        isoNow,
        isoNow,
      )
    }

    return {
      status: bill.status,
      period: bill.period,
      amount: bill.amount,
      dueDate: bill.dueDate,
      daysUntilDue: bill.daysUntilDue,
      checkoutToken,
      latePolicy: standardLatePolicy(bill.dueDate),
      ...(report ? { transferReport: {
        status: report.status,
        protectedUntil: report.protected_until,
        serviceSuspended: Boolean(report.service_suspended),
        ...(report.reason ? { reason: report.reason } : {}),
      } } : {}),
    }
  }

  return {
    getCurrentBill,
    formatClientResponse,
    buildPublicConsulta,
  }
}
