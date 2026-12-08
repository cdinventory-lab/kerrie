import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { isCloudMode, signInAdmin, signOutAdmin, useStore } from '../lib/store'
import { Icon, type IconName, type Notify } from './ui'
import Overview from './Overview'
import ProductsPanel from './ProductsPanel'
import OrdersPanel from './OrdersPanel'
import SettingsPanel from './SettingsPanel'

/* Local preview fallback only. Cloud mode uses Supabase Auth and the admin allowlist. */
const PASSCODE = 'kerrie2026'
const AUTH_KEY = 'kerrie-admin-auth'

const TABS: { id: string; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'products', label: 'Products', icon: 'tag' },
  { id: 'orders', label: 'Orders', icon: 'receipt' },
  { id: 'settings', label: 'Settings', icon: 'sliders' },
]

function readAuth() {
  try {
    return sessionStorage.getItem(AUTH_KEY) === '1'
  } catch {
    return false
  }
}

function writeAuth(value: boolean) {
  try {
    if (value) sessionStorage.setItem(AUTH_KEY, '1')
    else sessionStorage.removeItem(AUTH_KEY)
  } catch {
    /* storage unavailable — session just won't persist */
  }
}

/* ------------------------------------------------------------------ */
/*  Login                                                              */
/* ------------------------------------------------------------------ */
function Login({
  cloudMode,
  initialError,
  onSuccess,
}: {
  cloudMode: boolean
  initialError: string | null
  onSuccess: () => void
}) {
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(initialError)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (initialError) setError(initialError)
  }, [initialError])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!cloudMode) {
      if (code === PASSCODE) onSuccess()
      else setError('That passcode isn’t right. Please try again.')
      return
    }
    setBusy(true)
    const result = await signInAdmin(email, password)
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
          {cloudMode ? 'Sign in with your admin email and password.' : 'Enter the demo passcode to manage this local preview.'}
        </p>

        {cloudMode ? (
          <>
            <label htmlFor="admin-email" className="sr-only">Admin email</label>
            <input
              id="admin-email"
              type="email"
              autoFocus
              required
              autoComplete="username"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null) }}
              placeholder="Admin email"
              className="mt-7 w-full rounded-full border border-ink/20 bg-white/80 px-5 py-3.5 text-center text-sm outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10"
            />
            <label htmlFor="admin-password" className="sr-only">Password</label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(null) }}
              placeholder="Password"
              className="mt-3 w-full rounded-full border border-ink/20 bg-white/80 px-5 py-3.5 text-center text-sm outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10"
            />
          </>
        ) : (
          <>
            <label htmlFor="passcode" className="sr-only">Demo passcode</label>
            <input
              id="passcode"
              type="password"
              autoFocus
              value={code}
              onChange={(e) => { setCode(e.target.value); setError(null) }}
              placeholder="Demo passcode"
              autoComplete="current-password"
              className="mt-7 w-full rounded-full border border-ink/20 bg-white/80 px-5 py-3.5 text-center text-sm tracking-[0.2em] outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10"
            />
          </>
        )}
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
          {busy ? 'Signing in…' : 'Enter dashboard'}
          <Icon name="arrow" />
        </button>

        <a
          href="#/"
          className="mt-6 inline-block text-[10px] font-semibold uppercase tracking-[0.22em] opacity-55 underline-offset-4 transition hover:opacity-100 hover:underline"
        >
          ← Back to store
        </a>

        {!cloudMode && (
          <p className="mt-6 rounded-lg bg-ink/[0.05] px-3 py-2 text-[11px] opacity-60">
            Local preview only · passcode <span className="font-bold">{PASSCODE}</span>
          </p>
        )}
        {cloudMode && (
          <p className="mt-6 rounded-lg bg-ink/[0.05] px-3 py-2 text-[11px] leading-relaxed opacity-60">
            Admin access is managed by your Supabase project.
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
  const cloudMode = isCloudMode()
  const [localAuthed, setLocalAuthed] = useState(() => !cloudMode && readAuth())
  const { orders, auth, connection } = useStore()
  const authed = cloudMode ? auth.status === 'signedIn' : localAuthed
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

  if (!authed) {
    return (
      <Login
        cloudMode={cloudMode}
        initialError={auth.error ?? (connection.status === 'error' ? connection.error : null)}
        onSuccess={() => {
          if (!cloudMode) {
            writeAuth(true)
            setLocalAuthed(true)
          }
        }}
      />
    )
  }

  const [tabId, sub] = path.split('/')
  const tab = TABS.find((t) => t.id === tabId)?.id ?? 'overview'
  const newOrders = orders.filter((o) => o.status === 'new').length

  const signOut = async () => {
    if (cloudMode) {
      const result = await signOutAdmin()
      if (!result.ok) notify(result.error ?? 'Could not sign out.', 'error')
      return
    }
    writeAuth(false)
    setLocalAuthed(false)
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
                ? 'Cloud connected · products, photos, and orders sync across devices in real time.'
                : connection.mode === 'local'
                  ? 'Local preview · nothing here syncs to another browser yet. Follow SUPABASE_SETUP.md to connect a Supabase project.'
                  : connection.error ?? 'Connecting to the cloud store…'}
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
