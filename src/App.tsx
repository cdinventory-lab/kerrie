import { useEffect, useState } from 'react'
import Storefront from './Storefront'
import AdminApp from './admin/AdminApp'
import PaymentReturn from './PaymentReturn'

/**
 * Tiny hash router so the whole site stays a single static file:
 *   #/            → storefront
 *   #/admin/...   → admin dashboard
 *
 * Payment providers redirect back to real paths (/payment/flutterwave etc.),
 * which Vercel rewrites to index.html.
 */
function readAdminPath(): string | null {
  const hash = window.location.hash
  if (hash === '#/admin' || hash.startsWith('#/admin/')) {
    return hash.slice('#/admin'.length).replace(/^\//, '')
  }
  return null
}

function readPaymentKind(): 'flutterwave' | 'paypal' | 'cancelled' | null {
  const path = window.location.pathname.replace(/\/+$/, '')
  if (path === '/payment/flutterwave') return 'flutterwave'
  if (path === '/payment/paypal') return 'paypal'
  if (path === '/payment/cancelled') return 'cancelled'
  return null
}

export default function App() {
  const [adminPath, setAdminPath] = useState<string | null>(readAdminPath)
  const [paymentKind] = useState(readPaymentKind)

  useEffect(() => {
    const onHashChange = () => {
      setAdminPath(readAdminPath())
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (paymentKind) return <PaymentReturn kind={paymentKind} />
  return adminPath === null ? <Storefront /> : <AdminApp path={adminPath} />
}
