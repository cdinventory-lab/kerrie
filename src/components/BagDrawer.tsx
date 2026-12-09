import { useEffect, useState } from 'react'
import { money, placeOrder, roundMoney, startCheckout, useStore } from '../lib/store'
import { convertUsd, formatMoney, roundTo, type CurrencyCode, type PaymentProvider } from '../lib/payments'
import { ProductThumb } from './ProductThumb'

interface Props {
  open: boolean
  cart: Record<number, number>
  onClose: () => void
  onQty: (index: number, delta: number) => void
  onClear: () => void
}

export function BagDrawer({ open, cart, onClose, onQty, onClear }: Props) {
  const { products, connection, payments } = useStore()
  const [placedId, setPlacedId] = useState<string | null>(null)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [payBusy, setPayBusy] = useState<PaymentProvider | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [currency, setCurrency] = useState<CurrencyCode>('USD')
  const [formError, setFormError] = useState<string | null>(null)

  const items = products
    .map((product, index) => ({ product, index, qty: cart[index] ?? 0 }))
    .filter((item) => item.qty > 0)
  const count = items.reduce((sum, item) => sum + item.qty, 0)
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.product.price * item.qty, 0))
  const hasSoldOut = items.some((item) => !item.product.inStock)

  const currencyList = payments.currencies.length ? payments.currencies : []
  const selected = currencyList.find((c) => c.code === currency) ?? currencyList[0]
  const converted = selected ? roundTo(convertUsd(subtotal, selected.rate), selected.decimals) : subtotal
  const onlinePayment = connection.mode === 'cloud' && payments.configured

  /* close with Escape */
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const validateBuyer = (): boolean => {
    if (!name.trim()) {
      setFormError('Please add your name.')
      return false
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setFormError('Please enter a valid email address.')
      return false
    }
    setFormError(null)
    return true
  }

  const handleCheckout = async () => {
    if (count === 0 || hasSoldOut || checkoutBusy) return
    if (!validateBuyer()) return
    setCheckoutBusy(true)
    try {
      const res = await placeOrder(
        { name: name.trim(), email: email.trim() },
        items.map((item) => ({ productId: item.product.id, qty: item.qty }))
      )
      if (!res.ok || !res.order) {
        setFormError(res.error ?? 'We could not place your order. Please try again.')
        return
      }
      setPlacedId(res.order.id)
      onClear()
    } finally {
      setCheckoutBusy(false)
    }
  }

  const handlePay = async (provider: PaymentProvider) => {
    if (count === 0 || hasSoldOut || payBusy || !selected) return
    if (!validateBuyer()) return
    setPayBusy(provider)
    try {
      const res = await startCheckout({
        customer: { name: name.trim(), email: email.trim() },
        lines: items.map((item) => ({ productId: item.product.id, qty: item.qty })),
        provider,
        currency: selected.code,
      })
      if (!res.ok || !res.redirectUrl) {
        setFormError(res.error ?? 'We could not start the payment. Please try again.')
        return
      }
      window.location.assign(res.redirectUrl)
    } finally {
      setPayBusy(null)
    }
  }

  const handleClose = () => {
    onClose()
    window.setTimeout(() => setPlacedId(null), 450)
  }

  const fieldCls =
    'w-full rounded-xl border border-ink/20 bg-white/60 px-4 py-2.5 text-sm outline-none transition placeholder:text-ink/35 focus:border-ink focus:bg-white focus:ring-2 focus:ring-ink/10'

  const primaryButton =
    'flex w-full items-center justify-center gap-3 rounded-full bg-ink py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-cream transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100'
  const secondaryButton =
    'flex w-full items-center justify-center gap-3 rounded-full border border-ink/30 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] transition hover:bg-ink hover:text-cream disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div
      className={`fixed inset-0 z-[80] ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
      aria-hidden={!open}
    >
      {/* scrim */}
      <button
        aria-label="Close bag"
        tabIndex={open ? 0 : -1}
        onClick={handleClose}
        className={`absolute inset-0 h-full w-full cursor-default bg-ink/35 backdrop-blur-[3px] transition-opacity duration-500 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag"
        inert={!open}
        className={`absolute right-0 top-0 flex h-full w-full max-w-[440px] flex-col bg-[#f7f1e7] shadow-[-24px_0_60px_-20px_rgba(22,48,60,0.45)] transition-transform duration-500 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        {/* head */}
        <div className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.35em] opacity-50">Kerrie+</p>
            <h2 className="mt-1 font-serif text-2xl italic leading-none">
              Your bag {count > 0 && <span className="not-italic">({count})</span>}
            </h2>
          </div>
          <button
            onClick={handleClose}
            aria-label="Close bag"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/20 transition hover:bg-ink hover:text-cream"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {placedId ? (
          /* ---------------- order confirmed ---------------- */
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-cream">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-7 w-7">
                <path d="m5 13 4 4L19 7" />
              </svg>
            </span>
            <p className="mt-6 font-script text-4xl">Merci</p>
            <h3 className="mt-3 font-serif text-3xl font-light leading-tight">We’ve received your order.</h3>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.25em] opacity-60">
              Order {placedId}
            </p>
            <p className="mt-4 max-w-xs text-sm leading-relaxed opacity-65">
              {connection.mode === 'cloud'
                ? 'Your order is saved. We’ll email you a secure payment link shortly.'
                : 'This preview is stored in your browser only — no payment was taken.'}
            </p>
            <button
              onClick={handleClose}
              className="mt-8 rounded-full bg-ink px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-cream transition hover:scale-105"
            >
              Keep exploring
            </button>
          </div>
        ) : items.length === 0 ? (
          /* ---------------- empty ---------------- */
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full border border-ink/15">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" className="h-8 w-8 opacity-70">
                <path d="M6 8h12l-1 12H7L6 8Z" />
                <path d="M9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
            </span>
            <p className="mt-6 font-serif text-2xl italic">A little empty in here.</p>
            <p className="mt-3 max-w-[16rem] text-sm leading-relaxed opacity-65">
              Four lip gloss colours are waiting. Start with the first one.
            </p>
            <button
              onClick={() => {
                handleClose()
                setTimeout(
                  () =>
                    document
                      .getElementById('shade-0')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  300
                )
              }}
              className="mt-8 rounded-full border border-ink/30 px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] transition hover:bg-ink hover:text-cream"
            >
              Explore the shades
            </button>
          </div>
        ) : (
          <>
            {/* count + currency */}
            <div className="flex items-center justify-between border-b border-ink/10 px-6 py-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] opacity-60">
                {count} {count === 1 ? 'tube' : 'tubes'}
              </p>
              <label className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] opacity-60">
                <span className="sr-only">Currency</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="rounded-full border border-ink/20 bg-white/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink outline-none transition focus:border-ink"
                >
                  {currencyList.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* items */}
            <div className="flex-1 overflow-y-auto px-6">
              <ul className="divide-y divide-ink/10">
                {items.map(({ product, index, qty }) => (
                  <li key={product.id} className="flex gap-4 py-5">
                    <ProductThumb product={product} className="h-20 w-14" />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-[0.25em] opacity-45">
                            {product.index} · {money(product.price)} each
                          </p>
                          <p className="mt-0.5 font-serif text-xl italic leading-tight">{product.name}</p>
                          {product.inStock ? (
                            <p className="mt-0.5 text-[10px] uppercase tracking-[0.15em] opacity-50">Lip gloss</p>
                          ) : (
                            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[#b0005f]">
                              Sold out — remove to check out
                            </p>
                          )}
                        </div>
                        <p className="text-sm font-semibold">{money(roundMoney(qty * product.price))}</p>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center rounded-full border border-ink/20">
                          <button
                            onClick={() => onQty(index, -1)}
                            aria-label={`Remove one ${product.name}`}
                            className="flex h-7 w-7 items-center justify-center text-sm transition hover:bg-ink hover:text-cream"
                          >
                            −
                          </button>
                          <span className="w-7 text-center text-xs font-semibold">{qty}</span>
                          <button
                            onClick={() => onQty(index, 1)}
                            disabled={qty >= 6 || !product.inStock}
                            aria-label={`Add one ${product.name}`}
                            className="flex h-7 w-7 items-center justify-center text-sm transition hover:bg-ink hover:text-cream disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink"
                          >
                            +
                          </button>
                        </div>
                        <button
                          onClick={() => onQty(index, -qty)}
                          className="text-[10px] font-semibold uppercase tracking-[0.15em] opacity-50 underline-offset-4 transition hover:opacity-100 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <p className="my-5 rounded-lg bg-ink/[0.05] px-4 py-3 text-[11px] leading-relaxed opacity-60">
                KERRIE+ lip gloss · KR · Since 2026.
              </p>
            </div>

            {/* totals + checkout */}
            <div className="border-t border-ink/10 px-6 pb-6 pt-5">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="opacity-60">Subtotal</dt>
                  <dd className="text-right font-semibold">
                    {selected ? formatMoney(converted, selected.code) : money(subtotal)}
                    {selected && selected.code !== 'USD' && (
                      <span className="ml-2 text-[10px] font-normal opacity-50">({money(subtotal)} USD)</span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="opacity-60">Shipping</dt>
                  <dd className="font-semibold">Arranged after checkout</dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-ink/10 pt-3">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.25em]">Total</dt>
                  <dd className="font-serif text-2xl">
                    {selected ? formatMoney(converted, selected.code) : money(subtotal)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="bag-name" className="sr-only">
                    Your name
                  </label>
                  <input
                    id="bag-name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      setFormError(null)
                    }}
                    placeholder="Your name"
                    autoComplete="name"
                    maxLength={120}
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label htmlFor="bag-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="bag-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      setFormError(null)
                    }}
                    placeholder="Email address"
                    autoComplete="email"
                    maxLength={200}
                    className={fieldCls}
                  />
                </div>
              </div>
              {formError && (
                <p role="alert" className="mt-2 text-xs font-semibold text-[#b0005f]">
                  {formError}
                </p>
              )}

              {onlinePayment ? (
                <>
                  <div className="mt-4 space-y-2">
                    {payments.providers.flutterwave && selected && (
                      <button
                        onClick={() => void handlePay('flutterwave')}
                        disabled={hasSoldOut || payBusy !== null}
                        className={primaryButton}
                      >
                        {payBusy === 'flutterwave'
                          ? 'Opening Flutterwave…'
                          : `Pay ${formatMoney(converted, selected.code)} with Flutterwave`}
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4">
                          <path d="M5 12h14m0 0-5-5m5 5-5 5" />
                        </svg>
                      </button>
                    )}
                    {payments.providers.paypal && selected?.paypal && (
                      <button
                        onClick={() => void handlePay('paypal')}
                        disabled={hasSoldOut || payBusy !== null}
                        className={secondaryButton}
                      >
                        {payBusy === 'paypal' ? 'Opening PayPal…' : `Pay with PayPal`}
                      </button>
                    )}
                  </div>
                  {payments.providers.paypal && !selected?.paypal && (
                    <p className="mt-2 text-[10px] leading-relaxed opacity-55">
                      PayPal isn’t available for {selected?.code}. Choose USD, GBP, EUR or CAD, or pay with
                      Flutterwave.
                    </p>
                  )}
                  <p className="mt-3 text-center text-[10px] uppercase tracking-[0.16em] opacity-40">
                    Secure payment · KERRIE+ never sees your card details
                  </p>
                </>
              ) : (
                <>
                  <button
                    onClick={() => void handleCheckout()}
                    disabled={hasSoldOut || checkoutBusy}
                    className={`${primaryButton} mt-4`}
                  >
                    {checkoutBusy ? 'Sending order…' : 'Place order'}
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4">
                      <path d="M5 12h14m0 0-5-5m5 5-5 5" />
                    </svg>
                  </button>
                  <p className="mt-3 text-center text-[10px] uppercase tracking-[0.16em] opacity-40">
                    {connection.mode === 'cloud'
                      ? 'Online card payment is not configured yet · no payment taken'
                      : 'Order saved in this browser · no payment taken'}
                  </p>
                </>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
