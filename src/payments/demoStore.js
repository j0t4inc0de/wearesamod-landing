import { chileToday, daysBetween, monthlyDueDate } from './calendar.js'
import { standardLatePolicy } from './latePolicy.js'

const key = 'samod-pago-facil-demo-v1'
const initialClients = [{
  id: 'cliente-demo',
  rut: '44444444-4',
  name: 'Empresa de ejemplo',
  service: 'Soporte y mantenimiento web',
  amount: 85000,
  dueDay: 20,
}]

export function readDemoStore() {
  const saved = localStorage.getItem(key)
  return saved ? JSON.parse(saved) : { clients: initialClients, payments: [] }
}

export function writeDemoStore(store) {
  localStorage.setItem(key, JSON.stringify(store))
}

export function currentDemoBill(client, payments) {
  const today = chileToday()
  const period = today.slice(0, 7)
  const payment = payments.find(item => item.clientId === client.id && item.period === period)
  const dueDate = payment?.dueDate ?? monthlyDueDate(period, client.dueDay)
  const daysUntilDue = daysBetween(today, dueDate)

  return {
    period,
    amount: payment?.amount ?? client.amount,
    dueDate,
    daysUntilDue,
    status: payment ? 'paid' : 'due',
    checkoutToken: payment ? null : `demo-client-${client.id}`,
    latePolicy: standardLatePolicy(dueDate),
  }
}
