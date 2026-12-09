import { ORDER_STATUSES, roundMoney, type Order, type OrderItem, type OrderStatus } from '../lib/catalog'
import { ensureProducts, loadOrders, nextOrderNumber, saveOrder } from './_lib/data'
import { ORDERS_KEY, fail, getRedis, handlePreflight, isAdmin, readBody, send } from './_lib/upstash'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Line { productId: string; qty: number }

function cleanLines(input: unknown): Line[] | null {
  if (!Array.isArray(input) || !input.length || input.length > 20) return null
  const lines: Line[] = []
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') return null
    const item = raw as Record<string, unknown>
    if (typeof item.productId !== 'string' || !item.productId) return null
    if (typeof item.qty !== 'number' || !Number.isFinite(item.qty) || item.qty < 1) return null
    lines.push({ productId: item.productId, qty: Math.min(6, Math.floor(item.qty)) })
  }
  return lines
}

export default async function handler(req: any, res: any): Promise<void> {
  if (handlePreflight(req, res)) return
  const redis = getRedis()
  if (!redis) {
    fail(res, 503, 'Upstash is not configured. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel.')
    return
  }

  try {
    if (req.method === 'GET') {
      if (!isAdmin(req)) { fail(res, 401, 'Admin sign-in is required to view orders.'); return }
      send(res, 200, await loadOrders(redis))
      return
    }

    if (req.method === 'POST') {
      const body = readBody(req)
      const customer = body.customer as Record<string, unknown> | undefined
      const name = typeof customer?.name === 'string' ? customer.name.trim().slice(0, 120) : ''
      const email = typeof customer?.email === 'string' ? customer.email.trim().slice(0, 200) : ''
      if (!name) { fail(res, 400, 'Please enter your name.'); return }
      if (!EMAIL.test(email)) { fail(res, 400, 'Please enter a valid email address.'); return }

      const lines = cleanLines(body.lines)
      if (!lines) { fail(res, 400, 'Your bag is empty.'); return }

      const products = await ensureProducts(redis)
      const items: OrderItem[] = []
      for (const line of lines) {
        const product = products.find((p) => p.id === line.productId)
        if (!product) { fail(res, 400, 'One of the products is no longer available.'); return }
        if (!product.inStock) { fail(res, 409, `${product.name} just sold out — please remove it from your bag.`); return }
        items.push({ productId: product.id, name: product.name, qty: line.qty, price: product.price })
      }

      const number = await nextOrderNumber(redis)
      const order: Order = {
        id: `KP-${number}`,
        createdAt: Date.now(),
        customer: { name, email },
        items,
        total: roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0)),
        status: 'new',
      }
      await saveOrder(redis, order)
      send(res, 201, order)
      return
    }

    if (req.method === 'PATCH') {
      if (!isAdmin(req)) { fail(res, 401, 'Admin sign-in is required to update orders.'); return }
      const body = readBody(req)
      const id = typeof body.id === 'string' ? body.id : ''
      const status = body.status as OrderStatus
      if (!id || !ORDER_STATUSES.includes(status)) { fail(res, 400, 'Invalid order update.'); return }

      const orders = await loadOrders(redis)
      const current = orders.find((o) => o.id === id)
      if (!current) { fail(res, 404, 'Order not found.'); return }

      const updated: Order = { ...current, status }
      await saveOrder(redis, updated)
      send(res, 200, updated)
      return
    }

    if (req.method === 'DELETE') {
      if (!isAdmin(req)) { fail(res, 401, 'Admin sign-in is required to delete orders.'); return }
      const rawId = req.query?.id
      const id = Array.isArray(rawId) ? rawId[0] : typeof rawId === 'string' ? rawId : ''
      if (id) await redis.hdel(ORDERS_KEY, id)
      else await redis.del(ORDERS_KEY)
      send(res, 200, { ok: true })
      return
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    fail(res, 405, 'Method not allowed.')
  } catch (error) {
    fail(res, 500, error instanceof Error ? error.message : 'The store could not complete that request.')
  }
}
