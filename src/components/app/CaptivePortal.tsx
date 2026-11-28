'use client'

// ============================================================
// Hotspot Lagbe — Captive Portal
// The Wi-Fi login page guests see when joining the
// "Hotspot Lagbe" SSID (router/NAS redirects here).
// Hash routes handled:
//   #/portal                       -> phone + terms -> OTP -> logon handoff
//   #/portal/shop                  -> pack shop (portalToken required)
//   #/portal/paid?order=..&c=..    -> post-payment polling
//   #/portal/logon?c=..&u=..&o=..  -> simulated router authorization page
// Demo context (nasId / clientMac / challenge / userurl) mimics a
// CoovaChilli-style redirect; direct visits generate a demo context.
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ClipboardEvent, KeyboardEvent } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ChevronRight,
  Clock,
  Database,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { api, bnNum, bytesHuman, dur, dt, goto, mbps, money, onStoreChange, remainStr } from '@/lib/client'
import PayLogo from '@/components/hd/PayLogo'
import { gwInfo } from '@/lib/hd/gw'

type Lang = 'bn' | 'en'

type Dict = {
  connectTitle: string
  connectSub: string
  phone: string
  phonePh: string
  terms: string
  termsErr: string
  phoneErr: string
  nasErr: string
  netErr: string
  send: string
  sending: string
  backLogin: string
  otpSub: string
  otpTitle: (m: string) => string
  verify: string
  verifying: string
  codeErr: string
  resend: string
  resendIn: (s: string) => string
  blocked: string
  blockedUntil: (d: string) => string
  needPack: string
  shopGo: string
  handoffTitle: string
  handoffSub: string
  shopTitle: string
  shopSub: string
  validity: string
  unlimited: string
  devices: string
  buy: string
  gatewaySub: string
  gwCard: string
  gwOther: string
  gwMock: string
  cancel: string
  shopNote: string
  checking: string
  order: string
  packLabel: string
  payFail: string
  payFailSub: string
  tryAgain: string
  notFound: string
  logonTitle: string
  handshake: string
  online: string
  challenge: string
  device: string
  started: string
  backPage: string
  browse: string
  browseHint: string
  rememberNote: string
  termsLink: string
  privacyLink: string
  // session status dashboard (#/portal/status)
  statusTitle: string
  statusSub: string
  timeLeft: string
  dataLeft: string
  dataUsed: string
  dataIn: string
  dataOut: string
  locLbl: string
  guestsLbl: string
  buyAgain: string
  guestApp: string
  expiredT: string
  expiredSub: string
  viewStatus: string
  activePack: string
  speedLbl: string
  // shop extras
  popular: string
  payLeft: string
  payTimeout: string
  // brand / maintenance / footer
  maintenanceT: string
  maintenanceSub: string
  supportLbl: string
  // status extras (timer / countdown / time / plan)
  endsAt: string
  uptimeLbl: string
  quickPlans: string
  quickPlansSub: string
}

const DICT: Record<Lang, Dict> = {
  bn: {
    connectTitle: 'ওয়াই-ফাই নেটওয়ার্কে যুক্ত হোন',
    connectSub: 'অনুগ্রহ করে আপনার ফোনে "হটস্পট লাগবে (Hotspot Lagbe)" নেটওয়ার্কে যুক্ত হোন। তারপর যেকোনো ওয়েবসাইট খুললে এই পাতাটি আসবে।',
    phone: 'ফোন নম্বর',
    phonePh: '01XXXXXXXXX',
    terms: 'আমি শর্তাবলী ও গোপনীয়তা নীতি মেনে নিচ্ছি',
    termsErr: 'শর্ত মেনে নিন',
    phoneErr: 'সঠিক ফোন নম্বর লিখুন (01XXXXXXXXX)',
    nasErr: 'এই হটস্পট খুঁজে পাওয়া যায়নি',
    netErr: 'নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন',
    send: 'কোড পাঠান',
    sending: 'পাঠানো হচ্ছে…',
    backLogin: 'ফিরে যান',
    otpSub: 'আপনার ফোনে পাঠানো ৬ সংখ্যার কোডটি লিখুন',
    otpTitle: (m) => 'কোড পাঠানো হয়েছে ' + m,
    verify: 'কোড যাচাই করুন',
    verifying: 'যাচাই হচ্ছে…',
    codeErr: 'ভুল কোড, আবার চেষ্টা করুন',
    resend: 'আবার কোড পাঠান',
    resendIn: (s) => 'আবার পাঠান (' + s + ' সেকেন্ড)',
    blocked: 'আপনাকে সাময়িকভাবে ব্লক করা হয়েছে',
    blockedUntil: (d) => 'ব্লক শেষ হবে: ' + d,
    needPack: 'প্যাক প্রয়োজন',
    shopGo: 'প্যাক দেখুন',
    handoffTitle: 'সফল! আপনি এখন অনলাইন',
    handoffSub: 'আপনি অনলাইনে আসছেন…',
    shopTitle: 'প্যাক দোকান',
    shopSub: 'পছন্দের প্যাক কিনে সাথে সাথে অনলাইন হোন',
    validity: 'মেয়াদ',
    unlimited: 'আনলিমিটেড',
    devices: 'ডিভাইস',
    buy: 'কিনুন',
    gatewaySub: 'পেমেন্ট করার উপায় বেছে নিন',
    gwCard: 'কার্ড',
    gwOther: 'অন্যান্য',
    gwMock: 'Express Pay',
    cancel: 'বাতিল',
    shopNote: 'কেনা প্যাক আপনার ফোন নম্বরের সাথে থাকে — যেকোনো Hotspot Lagbe ওয়াই-ফাইতে কাজ করে।',
    checking: 'পেমেন্ট যাচাই হচ্ছে…',
    order: 'অর্ডার',
    packLabel: 'প্যাক',
    payFail: 'পেমেন্ট হয়নি',
    payFailSub: 'টাকা কাটা হয়নি। দোকান থেকে আবার চেষ্টা করুন।',
    tryAgain: 'আবার চেষ্টা করুন',
    notFound: 'অর্ডার পাওয়া যায়নি বা সেশন শেষ হয়ে গেছে',
    logonTitle: 'রাউটার অথরাইজেশন',
    handshake: 'CoovaChilli-style logon handshake সফল',
    online: 'আপনি এখন অনলাইন',
    challenge: 'চ্যালেঞ্জ',
    device: 'ডিভাইস',
    started: 'শুরুর সময়',
    backPage: 'আপনার পেজে ফিরুন',
    browse: 'ইন্টারনেট ব্রাউজ করুন',
    browseHint: 'অ্যাপে প্যাক/ব্যবহার দেখুন',
    rememberNote: 'পরেরবার এই ডিভাইসে অটো-লগইন হবে (remember token)',
    termsLink: 'শর্তাবলী',
    privacyLink: 'গোপনীয়তা নীতি',
    statusTitle: 'সেশন স্ট্যাটাস',
    statusSub: 'আপনার চলমান প্যাকের লাইভ তথ্য — সময়, ডেটা ও স্পিড',
    timeLeft: 'সময় বাকি',
    dataLeft: 'ডেটা বাকি',
    dataUsed: 'ব্যবহৃত ডেটা',
    dataIn: 'ডাউনলোড',
    dataOut: 'আপলোড',
    locLbl: 'হটস্পট',
    guestsLbl: 'গেস্ট এখন',
    buyAgain: 'আবার প্যাক কিনুন',
    guestApp: 'গেস্ট অ্যাপ',
    expiredT: 'প্যাকের মেয়াদ শেষ',
    expiredSub: 'নতুন প্যাক কিনে সাথে সাথে অনলাইন হোন',
    viewStatus: 'সেশন স্ট্যাটাস দেখুন',
    activePack: 'চলমান প্যাক',
    speedLbl: 'স্পিড',
    popular: 'জনপ্রিয়',
    payLeft: 'পেমেন্ট সময় বাকি',
    payTimeout: 'পেমেন্টের সময় শেষ — আবার চেষ্টা করুন',
    maintenanceT: 'রক্ষণাবেক্ষণ চলছে',
    maintenanceSub: 'সাময়িকভাবে নতুন লগইন বন্ধ আছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    supportLbl: 'সাপোর্ট',
    endsAt: 'শেষ হবে',
    uptimeLbl: 'সময়:',
    quickPlans: 'প্যাক এক্সটেন্ড করুন',
    quickPlansSub: 'চলতে থাকুন — এক ট্যাপে আবার কিনুন',
  },
  en: {
    connectTitle: 'Join the Wi-Fi network',
    connectSub: 'Please connect your phone to the "Hotspot Lagbe" network. Then open any website and this page will appear.',
    phone: 'Phone number',
    phonePh: '01XXXXXXXXX',
    terms: 'I accept the Terms of Service and Privacy Policy',
    termsErr: 'Please accept the terms',
    phoneErr: 'Enter a valid phone number (01XXXXXXXXX)',
    nasErr: 'This hotspot could not be found',
    netErr: 'Network problem — please try again',
    send: 'Send code',
    sending: 'Sending…',
    backLogin: 'Go back',
    otpSub: 'Enter the 6-digit code we sent to your phone',
    otpTitle: (m) => 'Code sent to ' + m,
    verify: 'Verify code',
    verifying: 'Verifying…',
    codeErr: 'Wrong code, please try again',
    resend: 'Resend code',
    resendIn: (s) => 'Resend (' + s + 's)',
    blocked: 'You are temporarily blocked',
    blockedUntil: (d) => 'Blocked until: ' + d,
    needPack: 'Pack required',
    shopGo: 'Browse packs',
    handoffTitle: 'Success! You are online',
    handoffSub: 'Bringing you online…',
    shopTitle: 'Pack shop',
    shopSub: 'Buy a pack and get online instantly',
    validity: 'Validity',
    unlimited: 'Unlimited',
    devices: 'Devices',
    buy: 'Buy',
    gatewaySub: 'Choose a payment method',
    gwCard: 'Card',
    gwOther: 'Others',
    gwMock: 'Express Pay',
    cancel: 'Cancel',
    shopNote: 'Purchased packs stay attached to your phone number — they work at any Hotspot Lagbe Wi-Fi.',
    checking: 'Verifying payment…',
    order: 'Order',
    packLabel: 'Pack',
    payFail: 'Payment was not completed',
    payFailSub: 'No money was deducted. Try again from the shop.',
    tryAgain: 'Try again',
    notFound: 'Order not found or session expired',
    logonTitle: 'Router authorization',
    handshake: 'CoovaChilli-style logon handshake OK',
    online: 'You are now online',
    challenge: 'Challenge',
    device: 'Device',
    started: 'Session start',
    backPage: 'Back to your page',
    browse: 'Browse the internet',
    browseHint: 'See packs/usage in the app',
    rememberNote: 'Next time this device will auto-login (remember token)',
    termsLink: 'Terms',
    privacyLink: 'Privacy Policy',
    statusTitle: 'Session status',
    statusSub: 'Live info about your active pack — time, data and speed',
    timeLeft: 'Time left',
    dataLeft: 'Data left',
    dataUsed: 'Data used',
    dataIn: 'Download',
    dataOut: 'Upload',
    locLbl: 'Hotspot',
    guestsLbl: 'Guests now',
    buyAgain: 'Buy another pack',
    guestApp: 'Guest app',
    expiredT: 'Your pack has expired',
    expiredSub: 'Buy a new pack to get back online instantly',
    viewStatus: 'View session status',
    activePack: 'Active pack',
    speedLbl: 'Speed',
    popular: 'Popular',
    payLeft: 'Payment time left',
    payTimeout: 'Payment time is over — please try again',
    maintenanceT: 'Under maintenance',
    maintenanceSub: 'New logons are temporarily paused. Please try again shortly.',
    supportLbl: 'Support',
    endsAt: 'Ends at',
    uptimeLbl: 'Uptime:',
    quickPlans: 'Extend your pack',
    quickPlansSub: 'Stay online — buy again in one tap',
  },
}

// shopReason -> bilingual message mapping
const REASON: Record<string, [string, string]> = {
  no_grant: ['কোনো চলমান প্যাক নেই', 'No active pack'],
  grant_expired: ['প্যাকের মেয়াদ শেষ', 'Your pack has expired'],
  data_exhausted: ['প্যাকের ডেটা শেষ', 'Pack data is used up'],
  grant_inactive: ['প্যাক সক্রিয় নয়', 'Pack is not active'],
}

function reasonMsg(reason: string | null | undefined, lang: Lang): string {
  const pair = REASON[reason || ''] || REASON.no_grant
  return lang === 'bn' ? pair[0] : pair[1]
}

function mmss(totalSec: number, bnMode: boolean): string {
  const m = Math.floor(Math.max(0, totalSec) / 60)
  const s = Math.max(0, totalSec) % 60
  const pad = (x: number) => String(x).padStart(2, '0')
  const str = pad(m) + ':' + pad(s)
  return bnMode ? bnNum(str) : str
}

const HEXC = '0123456789abcdef'
function randomHex(len: number): string {
  let s = ''
  for (let i = 0; i < len; i++) s += HEXC[Math.floor(Math.random() * 16)]
  return s
}

function maskLocal(phone: string): string {
  const d = phone.replace(/\D/g, '')
  return d.length === 11 ? d.slice(0, 5) + '***' + d.slice(8) : d
}

function num(n: number, lang: Lang): string {
  return lang === 'bn' ? bnNum(n) : String(n)
}

type PortalCtx = { nasId: string; clientMac: string; challenge: string; userurl: string }
type PortalBrand = {
  brandName: string
  supportPhone: string
  supportEmail: string
  defaultLang: 'bn' | 'en'
  maintenance: boolean
  notice: string
  maintenanceNote: string
}
type Plan = {
  id: string
  nameBn: string
  nameEn: string
  pricePoisha: number
  durationMinutes: number
  speedDownKbps: number
  speedUpKbps: number
  dataCapMb: number | null
  deviceLimit: number
}

// ------------------------------------------------------------
// Small shared pieces
// ------------------------------------------------------------

function LangToggle({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  const base = 'rounded-full px-2.5 py-1 transition-colors'
  return (
    <div className="flex items-center gap-0.5 rounded-full border border-stone-300 bg-white p-0.5 text-[11px] font-semibold">
      <button type="button" aria-label="বাংলা" onClick={() => onChange('bn')} className={base + (lang === 'bn' ? ' bg-stone-900 text-white' : ' text-stone-500')}>
        বাং
      </button>
      <button type="button" aria-label="English" onClick={() => onChange('en')} className={base + (lang === 'en' ? ' bg-stone-900 text-white' : ' text-stone-500')}>
        EN
      </button>
    </div>
  )
}

function SuccessCard({ t }: { t: Dict }) {
  return (
    <div className="rounded-2xl bg-emerald-900 p-6 text-center text-white shadow-lg">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-700">
        <Wifi className="size-6" />
      </div>
      <h2 className="mt-3 text-lg font-bold">{t.handoffTitle}</h2>
      <p className="mt-1 flex items-center justify-center gap-2 text-sm text-emerald-200">
        <Loader2 className="size-4 animate-spin" />
        {t.handoffSub}
      </p>
    </div>
  )
}

function GatewayRow({
  logo, color, label, sub, busy, disabled, onClick,
}: {
  logo: string | null
  color: string
  label: string
  sub: string
  busy: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-3 text-left transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <PayLogo logo={logo} label={label} color={color} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-stone-900">{label}</span>
        <span className="block text-[11px] text-stone-500">{sub}</span>
      </span>
      {busy ? <Loader2 className="size-4 shrink-0 animate-spin text-stone-400" /> : <ChevronRight className="size-4 shrink-0 text-stone-400" />}
    </button>
  )
}

// ------------------------------------------------------------
// Shop view  (#/portal/shop)
// ------------------------------------------------------------

function ShopView({ lang, ctx }: { lang: Lang; ctx: PortalCtx | null }) {
  const t = DICT[lang]
  const [token, setToken] = useState('')
  const [checked, setChecked] = useState(false)
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [gws, setGws] = useState<string[]>([])
  const [loadErr, setLoadErr] = useState(false)
  const [sheet, setSheet] = useState<Plan | null>(null)
  const [buying, setBuying] = useState('')
  // payment window countdown — the gateway sheet must complete within 10 minutes
  const PAY_WINDOW_MS = 10 * 60000
  const [payLeft, setPayLeft] = useState(PAY_WINDOW_MS / 1000)
  const [timedOut, setTimedOut] = useState(false)
  const payUntil = useRef(0)

  useEffect(() => {
    let pt = ''
    try {
      pt = sessionStorage.getItem('hl_pt') || ''
    } catch {}
    if (!pt) {
      goto('#/portal')
      return
    }
    setTimeout(() => {
      setToken(pt)
      setChecked(true)
    }, 0)
  }, [])

  useEffect(() => {
    if (!token) return
    let dead = false
    ;(async () => {
      const r = await api('/api/portal/plans?portalToken=' + encodeURIComponent(token))
      const rg = await api('/api/user/gateways')
      if (dead) return
      if (r.ok && r.body?.plans) setPlans(r.body.plans as Plan[])
      else setLoadErr(true)
      if (rg.ok && Array.isArray(rg.body?.gateways)) setGws(rg.body.gateways as string[])
    })()
    return () => {
      dead = true
    }
  }, [token])

  async function buy(plan: Plan, gateway: string) {
    if (!token || buying) return
    setBuying(gateway)
    const r = await api('/api/portal/buy', 'POST', { portalToken: token, planId: plan.id, gateway })
    setBuying('')
    const orderId = r.body?.orderId
    const redirectUrl = r.body?.redirectUrl
    if (!r.ok || !orderId || !redirectUrl) {
      setSheet(null)
      return
    }
    const back = '#/portal/paid?order=' + orderId + '&c=' + (ctx?.challenge || '')
    goto(String(redirectUrl) + '?g=' + gateway + '&back=' + encodeURIComponent(back))
  }

  // popular plan = the 3-hour pack (typical usage), fallback to the second plan
  const popularId = useMemo(() => {
    if (!plans || plans.length === 0) return null
    const mid = plans.find(p => p.durationMinutes === 180)
    return (mid ?? plans[Math.min(1, plans.length - 1)]).id
  }, [plans])

  // payment window countdown (timestamp-based — no drift when tab sleeps);
  // the deadline is captured in the click handler, the interval only reports it
  useEffect(() => {
    if (!sheet) return
    const iv = setInterval(() => {
      const left = Math.max(0, Math.ceil((payUntil.current - Date.now()) / 1000))
      setPayLeft(left)
      if (left <= 0) {
        clearInterval(iv)
        setSheet(null)
        setTimedOut(true)
      }
    }, 250)
    return () => clearInterval(iv)
  }, [sheet])

  if (!checked) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
      </div>
    )
  }

  const gwIds = gws.length ? gws : ['bkash', 'nagad', 'sslcommerz']
  const gwRows = gwIds.map(id => {
    const info = gwInfo(id)
    const label = info.kind === 'card' ? t.gwCard : info.kind === 'sandbox' ? t.gwMock : info.en
    const sub = info.kind === 'card' ? 'SSLCommerz' : info.kind === 'sandbox' ? 'Express' : info.en
    return { key: id, label, sub, logo: info.logo, color: info.color }
  })

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
          <ShoppingBag className="size-4.5" />
        </span>
        <div>
          <h2 className="text-lg font-bold text-stone-900">{t.shopTitle}</h2>
          <p className="text-xs text-stone-500">{t.shopSub}</p>
        </div>
      </div>

      {loadErr && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{t.netErr}</div>}

      {timedOut && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">{t.payTimeout}</div>
      )}

      {!plans && !loadErr && (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      )}

      <div className="space-y-3 sm:grid sm:grid-cols-2 sm:items-start sm:gap-3 sm:space-y-0">
      {plans?.map((p) => (
        <div key={p.id} className="rounded-2xl bg-white p-4 shadow">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-bold text-stone-900">{lang === 'bn' ? p.nameBn : p.nameEn || p.nameBn}</span>
                {p.id === popularId && (
                  <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">★ {t.popular}</span>
                )}
              </div>
              <div className="mt-1 text-2xl font-extrabold tracking-tight text-stone-900">{money(p.pricePoisha, lang === 'bn')}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
              <ArrowDown className="size-3" />
              {mbps(p.speedDownKbps)} Mbps
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-stone-600">
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5 shrink-0 text-stone-400" />
              {t.validity} {dur(p.durationMinutes, lang === 'bn')}
            </span>
            <span className="flex items-center gap-1.5">
              <Database className="size-3.5 shrink-0 text-stone-400" />
              {p.dataCapMb ? bytesHuman(Number(p.dataCapMb) * 1024 * 1024) : t.unlimited}
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="size-3.5 shrink-0 text-stone-400" />
              {t.devices} × {num(p.deviceLimit, lang)}
            </span>
          </div>
          <Button className="mt-3 h-10 w-full rounded-xl bg-stone-900 text-white hover:bg-stone-800" onClick={() => { setTimedOut(false); payUntil.current = Date.now() + PAY_WINDOW_MS; setPayLeft(PAY_WINDOW_MS / 1000); setSheet(p) }}>
            {t.buy}
          </Button>
        </div>
      ))}
      </div>

      <div className="rounded-xl bg-stone-200/60 p-3 text-[11px] leading-relaxed text-stone-600">{t.shopNote}</div>

      {sheet && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-stone-950/50" onClick={() => !buying && setSheet(null)} />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-md rounded-t-2xl bg-white px-5 pb-8 pt-3 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-300" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-bold text-stone-900">{lang === 'bn' ? sheet.nameBn : sheet.nameEn || sheet.nameBn}</div>
                <div className="text-xs text-stone-500">{t.gatewaySub}</div>
              </div>
              <div className="text-right">
                <div className="text-base font-extrabold text-stone-900">{money(sheet.pricePoisha, lang === 'bn')}</div>
                <div className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800" dir="ltr">
                  <Clock className="size-3" /> {t.payLeft} {mmss(payLeft, lang === 'bn')}
                </div>
                <button type="button" className="mt-0.5 block w-full text-right text-[11px] text-stone-400 hover:text-stone-600" disabled={!!buying} onClick={() => setSheet(null)}>
                  <X className="mr-0.5 inline size-3" /> {t.cancel}
                </button>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {gwRows.map((g, i) => (
                <GatewayRow
                  key={g.key + '-' + i}
                  logo={g.logo}
                  color={g.color}
                  label={g.label}
                  sub={g.sub}
                  busy={buying === g.key}
                  disabled={!!buying}
                  onClick={() => buy(sheet, g.key)}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Paid view  (#/portal/paid?order=..&c=..)
// ------------------------------------------------------------

function PaidView({ path, lang, ctx }: { path: string; lang: Lang; ctx: PortalCtx | null }) {
  const t = DICT[lang]
  const qi = path.indexOf('?')
  const q = new URLSearchParams(qi === -1 ? '' : path.slice(qi + 1))
  const orderId = q.get('order') || ''
  const challenge = q.get('c') || ctx?.challenge || ''
  const userurl = q.get('u') || ''
  const [state, setState] = useState<'pending' | 'ok' | 'nogrant' | 'failed' | 'invalid'>('pending')
  const [reason, setReason] = useState<string | null>(null)
  const [packName, setPackName] = useState('')
  const [logonUrl, setLogonUrl] = useState('')

  useEffect(() => {
    let pt = ''
    try {
      pt = sessionStorage.getItem('hl_pt') || ''
    } catch {}
    if (!pt) {
      goto('#/portal')
      return
    }
    if (!orderId) {
      setTimeout(() => setState('invalid'), 0)
      return
    }
    let dead = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const tick = async () => {
      const r = await api('/api/portal/order-status', 'POST', { portalToken: pt, orderId, challenge, userurl })
      if (dead) return
      const b = r.body || {}
      if (r.ok && b.status === 'paid') {
        if (b.ok && b.logonUrl) {
          setPackName(String(b.grant?.planName || ''))
          setLogonUrl(String(b.logonUrl))
          setState('ok')
        } else {
          setReason(b.shopReason ? String(b.shopReason) : null)
          setState('nogrant')
        }
        return
      }
      if (r.ok && b.status === 'failed') {
        setState('failed')
        return
      }
      if (!r.ok && (r.status === 401 || r.status === 404)) {
        setState('invalid')
        return
      }
      timer = setTimeout(tick, 2500)
    }
    tick()
    return () => {
      dead = true
      if (timer) clearTimeout(timer)
    }
  }, [orderId, challenge, userurl])

  // auto-redirect to router logon on success
  useEffect(() => {
    if (state !== 'ok' || !logonUrl) return
    const tt = setTimeout(() => goto(logonUrl), 1200)
    return () => clearTimeout(tt)
  }, [state, logonUrl])

  if (state === 'ok') {
    return (
      <div className="space-y-3">
        <SuccessCard t={t} />
        {packName && (
          <div className="rounded-xl bg-white p-3 text-center text-xs text-stone-600 shadow">
            {t.packLabel}: <span className="font-semibold text-stone-900">{packName}</span>
          </div>
        )}
      </div>
    )
  }

  if (state === 'nogrant') {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-amber-500 text-stone-950">
          <AlertTriangle className="size-5" />
        </div>
        <div className="mt-2 font-bold text-amber-900">{t.needPack}</div>
        <div className="mt-0.5 text-sm text-amber-800">{reasonMsg(reason, lang)}</div>
        <Button className="mt-3 h-10 w-full rounded-xl bg-stone-900 text-white hover:bg-stone-800" onClick={() => goto('#/portal/shop')}>
          {t.shopGo}
        </Button>
      </div>
    )
  }

  if (state === 'failed') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-rose-600 text-white">
          <X className="size-5" />
        </div>
        <div className="mt-2 font-bold text-rose-900">{t.payFail}</div>
        <p className="mt-0.5 text-sm text-rose-800">{t.payFailSub}</p>
        <Button className="mt-3 h-10 w-full rounded-xl bg-rose-600 text-white hover:bg-rose-700" onClick={() => goto('#/portal/shop')}>
          {t.tryAgain}
        </Button>
      </div>
    )
  }

  if (state === 'invalid') {
    return (
      <div className="rounded-2xl bg-white p-5 text-center shadow">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-stone-200 text-stone-500">
          <X className="size-5" />
        </div>
        <div className="mt-2 font-bold text-stone-900">{t.notFound}</div>
        <Button variant="outline" className="mt-3 h-10 w-full rounded-xl" onClick={() => goto('#/portal')}>
          {t.backLogin}
        </Button>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-white p-6 text-center shadow">
      <Loader2 className="mx-auto size-8 animate-spin text-stone-400" />
      <h2 className="mt-3 text-base font-bold text-stone-900">{t.checking}</h2>
      <div className="mt-2 break-all font-mono text-[11px] text-stone-500">
        {t.order}: {orderId}
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Logon view  (#/portal/logon?c=..&u=..&o=..)
// ------------------------------------------------------------

function LogonView({ path, lang, ctx }: { path: string; lang: Lang; ctx: PortalCtx | null }) {
  const t = DICT[lang]
  const qi = path.indexOf('?')
  const q = new URLSearchParams(qi === -1 ? '' : path.slice(qi + 1))
  const c = q.get('c') || ctx?.challenge || ''
  const uRaw = q.get('u') || ''
  const [backUrl, setBackUrl] = useState('')
  const [started, setStarted] = useState<string | null>(null)

  useEffect(() => {
    let b = uRaw
    try {
      if (b && /%/.test(b)) b = decodeURIComponent(b)
    } catch {}
    if (b && !b.startsWith('#')) b = '#' + b
    setTimeout(() => {
      setBackUrl(b)
      setStarted(new Date().toISOString())
    }, 0)
  }, [uRaw])

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-stone-900 p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">{t.logonTitle}</h2>
          <Badge className="border-0 bg-emerald-700 text-emerald-50">
            <ShieldCheck className="size-3" />
            {t.handshake}
          </Badge>
        </div>
        <div className="mt-3 rounded-lg bg-stone-950/60 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-stone-500">{t.challenge}</div>
          <div className="break-all font-mono text-[11px] text-stone-300">{c || '—'}</div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-emerald-400">
          <Wifi className="size-6" />
          <span className="text-lg font-bold">{t.online}</span>
        </div>
        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-stone-400">
              <Smartphone className="size-3.5" />
              {t.device}
            </span>
            <span className="break-all font-mono text-stone-300">{ctx?.clientMac || '…'}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-stone-400">NAS</span>
            <span className="break-all font-mono text-stone-300">{ctx?.nasId || '…'}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-stone-400">{t.started}</span>
            <span className="text-stone-300">{started ? dt(started, lang === 'bn') : '…'}</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow">
        {backUrl ? (
          <Button className="h-11 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => goto(backUrl)}>
            {t.backPage}
          </Button>
        ) : (
          <>
            <Button className="h-11 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => goto('#/guest')}>
              {t.browse}
            </Button>
            <p className="mt-2 text-center text-[11px] text-stone-500">{t.browseHint}</p>
            <Button
              variant="outline"
              className="mt-2 h-10 w-full rounded-xl border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
              onClick={() => goto('#/portal/status')}
            >
              <Clock className="size-4" /> {t.viewStatus}
            </Button>
          </>
        )}
        <p className="mt-3 text-center text-[11px] leading-relaxed text-stone-400">{t.rememberNote}</p>
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Status view  (#/portal/status) — live session dashboard:
// big countdown timer of the active pack, data usage, speed,
// hotspot + session info, quick actions (timer/countdown/plan).
// ------------------------------------------------------------

type StatusGrant = {
  planName: string; type: 'time' | 'data'; startsAt: string; expiresAt: string
  dataCapMb: number | null; dataUsedBytes: number
  speedDownKbps: number; speedUpKbps: number; deviceLimit: number; status: string
}
type StatusBody = {
  grant: StatusGrant | null
  shopReason: string | null
  session: { startedAt: string; ip: string; bytesIn: number; bytesOut: number } | null
  location: { name: string; area: string; guestsNow: number; maxGuests: number } | null
  device: { nasId: string; model: string; status: string } | null
}

function clockStr(bnMode: boolean): string {
  const d = new Date()
  const pad = (x: number) => String(x).padStart(2, '0')
  const s = pad(d.getHours()) + ':' + pad(d.getMinutes())
  return bnMode ? bnNum(s) : s
}

/** HH:MM:SS elapsed since `since`, localized. */
function elapsedStr(since: string, bnMode: boolean): string {
  const t = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 1000))
  const pad = (x: number) => String(x).padStart(2, '0')
  const s = pad(Math.floor(t / 3600)) + ':' + pad(Math.floor((t % 3600) / 60)) + ':' + pad(t % 60)
  return bnMode ? bnNum(s) : s
}

/** big circular countdown ring — teal/emerald ring fills as the session burns */
function CountdownRing({ pct, children }: { pct: number; children: React.ReactNode }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <div
      className="relative mx-auto flex size-44 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(#10b981 ${p * 3.6}deg, #1c1917 ${p * 3.6}deg)` }}
      role="timer"
      aria-label="countdown"
    >
      <div className="flex size-36 flex-col items-center justify-center rounded-full bg-stone-950">{children}</div>
    </div>
  )
}

function StatusView({ lang, ctx }: { lang: Lang; ctx: PortalCtx | null }) {
  const t = DICT[lang]
  const bn = lang === 'bn'
  const [body, setBody] = useState<StatusBody | null>(null)
  const [gone, setGone] = useState(false) // no portal token -> bounced back to login
  const [, setNowTick] = useState(0) // 1s re-render for the live countdown
  const [plans, setPlans] = useState<Plan[]>([]) // quick-extend strip

  useEffect(() => {
    let pt = ''
    try {
      pt = sessionStorage.getItem('hl_pt') || ''
    } catch {}
    if (!pt) {
      goto('#/portal')
      setGone(true)
      return
    }
    let dead = false
    const load = async () => {
      const r = await api('/api/portal/status', 'POST', { portalToken: pt })
      if (dead) return
      if (r.ok && r.body) setBody(r.body as StatusBody)
    }
    const loadPlans = async () => {
      const r = await api<{ plans: Plan[] }>('/api/portal/plans?portalToken=' + encodeURIComponent(pt))
      if (dead) return
      if (r.ok && r.body?.plans) setPlans((r.body.plans ?? []).slice(0, 3))
    }
    void load()
    void loadPlans()
    const poll = setInterval(load, 5000)
    const tick = setInterval(() => setNowTick(n => n + 1), 1000)
    return () => {
      dead = true
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [])

  if (gone) return null

  const g = body?.grant ?? null
  const totalMs = g ? Math.max(1, new Date(g.expiresAt).getTime() - new Date(g.startsAt).getTime()) : 1
  const leftMs = g ? Math.max(0, new Date(g.expiresAt).getTime() - Date.now()) : 0
  const timePct = g ? Math.max(0, Math.min(100, Math.round((leftMs / totalMs) * 100))) : 0
  const dataCapBytes = g?.dataCapMb ? Number(g.dataCapMb) * 1048576 : null
  const dataPct = g && dataCapBytes ? Math.max(0, Math.min(100, Math.round((g.dataUsedBytes / dataCapBytes) * 100))) : 0
  const expired = body ? (!g || leftMs <= 0) : false

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
          <Clock className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-stone-900">{t.statusTitle}</h2>
          <p className="text-xs text-stone-500">{t.statusSub}</p>
        </div>
        <span className="ml-auto shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-stone-600 shadow-sm" dir="ltr">
          {clockStr(bn)}
        </span>
      </div>

      {!body ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : !g || leftMs <= 0 ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-amber-500 text-stone-950">
            <AlertTriangle className="size-5" />
          </div>
          <div className="mt-2 font-bold text-amber-900">{t.expiredT}</div>
          <div className="mt-0.5 text-sm text-amber-800">{reasonMsg(body.shopReason, lang)}</div>
          <Button className="mt-3 h-10 w-full rounded-xl bg-stone-900 text-white hover:bg-stone-800" onClick={() => goto('#/portal/shop')}>
            {t.shopGo}
          </Button>
        </div>
      ) : (
        <>
          {/* big countdown ring card — timer + plan */}
          <div className="rounded-2xl bg-stone-950 p-5 text-center text-white shadow-lg">
            <CountdownRing pct={timePct}>
              <div className="text-[10px] font-medium text-stone-400">{t.timeLeft}</div>
              <div className="mt-0.5 font-mono text-[26px] font-extrabold leading-none tracking-tight text-emerald-400" dir="ltr">
                {remainStr(g.expiresAt, bn)}
              </div>
              <div className="mt-1 text-[10px] text-stone-500">{num(timePct, lang)}%</div>
            </CountdownRing>
            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-stone-400">
              <Wifi className="size-3.5 shrink-0 text-emerald-400" />
              <span className="truncate">{t.activePack}: <b className="text-stone-100">{g.planName}</b></span>
            </div>
            <div className="mt-2 flex items-center justify-center gap-2 text-[10px] text-stone-500">
              <Clock className="size-3 shrink-0" />
              <span>{t.endsAt}: {dt(g.expiresAt, bn)}</span>
              <span className="text-stone-700">·</span>
              <span dir="ltr">{t.uptimeLbl} {elapsedStr(g.startsAt, bn)}</span>
            </div>
          </div>

          {/* data + speed */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white p-4 shadow">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="flex items-center gap-1.5"><Database className="size-3.5 shrink-0 text-stone-400" />{dataCapBytes ? t.dataLeft : t.dataUsed}</span>
                {dataCapBytes ? <span>{num(dataPct, lang)}%</span> : null}
              </div>
              <p className="mt-1 text-xl font-extrabold text-stone-900">
                {dataCapBytes ? bytesHuman(dataCapBytes - g.dataUsedBytes) : t.unlimited}
              </p>
              {dataCapBytes && (
                <>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                    <div className="h-full rounded-full bg-stone-900 transition-all" style={{ width: dataPct + '%' }} />
                  </div>
                  <p className="mt-1.5 text-[11px] text-stone-400">{t.dataUsed} {bytesHuman(g.dataUsedBytes)} / {bytesHuman(dataCapBytes)}</p>
                </>
              )}
            </div>
            <div className="rounded-2xl bg-white p-4 shadow">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="flex items-center gap-1.5"><ArrowDown className="size-3.5 shrink-0 text-stone-400" />{t.speedLbl}</span>
                <Wifi className="size-3.5 shrink-0 text-emerald-600" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-stone-900" dir="ltr">{mbps(g.speedDownKbps)} Mbps</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-stone-400">
                {t.dataIn} {mbps(g.speedDownKbps)} · {t.dataOut} {mbps(g.speedUpKbps)} Mbps · {t.devices} × {num(g.deviceLimit, lang)}
              </p>
            </div>
          </div>

          {/* session + hotspot info */}
          <div className="rounded-2xl bg-white p-4 shadow">
            <div className="space-y-1.5 text-xs">
              {body.location && (
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-stone-400"><Users className="size-3.5 shrink-0" />{t.locLbl}</span>
                  <span className="truncate text-stone-700">{body.location.name}{body.location.area ? ' · ' + body.location.area : ''}</span>
                </div>
              )}
              {body.location && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-stone-400">{t.guestsLbl}</span>
                  <span className="font-semibold text-stone-700">{num(body.location.guestsNow, lang)} / {num(body.location.maxGuests, lang)}</span>
                </div>
              )}
              {body.session && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-stone-400">{t.started}</span>
                    <span className="text-stone-700">{dt(body.session.startedAt, bn)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-stone-400">{t.dataIn}</span>
                    <span className="text-stone-700">{bytesHuman(body.session.bytesIn)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-stone-400">{t.dataOut}</span>
                    <span className="text-stone-700">{bytesHuman(body.session.bytesOut)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-stone-400"><Smartphone className="size-3.5 shrink-0" />{t.device}</span>
                <span className="break-all font-mono text-stone-600">{ctx?.clientMac || body.device?.nasId || '…'}</span>
              </div>
            </div>
          </div>

          {/* quick plans strip — extend in one tap */}
          {plans.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-stone-800">{t.quickPlans}</h3>
                  <p className="text-[11px] text-stone-400">{t.quickPlansSub}</p>
                </div>
                <button onClick={() => goto('#/portal/shop')} className="text-[11px] font-semibold text-emerald-700 hover:underline">
                  {t.shopGo} →
                </button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {plans.map(p => (
                  <button
                    key={p.id}
                    onClick={() => goto('#/portal/shop')}
                    className="rounded-xl border border-stone-200 p-2.5 text-center transition hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    <p className="truncate text-[11px] font-bold text-stone-800">{bn ? p.nameBn : p.nameEn}</p>
                    <p className="mt-0.5 text-sm font-extrabold text-emerald-700">{money(p.pricePoisha, bn)}</p>
                    <p className="mt-0.5 truncate text-[9px] text-stone-400">{mbps(p.speedDownKbps)} Mbps</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* quick actions */}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button className="h-11 rounded-xl bg-stone-900 text-white hover:bg-stone-800" onClick={() => goto('#/portal/shop')}>
              <ShoppingBag className="size-4" /> {t.buyAgain}
            </Button>
            <Button variant="outline" className="h-11 rounded-xl border-stone-300 bg-white text-stone-700 hover:bg-stone-50" onClick={() => goto('#/guest')}>
              <Users className="size-4" /> {t.guestApp}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Main component
// ------------------------------------------------------------

export default function CaptivePortal({ path }: { path: string }) {
  const [lang, setLangState] = useState<Lang>('bn')
  const [ctx, setCtx] = useState<PortalCtx | null>(null)
  const [booting, setBooting] = useState(true)
  const [needPack, setNeedPack] = useState<string | null>(null)
  const [view, setView] = useState<'login' | 'otp' | 'handoff'>('login')
  const [handoffUrl, setHandoffUrl] = useState('')
  // platform brand / portal configuration (Admin → Settings controls it)
  const [brand, setBrand] = useState<PortalBrand | null>(null)
  const [hasPt, setHasPt] = useState(() => {
    try {
      return typeof window !== 'undefined' && !!window.sessionStorage.getItem('hl_pt')
    } catch {
      return false
    }
  })

  // login form
  const [phone, setPhone] = useState('')
  const [terms, setTerms] = useState(false)
  const [formErr, setFormErr] = useState<'terms' | 'phone' | 'nas' | 'net' | null>(null)
  const [sending, setSending] = useState(false)

  // otp step
  const [requestId, setRequestId] = useState('')
  const [masked, setMasked] = useState('')
  const [devCode, setDevCode] = useState('')
  const [digits, setDigits] = useState<string[]>(() => Array(6).fill(''))
  const [verifying, setVerifying] = useState(false)
  const [otpErr, setOtpErr] = useState<'code' | 'blocked' | 'net' | null>(null)
  const [blockedUntil, setBlockedUntil] = useState('')
  const [resendIn, setResendIn] = useState(0)
  const resendUntil = useRef(0)
  const boxRefs = useRef<Array<HTMLInputElement | null>>([])
  const resumeTried = useRef(false)

  const t = DICT[lang]
  const qi = path.indexOf('?')
  const seg = ((qi === -1 ? path : path.slice(0, qi)).replace(/\/+$/, '') || '/portal') as string
  const qs = qi === -1 ? '' : path.slice(qi + 1)
  const q = useMemo(() => new URLSearchParams(qs), [qs])
  const isShop = seg === '/portal/shop'
  const isPaid = seg === '/portal/paid'
  const isLogon = seg === '/portal/logon'
  const isStatus = seg === '/portal/status'
  const maint = !!brand?.maintenance

  // language (localStorage 'hl_lang', default from settings / 'bn')
  useEffect(() => {
    try {
      const v = localStorage.getItem('hl_lang')
      if (v === 'en' || v === 'bn') setTimeout(() => setLangState(v), 0)
    } catch {}
  }, [])
  function setLang(l: Lang) {
    setLangState(l)
    try {
      localStorage.setItem('hl_lang', l)
    } catch {}
  }

  // brand & portal configuration (public endpoint — no token needed);
  // re-fetched live so Admin → Settings changes appear here instantly
  useEffect(() => {
    let dead = false
    const loadBrand = async () => {
      const r = await api('/api/portal/brand')
      if (dead || !r.ok || !r.body?.brand) return
      const br = r.body.brand as PortalBrand
      setBrand(prev => {
        if (JSON.stringify(prev) !== JSON.stringify(br)) return br
        return prev
      })
      try {
        if (!localStorage.getItem('hl_lang') && (br.defaultLang === 'en' || br.defaultLang === 'bn')) {
          setLangState(prev => (prev === br.defaultLang ? prev : br.defaultLang))
        }
      } catch {}
    }
    void loadBrand()
    const un = onStoreChange(loadBrand)
    return () => {
      dead = true
      un()
    }
  }, [])

  // does this device already hold a portal token? (status links shown only then)
  // — refreshed from event handlers/callbacks that create or clear the token

  // demo context (simulated router redirect) + portal config
  useEffect(() => {
    let alive = true
    ;(async () => {
      const qq = new URLSearchParams(path.includes('?') ? path.slice(path.indexOf('?') + 1) : '')
      let nasId = qq.get('nasId') || ''
      let clientMac = (qq.get('clientMac') || '').toUpperCase()
      let challenge = qq.get('challenge') || ''
      const userurl = qq.get('userurl') || ''
      try {
        if (!nasId) nasId = localStorage.getItem('hl_demo_nas') || ''
        if (!nasId) {
          nasId = 'HL-DEMO-001'
          localStorage.setItem('hl_demo_nas', nasId)
        }
        if (!clientMac) clientMac = localStorage.getItem('hl_demo_mac') || ''
        if (!clientMac) {
          clientMac = ('AA' + randomHex(10)).toUpperCase()
          localStorage.setItem('hl_demo_mac', clientMac)
        }
      } catch {}
      if (!challenge) challenge = randomHex(32)
      if (!alive) return
      setCtx({ nasId, clientMac, challenge, userurl })
    })()
    return () => {
      alive = false
    }
  }, [])

  // remember-device resume (login flow only, once)
  useEffect(() => {
    if (!ctx || isShop || isPaid || isLogon || resumeTried.current) return
    resumeTried.current = true
    let rt = ''
    try {
      rt = localStorage.getItem('hl_rt_' + ctx.clientMac) || ''
    } catch {}
    if (!rt) {
      setTimeout(() => setBooting(false), 0)
      return
    }
    ;(async () => {
      const r = await api('/api/portal/resume', 'POST', {
        nasId: ctx.nasId,
        clientMac: ctx.clientMac,
        rememberToken: rt,
        challenge: ctx.challenge,
        userurl: ctx.userurl,
      })
      const b = r.body || {}
      if (r.ok && b.ok && b.logonUrl) {
        setHandoffUrl(String(b.logonUrl))
        setView('handoff')
        setBooting(false)
      } else if (r.ok && b.ok && b.shopReason) {
        try {
          sessionStorage.setItem('hl_pt', String(b.portalToken || ''))
          setHasPt(true)
        } catch {}
        setNeedPack(String(b.shopReason))
        setBooting(false)
      } else {
        setBooting(false)
      }
    })()
  }, [ctx, isShop, isPaid, isLogon])

  // handoff -> auto goto logon url
  useEffect(() => {
    if (view !== 'handoff' || !handoffUrl) return
    const tt = setTimeout(() => goto(handoffUrl), 1200)
    return () => clearTimeout(tt)
  }, [view, handoffUrl])

  // resend countdown (timestamp-based — no drift when tab sleeps)
  useEffect(() => {
    if (resendIn <= 0) return
    const iv = setInterval(() => {
      setResendIn(Math.max(0, Math.ceil((resendUntil.current - Date.now()) / 1000)))
    }, 250)
    return () => clearInterval(iv)
  }, [resendIn])

  // auto-fill the OTP after ~800ms (the code arrives with the API response)
  useEffect(() => {
    if (!devCode) return
    const tt = setTimeout(() => {
      const ds = devCode.replace(/\D/g, '').slice(0, 6).split('')
      if (ds.length === 6) setDigits(ds)
    }, 800)
    return () => clearTimeout(tt)
  }, [devCode])

  // ---- actions ----

  async function startOtp() {
    if (!ctx || sending) return
    setFormErr(null)
    if (!terms) {
      setFormErr('terms')
      return
    }
    const d = phone.replace(/\D/g, '')
    if (!/^01[3-9]\d{8}$/.test(d)) {
      setFormErr('phone')
      return
    }
    setSending(true)
    const r = await api('/api/portal/otp/start', 'POST', { phone: d, nasId: ctx.nasId, clientMac: ctx.clientMac, lang, acceptTerms: true })
    setSending(false)
    if (!r.ok || !r.body?.requestId) {
      const m = r.body?.message
      setFormErr(m === 'nas_not_found' ? 'nas' : m === 'terms_required' ? 'terms' : m === 'invalid_phone' ? 'phone' : 'net')
      return
    }
    setRequestId(String(r.body.requestId))
    setDevCode(String(r.body.devCode || ''))
    setMasked(maskLocal(d))
    setDigits(Array(6).fill(''))
    setOtpErr(null)
    setBlockedUntil('')
    resendUntil.current = Date.now() + 60000
    setResendIn(60)
    setView('otp')
  }

  async function resend() {
    if (!ctx || sending || resendIn > 0) return
    const d = phone.replace(/\D/g, '')
    setSending(true)
    const r = await api('/api/portal/otp/start', 'POST', { phone: d, nasId: ctx.nasId, clientMac: ctx.clientMac, lang, acceptTerms: true })
    setSending(false)
    if (r.ok && r.body?.requestId) {
      setRequestId(String(r.body.requestId))
      setDevCode(String(r.body.devCode || ''))
      setDigits(Array(6).fill(''))
      setOtpErr(null)
      resendUntil.current = Date.now() + 60000
      setResendIn(60)
    } else {
      setOtpErr('net')
    }
  }

  async function verify() {
    if (!ctx || verifying) return
    const code = digits.join('')
    if (code.length !== 6) {
      setOtpErr('code')
      return
    }
    setVerifying(true)
    setOtpErr(null)
    const r = await api('/api/portal/otp/verify', 'POST', { requestId, code, challenge: ctx.challenge, userurl: ctx.userurl })
    setVerifying(false)
    if (r.status === 403 && r.body?.message === 'blocked') {
      setOtpErr('blocked')
      setBlockedUntil(String(r.body.blockedUntil || ''))
      return
    }
    if (!r.ok || !r.body?.portalToken) {
      setOtpErr(r.ok || r.status === 400 ? 'code' : 'net')
      return
    }
    try {
      localStorage.setItem('hl_rt_' + ctx.clientMac, String(r.body.rememberToken || ''))
      sessionStorage.setItem('hl_pt', String(r.body.portalToken))
      setHasPt(true)
    } catch {}
    if (r.body.grant && r.body.logonUrl) {
      setHandoffUrl(String(r.body.logonUrl))
      setView('handoff')
    } else if (r.body.shopReason) {
      goto('#/portal/shop')
    } else {
      setNeedPack('no_grant')
      setView('login')
    }
  }

  // ---- otp box helpers ----

  function setBox(i: number, raw: string) {
    const chars = raw.replace(/\D/g, '').split('')
    if (chars.length === 0) {
      setDigits((prev) => {
        const n = [...prev]
        n[i] = ''
        return n
      })
      return
    }
    setDigits((prev) => {
      const n = [...prev]
      for (let k = 0; k < chars.length && i + k < 6; k++) n[i + k] = chars[k]
      return n
    })
    boxRefs.current[Math.min(i + chars.length, 5)]?.focus()
  }

  function onBoxKey(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      e.preventDefault()
      setDigits((prev) => {
        const n = [...prev]
        n[i - 1] = ''
        return n
      })
      boxRefs.current[i - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && i > 0) {
      boxRefs.current[i - 1]?.focus()
    } else if (e.key === 'ArrowRight' && i < 5) {
      boxRefs.current[i + 1]?.focus()
    }
  }

  function onBoxPaste(e: ClipboardEvent<HTMLInputElement>) {
    const txt = e.clipboardData.getData('text').replace(/\D/g, '')
    if (!txt) return
    e.preventDefault()
    setDigits(Array.from({ length: 6 }, (_, k) => txt[k] || ''))
    boxRefs.current[Math.min(txt.length, 5)]?.focus()
  }

  // ---- render ----

  const flowBody = (() => {
    if (booting && !needPack) {
      return (
        <div className="rounded-2xl bg-white p-5 shadow">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="mt-2 h-4 w-full" />
          <Skeleton className="mt-1 h-4 w-5/6" />
          <Skeleton className="mt-4 h-10 w-full rounded-lg" />
          <Skeleton className="mt-3 h-4 w-1/2" />
          <Skeleton className="mt-4 h-11 w-full rounded-xl" />
        </div>
      )
    }
    if (view === 'handoff') {
      return <SuccessCard t={t} />
    }
    if (view === 'otp') {
      return (
        <div className="rounded-2xl bg-white p-5 shadow">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-800"
            onClick={() => {
              setView('login')
              setOtpErr(null)
            }}
          >
            <ArrowLeft className="size-3.5" />
            {t.backLogin}
          </button>
          <h2 className="mt-3 text-lg font-bold text-stone-900">{t.otpTitle(masked)}</h2>
          <p className="mt-1 text-sm leading-relaxed text-stone-600">{t.otpSub}</p>
          <div className="mt-4 flex gap-1.5">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxRefs.current[i] = el
                }}
                value={d}
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                aria-label={'OTP ' + (i + 1)}
                onChange={(e) => setBox(i, e.target.value)}
                onKeyDown={(e) => onBoxKey(i, e)}
                onPaste={onBoxPaste}
                onFocus={(e) => e.target.select()}
                className="h-12 min-w-0 flex-1 rounded-lg border border-stone-300 bg-white text-center text-xl font-bold text-stone-900 outline-none transition-shadow focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10"
              />
            ))}
          </div>
          {otpErr === 'code' && <p className="mt-2 text-xs text-rose-600">{t.codeErr}</p>}
          {otpErr === 'net' && <p className="mt-2 text-xs text-rose-600">{t.netErr}</p>}
          {otpErr === 'blocked' && (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <div className="font-semibold">{t.blocked}</div>
              {blockedUntil && <div>{t.blockedUntil(dt(blockedUntil, lang === 'bn'))}</div>}
            </div>
          )}
          <Button
            className="mt-4 h-11 w-full rounded-xl bg-stone-900 text-base text-white hover:bg-stone-800"
            disabled={verifying || digits.join('').length !== 6}
            onClick={verify}
          >
            {verifying && <Loader2 className="size-4 animate-spin" />}
            {verifying ? t.verifying : t.verify}
          </Button>
          <Button variant="ghost" className="mt-1 w-full rounded-xl text-stone-600" disabled={sending || resendIn > 0} onClick={resend}>
            {sending && <Loader2 className="size-4 animate-spin" />}
            {!sending && resendIn <= 0 && <RefreshCw className="size-3.5" />}
            {resendIn > 0 ? t.resendIn(num(resendIn, lang)) : t.resend}
          </Button>
        </div>
      )
    }
    return (
      <div className="space-y-3">
        {brand?.notice ? (
          <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-900 shadow-sm">
            <Wifi className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <span>{brand.notice}</span>
          </div>
        ) : null}
        <div className="rounded-2xl bg-white p-5 shadow">
          <h2 className="text-xl font-bold text-stone-900">{t.connectTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">{t.connectSub}</p>
          <div className="mt-3 break-all rounded-lg bg-stone-100 px-3 py-2 font-mono text-[11px] text-stone-500">
            NAS {ctx?.nasId || '…'} · MAC {ctx?.clientMac || '…'}
          </div>
          {needPack && (
            <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
              <div className="text-sm font-semibold text-amber-900">{t.needPack}</div>
              <div className="mt-0.5 text-xs text-amber-800">{reasonMsg(needPack, lang)}</div>
              <Button size="sm" className="mt-2 h-9 w-full rounded-lg bg-stone-900 text-white hover:bg-stone-800" onClick={() => goto('#/portal/shop')}>
                {t.shopGo}
              </Button>
              {hasPt && (
                <button
                  type="button"
                  className="mt-1.5 block w-full text-center text-[11px] font-semibold text-amber-700 underline-offset-2 hover:underline"
                  onClick={() => goto('#/portal/status')}
                >
                  {t.viewStatus}
                </button>
              )}
            </div>
          )}
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="hd-phone" className="text-sm font-medium text-stone-700">
              {t.phone}
            </Label>
            <div className="flex items-center overflow-hidden rounded-lg border border-stone-300 bg-white transition-shadow focus-within:border-stone-900 focus-within:ring-2 focus-within:ring-stone-900/10">
              <span className="select-none py-2.5 pl-3 pr-1.5 text-sm font-medium text-stone-500">+88</span>
              <Input
                id="hd-phone"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={11}
                placeholder={t.phonePh}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                aria-invalid={formErr === 'phone'}
                className="h-11 flex-1 border-0 bg-transparent pl-1 text-base shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
              />
            </div>
            {formErr === 'phone' && <p className="text-xs text-rose-600">{t.phoneErr}</p>}
            {formErr === 'nas' && <p className="text-xs text-rose-600">{t.nasErr}</p>}
            {formErr === 'net' && <p className="text-xs text-rose-600">{t.netErr}</p>}
          </div>
          <div className="mt-3 flex items-start gap-2">
            <Checkbox id="hd-terms" checked={terms} onCheckedChange={(v) => setTerms(v === true)} className="mt-0.5" aria-invalid={formErr === 'terms'} />
            <Label htmlFor="hd-terms" className="cursor-pointer text-xs font-normal leading-snug text-stone-600">
              {t.terms}
            </Label>
          </div>
          {formErr === 'terms' && <p className="mt-1 text-xs text-rose-600">{t.termsErr}</p>}
          <Button className="mt-4 h-11 w-full rounded-xl bg-stone-900 text-base text-white hover:bg-stone-800" disabled={sending} onClick={startOtp}>
            {sending && <Loader2 className="size-4 animate-spin" />}
            {sending ? t.sending : t.send}
          </Button>
        </div>
      </div>
    )
  })()

  // ---- maintenance card (Admin → Settings → Portal & OTP → maintenance mode) ----
  const maintenanceCard = (
    <div className="rounded-2xl bg-white p-6 text-center shadow">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
        <AlertTriangle className="size-6" />
      </div>
      <h2 className="mt-3 text-lg font-bold text-stone-900">{t.maintenanceT}</h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">{brand?.maintenanceNote || t.maintenanceSub}</p>
      {(brand?.supportPhone || brand?.supportEmail) && (
        <div className="mt-4 rounded-xl bg-stone-50 p-3 text-xs text-stone-500">
          <div className="font-bold text-stone-700">{t.supportLbl}</div>
          {brand?.supportPhone && <div className="mt-1 font-semibold" dir="ltr">{brand.supportPhone}</div>}
          {brand?.supportEmail && <div dir="ltr">{brand.supportEmail}</div>}
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-screen flex-col bg-stone-100">
      {/* subtle top dark band */}
      <div className="h-2.5 w-full shrink-0 bg-stone-900" />
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 pb-1 pt-4 md:max-w-xl lg:max-w-2xl">
        <div className="truncate text-lg font-extrabold tracking-tight text-stone-900">
          <span className="text-emerald-600">{"///"}</span>{(brand?.brandName || 'HOTSPOT LAGBE').toUpperCase()}
        </div>
        <LangToggle lang={lang} onChange={setLang} />
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-6 pt-3 md:max-w-xl lg:max-w-2xl">
        {isLogon ? (
          <LogonView path={path} lang={lang} ctx={ctx} />
        ) : isPaid ? (
          <PaidView path={path} lang={lang} ctx={ctx} />
        ) : isShop ? (
          <ShopView lang={lang} ctx={ctx} />
        ) : isStatus ? (
          <StatusView lang={lang} ctx={ctx} />
        ) : maint ? (
          maintenanceCard
        ) : (
          flowBody
        )}
      </main>
      <footer className="mx-auto mt-auto w-full max-w-md px-4 pb-5 pt-2 text-center text-xs text-stone-500 md:max-w-xl lg:max-w-2xl">
        <button type="button" className="underline-offset-2 hover:text-stone-800 hover:underline" onClick={() => goto('#/terms')}>
          {t.termsLink}
        </button>
        <span className="mx-2 text-stone-400">·</span>
        <button type="button" className="underline-offset-2 hover:text-stone-800 hover:underline" onClick={() => goto('#/privacy')}>
          {t.privacyLink}
        </button>
        {brand?.supportPhone && (
          <>
            <span className="mx-2 text-stone-400">·</span>
            <a href={'tel:' + brand.supportPhone} className="underline-offset-2 hover:text-stone-800 hover:underline" dir="ltr">
              {brand.supportPhone}
            </a>
          </>
        )}
      </footer>
    </div>
  )
}
