import { useSyncExternalStore } from 'react'
import { PRICE, SHADES } from './shades'

const STORAGE_KEY = 'kerrie-plus-store-v1'
const STORAGE_VERSION = 2
const PREVIOUS_SHADE_NAMES: Record<string, string> = { 'shade-0': 'Bright Pink', 'shade-1': 'Coral Pink', 'shade-3': 'Brown' }

export type OrderStatus = 'new' | 'packed' | 'shipped' | 'cancelled'
export const ORDER_STATUSES: OrderStatus[] = ['new', 'packed', 'shipped', 'cancelled']
export interface Product { id: string; index: string; name: string; description: string; price: number; image: string | null; inStock: boolean; color: string; deep: string; bg: string }
export interface OrderItem { productId: string; name: string; qty: number; price: number }
export interface Order { id: string; createdAt: number; customer: { name: string; email: string }; items: OrderItem[]; total: number; status: OrderStatus }
export interface StoreState {
  products: Product[]; orders: Order[]
}
export interface Result { ok: boolean; error?: string; warning?: string }

export const roundMoney = (n: number) => Math.round(n * 100) / 100
export const money = (n: number) => Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`

function defaultProducts(): Product[] {
  return SHADES.map((s, i) => ({ id: `shade-${i}`, index: s.index, name: s.name, description: s.description, price: PRICE, image: null, inStock: true, color: s.color, deep: s.deep, bg: s.bg }))
}
function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== 'object') return false
  const o = value as Partial<Order>
  return typeof o.id === 'string' && typeof o.createdAt === 'number' && typeof o.total === 'number' && !!o.customer &&
    typeof o.customer.name === 'string' && typeof o.customer.email === 'string' && Array.isArray(o.items) &&
    o.items.every((i) => !!i && typeof i.name === 'string' && typeof i.qty === 'number' && typeof i.price === 'number') &&
    ORDER_STATUSES.includes(o.status as OrderStatus)
}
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

let state: StoreState = loadLocal()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())
function subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn) }
export function useStore() { return useSyncExternalStore(subscribe, () => state, () => state) }

function saveLocal(next: StoreState): Result {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, products: next.products, orders: next.orders }))
    state = next; emit(); return { ok: true }
  } catch (error) {
    const quota = error instanceof DOMException && ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(error.name)
    return { ok: false, error: quota ? 'Browser storage is full — try a smaller picture.' : 'Could not save to browser storage.' }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) { state = { ...state, ...loadLocal() }; emit() }
  })
}

export type ProductPatch = Partial<Pick<Product, 'name' | 'description' | 'price' | 'image' | 'inStock'>>
export async function updateProduct(id: string, patch: ProductPatch): Promise<Result> {
  const current = state.products.find((p) => p.id === id)
  if (!current) return { ok: false, error: 'That product could not be found.' }
  const clean = { ...patch, ...(patch.price === undefined ? {} : { price: roundMoney(patch.price) }) }
  return saveLocal({ ...state, products: state.products.map((p) => p.id === id ? { ...p, ...clean } : p) })
}

export async function placeOrder(customer: { name: string; email: string }, lines: { productId: string; qty: number }[]): Promise<Result & { order?: Order }> {
  const items: OrderItem[] = []
  for (const line of lines) {
    const p = state.products.find((product) => product.id === line.productId)
    if (!p || line.qty < 1) continue
    if (!p.inStock) return { ok: false, error: `${p.name} just sold out — please remove it from your bag.` }
    items.push({ productId: p.id, name: p.name, qty: Math.min(6, Math.floor(line.qty)), price: p.price })
  }
  if (!items.length) return { ok: false, error: 'Your bag is empty.' }
  const last = state.orders.reduce((max, o) => Math.max(max, Number(o.id.replace(/\D/g, '')) || 1000), 1000)
  const order: Order = { id: `KP-${last + 1}`, createdAt: Date.now(), customer: { name: customer.name.slice(0, 120), email: customer.email.slice(0, 200) },
    items, total: roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0)), status: 'new' }
  const result = saveLocal({ ...state, orders: [order, ...state.orders] })
  return result.ok ? { ok: true, order } : result
}

export async function setOrderStatus(id: string, status: OrderStatus): Promise<Result> {
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: 'Invalid order status.' }
  return saveLocal({ ...state, orders: state.orders.map((o) => o.id === id ? { ...o, status } : o) })
}
export async function deleteOrder(id: string): Promise<Result> {
  return saveLocal({ ...state, orders: state.orders.filter((o) => o.id !== id) })
}
export async function clearOrders(): Promise<Result> {
  return saveLocal({ ...state, orders: [] })
}
export async function resetProducts(): Promise<Result> {
  for (const p of defaultProducts()) {
    const result = await updateProduct(p.id, { name: p.name, description: p.description, price: p.price, image: null, inStock: true })
    if (!result.ok) return result
  }
  return { ok: true }
}

export function exportState() { return JSON.stringify({ version: STORAGE_VERSION, exportedAt: new Date().toISOString(), products: state.products, orders: state.orders }, null, 2) }
export async function importState(text: string): Promise<Result> {
  try {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || (!('products' in parsed) && !('orders' in parsed))) return { ok: false, error: 'That file is not a Kerrie+ backup.' }
    return saveLocal({ ...state, ...normalizeLocal(parsed) })
  } catch { return { ok: false, error: 'That file could not be read.' } }
}
