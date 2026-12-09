const PASSCODE_KEY = 'kerrie-admin-passcode'

export function getSavedPasscode(): string | null {
  try { return sessionStorage.getItem(PASSCODE_KEY) } catch { return null }
}
export function rememberPasscode(passcode: string): void {
  try { sessionStorage.setItem(PASSCODE_KEY, passcode) } catch { /* storage unavailable */ }
}
export function forgetPasscode(): void {
  try { sessionStorage.removeItem(PASSCODE_KEY) } catch { /* storage unavailable */ }
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/**
 * Calls one of the Vercel functions in /api. Admin calls send the passcode
 * header; the server checks it against ADMIN_PASSCODE.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  passcode: string | null = getSavedPasscode(),
  timeoutMs = 10_000,
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers = new Headers(init.headers)
    if (passcode) headers.set('x-admin-passcode', passcode)
    const res = await fetch(path, { ...init, headers, signal: controller.signal })
    const text = await res.text()
    let data: unknown = null
    if (text) {
      try { data = JSON.parse(text) } catch { data = text }
    }
    if (!res.ok) {
      const message = data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status}).`
      throw new ApiError(message, res.status)
    }
    return data as T
  } finally {
    clearTimeout(timer)
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof DOMException && error.name === 'AbortError') return 'The server took too long to respond.'
  return error instanceof Error ? error.message : 'Something went wrong.'
}
