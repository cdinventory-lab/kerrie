import {
  findOrder,
  publicOrder,
  setPaymentStatus,
} from '../_lib/data'
import {
  PaymentsError,
  capturePaypalOrder,
  verifyFlutterwaveTransaction,
} from '../_lib/payments'
import { fail, getRedis, handlePreflight, send } from '../_lib/upstash'
import type { Order } from '../../lib/catalog'

function queryValue(req: any, key: string): string {
  const raw = req.query?.[key]
  return Array.isArray(raw) ? String(raw[0] ?? '') : typeof raw === 'string' ? raw : ''
}

function amountMatches(charged: number, expected: number): boolean {
  return Number.isFinite(charged) && Math.abs(charged - expected) <= 0.02
}

function invalidAmount(res: any, currency: string): void {
  fail(res, 402, `The amount confirmed by the payment provider (${currency}) does not match this order. Please contact us before trying again.`)
}

export default async function handler(req: any, res: any): Promise<void> {
  if (handlePreflight(req, res)) return
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    fail(res, 405, 'Method not allowed.')
    return
  }

  const redis = getRedis()
  if (!redis) {
    fail(res, 503, 'Upstash is not configured. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel.')
    return
  }

  const provider = queryValue(req, 'provider')

  try {
    if (provider === 'flutterwave') {
      const txRef = queryValue(req, 'tx_ref')
      const transactionId = queryValue(req, 'transaction_id')
      const redirectStatus = queryValue(req, 'status').toLowerCase()

      let order: Order | null = txRef
        ? await findOrder(redis, (o) => o.payment?.reference === txRef)
        : null

      if (order?.payment?.status === 'paid') {
        send(res, 200, { ok: true, order: publicOrder(order) })
        return
      }

      if (!transactionId) {
        if (order && ['cancelled', 'failed'].includes(redirectStatus)) {
          const updated = await setPaymentStatus(redis, order, redirectStatus === 'failed' ? 'failed' : 'cancelled')
          fail(res, 402, redirectStatus === 'cancelled'
            ? 'Payment was cancelled. Your order is saved — you can pay again from the store.'
            : 'Flutterwave could not complete that payment. Please try again.')
          void updated
          return
        }
        fail(res, 400, 'This payment link is missing its transaction id.')
        return
      }

      const tx = await verifyFlutterwaveTransaction(transactionId)
      if (!order) order = await findOrder(redis, (o) => o.payment?.reference === tx.txRef)
      if (!order || !order.payment) { fail(res, 404, 'We could not find that order.'); return }

      if (order.payment.status === 'paid') {
        send(res, 200, { ok: true, order: publicOrder(order) })
        return
      }

      if (tx.status !== 'successful') {
        await setPaymentStatus(redis, order, 'failed', tx.id)
        fail(res, 402, 'Flutterwave did not complete that payment. No money was taken from your card.')
        return
      }

      if (tx.currency !== order.payment.currency || !amountMatches(tx.amount, order.payment.amount)) {
        await setPaymentStatus(redis, order, 'failed', tx.id)
        invalidAmount(res, tx.currency)
        return
      }

      const updated = await setPaymentStatus(redis, order, 'paid', tx.id)
      send(res, 200, { ok: true, order: publicOrder(updated) })
      return
    }

    if (provider === 'paypal') {
      const paypalOrderId = queryValue(req, 'token')
      if (!paypalOrderId) { fail(res, 400, 'This PayPal link is missing its order id.'); return }

      let order = await findOrder(redis, (o) => o.payment?.providerRef === paypalOrderId || o.id === paypalOrderId)
      if (order?.payment?.status === 'paid') {
        send(res, 200, { ok: true, order: publicOrder(order) })
        return
      }

      let capture
      try {
        capture = await capturePaypalOrder(paypalOrderId)
      } catch (error) {
        // The buyer may have been captured already by the PayPal webhook.
        const fresh = await findOrder(redis, (o) => o.payment?.providerRef === paypalOrderId)
        if (fresh?.payment?.status === 'paid') {
          send(res, 200, { ok: true, order: publicOrder(fresh) })
          return
        }
        throw error
      }

      if (!order) order = await findOrder(redis, (o) => o.id === capture.customId)
      if (!order || !order.payment) { fail(res, 404, 'We could not find that order.'); return }

      if (order.payment.status === 'paid') {
        send(res, 200, { ok: true, order: publicOrder(order) })
        return
      }

      if (capture.status !== 'COMPLETED') {
        await setPaymentStatus(redis, order, 'failed', capture.id)
        fail(res, 402, 'PayPal did not complete that payment. No money was taken from your account.')
        return
      }

      if (capture.currency !== order.payment.currency || !amountMatches(capture.amount, order.payment.amount)) {
        await setPaymentStatus(redis, order, 'failed', capture.id)
        invalidAmount(res, capture.currency)
        return
      }

      const updated = await setPaymentStatus(redis, order, 'paid', capture.id)
      send(res, 200, { ok: true, order: publicOrder(updated) })
      return
    }

    fail(res, 400, 'Unknown payment provider.')
  } catch (error) {
    const status = error instanceof PaymentsError ? error.status : 500
    fail(res, status, error instanceof Error ? error.message : 'We could not verify that payment.')
  }
}
