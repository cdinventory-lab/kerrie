import { useEffect, useState } from 'react'
import Storefront from './Storefront'
import AdminApp from './admin/AdminApp'

/**
 * Tiny hash router so the whole site stays a single static file:
 *   #/            → storefront
 *   #/admin/...   → admin dashboard
 */
function readAdminPath(): string | null {
  const hash = window.location.hash
  if (hash === '#/admin' || hash.startsWith('#/admin/')) {
    return hash.slice('#/admin'.length).replace(/^\//, '')
  }
  return null
}

export default function App() {
  const [adminPath, setAdminPath] = useState<string | null>(readAdminPath)

  useEffect(() => {
    const onHashChange = () => {
      setAdminPath(readAdminPath())
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return adminPath === null ? <Storefront /> : <AdminApp path={adminPath} />
}
