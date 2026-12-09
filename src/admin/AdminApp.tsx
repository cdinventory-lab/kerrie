import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { signInAdmin, signOutAdmin, useStore } from '../lib/store'
import { Icon, type IconName, type Notify } from './ui'
import Overview from './Overview'
import ProductsPanel from './ProductsPanel'
import OrdersPanel from './OrdersPanel'
import SettingsPanel from './SettingsPanel'

/* The passcode is checked by /api/auth when Upstash is connected. */
const LOCAL_PASSCODE = 'kerrie2026'

const TABS: { id: string; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'products', label: 'Products', icon: 'tag' },
  { id: 'orders', label: 'Orders', icon: 'receipt' },
  { id: 'settings', label: 'Settings', icon: 'sliders' },
]

/* ------------------------------------------------------------------ */
/*  Login                                                              */
/* ------------------------------------------------------------------ */
function Login({ localMode, onSuccess }: { localMode: boolean; onSuccess: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const result = await signInAdmin(code)
    setBusy(false)
    if (result.ok) onSuccess()
    else setError(result.error ?? 'Could not sign in.')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f1e7] px-6 py-12 font-sans text-ink">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-3xl border border-ink/10 bg-white/60 p-8 text-center shadow-xl shadow-ink/5 md:p-10"
      >
        <p className="font-script text-6xl leading-none">KR</p>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.4em]">Kerrie+ Admin</p>
        <p className="mt-3 text-sm leading-relaxed opacity-60">
          Enter the passcode to manage your store.
        </p>

        <label htmlFor="passcode" className="sr-only">Passcode</label>
        <input
          id="passcode"
          type="password"
          autoFocus
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(null) }}
          placeholder="Passcode"
          autoComplete="current-password"
          className="mt-7 w-full rounded-full border border-ink/20 bg-white/80 px-5 py-3.5 text-center text-sm tracking-[0.2em] outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10"
        />
        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-[#b0005f]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-cream transition hover:scale-[1.02] disabled:opacity-50"
        >
          {busy ? 'Checking…' : 'Enter dashboard'}
          <Icon name="arrow" />
        </button>

        <a
          href="#/"
          className="mt-6 inline-block text-[10px] font-semibold uppercase tracking-[0.22em] opacity-55 underline-offset-4 transition hover:opacity-100 hover:underline"
        >
          ← Back to store
        </a>

        {localMode && (
          <p className="mt-6 rounded-lg bg-ink/[0.05] px-3 py-2 text-[11px] opacity-60">
            Local mode · passcode <span className="font-bold">{LOCAL_PASSCODE}</span> · saved in this browser.
          </p>
        )}
      </form>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Dashboard shell                                                    */
/* ------------------------------------------------------------------ */
export default function AdminApp({ path }: { path: string }) {
  const { orders, auth, connection } = useStore()
  const authed = auth.status === 'signedIn'
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'error'; id: number } | null>(null)
  const timer = useRef<number | null>(null)

  const notify = useCallback<Notify>((message, tone = 'ok') => {
    setToast({ message, tone, id: Date.now() })
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(() => {
    const previous = document.title
    document.title = 'Admin · KERRIE+'
    return () => {
      document.title = previous
    }
  }, [])

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
    },
    []
  )

  if (connection.status === 'connecting') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f1e7] px-6 py-12 font-sans text-ink">
        <p className="text-[11px] font-bold uppercase tracking-[0.3em] opacity-60">Connecting to the store…</p>
      </div>
    )
  }

  if (auth.status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f1e7] px-6 py-12 font-sans text-ink">
        <p className="text-[11px] font-bold uppercase tracking-[0.3em] opacity-60">Checking access…</p>
      </div>
    )
  }

  if (!authed) {
    return <Login localMode={connection.mode === 'local'} onSuccess={() => undefined} />
  }

  const [tabId, sub] = path.split('/')
  const tab = TABS.find((t) => t.id === tabId)?.id ?? 'overview'
  const newOrders = orders.filter((o) => o.status === 'new').length

  const signOut = async () => {
    const result = await signOutAdmin()
    if (!result.ok) notify(result.error ?? 'Could not sign out.', 'error')
  }

  return (
    <div className="min-h-screen bg-[#f7f1e7] font-sans text-ink lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      {/* ---------- desktop sidebar ---------- */}
      <aside className="sticky top-0 hidden h-screen flex-col justify-between border-r border-ink/10 bg-[#f3ebdd]/70 px-6 py-8 lg:flex">
        <div>
          <a href="#/admin" className="flex items-baseline gap-3">
            <span className="font-script text-4xl leading-none">KR</span>
            <span className="text-sm font-bold tracking-[0.35em]">KERRIE+</span>
          </a>
          <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.35em] opacity-45">Admin</p>

          <nav className="mt-10 flex flex-col gap-1.5" aria-label="Admin sections">
            {TABS.map((t) => {
              const active = t.id === tab
              return (
                <a
                  key={t.id}
                  href={`#/admin/${t.id === 'overview' ? '' : t.id}`}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-full px-4 py-3 text-[11px] font-bold uppercase tracking-[0.2em] transition ${
                    active ? 'bg-ink text-cream' : 'opacity-70 hover:bg-ink/[0.06] hover:opacity-100'
                  }`}
                >
                  <Icon name={t.icon} />
                  {t.label}
                  {t.id === 'orders' && newOrders > 0 && (
                    <span
                      className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] ${
                        active ? 'bg-cream text-ink' : 'bg-[#e5007d] text-white'
                      }`}
                    >
                      {newOrders}
                    </span>
                  )}
                </a>
              )
            })}
          </nav>
        </div>

        <div className="space-y-2 text-[11px] font-bold uppercase tracking-[0.2em]">
          <a
            href="#/"
            className="flex items-center gap-3 rounded-full px-4 py-3 opacity-70 transition hover:bg-ink/[0.06] hover:opacity-100"
          >
            <Icon name="external" />
            View storefront
          </a>
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-full px-4 py-3 opacity-70 transition hover:bg-ink/[0.06] hover:opacity-100"
          >
            <Icon name="logout" />
            Sign out
          </button>
        </div>
      </aside>

      {/* ---------- main column ---------- */}
      <div className="min-w-0">
        {/* mobile top bar */}
        <header className="sticky top-0 z-30 border-b border-ink/10 bg-[#f7f1e7]/90 backdrop-blur-md lg:hidden">
          <div className="flex items-center justify-between px-5 py-3">
            <a href="#/admin" className="flex items-baseline gap-2.5">
              <span className="font-script text-3xl leading-none">KR</span>
              <span className="text-xs font-bold tracking-[0.3em]">ADMIN</span>
            </a>
            <div className="flex items-center gap-1">
              <a
                href="#/"
                aria-label="View storefront"
                className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-ink/[0.07]"
              >
                <Icon name="external" />
              </a>
              <button
                onClick={signOut}
                aria-label="Sign out"
                className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-ink/[0.07]"
              >
                <Icon name="logout" />
              </button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4 pb-3" aria-label="Admin sections">
            {TABS.map((t) => {
              const active = t.id === tab
              return (
                <a
                  key={t.id}
                  href={`#/admin/${t.id === 'overview' ? '' : t.id}`}
                  aria-current={active ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] transition ${
                    active ? 'bg-ink text-cream' : 'opacity-70'
                  }`}
                >
                  {t.label}
                  {t.id === 'orders' && newOrders > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e5007d] px-1 text-[9px] text-white">
                      {newOrders}
                    </span>
                  )}
                </a>
              )
            })}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-6xl px-5 py-8 md:px-10 md:py-12">
          <div
            className={`mb-7 flex items-start gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
              connection.status === 'connected'
                ? 'border-emerald-800/15 bg-emerald-700/[0.06] text-emerald-950'
                : connection.status === 'error'
                  ? 'border-[#b0005f]/20 bg-[#b0005f]/[0.05] text-[#762044]'
                  : 'border-amber-800/15 bg-amber-700/[0.06] text-amber-950'
            }`}
            role="status"
          >
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${connection.status === 'connected' ? 'bg-emerald-700' : connection.status === 'error' ? 'bg-[#b0005f]' : 'bg-amber-600'}`} />
            <span>
              {connection.status === 'connected'
                ? 'Upstash connected · products, pictures, and orders sync across devices.'
                : connection.status === 'error'
                  ? connection.error ?? 'Upstash needs attention.'
                  : 'Local mode · products and orders are saved in this browser only.'}
            </span>
          </div>
          {tab === 'overview' && <Overview />}
          {tab === 'products' && <ProductsPanel selectedId={sub} notify={notify} />}
          {tab === 'orders' && <OrdersPanel notify={notify} />}
          {tab === 'settings' && <SettingsPanel notify={notify} onSignOut={signOut} />}
        </main>
      </div>

      {/* ---------- toast ---------- */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-6 transition-all duration-300 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
        role="status"
        aria-live="polite"
      >
        {toast && (
          <div
            key={toast.id}
            className={`flex items-center gap-2.5 rounded-full px-5 py-3 text-cream shadow-xl shadow-ink/20 ${
              toast.tone === 'error' ? 'bg-[#b0005f]' : 'bg-ink'
            }`}
          >
            {toast.tone === 'ok' && <Icon name="check" className="h-3.5 w-3.5" />}
            <span className="text-[11px] font-bold uppercase tracking-[0.16em]">{toast.message}</span>
          </div>
        )}
      </div>
    </div>
  )
}
