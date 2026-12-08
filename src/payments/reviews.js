import { demoMode, paymentRequest } from './api.js'

const demo = import.meta.env.DEV && demoMode ? () => import('./reviewDemo.js') : null

export async function reportTransfer(body) {
  return demo ? (await demo()).reportTransfer(body) : paymentRequest('transfer-reports', { body })
}

export async function listTransferReports() {
  return demo ? (await demo()).listTransferReports() : paymentRequest('staff/transfer-reports', {
    method: 'GET', credentials: 'include',
  })
}

export async function decideTransferReport(id, body) {
  return demo ? (await demo()).decideTransferReport(id, body)
    : paymentRequest(`staff/transfer-reports/${encodeURIComponent(id)}`, {
      method: 'PATCH', body, credentials: 'include',
    })
}
