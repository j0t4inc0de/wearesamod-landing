export function createMercadoPagoClient(config) {
  const isConfigured = Boolean(config.mercadoPagoAccessToken)

  async function createPreference({ attempt, client, baseUrl }) {
    if (!isConfigured) {
      const error = new Error('Mercado Pago is not configured')
      error.status = 503
      throw error
    }

    const returnUrl = `${baseUrl}/pago-facil?checkout=${encodeURIComponent(attempt.return_token)}`
    const body = {
      external_reference: attempt.return_token,
      items: [
        {
          id: `${client.id}-${attempt.period}`,
          title: `${client.service} (${attempt.period})`,
          quantity: 1,
          currency_id: 'CLP',
          unit_price: attempt.amount,
        },
      ],
      back_urls: {
        success: returnUrl,
        pending: returnUrl,
        failure: returnUrl,
      },
      auto_return: 'approved',
      statement_descriptor: 'WEARESAMOD',
    }

    if (config.publicBaseUrl) {
      body.notification_url = `${config.publicBaseUrl}/api/pago-facil/webhooks/mercadopago`
    }

    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.mercadoPagoAccessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': attempt.id,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    })

    if (!response.ok) {
      const error = new Error(`Mercado Pago preference error: ${response.status}`)
      error.status = 502
      throw error
    }

    const data = await response.json()
    const checkoutUrl = config.mercadoPagoSandbox ? data.sandbox_init_point : data.init_point
    if (!checkoutUrl) {
      const error = new Error('Missing Mercado Pago checkout URL')
      error.status = 502
      throw error
    }

    return {
      providerOrderId: String(data.id),
      checkoutUrl,
    }
  }

  async function getPayment(paymentId) {
    if (!isConfigured) return null
    const response = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: {
        Authorization: `Bearer ${config.mercadoPagoAccessToken}`,
      },
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) return null
    return response.json()
  }

  return { isConfigured, createPreference, getPayment }
}
