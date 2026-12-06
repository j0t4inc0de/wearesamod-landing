import { demoMode, paymentRequest } from './api.js'

const demo = import.meta.env.DEV && demoMode ? () => import('./staffDemo.js') : null
const request = (path, options) => paymentRequest(`staff/${path}`, { ...options, credentials: 'include' })
const clientPath = (id) => `clients/${encodeURIComponent(id)}`

export async function getDemoCredentials() {
  return demo ? (await demo()).demoCredentials : null
}

export async function getSession() {
  if (demo) return (await demo()).getSession()
  try {
    return await request('session', { method: 'GET' })
  } catch (error) {
    if (error.status === 401) return null
    throw error
  }
}

export async function signIn(credentials) {
  return demo ? (await demo()).signIn(credentials) : request('login', { body: credentials })
}

export async function signOut() {
  return demo ? (await demo()).signOut() : request('logout', { body: {} })
}

export async function listClients() {
  return demo ? (await demo()).listClients() : request('clients', { method: 'GET' })
}

export async function saveClient(id, client) {
  if (demo) return (await demo()).saveClient(id, client)
  return id ? request(clientPath(id), { method: 'PUT', body: client }) : request('clients', { body: client })
}

export async function setClientActive(id, active) {
  return demo ? (await demo()).setClientActive(id, active)
    : request(`${clientPath(id)}/status`, { method: 'PATCH', body: { active } })
}

export async function listPayments(id) {
  return demo ? (await demo()).listPayments(id) : request(`${clientPath(id)}/payments`, { method: 'GET' })
}

export async function recordTransfer(id, payment) {
  return demo ? (await demo()).recordTransfer(id, payment) : request(`${clientPath(id)}/payments`, { body: payment })
}
