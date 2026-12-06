import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { chileToday, currentChilePeriod } from '../src/lib/calendar.js'

async function startTestServer() {
  const { app, db } = createApp({
    dbPath: ':memory:',
    staffEmail: 'admin@wearesamod.com',
    staffPassword: 'secret-password',
    staffName: 'Equipo Samod',
    cookieSecure: false,
  })

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance))
  })
  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}/api/pago-facil`

  return {
    baseUrl,
    close: () => new Promise((resolve) => {
      server.close(() => {
        db.close()
        resolve()
      })
    }),
  }
}

async function api(baseUrl, path, { method = 'POST', body, cookie } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (cookie) headers.Cookie = cookie

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  return { status: response.status, headers: response.headers, data }
}

test('full Pago Fácil and staff API lifecycle', async () => {
  const srv = await startTestServer()
  try {
    // 1. Unauthenticated session check
    const unauthSession = await api(srv.baseUrl, '/staff/session', { method: 'GET' })
    assert.equal(unauthSession.status, 401)

    // 2. Login failure & success
    const badLogin = await api(srv.baseUrl, '/staff/login', {
      body: { email: 'admin@wearesamod.com', password: 'wrong' },
    })
    assert.equal(badLogin.status, 401)

    const login = await api(srv.baseUrl, '/staff/login', {
      body: { email: 'admin@wearesamod.com', password: 'secret-password' },
    })
    assert.equal(login.status, 200)
    assert.deepEqual(login.data, { name: 'Equipo Samod' })
    const setCookie = login.headers.get('set-cookie')
    assert.ok(setCookie && setCookie.includes('HttpOnly'))
    const cookie = setCookie.split(';')[0]

    const validSession = await api(srv.baseUrl, '/staff/session', { method: 'GET', cookie })
    assert.equal(validSession.status, 200)
    assert.deepEqual(validSession.data, { name: 'Equipo Samod' })

    // 3. Create client + validation + duplicate RUT
    const invalidClient = await api(srv.baseUrl, '/staff/clients', {
      cookie,
      body: { rut: '11111111-9', name: 'X', service: 'Web', amount: 1000, dueDay: 20 },
    })
    assert.equal(invalidClient.status, 422)

    const created = await api(srv.baseUrl, '/staff/clients', {
      cookie,
      body: { rut: '44.444.444-4', name: 'Empresa Demo', service: 'Soporte web', amount: 85000, dueDay: 20 },
    })
    assert.equal(created.status, 201)
    assert.equal(created.data.rut, '44444444-4')
    assert.equal(created.data.active, true)
    assert.equal(created.data.currentBill.status, 'due')
    assert.equal(created.data.currentBill.amount, 85000)

    const duplicate = await api(srv.baseUrl, '/staff/clients', {
      cookie,
      body: { rut: '44444444-4', name: 'Otra', service: 'Web', amount: 50000, dueDay: 10 },
    })
    assert.equal(duplicate.status, 409)

    // 4. Public lookup
    const unknownLookup = await api(srv.baseUrl, '/consulta', { body: { rut: '11.111.111-1' } })
    assert.equal(unknownLookup.status, 200)
    assert.deepEqual(unknownLookup.data, { status: 'none' })

    const activeLookup = await api(srv.baseUrl, '/consulta', { body: { rut: '44.444.444-4' } })
    assert.equal(activeLookup.status, 200)
    assert.equal(activeLookup.data.status, 'due')
    assert.equal(activeLookup.data.amount, 85000)
    assert.ok(activeLookup.data.checkoutToken)
    assert.ok(activeLookup.data.latePolicy.effectiveDate)
    const oldCheckoutToken = activeLookup.data.checkoutToken

    // 5. Archive & reactivate
    const archived = await api(srv.baseUrl, `/staff/clients/${created.data.id}/status`, {
      method: 'PATCH',
      cookie,
      body: { active: false },
    })
    assert.equal(archived.status, 200)
    assert.equal(archived.data.active, false)
    assert.equal(archived.data.currentBill, null)

    const archivedLookup = await api(srv.baseUrl, '/consulta', { body: { rut: '44444444-4' } })
    assert.equal(archivedLookup.status, 200)
    assert.deepEqual(archivedLookup.data, { status: 'none' })

    const archivedCheckout = await api(srv.baseUrl, '/checkout', { body: { token: oldCheckoutToken } })
    assert.equal(archivedCheckout.status, 409)

    const reactivated = await api(srv.baseUrl, `/staff/clients/${created.data.id}/status`, {
      method: 'PATCH',
      cookie,
      body: { active: true },
    })
    assert.equal(reactivated.status, 200)
    assert.equal(reactivated.data.active, true)
    assert.equal(reactivated.data.currentBill.status, 'due')

    // 6. Record transfer & verify paid bill keeps amount after agreement edit
    const period = currentChilePeriod()
    const today = chileToday()
    const transfer = await api(srv.baseUrl, `/staff/clients/${created.data.id}/payments`, {
      cookie,
      body: { period, paidOn: today, reference: 'TRF-100' },
    })
    assert.equal(transfer.status, 201)
    assert.equal(transfer.data.amount, 85000)
    assert.equal(transfer.data.method, 'transfer')

    const duplicateTransfer = await api(srv.baseUrl, `/staff/clients/${created.data.id}/payments`, {
      cookie,
      body: { period, paidOn: today, reference: 'TRF-101' },
    })
    assert.equal(duplicateTransfer.status, 409)

    const edited = await api(srv.baseUrl, `/staff/clients/${created.data.id}`, {
      method: 'PUT',
      cookie,
      body: { rut: '44444444-4', name: 'Empresa Demo', service: 'Soporte web', amount: 120000, dueDay: 20 },
    })
    assert.equal(edited.status, 200)
    assert.equal(edited.data.currentBill.status, 'paid')
    assert.equal(edited.data.currentBill.amount, 85000)

    const paidLookup = await api(srv.baseUrl, '/consulta', { body: { rut: '44444444-4' } })
    assert.equal(paidLookup.status, 200)
    assert.equal(paidLookup.data.status, 'paid')
    assert.equal(paidLookup.data.amount, 85000)
    assert.equal(paidLookup.data.checkoutToken, null)

    const history = await api(srv.baseUrl, `/staff/clients/${created.data.id}/payments`, {
      method: 'GET',
      cookie,
    })
    assert.equal(history.status, 200)
    assert.equal(history.data.length, 1)
    assert.equal(history.data[0].reference, 'TRF-100')

    // 7. Logout
    const logout = await api(srv.baseUrl, '/staff/logout', { cookie, body: {} })
    assert.equal(logout.status, 204)

    const afterLogout = await api(srv.baseUrl, '/staff/session', { method: 'GET', cookie })
    assert.equal(afterLogout.status, 401)
  } finally {
    await srv.close()
  }
})
