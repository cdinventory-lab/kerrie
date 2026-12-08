import { useSyncExternalStore } from 'react'
import type { RealtimeChannel, Session } from '@supabase/supabase-js'
import { PRICE, SHADES } from './shades'
import { cloudConfigured, supabase } from './supabase'

const STORAGE_KEY = 'kerrie-plus-store-v1'
const STORAGE_VERSION = 2
const PHOTO_BUCKET = 'kerrie-products'
const PREVIOUS_SHADE_NAMES: Record<string, string> = { 'shade-0': 'Bright Pink', 'shade-1': 'Coral Pink', 'shade-3': 'Brown' }

export type OrderStatus = 'new' | 'packed' | 'shipped' | 'cancelled'
export const ORDER_STATUSES: OrderStatus[] = ['new', 'packed', 'shipped', 'cancelled']
export type ConnectionStatus = 'local' | 'connecting' | 'connected' | 'error'
export type AdminAuthStatus = 'local' | 'checking' | 'signedOut' | 'signedIn'
export interface Product { id: string; index: string; name: string; description: string; price: number; image: string | null; inStock: boolean; color: string; deep: string; bg: string }
export interface OrderItem { productId: string; name: string; qty: number; price: number }
export interface Order { id: string; createdAt: number; customer: { name: string; email: string }; items: OrderItem[]; total: number; status: OrderStatus }
export interface StoreState {
  products: Product[]; orders: Order[]
  connection: { mode: 'local' | 'cloud'; status: ConnectionStatus; error: string | null }
  auth: { status: AdminAuthStatus; email: string | null; error: string | null }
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

let state: StoreState = {
  ...loadLocal(),
  connection: cloudConfigured ? { mode: 'cloud', status: 'connecting', error: null } : { mode: 'local', status: 'local', error: null },
  auth: cloudConfigured ? { status: 'checking', email: null, error: null } : { status: 'local', email: null, error: null },
}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())
function subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn) }
export function useStore() { return useSyncExternalStore(subscribe, () => state, () => state) }
export const isCloudMode = () => cloudConfigured

function saveLocal(next: StoreState): Result {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, products: next.products, orders: next.orders }))
    state = next; emit(); return { ok: true }
  } catch (error) {
    const quota = error instanceof DOMException && ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(error.name)
    return { ok: false, error: quota ? 'Browser storage is full — try a smaller picture.' : 'Could not save to browser storage.' }
  }
}
function setConnection(status: ConnectionStatus, error: string | null = null) {
  state = { ...state, connection: { mode: cloudConfigured ? 'cloud' : 'local', status, error } }; emit()
}
function productFromRow(row: Record<string, unknown>): Product {
  const fallback = defaultProducts().find((p) => p.id === String(row.id)) ?? defaultProducts()[0]
  return { id: String(row.id), index: String(row.shade_index ?? fallback.index), name: String(row.name ?? fallback.name),
    description: String(row.description ?? ''), price: Number(row.price ?? fallback.price),
    image: typeof row.image_url === 'string' && row.image_url ? row.image_url : null,
    inStock: row.in_stock !== false, color: String(row.color_hex ?? fallback.color), deep: String(row.accent_hex ?? fallback.deep), bg: String(row.page_hex ?? fallback.bg) }
}
function orderFromRow(row: Record<string, unknown>): Order {
  const rawItems = Array.isArray(row.order_items) ? row.order_items as Record<string, unknown>[] : []
  return { id: `KP-${Number(row.order_number)}`, createdAt: Date.parse(String(row.created_at)),
    customer: { name: String(row.customer_name ?? ''), email: String(row.customer_email ?? '') },
    items: rawItems.map((i) => ({ productId: String(i.product_id), name: String(i.product_name), qty: Number(i.quantity), price: Number(i.unit_price) })),
    total: Number(row.total), status: row.status as OrderStatus }
}

let ordersChannel: RealtimeChannel | null = null
let productsJob: Promise<void> | null = null
let ordersJob: Promise<void> | null = null
let activeUserId: string | null = null
let cloudCatalogueLoaded = false
async function refreshProducts() {
  if (!supabase) return
  if (productsJob) return productsJob
  productsJob = (async () => {
    const { data, error } = await supabase.from('products').select('*').order('sort_order')
    if (error) { cloudCatalogueLoaded = false; setConnection('error', `Cloud catalogue unavailable: ${error.message}`); return }
    if (!data?.length) { cloudCatalogueLoaded = false; setConnection('error', 'The Supabase catalogue is empty. Run supabase/schema.sql in the SQL Editor.'); return }
    cloudCatalogueLoaded = true
    state = { ...state, products: data.map((row) => productFromRow(row as Record<string, unknown>)) }
    setConnection('connected')
  })().finally(() => { productsJob = null })
  return productsJob
}
async function refreshOrders() {
  if (!supabase || state.auth.status !== 'signedIn') return
  if (ordersJob) return ordersJob
  ordersJob = (async () => {
    const { data, error } = await supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false })
    if (error) { setConnection('error', `Cloud orders unavailable: ${error.message}`); return }
    state = { ...state, orders: (data ?? []).map((row) => orderFromRow(row as Record<string, unknown>)) }
    setConnection('connected')
  })().finally(() => { ordersJob = null })
  return ordersJob
}
function removeOrdersChannel() {
  if (!supabase || !ordersChannel) return
  const oldChannel = ordersChannel; ordersChannel = null; void supabase.removeChannel(oldChannel)
}
function startOrdersChannel() {
  if (!supabase || ordersChannel) return
  ordersChannel = supabase.channel('kerrie-orders-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void refreshOrders())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => void refreshOrders())
    .subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setConnection('error', 'Live order updates disconnected. Reconnecting…') })
}
async function verifyAdmin(userId: string, email: string | null): Promise<Result> {
  if (!supabase) return { ok: false, error: 'Cloud login is not configured.' }
  const { data, error } = await supabase.from('kerrie_admins').select('user_id').eq('user_id', userId).maybeSingle()
  if (activeUserId !== userId) return { ok: false, error: 'Sign-in was cancelled.' }
  if (error) {
    const message = `Could not verify admin access: ${error.message}`
    state = { ...state, auth: { status: 'signedOut', email: null, error: message } }; emit()
    return { ok: false, error: message }
  }
  if (!data) {
    const message = 'This account is not on the KERRIE+ admin list.'
    state = { ...state, auth: { status: 'signedOut', email: null, error: message }, orders: [] }; emit(); removeOrdersChannel()
    return { ok: false, error: message }
  }
  state = { ...state, auth: { status: 'signedIn', email, error: null } }; emit()
  startOrdersChannel(); await refreshOrders(); return { ok: true }
}
function handleAuthSession(session: Session | null) {
  if (!supabase) return
  activeUserId = session?.user.id ?? null
  if (!session?.user) {
    state = { ...state, auth: { status: 'signedOut', email: null, error: null }, orders: [] }; emit(); removeOrdersChannel(); return
  }
  const { id, email } = session.user
  state = { ...state, auth: { status: 'checking', email: email ?? null, error: null } }; emit()
  // Wait until the Supabase auth callback returns before using the client again.
  window.setTimeout(() => { if (activeUserId === id) void verifyAdmin(id, email ?? null) }, 0)
}
function connectCloud() {
  if (!supabase || typeof window === 'undefined') return
  supabase.auth.onAuthStateChange((_event, session) => window.setTimeout(() => handleAuthSession(session), 0))
  supabase.channel('kerrie-products-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void refreshProducts())
    .subscribe((status) => {
      if (status === 'SUBSCRIBED' && cloudCatalogueLoaded) setConnection('connected')
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setConnection('error', 'Live product updates disconnected. Reconnecting…')
    })
  void refreshProducts()
  void supabase.auth.getSession().then(({ data, error }) => {
    if (error) { setConnection('error', `Could not connect to Supabase Auth: ${error.message}`); return }
    if (data.session) handleAuthSession(data.session)
    else { state = { ...state, auth: { status: 'signedOut', email: null, error: null } }; emit() }
  })
}
if (cloudConfigured) connectCloud()
else if (typeof window !== 'undefined') window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) { state = { ...state, ...loadLocal() }; emit() }
})

export type ProductPatch = Partial<Pick<Product, 'name' | 'description' | 'price' | 'image' | 'inStock'>>
function storagePath(url: string | null) {
  if (!supabase || !url) return null
  try {
    const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`
    const path = new URL(url).pathname; const start = path.indexOf(marker)
    return start < 0 ? null : decodeURIComponent(path.slice(start + marker.length))
  } catch { return null }
}
async function uploadPhoto(id: string, dataUrl: string) {
  if (!supabase) throw new Error('Cloud storage is not configured.')
  const blob = await (await fetch(dataUrl)).blob()
  if (blob.size > 10 * 1024 * 1024) throw new Error('That picture is over the 10 MB cloud limit.')
  const path = `${id}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  return { path, url: supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl }
}
export async function updateProduct(id: string, patch: ProductPatch): Promise<Result> {
  const current = state.products.find((p) => p.id === id)
  if (!current) return { ok: false, error: 'That product could not be found.' }
  if (!supabase) {
    const clean = { ...patch, ...(patch.price === undefined ? {} : { price: roundMoney(patch.price) }) }
    return saveLocal({ ...state, products: state.products.map((p) => p.id === id ? { ...p, ...clean } : p) })
  }
  let newPhotoPath = ''; let image = patch.image
  try {
    if (patch.image?.startsWith('data:image/')) { const photo = await uploadPhoto(id, patch.image); image = photo.url; newPhotoPath = photo.path }
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (patch.name !== undefined) row.name = patch.name.trim()
    if (patch.description !== undefined) row.description = patch.description
    if (patch.price !== undefined) row.price = roundMoney(patch.price)
    if (patch.image !== undefined) row.image_url = image
    if (patch.inStock !== undefined) row.in_stock = patch.inStock
    const { data, error } = await supabase.from('products').update(row).eq('id', id).select('*').single()
    if (error) { if (newPhotoPath) void supabase.storage.from(PHOTO_BUCKET).remove([newPhotoPath]); return { ok: false, error: error.message } }
    const updated = productFromRow(data as Record<string, unknown>)
    state = { ...state, products: state.products.map((p) => p.id === id ? updated : p) }; emit()
    const oldPath = storagePath(current.image)
    if (patch.image !== undefined && oldPath && oldPath !== newPhotoPath && updated.image !== current.image) void supabase.storage.from(PHOTO_BUCKET).remove([oldPath])
    return { ok: true }
  } catch (error) {
    if (newPhotoPath) void supabase.storage.from(PHOTO_BUCKET).remove([newPhotoPath])
    return { ok: false, error: error instanceof Error ? error.message : 'Could not save the product.' }
  }
}

export async function placeOrder(customer: { name: string; email: string }, lines: { productId: string; qty: number }[]): Promise<Result & { order?: Order }> {
  if (supabase) {
    if (!cloudCatalogueLoaded) return { ok: false, error: state.connection.error ?? 'The cloud store is connecting. Please try again shortly.' }
    const { data, error } = await supabase.rpc('place_kerrie_order', {
      p_customer_name: customer.name.trim(), p_customer_email: customer.email.trim(),
      p_items: lines.map((line) => ({ product_id: line.productId, quantity: line.qty })),
    })
    if (error) return { ok: false, error: error.message }
    const result = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null
    if (!result) return { ok: false, error: 'The cloud store did not confirm the order.' }
    const items = lines.flatMap((line) => {
      const p = state.products.find((product) => product.id === line.productId)
      return p ? [{ productId: p.id, name: p.name, qty: line.qty, price: p.price }] : []
    })
    const order: Order = { id: `KP-${Number(result.order_number)}`, createdAt: Date.now(),
      customer: { name: customer.name.trim(), email: customer.email.trim() }, items, total: Number(result.total), status: 'new' }
    if (state.auth.status === 'signedIn') void refreshOrders()
    return { ok: true, order }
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
  const order: Order = { id: `KP-${last + 1}`, createdAt: Date.now(), customer: { name: customer.name.slice(0, 120), email: customer.email.slice(0, 200) },
    items, total: roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0)), status: 'new' }
  const result = saveLocal({ ...state, orders: [order, ...state.orders] })
  return result.ok ? { ok: true, order } : result
}
function orderNumber(id: string) { const n = Number(id.replace(/^KP-/, '')); return Number.isSafeInteger(n) && n > 0 ? n : null }
export async function setOrderStatus(id: string, status: OrderStatus): Promise<Result> {
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: 'Invalid order status.' }
  if (!supabase) return saveLocal({ ...state, orders: state.orders.map((o) => o.id === id ? { ...o, status } : o) })
  const number = orderNumber(id); if (!number) return { ok: false, error: 'Invalid order number.' }
  const { data, error } = await supabase.from('orders').update({ status }).eq('order_number', number).select('order_number').maybeSingle()
  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: 'Order not found, or this account cannot update orders.' }
  state = { ...state, orders: state.orders.map((o) => o.id === id ? { ...o, status } : o) }; emit(); return { ok: true }
}
export async function deleteOrder(id: string): Promise<Result> {
  if (!supabase) return saveLocal({ ...state, orders: state.orders.filter((o) => o.id !== id) })
  const number = orderNumber(id); if (!number) return { ok: false, error: 'Invalid order number.' }
  const { data, error } = await supabase.from('orders').delete().eq('order_number', number).select('order_number')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'Order not found, or this account cannot delete orders.' }
  state = { ...state, orders: state.orders.filter((o) => o.id !== id) }; emit(); return { ok: true }
}
export async function clearOrders(): Promise<Result> {
  if (!supabase) return saveLocal({ ...state, orders: [] })
  const { error } = await supabase.from('orders').delete().gt('order_number', 0)
  if (error) return { ok: false, error: error.message }
  state = { ...state, orders: [] }; emit(); return { ok: true }
}
export async function resetProducts(): Promise<Result> {
  for (const p of defaultProducts()) {
    const result = await updateProduct(p.id, { name: p.name, description: p.description, price: p.price, image: null, inStock: true })
    if (!result.ok) return result
  }
  return { ok: true }
}
export async function signInAdmin(email: string, password: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured. Use the local demo passcode instead.' }
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) return { ok: false, error: error.message }
  if (!data.user) return { ok: false, error: 'Supabase did not return a signed-in user.' }
  activeUserId = data.user.id
  const result = await verifyAdmin(data.user.id, data.user.email ?? null)
  if (!result.ok) await supabase.auth.signOut()
  return result
}
export async function signOutAdmin(): Promise<Result> {
  if (!supabase) return { ok: true }
  const { error } = await supabase.auth.signOut()
  if (error) return { ok: false, error: error.message }
  activeUserId = null
  state = { ...state, auth: { status: 'signedOut', email: null, error: null }, orders: [] }; emit(); removeOrdersChannel(); return { ok: true }
}
export function exportState() { return JSON.stringify({ version: STORAGE_VERSION, exportedAt: new Date().toISOString(), products: state.products, orders: state.orders }, null, 2) }
export async function importState(text: string): Promise<Result> {
  try {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || (!('products' in parsed) && !('orders' in parsed))) return { ok: false, error: 'That file is not a Kerrie+ backup.' }
    const imported = normalizeLocal(parsed)
    if (supabase) {
      for (const p of imported.products) {
        const result = await updateProduct(p.id, { name: p.name, description: p.description, price: p.price, image: p.image, inStock: p.inStock })
        if (!result.ok) return result
      }
      return { ok: true, warning: 'Product settings restored to the cloud. Historical orders were left unchanged.' }
    }
    return saveLocal({ ...state, ...imported })
  } catch { return { ok: false, error: 'That file could not be read.' } }
}
