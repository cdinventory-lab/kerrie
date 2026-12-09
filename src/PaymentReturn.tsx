import { useEffect, useState, type ReactNode } from 'react'
import { apiFetch, errorMessage } from './lib/api'
import { formatMoney, type OrderPayment } from './lib/payments'
import { money } from './lib/store'

type Kind = 'flutterwave' | 'paypal' | 'cancelled'

interface Summary {
  id: string
  createdAt: number
  customer: { name: string }
  items: { productId: string; name: string; qty: number; price: number }[]
  total: number
  status: string
  payment?: OrderPayment
}

type Phase = 'checking' | 'paid' | 'failed' | 'cancelled'

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f1e7] px-5 py-12 font-sans text-ink">
      <div className="w-full max-w-lg rounded-3xl border border-ink/10 bg-white/60 p-8 text-center shadow-sm shadow-ink/5 md:p-10">
        {children}
      </div>
    </div>
  )
}

export default function PaymentReturn({ kind }: { kind: Kind }) {
  const [phase, setPhase] = useState<Phase>(kind === 'cancelled' ? 'cancelled' : 'checking')
  const [message, setMessage] = useState<string | null>(
    kind === 'cancelled' ? 'Payment was cancelled before it was completed. Your bag is still waiting for you.' : null,
  )
  const [order, setOrder] = useState<Summary | null>(null)

  useEffect(() => {
    document.title = 'Payment · KERRIE+'
    if (kind === 'cancelled') return

    const params = new URLSearchParams(window.location.search)
    const status = (params.get('status') ?? '').toLowerCase()

    if (kind === 'flutterwave' && (status === 'cancelled' || status === 'failed')) {
      setPhase(status === 'cancelled' ? 'cancelled' : 'failed')
      setMessage(
        status === 'cancelled'
          ? 'Payment was cancelled before it was completed. Your bag is still waiting for you.'
          : 'Flutterwave could not complete that payment. No money was taken — please try again.',
      )
      return
    }

    const url =
      kind === 'flutterwave'
        ? `/api/payment/verify?provider=flutterwave&transaction_id=${encodeURIComponent(params.get('transaction_id') ?? '')}&tx_ref=${encodeURIComponent(params.get('tx_ref') ?? '')}`
        : `/api/payment/verify?provider=paypal&token=${encodeURIComponent(params.get('token') ?? '')}`

    if (kind === 'flutterwave' && !params.get('transaction_id')) {
      setPhase('failed')
      setMessage('This payment link is missing its transaction id. If you were charged, contact us with your order number.')
      return
    }
    if (kind === 'paypal' && !params.get('token')) {
      setPhase('failed')
      setMessage('This PayPal link is missing its order id. If you were charged, contact us with your order number.')
      return
    }

    let active = true
    apiFetch<{ ok: boolean; order: Summary }>(url, {}, null, 25_000)
      .then((res) => {
        if (!active) return
        setOrder(res.order)
        setPhase('paid')
      })
      .catch((error) => {
        if (!active) return
        setPhase('failed')
        setMessage(errorMessage(error))
      })

    return () => {
      active = false
    }
  }, [kind])

  const paid = phase === 'paid'

  return (
    <Frame>
      <span
        className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
          paid ? 'bg-emerald-700 text-cream' : phase === 'checking' ? 'border border-ink/15 text-ink' : 'bg-ink text-cream'
        }`}
      >
        {paid ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-7 w-7">
            <path d="m5 13 4 4L19 7" />
          </svg>
        ) : phase === 'checking' ? (
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-7 w-7">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        )}
      </span>

      {phase === 'checking' && (
        <>
          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.35em] opacity-55">Please wait</p>
          <h1 className="mt-3 font-serif text-3xl font-light leading-tight md:text-4xl">Confirming your payment.</h1>
          <p className="mt-3 text-sm leading-relaxed opacity-65">
            This usually takes a few seconds. Don’t close this page.
          </p>
        </>
      )}

      {paid && (
        <>
          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.35em] opacity-55">Thank you</p>
          <h1 className="mt-3 font-serif text-3xl font-light leading-tight md:text-4xl">Payment received.</h1>
          {order && (
            <div className="mt-6 rounded-2xl bg-ink/[0.05] px-5 py-4 text-left">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-50">Order</span>
                <span className="font-serif text-xl italic">{order.id}</span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-ink/10 pt-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-50">Paid</span>
                <span className="font-serif text-2xl">
                  {order.payment
                    ? formatMoney(order.payment.amount, order.payment.currency)
                    : money(order.total)}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed opacity-60">
                {order.items.reduce((sum, item) => sum + item.qty, 0)} tube
                {order.items.reduce((sum, item) => sum + item.qty, 0) === 1 ? '' : 's'} ·{' '}
                {order.payment
                  ? `${order.payment.provider === 'paypal' ? 'PayPal' : 'Flutterwave'} · ${order.payment.currency}`
                  : 'Order recorded'}
              </p>
            </div>
          )}
          <p className="mt-4 text-sm leading-relaxed opacity-65">
            We’ve saved your order. Keep your order number handy and we’ll be in touch about delivery.
          </p>
          <a
            href="/#/"
            className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-ink px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-cream transition hover:scale-[1.03]"
          >
            Back to the store
          </a>
        </>
      )}

      {(phase === 'failed' || phase === 'cancelled') && (
        <>
          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.35em] opacity-55">
            {phase === 'cancelled' ? 'Cancelled' : 'Not completed'}
          </p>
          <h1 className="mt-3 font-serif text-3xl font-light leading-tight md:text-4xl">
            {phase === 'cancelled' ? 'Payment was cancelled.' : 'We couldn’t confirm that payment.'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed opacity-65">
            {message ?? 'No money was taken. Please try again or contact us if you think you were charged.'}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a
              href="/#/"
              className="inline-flex items-center justify-center rounded-full bg-ink px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-cream transition hover:scale-[1.03]"
            >
              Back to the store
            </a>
          </div>
        </>
      )}
    </Frame>
  )
}
