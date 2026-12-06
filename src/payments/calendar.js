const dayInMilliseconds = 86400000
const chileCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function chileToday() {
  const parts = Object.fromEntries(chileCalendar.formatToParts().map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function addCalendarDays(date, days) {
  return new Date(Date.parse(date) + days * dayInMilliseconds).toISOString().slice(0, 10)
}

export function daysBetween(start, end) {
  return (Date.parse(end) - Date.parse(start)) / dayInMilliseconds
}

export function monthlyDueDate(period, day) {
  const [year, month] = period.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${period}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}
