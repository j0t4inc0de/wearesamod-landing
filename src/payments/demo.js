import { PaymentError } from './api.js'
import { addCalendarDays, chileToday } from './calendar.js'
import { currentDemoBill, readDemoStore } from './demoStore.js'
import { standardLatePolicy } from './latePolicy.js'
import { publicTransferStatus } from './reviewDemo.js'

const examples = {
  '11111111-1': { daysUntilDue: 5, token: 'demo-vigente' },
  '22222222-2': { daysUntilDue: -2, token: 'demo-vencido' },
  '33333333-3': { daysUntilDue: 0, status: 'paid' },
}

export function lookupBill(rut) {
  const { clients, payments } = readDemoStore()
  const client = clients.find(item => item.rut === rut)
  if (client) return client.active === false ? { status: 'none' } : publicTransferStatus(client, currentDemoBill(client, payments))

  const example = examples[rut]
  if (!example) return { status: 'none' }

  const today = chileToday()
  const { daysUntilDue, status = 'due', token = null } = example
  const dueDate = addCalendarDays(today, daysUntilDue)
  return {
    status,
    period: today.slice(0, 7),
    amount: 85000,
    dueDate,
    daysUntilDue,
    checkoutToken: token,
    latePolicy: standardLatePolicy(dueDate),
  }
}

export function startCheckout(token) {
  if (!['demo-vigente', 'demo-vencido'].includes(token)) {
    const { clients, payments } = readDemoStore()
    const client = clients.find(item => `demo-client-${item.id}` === token)
    if (!client || client.active === false || currentDemoBill(client, payments).status !== 'due') {
      throw new PaymentError(409)
    }
  }
  return '/pago-facil?checkout=demo-confirmado'
}

export function checkoutStatus(token) {
  const status = {
    'demo-confirmado': 'paid',
    'demo-en-proceso': 'pending',
    'demo-fallido': 'failed',
  }[token]
  if (!status) throw new PaymentError(404)
  return { status }
}
