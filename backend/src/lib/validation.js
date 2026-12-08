import { chileToday } from './calendar.js'
import { normalizeRut } from './rut.js'

const hasControlCharacter = /\p{Cc}/u

export function validateCredentials(body) {
  if (!body || typeof body !== 'object') return { error: 'invalid_body' }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    return { error: 'invalid_credentials_payload' }
  }
  return { values: { email, password } }
}

export function validateClientPayload(body) {
  if (!body || typeof body !== 'object') return { error: 'invalid_body' }

  const rut = normalizeRut(body.rut)
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const service = typeof body.service === 'string' ? body.service.trim() : ''
  const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount)
  const dueDay = typeof body.dueDay === 'number' ? body.dueDay : Number(body.dueDay)
  const rawStartPeriod = body.billingStartPeriod === undefined || body.billingStartPeriod === null
    ? ''
    : typeof body.billingStartPeriod === 'string' ? body.billingStartPeriod.trim() : null

  if (!rut) return { error: 'invalid_rut' }
  if (!/[\p{L}\p{N}]/u.test(name) || name.length > 120 || hasControlCharacter.test(name)) {
    return { error: 'invalid_name' }
  }
  if (!/[\p{L}\p{N}]/u.test(service) || service.length > 160 || hasControlCharacter.test(service)) {
    return { error: 'invalid_service' }
  }
  if (!Number.isSafeInteger(amount) || amount < 1) {
    return { error: 'invalid_amount' }
  }
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    return { error: 'invalid_due_day' }
  }
  if (rawStartPeriod === null || (rawStartPeriod !== '' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(rawStartPeriod))) {
    return { error: 'invalid_billing_start_period' }
  }

  return { values: { rut, name, service, amount, dueDay, billingStartPeriod: rawStartPeriod } }
}

export function validateTransferPayload(body, today = chileToday()) {
  if (!body || typeof body !== 'object') return { error: 'invalid_body' }

  const period = typeof body.period === 'string' ? body.period.trim() : ''
  const paidOn = typeof body.paidOn === 'string' ? body.paidOn.trim() : ''
  const reference = body.reference === undefined || body.reference === null
    ? ''
    : typeof body.reference === 'string' ? body.reference.trim() : null

  if (!/^\d{4}-\d{2}$/.test(period)) return { error: 'invalid_period' }

  const parsedDate = new Date(`${paidOn}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || !Number.isFinite(parsedDate.getTime())
    || parsedDate.toISOString().slice(0, 10) !== paidOn || paidOn < '0001-01-01' || paidOn > today) {
    return { error: 'invalid_paid_on' }
  }

  if (reference === null || reference.length > 120 || hasControlCharacter.test(reference)) {
    return { error: 'invalid_reference' }
  }

  return { values: { period, paidOn, reference } }
}
