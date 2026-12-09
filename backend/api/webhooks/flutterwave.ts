import { findOrder, setPaymentStatus } from '../_lib/data'
import {
  PaymentsError,
  validFlutterwaveWebhook,
  verifyFlutterwaveTransaction,
} from '../_lib/payments'
import { fail, getRedis, handlePreflight, readBody, send } from '../_lib/upstash'

/**
 * Flutterwave webhook. Set the same secret in the dashboard's "Webhook hash"
 * field and in Vercel as FLUTTERWAVE_WEBHOOK_HASH.
 */
export default async function handler(req: any, res: any): Promise<void> {
  if (handlePreflight(req, res)) return
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    fail(res, 405, 'Method not allowed.')
    return
  }
  if (!validFlutterwaveWebhook(req)) {
    fail(res, 401, 'Invalid webhook signature.')
    return
  }

  const redis = getRedis()
  if (!redis) { fail(res, 503, 'Upstash is not configured.'); return }

  const body = readBody(req)
  const data = (body.data ?? {}) as Record<string, unknown>

  if (body.event !== 'charge.completed' || data.status !== 'successful' || !data.id) {
    send(res, 200, { ok: true, ignored: true })
    return
  }

  try {
    const tx = await verifyFlutterwaveTransaction(String(data.id))
    const order = await findOrder(redis, (o) => o.payment?.reference === tx.txRef)
    if (!order || !order.payment) {
      send(res, 200, { ok: true, ignored: 'unknown order' })
      return
    }
    if (order.payment.status === 'paid') {
      send(res, 200, { ok: true, alreadyPaid: true })
      return
    }

    const sameCurrency = tx.currency === order.payment.currency
    const sameAmount = Number.isFinite(tx.amount) && Math.abs(tx.amount - order.payment.amount) <= 0.02
    if (tx.status !== 'successful' || !sameCurrency || !sameAmount) {
      await setPaymentStatus(redis, order, 'failed', tx.id)
      fail(res, 409, 'The webhook payment did not match the order.')
      return
    }

    await setPaymentStatus(redis, order, 'paid', tx.id)
    send(res, 200, { ok: true })
  } catch (error) {
    const status = error instanceof PaymentsError ? 502 : 500
    fail(res, status, error instanceof Error ? error.message : 'Webhook could not be processed.')
  }
}
