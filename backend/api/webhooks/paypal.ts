import type { Redis } from '@upstash/redis'
import { findOrder, setPaymentStatus } from '../_lib/data'
import {
  capturePaypalOrder,
  paypalConfigured,
  validPaypalWebhook,
} from '../_lib/payments'
import { fail, getRedis, handlePreflight, readBody, send } from '../_lib/upstash'
import type { Order } from '../../lib/catalog'

function amountFrom(resource: any): { amount: number; currency: string } {
  return {
    amount: Number(resource?.amount?.value ?? resource?.purchase_units?.[0]?.amount?.value ?? 0),
    currency: String(resource?.amount?.currency_code ?? resource?.purchase_units?.[0]?.amount?.currency_code ?? '').toUpperCase(),
  }
}

async function markPaid(redis: Redis, order: Order, resource: any, providerRef?: string): Promise<void> {
  if (!order.payment) return
  if (order.payment.status === 'paid') return

  const { amount, currency } = amountFrom(resource)
  const sameCurrency = !currency || currency === order.payment.currency
  const sameAmount = !Number.isFinite(amount) || amount === 0 || Math.abs(amount - order.payment.amount) <= 0.02
  if (!sameCurrency || !sameAmount) {
    await setPaymentStatus(redis, order, 'failed', providerRef)
    return
  }
  await setPaymentStatus(redis, order, 'paid', providerRef)
}

/**
 * PayPal webhook. Add the webhook in the PayPal dashboard pointing at
 * /api/webhooks/paypal with the CHECKOUT.ORDER.* and PAYMENT.CAPTURE.* events,
 * then set its id in Vercel as PAYPAL_WEBHOOK_ID.
 */
export default async function handler(req: any, res: any): Promise<void> {
  if (handlePreflight(req, res)) return
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    fail(res, 405, 'Method not allowed.')
    return
  }
  if (!paypalConfigured() || !process.env.PAYPAL_WEBHOOK_ID?.trim()) {
    // Nothing to verify with — accept so PayPal stops retrying.
    send(res, 200, { ok: true, ignored: 'webhook not configured' })
    return
  }

  const redis = getRedis()
  if (!redis) { fail(res, 503, 'Upstash is not configured.'); return }

  const body = readBody(req)
  if (!(await validPaypalWebhook(req, body))) {
    fail(res, 401, 'Invalid webhook signature.')
    return
  }

  const eventType = String(body.event_type ?? '')
  const resource = (body.resource ?? {}) as Record<string, unknown>

  try {
    if (eventType === 'CHECKOUT.ORDER.APPROVED') {
      const paypalId = String(resource.id ?? '')
      const order = await findOrder(redis, (o) => o.payment?.providerRef === paypalId)
      if (!order || !order.payment) { send(res, 200, { ok: true, ignored: 'unknown order' }); return }

      let capture: Awaited<ReturnType<typeof capturePaypalOrder>>
      try {
        capture = await capturePaypalOrder(paypalId)
      } catch {
        const fresh = await findOrder(redis, (o) => o.payment?.providerRef === paypalId)
        if (fresh?.payment?.status === 'paid') { send(res, 200, { ok: true, alreadyPaid: true }); return }
        throw new Error('PayPal capture failed from webhook.')
      }
      const target = (capture.customId ? await findOrder(redis, (o) => o.id === capture.customId) : null) ?? order
      await markPaid(redis, target, { amount: { value: capture.amount, currency_code: capture.currency } }, capture.id)
      send(res, 200, { ok: true })
      return
    }

    if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
      const customId = String(resource.custom_id ?? resource.invoice_id ?? '')
      const order = customId
        ? await findOrder(redis, (o) => o.id === customId)
        : await findOrder(redis, (o) => o.payment?.providerRef === String(resource.id ?? ''))
      if (!order) { send(res, 200, { ok: true, ignored: 'unknown order' }); return }
      await markPaid(redis, order, resource, String(resource.id ?? ''))
      send(res, 200, { ok: true })
      return
    }

    if (eventType === 'CHECKOUT.ORDER.COMPLETED') {
      const paypalId = String(resource.id ?? '')
      const order = await findOrder(redis, (o) => o.payment?.providerRef === paypalId)
      if (!order) { send(res, 200, { ok: true, ignored: 'unknown order' }); return }
      await markPaid(redis, order, resource, paypalId)
      send(res, 200, { ok: true })
      return
    }

    send(res, 200, { ok: true, ignored: true })
  } catch (error) {
    fail(res, 500, error instanceof Error ? error.message : 'Webhook could not be processed.')
  }
}
