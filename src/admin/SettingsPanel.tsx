import { useRef, type ChangeEvent } from 'react'
import { clearOrders, exportState, importState, resetProducts, useStore } from '../lib/store'
import { ConfirmButton, Icon, PageHeader, btnGhost, cardCls, downloadFile, labelCls, type Notify } from './ui'

export default function SettingsPanel({
  notify,
  onSignOut,
}: {
  notify: Notify
  onSignOut: () => void
}) {
  const { products, orders, connection, payments } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)

  const backup = () => {
    const stamp = new Date().toISOString().slice(0, 10)
    downloadFile(`kerrie-backup-${stamp}.json`, exportState(), 'application/json')
    notify('Backup downloaded')
  }

  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const res = await importState(await file.text())
    if (res.ok) notify(res.warning ?? 'Backup restored')
    else notify(res.error ?? 'Could not restore that backup.', 'error')
  }

  return (
    <>
      <PageHeader eyebrow="Workspace" title={<>Store <em className="font-normal">settings.</em></>} />

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <section className={cardCls}>
          <h2 className={labelCls}>Where your data lives</h2>
          <p className="mt-4 font-serif text-2xl italic leading-tight">
            {connection.status === 'connected'
              ? 'Shared through Upstash.'
              : connection.status === 'error'
                ? 'Upstash needs attention.'
                : connection.status === 'connecting'
                  ? 'Connecting to Upstash.'
                  : 'Saved in this browser.'}
          </p>
          <p className="mt-3 text-sm leading-relaxed opacity-70">
            {connection.mode === 'cloud'
              ? 'Products, uploaded pictures, and orders are stored in Upstash Redis and shared by every browser visiting this site.'
              : 'This preview uses this browser’s local storage only. Deploy on Vercel with the Upstash integration to share products and receive orders from other browsers.'}
          </p>
          {connection.error && <p className="mt-3 text-xs font-semibold text-[#b0005f]">{connection.error}</p>}
          <p className="mt-3 text-sm leading-relaxed opacity-70">
            Use a backup to keep a copy or move to another browser.
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-ink/[0.05] px-4 py-3">
              <dt className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-50">Products</dt>
              <dd className="mt-1 font-serif text-2xl">
                {products.length}
                <span className="ml-2 font-sans text-xs opacity-50">
                  {products.filter((p) => p.image).length} with pictures
                </span>
              </dd>
            </div>
            <div className="rounded-xl bg-ink/[0.05] px-4 py-3">
              <dt className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-50">Orders</dt>
              <dd className="mt-1 font-serif text-2xl">{orders.length}</dd>
            </div>
          </dl>
          <div className="mt-3 rounded-xl bg-ink/[0.05] px-4 py-3 text-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-50">Online payments</p>
            <p className="mt-1 font-semibold">
              {payments.providers.flutterwave || payments.providers.paypal
                ? [
                    payments.providers.flutterwave ? 'Flutterwave' : null,
                    payments.providers.paypal ? 'PayPal' : null,
                  ].filter(Boolean).join(' · ')
                : 'Not configured yet'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed opacity-55">
              {payments.configured
                ? `Checkout converts the USD total using your fixed rates${connection.mode === 'cloud' ? '' : ' once the site is deployed'}.`
                : 'Add FLUTTERWAVE_SECRET_KEY and/or PAYPAL_CLIENT_ID + PAYPAL_CLIENT_SECRET in Vercel, then redeploy.'}
            </p>
          </div>
        </section>

        <section className={cardCls}>
          <h2 className={labelCls}>Backup &amp; restore</h2>
          <p className="mt-4 text-sm leading-relaxed opacity-70">
            Download the current catalogue and orders as a backup, or restore product settings from
            a previous backup.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={backup} className={btnGhost}>
              <Icon name="download" /> Download backup
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className={btnGhost}>
              <Icon name="upload" /> Restore backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void restore(e)}
              className="sr-only"
              aria-label="Restore backup file"
              tabIndex={-1}
            />
          </div>
          <p className="mt-4 text-[11px] leading-relaxed opacity-50">
            {connection.mode === 'cloud'
              ? 'Restoring updates the shared Upstash catalogue. Existing orders are left unchanged.'
              : 'Restoring replaces the current products and orders in this browser.'}
          </p>
        </section>

        <section className={`${cardCls} lg:col-span-2`}>
          <h2 className={labelCls}>Reset</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            <div>
              <p className="text-sm font-semibold">Reset products</p>
              <p className="mt-1 text-xs leading-relaxed opacity-55">
                Restores the original names, descriptions, $10 prices and removes uploaded pictures.
              </p>
              <ConfirmButton
                className="mt-3"
                onConfirm={() => void (async () => {
                  const res = await resetProducts()
                  if (res.ok) notify('Products reset to defaults')
                  else notify(res.error ?? 'Could not reset products.', 'error')
                })()}
              >
                Reset products
              </ConfirmButton>
            </div>
            <div>
              <p className="text-sm font-semibold">Clear all orders</p>
              <p className="mt-1 text-xs leading-relaxed opacity-55">
                Permanently removes every order from this dashboard.
              </p>
              <ConfirmButton
                className="mt-3"
                onConfirm={() => void (async () => {
                  const res = await clearOrders()
                  if (res.ok) notify('All orders cleared')
                  else notify(res.error ?? 'Could not clear orders.', 'error')
                })()}
              >
                Clear orders
              </ConfirmButton>
            </div>
            <div>
              <p className="text-sm font-semibold">Sign out</p>
              <p className="mt-1 text-xs leading-relaxed opacity-55">
                Signs out of the dashboard account.
              </p>
              <button type="button" onClick={onSignOut} className={`${btnGhost} mt-3`}>
                <Icon name="logout" /> Sign out
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
