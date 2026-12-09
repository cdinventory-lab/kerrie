import { roundMoney, type Product, type ProductPatch } from '../lib/catalog'
import { ensureProducts, saveProduct } from './_lib/data'
import { fail, getRedis, handlePreflight, isAdmin, readBody, send } from './_lib/upstash'

const MAX_IMAGE_CHARS = 900_000

function cleanPatch(input: unknown): { patch?: ProductPatch; error?: string } {
  if (!input || typeof input !== 'object') return { error: 'Invalid product changes.' }
  const raw = input as Record<string, unknown>
  const patch: ProductPatch = {}

  if ('name' in raw) {
    if (typeof raw.name !== 'string' || !raw.name.trim() || raw.name.trim().length > 120) {
      return { error: 'A product name is required and must be 120 characters or fewer.' }
    }
    patch.name = raw.name.trim()
  }
  if ('description' in raw) {
    if (typeof raw.description !== 'string' || raw.description.length > 600) {
      return { error: 'The description must be 600 characters or fewer.' }
    }
    patch.description = raw.description
  }
  if ('price' in raw) {
    if (typeof raw.price !== 'number' || !Number.isFinite(raw.price) || raw.price < 0 || raw.price > 10_000) {
      return { error: 'The price must be a number between 0 and 10,000.' }
    }
    patch.price = roundMoney(raw.price)
  }
  if ('inStock' in raw) {
    if (typeof raw.inStock !== 'boolean') return { error: 'Availability must be true or false.' }
    patch.inStock = raw.inStock
  }
  if ('image' in raw) {
    if (raw.image === null) patch.image = null
    else if (
      typeof raw.image === 'string' &&
      (raw.image.startsWith('data:image/') || raw.image.startsWith('https://')) &&
      raw.image.length <= MAX_IMAGE_CHARS
    ) patch.image = raw.image
    else return { error: 'That picture could not be saved. Use a JPG, PNG or WebP under about 650 KB.' }
  }

  if (!Object.keys(patch).length) return { error: 'No product changes were provided.' }
  return { patch }
}

export default async function handler(req: any, res: any): Promise<void> {
  if (handlePreflight(req, res)) return
  const redis = getRedis()
  if (!redis) {
    fail(res, 503, 'Upstash is not configured. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel.')
    return
  }

  if (req.method === 'GET') {
    try {
      send(res, 200, await ensureProducts(redis))
    } catch (error) {
      fail(res, 500, error instanceof Error ? error.message : 'Could not load products.')
    }
    return
  }

  if (req.method === 'PATCH') {
    if (!isAdmin(req)) { fail(res, 401, 'Admin sign-in is required to edit products.'); return }

    const body = readBody(req)
    const id = typeof body.id === 'string' ? body.id : ''
    if (!id) { fail(res, 400, 'A product id is required.'); return }

    const { patch, error } = cleanPatch(body.patch)
    if (!patch) { fail(res, 400, error ?? 'Invalid product changes.'); return }

    try {
      const products = await ensureProducts(redis)
      const current = products.find((p) => p.id === id)
      if (!current) { fail(res, 404, 'That product could not be found.'); return }

      const updated: Product = { ...current, ...patch }
      await saveProduct(redis, updated)
      send(res, 200, updated)
    } catch (error) {
      fail(res, 500, error instanceof Error ? error.message : 'Could not save the product.')
    }
    return
  }

  res.setHeader('Allow', 'GET, PATCH')
  fail(res, 405, 'Method not allowed.')
}
