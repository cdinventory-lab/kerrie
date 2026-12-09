import {
  DEFAULT_CURRENCIES,
  currencyOption,
  type CurrencyCode,
  type CurrencyOption,
} from '../../src/lib/payments'

/**
 * Fixed FX rates live in Vercel env vars, e.g. FX_USD_NGN=1550.
 * The storefront displays USD; checkout converts from the USD total.
 */
const RATE_ENV: Record<Exclude<CurrencyCode, 'USD'>, string> = {
  NGN: 'FX_USD_NGN',
  GBP: 'FX_USD_GBP',
  EUR: 'FX_USD_EUR',
  CAD: 'FX_USD_CAD',
}

function readRate(code: CurrencyCode, fallback: number): number {
  if (code === 'USD') return 1
  const raw = process.env[RATE_ENV[code]]?.trim()
  if (!raw) return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export function currencies(): CurrencyOption[] {
  return DEFAULT_CURRENCIES.map((c) => ({ ...c, rate: readRate(c.code, c.rate) }))
}

export function currencyFor(code: CurrencyCode): CurrencyOption {
  return currencies().find((c) => c.code === code) ?? currencyOption(code)
}
