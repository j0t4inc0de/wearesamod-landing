/**
 * Simple in-memory sliding-window rate limiter keyed by client IP.
 */
export function createRateLimiter({ windowMs, maxRequests }) {
  const hits = new Map()

  return (req, res, next) => {
    const now = Date.now()
    const key = req.ip || req.socket?.remoteAddress || 'unknown'
    const timestamps = (hits.get(key) || []).filter(ts => now - ts < windowMs)

    if (timestamps.length >= maxRequests) {
      hits.set(key, timestamps)
      return res.status(429).json({ error: 'rate_limit_exceeded' })
    }

    timestamps.push(now)
    hits.set(key, timestamps)

    // Periodically prune stale keys to keep memory bounded
    if (hits.size > 2000) {
      for (const [entryKey, entryTimes] of hits.entries()) {
        const active = entryTimes.filter(ts => now - ts < windowMs)
        if (active.length === 0) hits.delete(entryKey)
        else hits.set(entryKey, active)
      }
    }

    return next()
  }
}
