import { useSyncExternalStore } from 'react'
import {
  ORDER_STATUSES,
  defaultProducts,
  isOrder,
  roundMoney,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type ProductPatch,
} from './catalog'
import { apiFetch, errorMessage, forgetPasscode, getSavedPasscode, rememberPasscode } from './api'
import {
  DEFAULT_PAYMENT_CONFIG,
  type CurrencyCode,
  type PaymentConfig,
  type PaymentProvider,
} from './payments'

export type { Order, OrderItem, OrderStatus, Product, ProductPatch } from './catalog'
export { ORDER_STATUSES, roundMoney } from './catalog'
export type { CurrencyCode, PaymentConfig, PaymentProvider } from './payments'

const STORAGE_KEY = 'kerrie-plus-store-v1'
const STORAGE_VERSION = 2
const LOCAL_AUTH_KEY = 'kerrie-admin-auth'
const LOCAL_PASSCODE = 'kerrie2026'
const MAX_IMAGE_CHARS = 900_000
const PREVIOUS_SHADE_NAMES: Record<string, string> = { 'shade-0': 'Bright Pink', 'shade-1': 'Coral Pink', 'shade-3': 'Brown' }

export type ConnectionStatus = 'local' | 'connecting' | 'connected' | 'error'
export type AdminAuthStatus = 'signedOut' | 'checking' | 'signedIn'
export interface StoreState {
  products: Product[]
  orders: Order[]
  connection: { mode: 'local' | 'cloud'; status: ConnectionStatus; error: string | null }
  auth: { status: AdminAuthStatus; error: string | null }
  payments: PaymentConfig
}
export interface Result { ok: boolean; error?: string; warning?: string }

export const money = (n: number) => Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`

function normalizeLocal(input: unknown): Pick<StoreState, 'products' | 'orders'> {
  const base = defaultProducts()
  const data = (input && typeof input === 'object' ? input : {}) as { version?: number; products?: unknown; orders?: unknown }
  const saved = Array.isArray(data.products) ? data.products as Partial<Product>[] : []
  const products = base.map((p) => {
    const old = saved.find((x) => x?.id === p.id)
    if (!old) return p
    const previousName = PREVIOUS_SHADE_NAMES[p.id]
    const previousDescription = previousName ? `Lip gloss in ${previousName.toLowerCase()}.` : undefined
    const savedName = typeof old.name === 'string' ? old.name.trim() : ''
    return {
      ...p,
      name: savedName && savedName !== previousName ? savedName : p.name,
      description: typeof old.description === 'string' && old.description !== previousDescription ? old.description : p.description,
      price: typeof old.price === 'number' && Number.isFinite(old.price) && old.price >= 0 ? roundMoney(old.price) : p.price,
      image: typeof old.image === 'string' && (old.image.startsWith('data:image/') || old.image.startsWith('https://')) ? old.image : null,
      inStock: typeof old.inStock === 'boolean' ? old.inStock : true,
    }
  })
  return { products, orders: (Array.isArray(data.orders) ? data.orders : []).filter(isOrder) }
}
function loadLocal(): Pick<StoreState, 'products' | 'orders'> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY)
    return normalizeLocal(raw ? JSON.parse(raw) : null)
  } catch { return { products: defaultProducts(), orders: [] } }
}

let state: StoreState = {
  ...loadLocal(),
  connection: { mode: 'local', status: 'connecting', error: null },
  auth: { status: 'signedOut', error: null },
  payments: DEFAULT_PAYMENT_CONFIG,
}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())
function subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn) }
export function useStore() { return useSyncExternalStore(subscribe, () => state, () => state) }

export const isCloudMode = () => state.connection.mode === 'cloud'

function saveLocal(next: Pick<StoreState, 'products' | 'orders'>): Result {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, products: next.products, orders: next.orders }))
    state = { ...state, ...next }; emit(); return { ok: true }
  } catch (error) {
    const quota = error instanceof DOMException && ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(error.name)
    return { ok: false, error: quota ? 'Browser storage is full — try a smaller picture.' : 'Could not save to browser storage.' }
  }
}

/* ------------------------------------------------------------------ */
/*  Upstash (via /api)                                                 */
/* ------------------------------------------------------------------ */
let productsJob: Promise<void> | null = null
let ordersJob: Promise<void> | null = null
let pollId: number | null = null
let started = false

function authHeaders(): Record<string, string> {
  const passcode = getSavedPasscode()
  return passcode ? { 'x-admin-passcode': passcode } : {}
}

async function refreshProducts(): Promise<void> {
  if (state.connection.mode !== 'cloud') return
  if (productsJob) return productsJob
  productsJob = (async () => {
    try {
      const products = await apiFetch<Product[]>('/api/products')
      if (Array.isArray(products) && products.length) {
        state = { ...state, products }
      }
      if (state.connection.status !== 'connected') {
        state = { ...state, connection: { mode: 'cloud', status: 'connected', error: null } }
      }
      emit()
    } catch (error) {
      state = { ...state, connection: { mode: 'cloud', status: 'error', error: errorMessage(error) } }
      emit()
    }
  })().finally(() => { productsJob = null })
  return productsJob
}

async function refreshOrders(silent = false): Promise<void> {
  if (state.connection.mode !== 'cloud' || state.auth.status !== 'signedIn') return
  if (ordersJob) return ordersJob
  ordersJob = (async () => {
    try {
      const orders = await apiFetch<Order[]>('/api/orders', { headers: authHeaders() })
      if (Array.isArray(orders)) state = { ...state, orders }
      emit()
    } catch (error) {
      if (!silent) { state = { ...state, connection: { ...state.connection, status: 'error', error: errorMessage(error) } }; emit() }
    }
  })().finally(() => { ordersJob = null })
  return ordersJob
}

function startPolling() {
  if (pollId !== null || typeof window === 'undefined') return
  const tick = () => {
    if (state.connection.mode !== 'cloud') return
    void refreshProducts()
    if (state.auth.status === 'signedIn') void refreshOrders(true)
  }
  pollId = window.setInterval(tick, 15_000)
  window.addEventListener('focus', tick)
}

async function refreshPayments(): Promise<void> {
  if (state.connection.mode !== 'cloud') return
  try {
    const config = await apiFetch<PaymentConfig>('/api/checkout', {}, null, 8_000)
    if (config && Array.isArray(config.currencies) && config.currencies.length) {
      state = { ...state, payments: config }
      emit()
    }
  } catch {
    // Keep the defaults; the bag will offer the order-only fallback.
  }
}

async function verifyPasscode(passcode: string): Promise<boolean> {
  try {
    await apiFetch('/api/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode }),
    }, passcode)
    return true
  } catch {
    return false
  }
}

export async function initStore(): Promise<void> {
  if (started || typeof window === 'undefined') return
  started = true

  try {
    const products = await apiFetch<Product[]>('/api/products', {}, null, 5_000)
    if (!Array.isArray(products) || !products.length) throw new Error('The Upstash catalogue is empty.')
    state = { ...state, products, connection: { mode: 'cloud', status: 'connected', error: null } }
    emit()
    startPolling()
    void refreshPayments()

    const passcode = getSavedPasscode()
    if (passcode) {
      state = { ...state, auth: { status: 'checking', error: null } }; emit()
      if (await verifyPasscode(passcode)) {
        state = { ...state, auth: { status: 'signedIn', error: null } }; emit()
        void refreshOrders()
      } else {
        forgetPasscode()
        state = { ...state, auth: { status: 'signedOut', error: null } }; emit()
      }
    }
  } catch {
    // No API on this origin (plain `vite dev`) — use the browser store instead.
    const localAuth = (() => { try { return sessionStorage.getItem(LOCAL_AUTH_KEY) === '1' } catch { return false } })()
    state = {
      ...state,
      connection: { mode: 'local', status: 'local', error: null },
      auth: { status: localAuth ? 'signedIn' : 'signedOut', error: null },
    }
    emit()
  }
}

/* ------------------------------------------------------------------ */
/*  Storefront + admin operations                                      */
/* ------------------------------------------------------------------ */
export async function updateProduct(id: string, patch: ProductPatch): Promise<Result> {
  const current = state.products.find((p) => p.id === id)
  if (!current) return { ok: false, error: 'That product could not be found.' }
  if (patch.image && patch.image.length > MAX_IMAGE_CHARS) {
    return { ok: false, error: 'That picture is too large to sync. Please choose a smaller image.' }
  }
  const clean: ProductPatch = { ...patch, ...(patch.price === undefined ? {} : { price: roundMoney(patch.price) }) }

  if (state.connection.mode === 'cloud') {
    try {
      const updated = await apiFetch<Product>('/api/products', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ id, patch: clean }),
      })
      state = { ...state, products: state.products.map((p) => p.id === id ? updated : p) }; emit()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }

  return saveLocal({ ...state, products: state.products.map((p) => p.id === id ? { ...p, ...clean } : p) })
}

export async function placeOrder(customer: { name: string; email: string }, lines: { productId: string; qty: number }[]): Promise<Result & { order?: Order }> {
  const name = customer.name.trim().slice(0, 120)
  const email = customer.email.trim().slice(0, 200)

  if (state.connection.mode === 'cloud') {
    try {
      const order = await apiFetch<Order>('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ customer: { name, email }, lines }),
      })
      if (state.auth.status === 'signedIn') void refreshOrders(true)
      return { ok: true, order }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }

  const items: OrderItem[] = []
  for (const line of lines) {
    const p = state.products.find((product) => product.id === line.productId)
    if (!p || line.qty < 1) continue
    if (!p.inStock) return { ok: false, error: `${p.name} just sold out — please remove it from your bag.` }
    items.push({ productId: p.id, name: p.name, qty: Math.min(6, Math.floor(line.qty)), price: p.price })
  }
  if (!items.length) return { ok: false, error: 'Your bag is empty.' }
  const last = state.orders.reduce((max, o) => Math.max(max, Number(o.id.replace(/\D/g, '')) || 1000), 1000)
  const order: Order = { id: `KP-${last + 1}`, createdAt: Date.now(), customer: { name, email },
    items, total: roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0)), status: 'new' }
  const result = saveLocal({ ...state, orders: [order, ...state.orders] })
  return result.ok ? { ok: true, order } : result
}

export interface CheckoutRequest {
  customer: { name: string; email: string }
  lines: { productId: string; qty: number }[]
  provider: PaymentProvider
  currency: CurrencyCode
}

/**
 * Creates the order in Redis and a payment session with Flutterwave/PayPal.
 * The browser is then sent to the provider's hosted checkout page.
 */
export async function startCheckout(input: CheckoutRequest): Promise<Result & { redirectUrl?: string; orderId?: string }> {
  if (state.connection.mode !== 'cloud') {
    return { ok: false, error: 'Online payments are available on the deployed site.' }
  }
  try {
    const res = await apiFetch<{ orderId: string; redirectUrl: string }>('/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }, null, 25_000)
    if (!res?.redirectUrl) {
      return { ok: false, error: 'The payment provider did not return a checkout link.' }
    }
    if (state.auth.status === 'signedIn') void refreshOrders(true)
    return { ok: true, orderId: res.orderId, redirectUrl: res.redirectUrl }
  } catch (error) {
    return { ok: false, error: errorMessage(error) }
  }
}

export async function setOrderStatus(id: string, status: OrderStatus): Promise<Result> {
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: 'Invalid order status.' }

  if (state.connection.mode === 'cloud') {
    try {
      await apiFetch('/api/orders', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ id, status }),
      })
      state = { ...state, orders: state.orders.map((o) => o.id === id ? { ...o, status } : o) }; emit()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }

  return saveLocal({ ...state, orders: state.orders.map((o) => o.id === id ? { ...o, status } : o) })
}

export async function deleteOrder(id: string): Promise<Result> {
  if (state.connection.mode === 'cloud') {
    try {
      await apiFetch(`/api/orders?id=${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() })
      state = { ...state, orders: state.orders.filter((o) => o.id !== id) }; emit()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }
  return saveLocal({ ...state, orders: state.orders.filter((o) => o.id !== id) })
}

export async function clearOrders(): Promise<Result> {
  if (state.connection.mode === 'cloud') {
    try {
      await apiFetch('/api/orders', { method: 'DELETE', headers: authHeaders() })
      state = { ...state, orders: [] }; emit()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  }
  return saveLocal({ ...state, orders: [] })
}

export async function resetProducts(): Promise<Result> {
  for (const p of defaultProducts()) {
    const result = await updateProduct(p.id, { name: p.name, description: p.description, price: p.price, image: null, inStock: true })
    if (!result.ok) return result
  }
  return { ok: true }
}

export async function signInAdmin(passcode: string): Promise<Result> {
  if (state.connection.mode === 'cloud') {
    try {
      await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ passcode }),
      }, passcode)
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
    rememberPasscode(passcode)
    state = { ...state, auth: { status: 'signedIn', error: null } }; emit()
    void refreshOrders()
    return { ok: true }
  }

  if (passcode === LOCAL_PASSCODE) {
    try { sessionStorage.setItem(LOCAL_AUTH_KEY, '1') } catch { /* storage unavailable */ }
    state = { ...state, auth: { status: 'signedIn', error: null } }; emit()
    return { ok: true }
  }
  return { ok: false, error: 'That passcode isn’t right. Please try again.' }
}

export async function signOutAdmin(): Promise<Result> {
  forgetPasscode()
  try { sessionStorage.removeItem(LOCAL_AUTH_KEY) } catch { /* storage unavailable */ }
  state = { ...state, auth: { status: 'signedOut', error: null }, orders: [] }; emit()
  return { ok: true }
}

export function exportState() { return JSON.stringify({ version: STORAGE_VERSION, exportedAt: new Date().toISOString(), products: state.products, orders: state.orders }, null, 2) }

export async function importState(text: string): Promise<Result> {
  try {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || (!('products' in parsed) && !('orders' in parsed))) return { ok: false, error: 'That file is not a Kerrie+ backup.' }
    const imported = normalizeLocal(parsed)

    if (state.connection.mode === 'cloud') {
      for (const p of imported.products) {
        const result = await updateProduct(p.id, { name: p.name, description: p.description, price: p.price, image: p.image, inStock: p.inStock })
        if (!result.ok) return result
      }
      return { ok: true, warning: 'Product settings restored to Upstash. Historical orders were left unchanged.' }
    }

    return saveLocal({ ...state, ...imported })
  } catch { return { ok: false, error: 'That file could not be read.' } }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) { state = { ...state, ...loadLocal() }; emit() }
  })
  void initStore()
}
