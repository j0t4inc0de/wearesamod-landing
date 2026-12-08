import { PaymentError } from './api.js'
import { chileToday } from './calendar.js'
import { currentDemoBill, readDemoStore } from './demoStore.js'
import { getSession, recordTransfer } from './staffDemo.js'
import { validateTransfer } from './validation.js'

const storageKey = 'samod-transfer-reports-demo-v1'
const read = () => JSON.parse(localStorage.getItem(storageKey) ?? '[]')
const write = rows => localStorage.setItem(storageKey, JSON.stringify(rows))
const offset = new Intl.DateTimeFormat('en', {
  timeZone: 'America/Santiago', timeZoneName: 'longOffset',
})

function cutoff(date) {
  const zone = offset.formatToParts(new Date(`${date}T12:00:00Z`)).find(part => part.type === 'timeZoneName').value
  return Date.parse(`${date}T00:00:00${zone.replace('GMT', '')}`)
}

export function publicTransferStatus(client, bill) {
  const report = read().find(item => item.clientId === client.id && item.period === bill.period)
  if (!report) return bill
  const { status, protectedUntil, serviceSuspended, reason } = report
  return {
    ...bill,
    status: status === 'pending' && bill.status !== 'paid' ? 'processing' : bill.status,
    transferReport: { status, protectedUntil, serviceSuspended, reason },
  }
}

export function reportTransfer({ rut, period, systemName, amount, paidOn }) {
  const store = readDemoStore()
  const client = store.clients.find(item => item.rut === rut && item.active !== false)
  if (!client) throw new PaymentError(404)
  const bill = currentDemoBill(client, store.payments)
  const reports = read()
  if (bill.period !== period || bill.status !== 'due'
    || reports.some(item => item.clientId === client.id && item.period === period)) throw new PaymentError(409)
  if (!systemName.trim() || systemName.trim().length > 160 || !Number.isSafeInteger(amount) || amount < 1
    || Object.keys(validateTransfer({ paidOn, reference: '' }).errors).length) throw new PaymentError(422)

  const now = Date.now()
  const suspensionAt = cutoff(bill.latePolicy.effectiveDate)
  const serviceSuspended = now >= suspensionAt
  const protectedUntil = serviceSuspended ? null : new Date(Math.max(suspensionAt, now + 86400000)).toISOString()
  reports.unshift({
    id: crypto.randomUUID(), clientId: client.id, rut, systemName: systemName.trim(), amount,
    expectedAmount: bill.amount, period, paidOn, submittedAt: new Date(now).toISOString(),
    suspensionAt: new Date(suspensionAt).toISOString(), protectedUntil, serviceSuspended, status: 'pending',
  })
  write(reports)
  return publicTransferStatus(client, bill)
}

export function listTransferReports() {
  if (!getSession()) throw new PaymentError(401)
  return read()
}

export function decideTransferReport(id, { decision, reason }) {
  if (!getSession()) throw new PaymentError(401)
  const reports = read()
  const report = reports.find(item => item.id === id)
  if (!report || report.status !== 'pending') throw new PaymentError(409)
  if (decision === 'approve') {
    if (report.amount !== report.expectedAmount) throw new PaymentError(422)
    recordTransfer(report.clientId, { period: report.period, paidOn: report.paidOn, reference: '' })
    report.status = 'approved'
  } else if (decision === 'reject' && typeof reason === 'string' && reason.trim() && reason.length <= 250) {
    report.status = 'rejected'
    report.reason = reason.trim()
  } else {
    throw new PaymentError(422)
  }
  report.decidedAt = new Date().toISOString()
  write(reports)
  return report
}
