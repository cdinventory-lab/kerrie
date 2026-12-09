/**
 * Backend copy of the catalogue types/defaults.
 * Keep in sync with `src/lib/catalog.ts` in the frontend project.
 */
import { PRICE, SHADES } from './shades'
import { isCurrency, isPaymentProvider, isPaymentStatus, type OrderPayment } from './payments'

export type OrderStatus = 'new' | 'packed' | 'shipped' | 'cancelled'
export const ORDER_STATUSES: OrderStatus[] = ['new', 'packed', 'shipped', 'cancelled']

export interface Product {
  id: string
  index: string
  name: string
  description: string
  price: number
  image: string | null
  inStock: boolean
  color: string
  deep: string
  bg: string
}

export interface OrderItem { productId: string; name: string; qty: number; price: number }
export interface Order {
  id: string
  createdAt: number
  customer: { name: string; email: string }
  items: OrderItem[]
  total: number
  status: OrderStatus
  /** Present when checkout went through an online payment provider. */
  payment?: OrderPayment
}

export type ProductPatch = Partial<Pick<Product, 'name' | 'description' | 'price' | 'image' | 'inStock'>>

export const roundMoney = (n: number) => Math.round(n * 100) / 100

export function defaultProducts(): Product[] {
  return SHADES.map((s, i) => ({
    id: `shade-${i}`,
    index: s.index,
    name: s.name,
    description: s.description,
    price: PRICE,
    image: null,
    inStock: true,
    color: s.color,
    deep: s.deep,
    bg: s.bg,
  }))
}

function isPayment(value: unknown): value is OrderPayment {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<OrderPayment>
  return isPaymentProvider(p.provider) &&
    isCurrency(p.currency) &&
    typeof p.amount === 'number' && Number.isFinite(p.amount) && p.amount >= 0 &&
    isPaymentStatus(p.status) &&
    typeof p.reference === 'string' && p.reference.length > 0 &&
    (p.providerRef === undefined || typeof p.providerRef === 'string')
}

export function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== 'object') return false
  const o = value as Partial<Order>
  return typeof o.id === 'string' && typeof o.createdAt === 'number' && typeof o.total === 'number' && !!o.customer &&
    typeof o.customer.name === 'string' && typeof o.customer.email === 'string' && Array.isArray(o.items) &&
    o.items.every((i) => !!i && typeof i.name === 'string' && typeof i.qty === 'number' && typeof i.price === 'number') &&
    ORDER_STATUSES.includes(o.status as OrderStatus) &&
    (o.payment === undefined || isPayment(o.payment))
}

export function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<Product>
  return typeof p.id === 'string' && typeof p.name === 'string' && typeof p.price === 'number' &&
    typeof p.index === 'string' && typeof p.color === 'string' && typeof p.deep === 'string' && typeof p.bg === 'string' &&
    typeof p.inStock === 'boolean'
}
