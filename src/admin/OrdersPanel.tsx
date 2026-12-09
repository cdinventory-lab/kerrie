import { useState } from 'react'
import {
  ORDER_STATUSES,
  deleteOrder,
  money,
  setOrderStatus,
  useStore,
  type Order,
  type OrderStatus,
} from '../lib/store'
import {
  ConfirmButton,
  Icon,
  PageHeader,
  PaymentBadge,
  StatusBadge,
  btnGhost,
  btnPrimary,
  downloadFile,
  formatDate,
  type Notify,
} from './ui'

type Filter = 'all' | OrderStatus

/** Guard against spreadsheet formula injection in exported cells. */
const csvCell = (value: string | number) => {
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

function exportCsv(orders: Order[]) {
  const rows: (string | number)[][] = [
    ['Order', 'Date', 'Name', 'Email', 'Items', 'Total (USD)', 'Payment', 'Status'],
    ...orders.map((o) => [
      o.id,
      new Date(o.createdAt).toISOString(),
      o.customer.name,
      o.customer.email,
      o.items.map((i) => `${i.qty}x ${i.name}`).join('; '),
      o.total,
      o.payment ? `${o.payment.provider} ${o.payment.status} ${o.payment.amount} ${o.payment.currency}` : 'none',
      o.status,
    ]),
  ]
  downloadFile('kerrie-orders.csv', rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv')
}

export default function OrdersPanel({ notify }: { notify: Notify }) {
  const { orders } = useStore()
  const [filter, setFilter] = useState<Filter>('all')

  const counts: Record<Filter, number> = {
    all: orders.length,
    new: orders.filter((o) => o.status === 'new').length,
    packed: orders.filter((o) => o.status === 'packed').length,
    shipped: orders.filter((o) => o.status === 'shipped').length,
    cancelled: orders.filter((o) => o.status === 'cancelled').length,
  }
  const shown = filter === 'all' ? orders : orders.filter((o) => o.status === filter)
  const filters: Filter[] = ['all', ...ORDER_STATUSES]

  const changeStatus = async (o: Order, status: OrderStatus) => {
    const res = await setOrderStatus(o.id, status)
    if (res.ok) notify(`${o.id} marked ${status}`)
    else notify(res.error ?? 'Could not update the order.', 'error')
  }

  const remove = async (o: Order) => {
    const res = await deleteOrder(o.id)
    if (res.ok) notify(`${o.id} deleted`)
    else notify(res.error ?? 'Could not delete the order.', 'error')
  }

  return (
    <>
      <PageHeader eyebrow="Fulfilment" title={<>Incoming <em className="font-normal">orders.</em></>}>
        <button
          type="button"
          onClick={() => exportCsv(orders)}
          disabled={orders.length === 0}
          className={btnGhost}
        >
          <Icon name="download" /> Export CSV
        </button>
      </PageHeader>

      {/* filters */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter orders">
        {filters.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] transition ${
              filter === f ? 'border-ink bg-ink text-cream' : 'border-ink/20 hover:border-ink/50'
            }`}
          >
            {f}
            <span className={filter === f ? 'opacity-70' : 'opacity-45'}>{counts[f]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-ink/20 px-6 py-16 text-center">
          <Icon name="receipt" className="mx-auto h-8 w-8 opacity-40" />
          <p className="mt-5 font-serif text-2xl italic">
            {orders.length === 0 ? 'No orders yet.' : `No ${filter} orders.`}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm opacity-60">
            {orders.length === 0
              ? 'When a customer checks out from the storefront bag, their order appears here with their name, email and items.'
              : 'Try another filter to see the rest of your orders.'}
          </p>
          {orders.length === 0 && (
            <a href="#/" className={`${btnPrimary} mt-6`}>
              Open storefront
            </a>
          )}
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {shown.map((o) => (
            <li
              key={o.id}
              className={`rounded-2xl border border-ink/10 bg-white/55 p-5 shadow-sm shadow-ink/5 md:p-6 ${
                o.status === 'cancelled' ? 'opacity-70' : ''
              }`}
            >
              <div className="grid gap-5 md:grid-cols-[1fr_1.2fr_1.5fr_auto] md:items-start">
                <div>
                  <p className="font-serif text-2xl italic leading-none">{o.id}</p>
                  <p className="mt-2 text-xs opacity-55">{formatDate(o.createdAt)}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <StatusBadge status={o.status} />
                    {o.payment && <PaymentBadge payment={o.payment} />}
                  </div>
                  {o.payment && (
                    <p className="mt-2 text-[11px] opacity-55">
                      {o.payment.amount.toLocaleString(undefined, {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 2,
                      })}{' '}
                      {o.payment.currency}
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] opacity-45">Customer</p>
                  <p className="mt-1.5 text-sm font-semibold">{o.customer.name}</p>
                  <a
                    href={`mailto:${o.customer.email}`}
                    className="mt-0.5 block truncate text-xs underline-offset-4 opacity-65 hover:underline hover:opacity-100"
                  >
                    {o.customer.email}
                  </a>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.22em] opacity-45">Items</p>
                  <ul className="mt-1.5 space-y-1">
                    {o.items.map((i) => (
                      <li key={i.productId} className="flex justify-between gap-4 text-sm">
                        <span>
                          {i.qty}× {i.name}
                        </span>
                        <span className="opacity-60">{money(Math.round(i.price * i.qty * 100) / 100)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex justify-between border-t border-ink/10 pt-2 text-sm font-bold">
                    <span>Total</span>
                    <span>{money(o.total)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 md:flex-col md:items-stretch">
                  <label className="sr-only" htmlFor={`status-${o.id}`}>
                    Order status
                  </label>
                  <select
                    id={`status-${o.id}`}
                    value={o.status}
                    onChange={(e) => changeStatus(o, e.target.value as OrderStatus)}
                    className="rounded-full border border-ink/25 bg-white/80 px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.15em] outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <ConfirmButton onConfirm={() => void remove(o)} confirmLabel="Confirm?">
                    <Icon name="trash" /> Delete
                  </ConfirmButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
