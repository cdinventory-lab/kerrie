import { money, useStore } from '../lib/store'
import { ProductThumb } from '../components/ProductThumb'
import { Icon, PageHeader, PaymentBadge, StatusBadge, btnPrimary, cardCls, formatDate } from './ui'

export default function Overview() {
  const { products, orders } = useStore()

  const active = orders.filter((o) => o.status !== 'cancelled')
  const revenue = active.reduce((sum, o) => sum + o.total, 0)
  const units = active.reduce((sum, o) => sum + o.items.reduce((n, i) => n + i.qty, 0), 0)
  const newCount = orders.filter((o) => o.status === 'new').length
  const withPhotos = products.filter((p) => p.image).length
  const inStock = products.filter((p) => p.inStock).length

  const stats = [
    { label: 'Revenue', value: money(Math.round(revenue * 100) / 100), note: 'Excludes cancelled orders' },
    { label: 'Orders', value: String(orders.length), note: newCount > 0 ? `${newCount} new to process` : 'All caught up' },
    { label: 'Tubes sold', value: String(units), note: 'Across all shades' },
    { label: 'Live products', value: `${inStock}/${products.length}`, note: `${withPhotos} with real pictures` },
  ]

  return (
    <>
      <PageHeader eyebrow="Dashboard" title={<>Good to see <em className="font-normal">you.</em></>}>
        <a href="#/" className="inline-flex items-center gap-2 rounded-full border border-ink/25 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] transition hover:bg-ink hover:text-cream">
          <Icon name="external" /> View storefront
        </a>
      </PageHeader>

      {/* stats */}
      <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={cardCls}>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-55">{s.label}</p>
            <p className="mt-3 font-serif text-4xl font-light leading-none md:text-5xl">{s.value}</p>
            <p className="mt-3 text-xs opacity-55">{s.note}</p>
          </div>
        ))}
      </div>

      {/* picture prompt */}
      {withPhotos < products.length && (
        <div className="mt-6 flex flex-col items-start justify-between gap-5 rounded-2xl bg-ink px-6 py-6 text-cream md:flex-row md:items-center md:px-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-60">Next step</p>
            <p className="mt-2 font-serif text-2xl italic leading-tight md:text-3xl">
              Add your real product pictures.
            </p>
            <p className="mt-2 max-w-md text-sm opacity-70">
              {products.length - withPhotos} of {products.length} products still show the illustrated tube.
              Upload a photo and it appears on the storefront and in customers’ bags.
            </p>
          </div>
          <a
            href={`#/admin/products/${(products.find((p) => !p.image) ?? products[0]).id}`}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-cream px-6 py-3 text-[11px] font-bold uppercase tracking-[0.2em] text-ink transition hover:scale-[1.03]"
          >
            <Icon name="upload" /> Upload pictures
          </a>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8">
        {/* recent orders */}
        <section className={cardCls}>
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl italic">Recent orders</h2>
            <a href="#/admin/orders" className="text-[10px] font-bold uppercase tracking-[0.2em] underline-offset-4 opacity-60 hover:underline hover:opacity-100">
              View all
            </a>
          </div>

          {orders.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-ink/20 px-6 py-10 text-center">
              <Icon name="receipt" className="mx-auto h-7 w-7 opacity-40" />
              <p className="mt-4 font-serif text-xl italic">No orders yet.</p>
              <p className="mx-auto mt-2 max-w-xs text-sm opacity-60">
                Orders placed through the storefront bag land here the moment checkout is completed.
              </p>
              <a href="#/" className={`${btnPrimary} mt-5`}>
                Open storefront
              </a>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-ink/10">
              {orders.slice(0, 5).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {o.id} <span className="font-normal opacity-50">· {o.customer.name}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs opacity-55">
                      {o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')} · {formatDate(o.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="text-sm font-semibold">{money(o.total)}</span>
                    <StatusBadge status={o.status} />
                    {o.payment && <PaymentBadge payment={o.payment} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* products at a glance */}
        <section className={cardCls}>
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl italic">Products</h2>
            <a href="#/admin/products" className="text-[10px] font-bold uppercase tracking-[0.2em] underline-offset-4 opacity-60 hover:underline hover:opacity-100">
              Manage
            </a>
          </div>
          <ul className="mt-4 divide-y divide-ink/10">
            {products.map((p) => (
              <li key={p.id}>
                <a href={`#/admin/products/${p.id}`} className="group flex items-center gap-4 py-3.5">
                  <ProductThumb product={p} className="h-14 w-10" />
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-lg italic leading-tight">{p.name}</p>
                    <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] opacity-50">
                      {p.index} · {p.inStock ? 'In stock' : 'Sold out'} · {p.image ? 'Photo added' : 'No photo'}
                    </p>
                  </div>
                  <span className="text-sm font-semibold">{money(p.price)}</span>
                  <Icon name="arrow" className="h-4 w-4 opacity-30 transition group-hover:translate-x-0.5 group-hover:opacity-80" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
