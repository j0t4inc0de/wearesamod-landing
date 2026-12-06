export const demoMode = import.meta.env.DEV && import.meta.env.VITE_PAGO_FACIL_DEMO !== 'false'
export const checkoutEnabled = import.meta.env.VITE_PAGO_FACIL_CHECKOUT_ENABLED === 'true'

const apiRoot = (import.meta.env.VITE_PAGO_FACIL_API_URL || '/api/pago-facil').replace(/\/+$/, '')
const demo = demoMode ? () => import('./demo.js') : null

export class PaymentError extends Error {
  constructor(status) {
    super('No se pudo completar la solicitud')
    this.status = status
  }
}

export async function paymentRequest(path, { method = 'POST', body, credentials = 'same-origin' } = {}) {
  const response = await fetch(`${apiRoot}/${path}`, {
    method,
    headers: body === undefined
      ? { Accept: 'application/json' }
      : { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    credentials,
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(12000),
  })

  if (!response.ok) throw new PaymentError(response.status)
  if (response.status === 204) return null
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new PaymentError(503)
  }
  return response.json()
}

export async function lookupBill(rut) {
  return demo ? (await demo()).lookupBill(rut) : paymentRequest('consulta', { body: { rut } })
}

export async function startCheckout(token) {
  if (demo) return (await demo()).startCheckout(token)

  const { checkoutUrl } = await paymentRequest('checkout', { body: { token } })
  const url = new URL(checkoutUrl)
  const allowedHosts = ['www.mercadopago.cl', 'www.mercadopago.com', 'sandbox.mercadopago.cl', 'sandbox.mercadopago.com']
  if (url.protocol !== 'https:' || !allowedHosts.includes(url.hostname) || url.port || url.username || url.password) {
    throw new PaymentError(502)
  }
  return url.href
}

export async function checkoutStatus(token) {
  return demo ? (await demo()).checkoutStatus(token) : paymentRequest('estado', { body: { token } })
}
