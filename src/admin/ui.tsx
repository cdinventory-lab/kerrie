import { useEffect, useState, type ReactNode } from 'react'
import type { OrderStatus } from '../lib/store'
import type { OrderPayment, PaymentStatus } from '../lib/payments'

export type Notify = (message: string, tone?: 'ok' | 'error') => void

/* ---------- icons ---------- */
export type IconName =
  | 'grid'
  | 'tag'
  | 'receipt'
  | 'sliders'
  | 'upload'
  | 'trash'
  | 'check'
  | 'external'
  | 'logout'
  | 'download'
  | 'image'
  | 'arrow'

const ICONS: Record<IconName, ReactNode> = {
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  tag: (
    <>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.5" cy="7.5" r="1.2" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  upload: <path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />,
  trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />,
  check: <path d="m5 13 4 4L19 7" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  logout: <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9" />,
  download: <path d="M12 4v12m0 0-4-4m4 4 4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />,
  image: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m4 17 5-4 4 3 3-2 4 3" />
    </>
  ),
  arrow: <path d="M5 12h14m0 0-5-5m5 5-5 5" />,
}

export function Icon({ name, className = 'h-4 w-4' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  )
}

/* ---------- shared class strings ---------- */
export const inputCls =
  'w-full rounded-xl border border-ink/20 bg-white/70 px-4 py-3 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-ink focus:bg-white focus:ring-2 focus:ring-ink/10'
export const labelCls = 'text-[10px] font-bold uppercase tracking-[0.25em] opacity-60'
export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 text-[11px] font-bold uppercase tracking-[0.2em] text-cream transition hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100'
export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-full border border-ink/25 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] transition hover:bg-ink hover:text-cream disabled:cursor-not-allowed disabled:opacity-40'
export const cardCls =
  'rounded-2xl border border-ink/10 bg-white/55 p-5 shadow-sm shadow-ink/5 md:p-6'

/* ---------- small components ---------- */
export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-10">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.4em] opacity-60">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-[clamp(2.2rem,4.5vw,3.4rem)] font-light leading-none">
          {title}
        </h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-ink' : 'bg-ink/20'
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-cream shadow transition-transform ${
          checked ? 'translate-x-5' : ''
        }`}
      />
    </button>
  )
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  new: 'bg-[#e5007d]/10 text-[#b0005f]',
  packed: 'bg-amber-500/15 text-amber-800',
  shipped: 'bg-emerald-600/10 text-emerald-800',
  cancelled: 'bg-ink/[0.07] text-ink/50',
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] ${STATUS_STYLE[status]}`}
    >
      {status}
    </span>
  )
}

const PAYMENT_STYLE: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-600/10 text-emerald-800',
  pending: 'bg-amber-500/15 text-amber-800',
  failed: 'bg-[#b0005f]/10 text-[#b0005f]',
  cancelled: 'bg-ink/[0.07] text-ink/50',
}

export function PaymentBadge({ payment }: { payment: OrderPayment }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] ${PAYMENT_STYLE[payment.status]}`}
    >
      {payment.status} · {payment.provider === 'paypal' ? 'PayPal' : 'Flutterwave'}
    </span>
  )
}

/** Two-step button: first click arms it, second click confirms. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = 'Click again to confirm',
  className = '',
}: {
  onConfirm: () => void
  children: ReactNode
  confirmLabel?: string
  className?: string
}) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), 3500)
    return () => window.clearTimeout(timer)
  }, [armed])

  return (
    <button
      type="button"
      onClick={() => {
        if (armed) {
          setArmed(false)
          onConfirm()
        } else {
          setArmed(true)
        }
      }}
      className={`inline-flex items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] transition ${
        armed
          ? 'border-[#b0005f] bg-[#b0005f] text-white'
          : 'border-ink/25 hover:border-[#b0005f] hover:text-[#b0005f]'
      } ${className}`}
    >
      {armed ? confirmLabel : children}
    </button>
  )
}

/* ---------- helpers ---------- */
export function formatDate(ts: number) {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
