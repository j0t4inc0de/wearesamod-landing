const DAY_IN_MS = 86400000
const chileCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santiago',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export const GRACE_DAYS = 5
export const PAYMENT_WINDOW_DAYS = 5
export const LATE_POLICY_MESSAGE =
  'Tienes 5 días corridos después del vencimiento para pagar. Si el pago sigue pendiente al finalizar ese plazo, tus servicios se suspenden hasta que el pago se confirme.'

export function chileToday(now = new Date()) {
  const parts = Object.fromEntries(chileCalendar.formatToParts(now).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function currentChilePeriod(now = new Date()) {
  return chileToday(now).slice(0, 7)
}

export function addCalendarDays(date, days) {
  return new Date(Date.parse(date) + days * DAY_IN_MS).toISOString().slice(0, 10)
}

export function daysBetween(start, end) {
  return (Date.parse(end) - Date.parse(start)) / DAY_IN_MS
}

export function monthlyDueDate(period, day) {
  const [year, month] = period.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${period}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}

export function standardLatePolicy(dueDate) {
  return {
    effectiveDate: addCalendarDays(dueDate, GRACE_DAYS + 1),
    description: LATE_POLICY_MESSAGE,
  }
}
