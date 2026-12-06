import { PaymentError } from './api.js'
import { currentDemoBill, readDemoStore, writeDemoStore } from './demoStore.js'
import { validateClient, validateTransfer } from './validation.js'

export const demoCredentials = { email: 'equipo@samod.test', password: 'SamodDemo2026!' }
const sessionKey = 'samod-pago-facil-demo-session'
const account = { name: 'Equipo Samod' }

export function getSession() {
  return sessionStorage.getItem(sessionKey) ? account : null
}

function requireSession() {
  if (!getSession()) throw new PaymentError(401)
}

export function signIn({ email, password }) {
  if (email.toLowerCase() !== demoCredentials.email || password !== demoCredentials.password) {
    throw new PaymentError(401)
  }
  sessionStorage.setItem(sessionKey, 'active')
  return account
}

export function signOut() {
  sessionStorage.removeItem(sessionKey)
}

function clientSummary(client, payments) {
  const active = client.active !== false
  return { ...client, active, currentBill: active ? currentDemoBill(client, payments) : null }
}

export function listClients() {
  requireSession()
  const { clients, payments } = readDemoStore()
  return clients.map(client => clientSummary(client, payments))
}

export function saveClient(id, draft) {
  requireSession()
  const { errors, values } = validateClient(draft)
  if (Object.keys(errors).length) throw new PaymentError(422)
  const store = readDemoStore()
  if (store.clients.some(client => client.id !== id && client.rut === values.rut)) throw new PaymentError(409)
  const existing = id ? store.clients.find(client => client.id === id) : null
  if (id && !existing) throw new PaymentError(404)
  if (existing?.active === false) throw new PaymentError(409)

  const client = { ...values, id: id || crypto.randomUUID(), active: true }
  store.clients = id ? store.clients.map(item => item.id === id ? client : item) : [...store.clients, client]
  writeDemoStore(store)
  return clientSummary(client, store.payments)
}

export function setClientActive(id, active) {
  requireSession()
  if (typeof active !== 'boolean') throw new PaymentError(422)
  const store = readDemoStore()
  const existing = store.clients.find(client => client.id === id)
  if (!existing) throw new PaymentError(404)

  const client = { ...existing, active }
  store.clients = store.clients.map(item => item.id === id ? client : item)
  writeDemoStore(store)
  return clientSummary(client, store.payments)
}

export function listPayments(id) {
  requireSession()
  return readDemoStore().payments.filter(payment => payment.clientId === id)
    .sort((first, second) => second.period.localeCompare(first.period))
}

export function recordTransfer(id, { period, paidOn, reference }) {
  requireSession()
  const store = readDemoStore()
  const client = store.clients.find(item => item.id === id)
  if (!client) throw new PaymentError(404)
  if (client.active === false) throw new PaymentError(409)

  const bill = currentDemoBill(client, store.payments)
  if (bill.status !== 'due' || bill.period !== period) throw new PaymentError(409)
  const { errors, values } = validateTransfer({ paidOn, reference })
  if (Object.keys(errors).length) throw new PaymentError(422)

  const payment = {
    id: crypto.randomUUID(), clientId: id, period, amount: bill.amount,
    dueDate: bill.dueDate, ...values, method: 'transfer',
  }
  store.payments = [...store.payments, payment]
  writeDemoStore(store)
  return payment
}
