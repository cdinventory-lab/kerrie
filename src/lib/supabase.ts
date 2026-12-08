import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

/** No project credentials are checked into the storefront bundle. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null
export const cloudConfigured = supabase !== null