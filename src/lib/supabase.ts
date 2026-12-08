import { createClient } from '@supabase/supabase-js'

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

/**
 * Accept the common ways a project URL gets pasted around:
 *   https://xyz.supabase.co    //xyz.supabase.co    xyz.supabase.co
 * Returns null for anything that is not a usable http(s) URL, so a bad
 * environment variable falls back to local demo mode instead of crashing
 * the whole storefront.
 */
function normalizeProjectUrl(value: string): string | null {
  if (!value) return null

  const withScheme = value.startsWith('//')
    ? `https:${value}`
    : /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
      ? value
      : `https://${value.replace(/^\/+/, '')}`

  try {
    const parsed = new URL(withScheme)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (!parsed.hostname) return null
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return null
  }
}

const url = normalizeProjectUrl(rawUrl)

/** No project credentials are checked into the storefront bundle. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null
export const cloudConfigured = supabase !== null
