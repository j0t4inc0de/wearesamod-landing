export function createTransferNotifications(db, { transferWebhookUrl, transferWebhookKey }) {
  if (!transferWebhookUrl || !transferWebhookKey) return null
  const url = new URL(transferWebhookUrl)
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('PAGO_FACIL_N8N_WEBHOOK_URL must be an HTTPS webhook without embedded credentials')
  }

  const claim = db.prepare(`
    UPDATE transfer_notification_outbox SET attempts = attempts + 1, retry_at = ?
    WHERE report_id = (
      SELECT report_id FROM transfer_notification_outbox
      WHERE sent_at IS NULL AND retry_at <= ? ORDER BY retry_at LIMIT 1
    ) RETURNING report_id, attempts
  `)
  const markSent = db.prepare('UPDATE transfer_notification_outbox SET sent_at = ? WHERE report_id = ?')
  const retry = db.prepare('UPDATE transfer_notification_outbox SET retry_at = ? WHERE report_id = ?')
  const readReport = db.prepare(`
    SELECT id AS reportId, system_name AS localName, amount, paid_on AS paidOn
    FROM transfer_reports WHERE id = ?
  `)

  return async function deliverNext() {
    const now = Date.now()
    const job = claim.get(now + 30000, now)
    if (!job) return false
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Samod-Webhook-Key': transferWebhookKey },
        body: JSON.stringify(readReport.get(job.report_id)),
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      })
      await response.body?.cancel()
      if (!response.ok) throw new Error('n8n rejected the notification')
      markSent.run(new Date().toISOString(), job.report_id)
    } catch {
      const delay = Math.min(60 * 60 * 1000, 15000 * 2 ** Math.min(job.attempts - 1, 8))
      retry.run(Date.now() + delay, job.report_id)
    }
    return true
  }
}
