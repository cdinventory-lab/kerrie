import type { CurrencyCode } from '../../src/lib/payments'

export class PaymentsError extends Error {
  status: number
  constructor(message: string, status = 502) {
    super(message)
    this.name = 'PaymentsError'
    this.status = status
  }
}

const FLUTTERWAVE_API = 'https://api.flutterwave.com/v3'

export const flutterwaveConfigured = (): boolean => Boolean(process.env.FLUTTERWAVE_SECRET_KEY?.trim())

export const paypalConfigured = (): boolean =>
  Boolean(process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim())

function paypalApi(): string {
  return process.env.PAYPAL_ENV?.trim().toLowerCase() === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com'
}

function paypalCredentials(): { id: string; secret: string } {
  const id = process.env.PAYPAL_CLIENT_ID?.trim()
  const secret = process.env.PAYPAL_CLIENT_SECRET?.trim()
  if (!id || !secret) throw new PaymentsError('PayPal is not configured. Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in Vercel.', 503)
  return { id, secret }
}

function headerValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? ''
}

/** Absolute site URL used for provider return/cancel links. */
export function siteBase(req: any): string {
  const configured = process.env.PUBLIC_SITE_URL?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  const proto = headerValue(req.headers?.['x-forwarded-proto']) || 'https'
  const host = headerValue(req.headers?.['x-forwarded-host']) || headerValue(req.headers?.host) || 'localhost:3000'
  return `${proto}://${host}`
}

async function readJson(response: Response): Promise<any> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

async function request(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; data: any }> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) })
  const data = await readJson(response)
  return { ok: response.ok, status: response.status, data }
}

/* ------------------------------------------------------------------ */
/*  Flutterwave                                                        */
/* ------------------------------------------------------------------ */
function flutterwaveToken(): string {
  const key = process.env.FLUTTERWAVE_SECRET_KEY?.trim()
  if (!key) throw new PaymentsError('Flutterwave is not configured. Add FLUTTERWAVE_SECRET_KEY in Vercel.', 503)
  return key
}

export async function createFlutterwavePayment(input: {
  amount: number
  currency: CurrencyCode
  txRef: string
  customer: { name: string; email: string }
  redirectUrl: string
}): Promise<string> {
  const { ok, data } = await request(`${FLUTTERWAVE_API}/payments`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${flutterwaveToken()}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      tx_ref: input.txRef,
      amount: input.amount,
      currency: input.currency,
      redirect_url: input.redirectUrl,
      customer: { email: input.customer.email, name: input.customer.name },
      customizations: {
        title: 'KERRIE+ Lip Gloss',
        description: 'KERRIE+ lip gloss order',
      },
    }),
  })

  const link = data?.data?.link
  if (!ok || data?.status !== 'success' || typeof link !== 'string' || !link) {
    throw new PaymentsError(data?.message || 'Flutterwave could not start the payment. Please try again.')
  }
  return link
}

export interface FlutterwaveTransaction {
  id: string
  status: string
  txRef: string
  amount: number
  currency: string
}

export async function verifyFlutterwaveTransaction(transactionId: string): Promise<FlutterwaveTransaction> {
  const { ok, data } = await request(`${FLUTTERWAVE_API}/transactions/${encodeURIComponent(transactionId)}/verify`, {
    method: 'GET',
    headers: { authorization: `Bearer ${flutterwaveToken()}` },
  })
  const tx = data?.data
  if (!ok || data?.status !== 'success' || !tx) {
    throw new PaymentsError(data?.message || 'Flutterwave could not verify that payment.')
  }
  return {
    id: String(tx.id ?? transactionId),
    status: String(tx.status ?? ''),
    txRef: String(tx.tx_ref ?? ''),
    amount: Number(tx.amount ?? 0),
    currency: String(tx.currency ?? '').toUpperCase(),
  }
}

/** True when the webhook carries the hash configured in the Flutterwave dashboard. */
export function validFlutterwaveWebhook(req: any): boolean {
  const expected = process.env.FLUTTERWAVE_WEBHOOK_HASH?.trim()
  if (!expected) return false
  return headerValue(req.headers?.['verif-hash']) === expected
}

/* ------------------------------------------------------------------ */
/*  PayPal                                                             */
/* ------------------------------------------------------------------ */
async function paypalAccessToken(): Promise<string> {
  const { id, secret } = paypalCredentials()
  const basic = Buffer.from(`${id}:${secret}`).toString('base64')
  const { ok, data } = await request(`${paypalApi()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  })
  if (!ok || typeof data?.access_token !== 'string' || !data.access_token) {
    throw new PaymentsError(data?.error_description || 'PayPal sign-in failed. Check your PayPal keys.')
  }
  return data.access_token
}

export async function createPaypalOrder(input: {
  amount: number
  currency: CurrencyCode
  orderId: string
  returnUrl: string
  cancelUrl: string
}): Promise<{ id: string; approveUrl: string }> {
  const token = await paypalAccessToken()
  const { ok, data } = await request(`${paypalApi()}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      prefer: 'return=representation',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: input.orderId,
          custom_id: input.orderId,
          invoice_id: input.orderId,
          description: 'KERRIE+ lip gloss order',
          amount: { currency_code: input.currency, value: input.amount.toFixed(2) },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: 'KERRIE+',
            locale: 'en-US',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            return_url: input.returnUrl,
            cancel_url: input.cancelUrl,
          },
        },
      },
    }),
  })

  if (!ok || typeof data?.id !== 'string') {
    throw new PaymentsError(data?.message || 'PayPal could not start the payment. Please try again.')
  }
  const links: any[] = Array.isArray(data.links) ? data.links : []
  const approveUrl = links.find((l) => l?.rel === 'payer-action')?.href ?? links.find((l) => l?.rel === 'approve')?.href
  if (typeof approveUrl !== 'string' || !approveUrl) {
    throw new PaymentsError('PayPal did not return a checkout link. Please try again.')
  }
  return { id: data.id, approveUrl }
}

export interface PaypalCapture {
  id: string
  status: string
  customId: string
  amount: number
  currency: string
}

export async function capturePaypalOrder(paypalOrderId: string): Promise<PaypalCapture> {
  const token = await paypalAccessToken()
  const { ok, data } = await request(`${paypalApi()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  })
  if (!ok) {
    throw new PaymentsError(data?.message || data?.details?.[0]?.description || 'PayPal could not capture that payment.')
  }
  const unit = data?.purchase_units?.[0]
  const capture = unit?.payments?.captures?.[0] ?? {}
  return {
    id: String(data?.id ?? paypalOrderId),
    status: String(data?.status ?? ''),
    customId: String(capture.custom_id ?? unit?.custom_id ?? ''),
    amount: Number(capture?.amount?.value ?? 0),
    currency: String(capture?.amount?.currency_code ?? '').toUpperCase(),
  }
}

export async function validPaypalWebhook(req: any, body: unknown): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim()
  if (!webhookId) return false
  const token = await paypalAccessToken()
  const { ok, data } = await request(`${paypalApi()}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      auth_algo: headerValue(req.headers?.['paypal-auth-algo']),
      cert_url: headerValue(req.headers?.['paypal-cert-url']),
      transmission_id: headerValue(req.headers?.['paypal-transmission-id']),
      transmission_sig: headerValue(req.headers?.['paypal-transmission-sig']),
      transmission_time: headerValue(req.headers?.['paypal-transmission-time']),
      webhook_id: webhookId,
      webhook_event: body,
    }),
  })
  return ok && data?.verification_status === 'SUCCESS'
}
