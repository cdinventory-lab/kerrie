import type { Redis } from '@upstash/redis'
import {
  defaultProducts,
  isOrder,
  isProduct,
  type Order,
  type Product,
} from '../../src/lib/catalog'
import type { PaymentStatus } from '../../src/lib/payments'
import { ORDERS_KEY, PRODUCTS_KEY, SEQ_KEY } from './upstash'

function sortProducts(products: Product[]): Product[] {
  return [...products].sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0))
}

/** Reads the catalogue, seeding the four default shades the first time. */
export async function ensureProducts(redis: Redis): Promise<Product[]> {
  const rows = await redis.hgetall<Record<string, unknown>>(PRODUCTS_KEY)
  const stored = rows ? Object.values(rows).filter(isProduct) : []
  if (stored.length) return sortProducts(stored)

  const seed = defaultProducts()
  await redis.hset(PRODUCTS_KEY, Object.fromEntries(seed.map((p) => [p.id, p])))
  return seed
}

export async function saveProduct(redis: Redis, product: Product): Promise<void> {
  await redis.hset(PRODUCTS_KEY, { [product.id]: product })
}

export async function loadOrders(redis: Redis): Promise<Order[]> {
  const rows = await redis.hgetall<Record<string, unknown>>(ORDERS_KEY)
  return (rows ? Object.values(rows).filter(isOrder) : []).sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveOrder(redis: Redis, order: Order): Promise<void> {
  await redis.hset(ORDERS_KEY, { [order.id]: order })
}

export async function findOrder(redis: Redis, match: (order: Order) => boolean): Promise<Order | null> {
  return (await loadOrders(redis)).find(match) ?? null
}

export async function setPaymentStatus(
  redis: Redis,
  order: Order,
  status: PaymentStatus,
  providerRef?: string,
): Promise<Order> {
  if (!order.payment) return order
  const updated: Order = {
    ...order,
    payment: { ...order.payment, status, ...(providerRef ? { providerRef } : {}) },
  }
  await saveOrder(redis, updated)
  return updated
}

/** Safe subset returned to the buyer's browser after payment. */
export function publicOrder(order: Order) {
  return {
    id: order.id,
    createdAt: order.createdAt,
    customer: { name: order.customer.name },
    items: order.items,
    total: order.total,
    status: order.status,
    payment: order.payment,
  }
}

/** Order numbers start at 1001, matching the old demo store. */
export async function nextOrderNumber(redis: Redis): Promise<number> {
  await redis.set(SEQ_KEY, 1000, { nx: true })
  return redis.incr(SEQ_KEY)
}
