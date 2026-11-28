'use client'

// ============================================================
// Hotspot Lagbe — application shell with hash routing.
// A single page hosts the whole system exactly like the original
// (one SPA per subdomain in production, hash-routes in the clone):
//   #/            -> landing (marketing site, router guide + installers)
//   #/portal/...  -> captive portal (guests — the 97% entry point)
//   #/guest/...   -> guest app (dashboard / shop)
//   #/owner/...   -> host (owner) app
//   #/admin/...   -> master admin panel (controls everything)
//   #/pay/:orderId-> gateway checkout screen (payment confirmation)
// ============================================================
import { useEffect, useState } from 'react'
import OwnerApp from './OwnerApp'
import GuestApp from './GuestApp'
import CaptivePortal from './CaptivePortal'
import AdminApp from './AdminApp'
import MockCheckout from './MockCheckout'
import Landing from './Landing'
import SetupGuide from './SetupGuide'
import { TermsView, PrivacyView } from './LegalPages'
import { parseHash } from '@/lib/client'
import { startEngine } from '@/lib/hd/engine'

export default function HashRouter() {
  // start neutral so SSR and the first client render match (no hydration
  // mismatch); the effect below syncs the real hash before first paint of
  // the actual app and keeps deep links (#/admin, #/owner) intact.
  const [path, setPath] = useState('/')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    // live system engine — the whole platform runs dynamically & automatically
    startEngine()
    const onChange = () => setPath(parseHash())
    const tm = setTimeout(() => {
      onChange()
      setMounted(true)
    }, 0)
    window.addEventListener('hashchange', onChange)
    return () => {
      clearTimeout(tm)
      window.removeEventListener('hashchange', onChange)
    }
  }, [])

  // bare root (#/ or empty) shows the landing page; apps live on their
  // own hash-routes (#/portal, #/owner, #/admin, #/guest)

  if (!mounted) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#fafaf9]">
        <div className="text-sm font-extrabold tracking-tight text-stone-900">
          <span className="text-rose-500">{'///'}</span>HOTSPOT&nbsp;LAGBE
        </div>
        <div className="size-5 animate-spin rounded-full border-2 border-stone-300 border-t-teal-700" aria-label="loading" />
      </div>
    )
  }

  if (path.startsWith('/owner')) return <OwnerApp path={path} />
  if (path.startsWith('/guest')) return <GuestApp path={path} />
  if (path.startsWith('/portal')) return <CaptivePortal path={path} />
  if (path.startsWith('/admin')) return <AdminApp path={path} />
  if (path.startsWith('/pay/')) return <MockCheckout path={path} />
  if (path === '/setup') return <SetupGuide />
  if (path === '/terms') return <TermsView />
  if (path === '/privacy') return <PrivacyView />
  if (path === '/' || path === '') return <Landing />
  return <CaptivePortal path="/portal" />
}
