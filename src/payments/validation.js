import { chileToday } from './calendar.js'
import { graceDays, latePolicyMessage } from './latePolicy.js'
import { normalizeRut } from './rut.js'

const hasControlCharacter = /\p{Cc}/u

export function numericFieldValue(value, field) {
  const trimmed = value.trim()
  if (field === 'dueDay') return /^\d{0,2}$/.test(trimmed) ? trimmed : null
  if (trimmed === '') return ''
  if (!/^\$?\s*(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(trimmed)) return null
  return trimmed.replace(/[^0-9]/g, '')
}

export function validateCredentials({ email, password }) {
  const cleanEmail = email.trim()
  const errors = {}
  if (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = 'Ingresa un correo electrónico válido.'
  }
  if (!password) errors.password = 'Ingresa tu contraseña.'
  return { errors, values: { email: cleanEmail, password } }
}

export function validateClient({ rut, name, service, amount, dueDay, billingStartPeriod = '' }) {
  const errors = {}
  const normalizedRut = normalizeRut(rut)
  const cleanName = name.trim()
  const cleanService = service.trim()
  const amountDigits = numericFieldValue(String(amount), 'amount')
  const dayDigits = numericFieldValue(String(dueDay), 'dueDay')
  const amountNumber = Number(amountDigits)
  const dueDayNumber = Number(dayDigits)
  const cleanStartPeriod = typeof billingStartPeriod === 'string' ? billingStartPeriod.trim() : ''

  if (!/[\p{L}\p{N}]/u.test(cleanName) || cleanName.length > 120 || hasControlCharacter.test(cleanName)) {
    errors.name = 'Ingresa un nombre o empresa de hasta 120 caracteres.'
  }
  if (!normalizedRut) errors.rut = 'Ingresa un RUT válido con su dígito verificador.'
  if (!/[\p{L}\p{N}]/u.test(cleanService) || cleanService.length > 160 || hasControlCharacter.test(cleanService)) {
    errors.service = 'Ingresa un servicio de hasta 160 caracteres.'
  }
  if (!Number.isSafeInteger(amountNumber) || amountNumber < 1) {
    errors.amount = 'Ingresa un monto entero mayor que cero.'
  }
  if (!Number.isInteger(dueDayNumber) || dueDayNumber < 1 || dueDayNumber > 31) {
    errors.dueDay = 'Ingresa un día entre 1 y 31.'
  }
  if (cleanStartPeriod && !/^\d{4}-(0[1-9]|1[0-2])$/.test(cleanStartPeriod)) {
    errors.billingStartPeriod = 'Ingresa un mes válido en formato AAAA-MM.'
  }

  return {
    errors,
    values: {
      rut: normalizedRut, name: cleanName, service: cleanService, amount: amountNumber, dueDay: dueDayNumber,
      billingStartPeriod: cleanStartPeriod, graceDays, latePolicy: latePolicyMessage,
    },
  }
}

export function validateTransfer({ paidOn, reference }) {
  const errors = {}
  const parsedDate = new Date(paidOn)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || !Number.isFinite(parsedDate.getTime())
    || parsedDate.toISOString().slice(0, 10) !== paidOn || paidOn < '0001-01-01' || paidOn > chileToday()) {
    errors.paidOn = 'Ingresa una fecha válida que no sea posterior a hoy.'
  }
  const cleanReference = reference.trim()
  if (cleanReference.length > 120 || hasControlCharacter.test(cleanReference)) {
    errors.reference = 'Ingresa una referencia de hasta 120 caracteres.'
  }
  return { errors, values: { paidOn, reference: cleanReference } }
}
