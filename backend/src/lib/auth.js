import crypto from 'node:crypto'

export function parseCookies(cookieHeader = '') {
  const result = {}
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    const value = part.slice(idx + 1).trim()
    if (key) {
      try {
        result[key] = decodeURIComponent(value)
      } catch {
        result[key] = value
      }
    }
  }
  return result
}

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a))
  const bufB = Buffer.from(String(b))
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function generateOpaqueToken(prefix = '') {
  const raw = crypto.randomBytes(24).toString('base64url')
  return prefix ? `${prefix}_${raw}` : raw
}

export function shouldUseSecureCookie(req, cookieSecure) {
  if (cookieSecure === true) return true
  if (cookieSecure === false) return false
  const forwardedProto = req.get('x-forwarded-proto')
  return req.secure || forwardedProto === 'https'
}

export function formatSessionCookie(name, value, { secure, maxAgeSeconds }) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ]
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

export function createAuthHelpers(db, config) {
  const getSessionStmt = db.prepare('SELECT token, name, email, expires_at FROM staff_sessions WHERE token = ?')
  const insertSessionStmt = db.prepare(
    'INSERT INTO staff_sessions (token, name, email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
  )
  const deleteSessionStmt = db.prepare('DELETE FROM staff_sessions WHERE token = ?')
  const pruneSessionsStmt = db.prepare('DELETE FROM staff_sessions WHERE expires_at <= ?')

  function createSession(email, name) {
    const now = Date.now()
    pruneSessionsStmt.run(now)
    const token = generateOpaqueToken('sess')
    const expiresAt = now + config.sessionTtlMs
    insertSessionStmt.run(token, name, email, expiresAt, new Date(now).toISOString())
    return { token, name, email, expiresAt }
  }

  function readSession(req) {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[config.sessionCookieName]
    if (!token) return null

    const row = getSessionStmt.get(token)
    if (!row) return null
    if (row.expires_at <= Date.now()) {
      deleteSessionStmt.run(token)
      return null
    }
    return row
  }

  function destroySession(req) {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[config.sessionCookieName]
    if (token) deleteSessionStmt.run(token)
  }

  function requireStaff(req, res, next) {
    // Verify Origin on state-changing requests when Origin header is present
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin) {
      const host = req.get('x-forwarded-host') || req.get('host')
      const originHost = (() => {
        try {
          return new URL(req.headers.origin).host
        } catch {
          return null
        }
      })()
      const allowedByCors = config.corsOrigin.includes(req.headers.origin)
      if (!originHost || (originHost !== host && !allowedByCors)) {
        return res.status(403).json({ error: 'invalid_origin' })
      }
    }

    const session = readSession(req)
    if (!session) {
      return res.status(401).json({ error: 'unauthorized' })
    }
    req.staffSession = session
    return next()
  }

  return { createSession, readSession, destroySession, requireStaff }
}
