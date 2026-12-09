import { Redis } from '@upstash/redis'

export const PRODUCTS_KEY = 'kerrie:products'
export const ORDERS_KEY = 'kerrie:orders'
export const SEQ_KEY = 'kerrie:order-seq'

/** Works with the Upstash Vercel integration (UPSTASH_*) and Vercel KV (KV_*). */
export function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN
  if (!url || !token) return null
  return new Redis({ url, token })
}

export function adminPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || 'kerrie2026'
}

export function isAdmin(req: any): boolean {
  const raw = req.headers?.['x-admin-passcode']
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && value === adminPasscode()
}

export function send(res: any, status: number, body: unknown): void {
  res.status(status)
  res.setHeader('cache-control', 'no-store')
  res.json(body)
}

export function fail(res: any, status: number, error: string): void {
  send(res, status, { error })
}

export function readBody(req: any): Record<string, unknown> {
  const raw = req.body
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  if (typeof raw === 'string' && raw) {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {}
    } catch {
      return {}
    }
  }
  return {}
}
