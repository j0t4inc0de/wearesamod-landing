import { addCalendarDays } from './calendar.js'

export const graceDays = 5
export const latePolicyMessage = 'Tienes 5 días corridos después del vencimiento para pagar. Si el pago sigue pendiente al finalizar ese plazo, tus servicios se suspenden hasta que el pago se confirme.'

export function standardLatePolicy(dueDate) {
  return {
    effectiveDate: addCalendarDays(dueDate, graceDays + 1),
    description: latePolicyMessage,
  }
}
