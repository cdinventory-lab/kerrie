/**
 * Payment + currency types shared by the storefront, admin, and the Vercel
 * functions in /api. Prices are stored in USD; checkout converts them with the
 * fixed rates configured in Vercel environment variables.
 */

export type CurrencyCode = 'USD' | 'NGN' | 'GBP' | 'EUR' | 'CAD'

export interface CurrencyOption {
  code: CurrencyCode
  symbol: string
  label: string
  /** Units of this currency per 1 USD. */
  rate: number
  decimals: number
  /** PayPal does not support every currency (notably NGN). */
  paypal: boolean
}

export const DEFAULT_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', symbol: '$', label: 'US Dollar', rate: 1, decimals: 2, paypal: true },
  { code: 'NGN', symbol: '₦', label: 'Nigerian Naira', rate: 1550, decimals: 0, paypal: false },
  { code: 'GBP', symbol: '£', label: 'British Pound', rate: 0.79, decimals: 2, paypal: true },
  { code: 'EUR', symbol: '€', label: 'Euro', rate: 0.92, decimals: 2, paypal: true },
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar', rate: 1.36, decimals: 2, paypal: true },
]

export const PAYMENT_PROVIDERS = ['flutterwave', 'paypal'] as const
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number]

export const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'cancelled'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export interface OrderPayment {
  provider: PaymentProvider
  currency: CurrencyCode
  /** Amount charged, in `currency` (converted from the USD order total). */
  amount: number
  status: PaymentStatus
  /** Our reference shared with the provider (Flutterwave tx_ref). */
  reference: string
  /** The provider's own id (PayPal order id / Flutterwave transaction id). */
  providerRef?: string
}

export interface PaymentProviders {
  flutterwave: boolean
  paypal: boolean
}

export interface PaymentConfig {
  base: 'USD'
  currencies: CurrencyOption[]
  providers: PaymentProviders
  /** True when at least one provider has its keys configured. */
  configured: boolean
}

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  base: 'USD',
  currencies: DEFAULT_CURRENCIES,
  providers: { flutterwave: false, paypal: false },
  configured: false,
}

export const isCurrency = (value: unknown): value is CurrencyCode =>
  typeof value === 'string' && DEFAULT_CURRENCIES.some((c) => c.code === value)

export const isPaymentProvider = (value: unknown): value is PaymentProvider =>
  typeof value === 'string' && (PAYMENT_PROVIDERS as readonly string[]).includes(value)

export const isPaymentStatus = (value: unknown): value is PaymentStatus =>
  typeof value === 'string' && (PAYMENT_STATUSES as readonly string[]).includes(value)

export function currencyOption(code: CurrencyCode): CurrencyOption {
  return DEFAULT_CURRENCIES.find((c) => c.code === code) ?? DEFAULT_CURRENCIES[0]
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/** Converts a USD amount using a "units per USD" rate. */
export function convertUsd(usd: number, rate: number): number {
  return usd * rate
}

export function formatMoney(amount: number, code: CurrencyCode): string {
  const info = currencyOption(code)
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: info.decimals,
      maximumFractionDigits: info.decimals,
    }).format(amount)
  } catch {
    return `${info.symbol}${amount.toFixed(info.decimals)}`
  }
}
