import { adminPasscode, handlePreflight, readBody, send, fail } from './_lib/upstash'

export default function handler(req: any, res: any): void {
  if (handlePreflight(req, res)) return
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    fail(res, 405, 'Method not allowed.')
    return
  }

  const body = readBody(req)
  const passcode = typeof body.passcode === 'string' ? body.passcode : ''
  if (!passcode || passcode !== adminPasscode()) {
    fail(res, 401, 'That passcode isn’t right. Please try again.')
    return
  }

  send(res, 200, { ok: true })
}
