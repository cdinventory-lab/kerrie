import { roundMoney, type Order, type OrderItem } from '../lib/catalog'
import {
  isCurrency,
  isPaymentProvider,
  roundTo,
  type PaymentProvider,
} from '../lib/payments'
import { currencies } from './_lib/currency'
import { ensureProducts, nextOrderNumber, saveOrder } from './_lib/data'
import {
  PaymentsError,
  createFlutterwavePayment,
  createPaypalOrder,
  flutterwaveConfigured,
  paypalConfigured,
  siteBase,
} from './_lib/payments'
import { fail, getRedis, handlePreflight, readBody, send } from './_lib/upstash'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function cleanLines(input: unknown): { productId: string; qty: number }[] | null {
  if (!Array.isArray(input) || !input.length || input.length > 20) return null
  const lines: { productId: string; qty: number }[] = []
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') return null
    const item = raw as Record<string, unknown>
    if (typeof item.productId !== 'string' || !item.productId) return null
    if (typeof item.qty !== 'number' || !Number.isFinite(item.qty) || item.qty < 1) return null
    lines.push({ productId: item.productId, qty: Math.min(6, Math.floor(item.qty)) })
  }
  return lines
}

export default async function handler(req: any, res: any): Promise<void> {
  if (handlePreflight(req, res)) return
  const redis = getRedis()
  if (!redis) {
    fail(res, 503, 'Upstash is not configured. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel.')
    return
  }

  if (req.method === 'GET') {
    const providers = { flutterwave: flutterwaveConfigured(), paypal: paypalConfigured() }
    send(res, 200, {
      base: 'USD',
      currencies: currencies(),
      providers,
      configured: providers.flutterwave || providers.paypal,
    })
    return
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    fail(res, 405, 'Method not allowed.')
    return
  }

  const body = readBody(req)
  const customer = (body.customer ?? {}) as Record<string, unknown>
  const name = typeof customer.name === 'string' ? customer.name.trim().slice(0, 120) : ''
  const email = typeof customer.email === 'string' ? customer.email.trim().slice(0, 200) : ''
  if (!name) { fail(res, 400, 'Please enter your name.'); return }
  if (!EMAIL.test(email)) { fail(res, 400, 'Please enter a valid email address.'); return }

  const lines = cleanLines(body.lines)
  if (!lines) { fail(res, 400, 'Your bag is empty.'); return }

  const provider: PaymentProvider | null = isPaymentProvider(body.provider) ? body.provider : null
  if (!provider) { fail(res, 400, 'Choose a payment method.'); return }
  if (!isCurrency(body.currency)) { fail(res, 400, 'Choose a supported currency.'); return }
  const currency = currencies().find((c) => c.code === body.currency)
  if (!currency) { fail(res, 400, 'That currency is not available.'); return }

  if (provider === 'flutterwave' && !flutterwaveConfigured()) {
    fail(res, 503, 'Flutterwave is not configured yet. Add FLUTTERWAVE_SECRET_KEY in Vercel.')
    return
  }
  if (provider === 'paypal' && !paypalConfigured()) {
    fail(res, 503, 'PayPal is not configured yet. Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in Vercel.')
    return
  }
  if (provider === 'paypal' && !currency.paypal) {
    fail(res, 400, `PayPal does not support ${currency.code}. Choose another currency or use Flutterwave.`)
    return
  }

  try {
    const products = await ensureProducts(redis)
    const items: OrderItem[] = []
    for (const line of lines) {
      const product = products.find((p) => p.id === line.productId)
      if (!product) { fail(res, 400, 'One of the products is no longer available.'); return }
      if (!product.inStock) { fail(res, 409, `${product.name} just sold out — please remove it from your bag.`); return }
      items.push({ productId: product.id, name: product.name, qty: line.qty, price: product.price })
    }

    const totalUsd = roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0))
    const amount = roundTo(totalUsd * currency.rate, currency.decimals)
    if (amount <= 0) { fail(res, 400, 'Your bag is empty.'); return }

    const number = await nextOrderNumber(redis)
    const order: Order = {
      id: `KP-${number}`,
      createdAt: Date.now(),
      customer: { name, email },
      items,
      total: totalUsd,
      status: 'new',
      payment: {
        provider,
        currency: currency.code,
        amount,
        status: 'pending',
        reference: `${`KP-${number}`}-${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      },
    }
    await saveOrder(redis, order)

    const base = siteBase(req)
    let redirectUrl: string

    try {
      if (provider === 'flutterwave') {
        redirectUrl = await createFlutterwavePayment({
          amount,
          currency: currency.code,
          txRef: order.payment!.reference,
          customer: { name, email },
          redirectUrl: `${base}/payment/flutterwave`,
        })
      } else {
        const paypal = await createPaypalOrder({
          amount,
          currency: currency.code,
          orderId: order.id,
          returnUrl: `${base}/payment/paypal`,
          cancelUrl: `${base}/payment/cancelled`,
        })
        order.payment!.providerRef = paypal.id
        await saveOrder(redis, order)
        redirectUrl = paypal.approveUrl
      }
    } catch (error) {
      order.payment!.status = 'failed'
      await saveOrder(redis, order)
      const status = error instanceof PaymentsError ? error.status : 502
      fail(res, status, error instanceof Error ? error.message : 'The payment provider could not start checkout.')
      return
    }

    send(res, 201, {
      orderId: order.id,
      redirectUrl,
      payment: { provider, currency: currency.code, amount },
    })
  } catch (error) {
    fail(res, 500, error instanceof Error ? error.message : 'Checkout could not be started.')
  }
}
