'use client'

// ============================================================
// Hotspot Lagbe — Guest (user) portal app.
// Hash-routed views under #/guest:
//   '' | /start   mode chooser (earn vs get online)
//   /login        phone + OTP login (code auto-fill)
//   /home         current pack hero + 30d totals
//   /usage        14-day combined chart + packs/payments/places
//   /plans        pack shop + gateway sheet
//   /settings     account, language, host mode, logout
//   /paid?order=  payment result (polls until paid/failed)
// Any API 401 kicks back to #/guest/login.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Database,
  Gauge,
  Home,
  Languages,
  Loader2,
  LogOut,
  MapPin,
  Phone,
  Router,
  Settings,
  ShoppingBag,
  Smartphone,
  TriangleAlert,
  Wifi,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  api,
  goto,
  money,
  bytesHuman,
  mbps,
  dt,
  dur,
  bnNum,
} from '@/lib/client'
import type { ChartConfiguration } from 'chart.js'
import HDChart, { HD_COLORS } from '@/components/hd/HDChart'
import PayLogo from '@/components/hd/PayLogo'
import { gwInfo } from '@/lib/hd/gw'

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------
type Lang = 'bn' | 'en'
type GatewayId = 'bkash' | 'nagad' | 'sslcommerz'

type Me = { id: string; phoneMasked: string; lang?: string; memberSince: string }
type CurrentPack = {
  planName: string
  type: string
  startsAt: string
  expiresAt: string
  dataCapMb: number | null
  dataUsedBytes: number
  speedDownKbps: number
  speedUpKbps: number
  deviceLimit: number
  status: string
  locationName: string | null
}
type DailyPoint = { day: string; bytes: number; sessions: number }
type Grant = {
  id: string
  planName: string
  startsAt: string
  expiresAt: string
  dataCapMb: number | null
  dataUsedBytes: number
  speedDownKbps: number
  speedUpKbps: number
  deviceLimit: number
  status: 'active' | 'expired' | 'exhausted' | 'scheduled'
}
type OrderRow = {
  id: string
  planName: string
  gateway: string
  amountPoisha: number
  status: 'paid' | 'pending' | 'failed'
  createdAt: string
}
type Place = { name: string; area: string; lastAt: string }
type Dash = {
  current: CurrentPack | null
  totals: { sessions30d: number; bytes30d: number; minutes30d: number; spent30dPoisha: number }
  daily: DailyPoint[]
  grants: Grant[]
  orders: OrderRow[]
  places: Place[]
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
type Order = {
  id: string
  status: string
  planName: string
  amountPoisha: number
  gateway: string
  paidAt?: string | null
}

// ------------------------------------------------------------
// Bilingual dictionary
// ------------------------------------------------------------
const T = {
  startH1: { bn: 'আপনি কী করতে চান?', en: 'What would you like to do?' },
  earnT: { bn: 'আয় করুন', en: 'Earn' },
  earnS: { bn: 'আমি হটস্পট দিবো', en: 'I will host a hotspot' },
  netT: { bn: 'ইন্টারনেট নিন', en: 'Get online' },
  netS: { bn: 'আমি হটস্পট নিবো', en: 'I will use a hotspot' },
  netD: {
    bn: 'কাছের Hotspot Lagbe ওয়াই-ফাই থেকে ইন্টারনেট নিন, নিজের প্যাক ও ব্যবহার দেখুন।',
    en: 'Get online from a nearby Hotspot Lagbe Wi-Fi, and see your packs and usage.',
  },
  startFoot: { bn: 'মোড পরে বদলানো যায়।', en: 'You can switch modes later.' },
  loginT: { bn: 'লগইন করুন', en: 'Log in' },
  loginS: { bn: 'নিজের নম্বর দিয়ে ঢুকুন', en: 'Continue with your number' },
  phone: { bn: 'ফোন নম্বর', en: 'Phone number' },
  sendCode: { bn: 'কোড পাঠান', en: 'Send code' },
  sending: { bn: 'পাঠানো হচ্ছে…', en: 'Sending…' },
  otpT: { bn: 'কোড দিন', en: 'Enter the code' },
  otpS: { bn: 'SMS-এ আসা ৬ ডিজিটের কোড', en: 'The 6-digit code sent by SMS' },
  verify: { bn: 'যাচাই করুন', en: 'Verify' },
  verifying: { bn: 'যাচাই হচ্ছে…', en: 'Verifying…' },
  changePhone: { bn: 'নম্বর বদলান', en: 'Change number' },
  resend: { bn: 'আবার কোড পাঠান', en: 'Resend code' },
  otpLeft: { bn: 'কোডের মেয়াদ শেষ হবে', en: 'Code expires in' },
  resendInS: { bn: 'আবার পাঠান ({s} সেকেন্ড)', en: 'Resend ({s}s)' },
  demoGuest: {
    bn: '01700000002',
    en: '01700000002',
  },
  badPhone: { bn: 'সঠিক ১১ ডিজিটের নম্বর দিন', en: 'Enter a valid 11-digit number' },
  netErr: { bn: 'নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন', en: 'Network problem — please retry' },
  homeTitle: { bn: 'হটস্পট লাগবে', en: 'Hotspot Lagbe' },
  greet: { bn: 'শুভ হোক', en: 'Welcome' },
  currentPack: { bn: 'চলমান প্যাক', en: 'ACTIVE PACK' },
  live: { bn: 'চালু', en: 'Live' },
  timeLeft: { bn: 'সময় বাকি', en: 'time left' },
  dataUsed: { bn: 'ডেটা ব্যবহৃত', en: 'DATA USED' },
  unlimited: { bn: 'আনলিমিটেড', en: 'Unlimited' },
  speed: { bn: 'গতি', en: 'Speed' },
  place: { bn: 'জায়গা', en: 'Location' },
  ends: { bn: 'শেষ', en: 'Ends' },
  noPackS: { bn: '৩ ধাপে ইন্টারনেট', en: 'ONLINE IN 3 STEPS' },
  noPack: { bn: 'কোনো প্যাক নেই', en: 'No active pack' },
  step1t: { bn: 'প্যাক কিনুন', en: 'Buy a pack' },
  step1d: { bn: 'WiFi-তে থাকা জরুরি নয়', en: 'No need to be on the Wi-Fi' },
  step2t: { bn: '“Hotspot Lagbe” WiFi-তে জুড়ুন', en: 'Join a “Hotspot Lagbe” Wi-Fi' },
  step3t: { bn: 'একই নম্বর দিয়ে লগইন', en: 'Log in with the same number' },
  buyNow: { bn: 'এখনই কিনুন', en: 'Buy now' },
  last30: { bn: 'গত ৩০ দিন', en: 'Last 30 days' },
  sessions: { bn: 'সেশন', en: 'Sessions' },
  data: { bn: 'ডেটা', en: 'Data' },
  minutes: { bn: 'মিনিট', en: 'Minutes' },
  spent: { bn: 'খরচ', en: 'Spent' },
  usageT: { bn: 'ব্যবহার', en: 'Usage' },
  last14: { bn: 'গত ১৪ দিন', en: 'Last 14 days' },
  total: { bn: 'মোট', en: 'Total' },
  legendData: { bn: 'ডেটা', en: 'Data' },
  legendSess: { bn: 'সেশন', en: 'Sessions' },
  recentPacks: { bn: 'সাম্প্রতিক প্যাক', en: 'Recent packs' },
  recentPays: { bn: 'সাম্প্রতিক পেমেন্ট', en: 'Recent payments' },
  places: { bn: 'ব্যবহৃত জায়গা', en: 'Places used' },
  lastAt: { bn: 'শেষ', en: 'Last' },
  none: { bn: 'এখনো কিছু নেই', en: 'Nothing yet' },
  plansT: { bn: 'প্যাক কিনুন', en: 'Buy a pack' },
  plansNote: {
    bn: 'যেকোনো জায়গা থেকে এখনই কিনুন — Hotspot Lagbe ওয়াই-ফাইতে থাকতে হবে না। পরে যেকোনো Hotspot Lagbe ওয়াই-ফাইতে এই নম্বর দিয়ে লগইন করলেই প্যাক চালু।',
    en: 'Buy instantly from anywhere — no need to be on Hotspot Lagbe Wi-Fi. Later, just log in with this number on any Hotspot Lagbe Wi-Fi and your pack goes live.',
  },
  validity: { bn: 'মেয়াদ', en: 'Validity' },
  devices: { bn: 'টি ডিভাইস', en: 'devices' },
  buy: { bn: 'কিনুন', en: 'Buy' },
  payWith: { bn: 'পেমেন্ট মাধ্যম বাছুন', en: 'Choose payment method' },
  cancel: { bn: 'বাতিল', en: 'Cancel' },
  paidVerify: { bn: 'পেমেন্ট যাচাই হচ্ছে…', en: 'Verifying payment…' },
  paidVerifyS: {
    bn: 'এক মুহূর্ত — আপনার পেমেন্ট নিশ্চিত করা হচ্ছে',
    en: 'One moment — confirming your payment',
  },
  paidOk: { bn: 'পেমেন্ট সফল!', en: 'Payment successful!' },
  paidOkS: {
    bn: 'আপনার প্যাক কেনা হয়েছে। যেকোনো Hotspot Lagbe ওয়াই-ফাইতে যুক্ত হয়ে এই নম্বর দিয়ে লগইন করুন।',
    en: 'Your pack is purchased. Join any Hotspot Lagbe Wi-Fi and log in with this number.',
  },
  goHome: { bn: 'হোমে যান', en: 'Go home' },
  paidFail: {
    bn: 'পেমেন্ট হয়নি — কোনো টাকা কাটা হলে স্বয়ংক্রিয়ভাবে ফেরত যাবে।',
    en: 'Payment not completed — any charged amount will be refunded automatically.',
  },
  retryBuy: { bn: 'আবার চেষ্টা করুন', en: 'Try again' },
  settingsT: { bn: 'সেটিংস', en: 'Settings' },
  account: { bn: 'অ্যাকাউন্ট', en: 'Account' },
  memberSince: { bn: 'মেম্বার সিন', en: 'Member since' },
  language: { bn: 'ভাষা', en: 'Language' },
  hostMode: { bn: 'হোস্ট মোডে যান', en: 'Switch to host mode' },
  hostModeS: { bn: 'হটস্পট দিয়ে আয় করুন', en: 'Earn by hosting a hotspot' },
  logout: { bn: 'লগআউট', en: 'Log out' },
  navHome: { bn: 'হোম', en: 'Home' },
  navUsage: { bn: 'ব্যবহার', en: 'Usage' },
  navPacks: { bn: 'প্যাক', en: 'Packs' },
  navSettings: { bn: 'সেটিংস', en: 'Settings' },
  loadFail: { bn: 'তথ্য আনা যায়নি', en: 'Could not load data' },
  retry: { bn: 'আবার চেষ্টা করুন', en: 'Retry' },
  ordNotFound: { bn: 'অর্ডার পাওয়া যায়নি', en: 'Order not found' },
} as const
type TKey = keyof typeof T
const t = (lang: Lang, k: TKey): string => T[k][lang]

// ------------------------------------------------------------
// Status / gateway metadata
// ------------------------------------------------------------
const GRANT_BADGE: Record<Grant['status'], { label: Record<Lang, string>; cls: string }> = {
  active: { label: { bn: 'চালু', en: 'Active' }, cls: 'bg-emerald-100 text-emerald-700 border-transparent' },
  expired: { label: { bn: 'শেষ', en: 'Expired' }, cls: 'bg-stone-200/70 text-stone-600 border-transparent' },
  exhausted: { label: { bn: 'শেষ (ডেটা)', en: 'Out of data' }, cls: 'bg-amber-100 text-amber-700 border-transparent' },
  scheduled: { label: { bn: 'অপেক্ষমাণ', en: 'Scheduled' }, cls: 'bg-slate-200/70 text-slate-600 border-transparent' },
}
const PAY_BADGE: Record<OrderRow['status'], { label: Record<Lang, string>; cls: string }> = {
  paid: { label: { bn: 'পেমেন্ট হয়েছে', en: 'Paid' }, cls: 'bg-emerald-100 text-emerald-700 border-transparent' },
  pending: { label: { bn: 'অপেক্ষমাণ', en: 'Pending' }, cls: 'bg-amber-100 text-amber-700 border-transparent' },
  failed: { label: { bn: 'ব্যর্থ', en: 'Failed' }, cls: 'bg-rose-100 text-rose-600 border-transparent' },
}
const GW_META: {
  id: GatewayId
  label: Record<Lang, string>
  desc: Record<Lang, string>
  color: string
  cls: string
  subCls: string
}[] = [
  {
    id: 'bkash',
    label: { bn: 'bKash', en: 'bKash' },
    desc: { bn: 'বিকাশ অ্যাপ/নম্বর দিয়ে পেমেন্ট', en: 'Pay with your bKash app' },
    color: '#E2136E',
    cls: 'bg-[#E2136E] text-white hover:bg-[#ad1157]',
    subCls: 'text-white/75',
  },
  {
    id: 'nagad',
    label: { bn: 'Nagad', en: 'Nagad' },
    desc: { bn: 'নগদ অ্যাপ/নম্বর দিয়ে পেমেন্ট', en: 'Pay with your Nagad app' },
    color: '#F6921E',
    cls: 'bg-[#F6921E] text-white hover:bg-[#cf7a12]',
    subCls: 'text-white/75',
  },
  {
    id: 'sslcommerz',
    label: { bn: 'কার্ড/অন্যান্য', en: 'Card / Other' },
    desc: { bn: 'SSLCommerz গেটওয়ে', en: 'via SSLCommerz' },
    color: '#57534e',
    cls: 'bg-stone-800 text-white hover:bg-stone-900',
    subCls: 'text-white/70',
  },
]
const gwLabel = (g: string, lang: Lang): string => {
  const m = GW_META.find(x => x.id === g)
  if (m) return m.label[lang]
  return g
}

const PROTECTED = ['/home', '/usage', '/plans', '/settings']

// ------------------------------------------------------------
// Small shared pieces
// ------------------------------------------------------------

function TopBar({ lang, toggleLang }: { lang: Lang; toggleLang: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <div className="text-sm font-black tracking-tight text-stone-900">
        <span className="text-emerald-500">{"///"}</span>HOTSPOT LAGBE
      </div>
      <button
        type="button"
        onClick={toggleLang}
        className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition hover:bg-stone-50"
      >
        <Languages className="size-3.5" />
        {lang === 'bn' ? 'EN' : 'বাংলা'}
      </button>
    </div>
  )
}

function ErrCard({ lang, onRetry }: { lang: Lang; onRetry: () => void }) {
  return (
    <Card className="rounded-2xl border-0 shadow-sm ring-1 ring-stone-200/60">
      <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
        <TriangleAlert className="size-8 text-amber-500" />
        <p className="text-sm font-medium text-stone-600">{t(lang, 'loadFail')}</p>
        <Button variant="outline" size="sm" onClick={onRetry} className="rounded-xl">
          {t(lang, 'retry')}
        </Button>
      </CardContent>
    </Card>
  )
}

function PageSkeleton({ kind }: { kind: string }) {
  return (
    <div className="space-y-4 pt-2">
      <Skeleton className="h-8 w-36 rounded-lg" />
      {kind === '/home' ? (
        <>
          <Skeleton className="h-56 rounded-3xl" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-20 rounded-2xl" />
            ))}
          </div>
        </>
      ) : kind === '/usage' ? (
        <>
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </>
      ) : kind === '/plans' ? (
        <>
          <Skeleton className="h-24 rounded-2xl" />
          {[0, 1, 2].map(i => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </>
      ) : (
        <>
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </>
      )}
    </div>
  )
}

function LiveChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
      </span>
      {label}
    </span>
  )
}

function Tile({ label, value, rose }: { label: string; value: string; rose?: boolean }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/60">
      <div className={`text-xl font-extrabold ${rose ? 'text-rose-500' : 'text-stone-900'}`}>{value}</div>
      <div className="mt-0.5 text-xs font-medium text-stone-400">{label}</div>
    </div>
  )
}

// ------------------------------------------------------------
// Bottom navigation (logged in only)
// ------------------------------------------------------------
function BottomNav({ lang, path }: { lang: Lang; path: string }) {
  const rest = path.startsWith('/guest') ? path.slice('/guest'.length) : path
  const sub = rest.split('?')[0]
  const items = [
    { p: '/home', icon: Home, key: 'navHome' as TKey },
    { p: '/usage', icon: BarChart3, key: 'navUsage' as TKey },
    { p: '/plans', icon: ShoppingBag, key: 'navPacks' as TKey },
    { p: '/settings', icon: Settings, key: 'navSettings' as TKey },
  ]
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto grid max-w-md grid-cols-4 pb-[env(safe-area-inset-bottom)]">
        {items.map(it => {
          const active = sub === it.p
          const Icon = it.icon
          return (
            <button
              key={it.p}
              type="button"
              onClick={() => goto('#/guest' + it.p)}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors ${
                active ? 'text-stone-900' : 'text-stone-400 hover:text-stone-600'
              }`}
            >
              <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
              {t(lang, it.key)}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

// ------------------------------------------------------------
// Start (mode chooser)
// ------------------------------------------------------------
function StartView({ lang, toggleLang }: { lang: Lang; toggleLang: () => void }) {
  const choices = [
    {
      go: '#/owner',
      icon: 'up' as const,
      iconCls: 'bg-emerald-100 text-emerald-600',
      badgeCls: 'bg-stone-900 text-white',
      title: t(lang, 'earnT'),
      sub: t(lang, 'earnS'),
      desc: '',
    },
    {
      go: '#/guest/login',
      icon: 'down' as const,
      iconCls: 'bg-rose-100 text-rose-500',
      badgeCls: 'bg-stone-900 text-white',
      title: t(lang, 'netT'),
      sub: t(lang, 'netS'),
      desc: t(lang, 'netD'),
    },
  ]
  return (
    <div className="flex min-h-[calc(100vh-92px)] flex-col pt-2">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleLang}
          className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition hover:bg-stone-50"
        >
          <Languages className="size-3.5" />
          {lang === 'bn' ? 'EN' : 'বাংলা'}
        </button>
      </div>
      <div className="mt-16 text-center">
        <div className="text-3xl font-black tracking-tight text-stone-900">
          <span className="text-emerald-500">{"///"}</span>HOTSPOT LAGBE
        </div>
        <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-stone-400">
          Community WiFi
        </div>
      </div>
      <h1 className="mt-14 text-3xl font-bold tracking-tight text-stone-900">{t(lang, 'startH1')}</h1>
      <div className="mt-5 space-y-3">
        {choices.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => goto(c.go)}
            className="flex w-full items-center gap-4 rounded-2xl bg-white p-5 text-left shadow-sm ring-1 ring-stone-200/60 transition active:scale-[0.99]"
          >
            <span className={`relative flex size-12 shrink-0 items-center justify-center rounded-2xl ${c.iconCls}`}>
              <Wifi className="size-6" />
              <span
                className={`absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full ring-2 ring-white ${c.badgeCls}`}
              >
                {c.icon === 'up' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold text-stone-900">{c.title}</span>
              <span className="mt-0.5 block text-sm font-medium text-stone-500">{c.sub}</span>
              {c.desc && <span className="mt-1 block text-xs leading-snug text-stone-400">{c.desc}</span>}
            </span>
            <ChevronRight className="size-5 shrink-0 text-stone-300" />
          </button>
        ))}
      </div>
      <p className="mt-8 text-center text-xs font-medium text-stone-400">{t(lang, 'startFoot')}</p>
      <div className="mt-auto pt-10 text-center text-[10px] font-medium text-stone-300">© Hotspot Lagbe</div>
    </div>
  )
}

// ------------------------------------------------------------
// Login (phone -> OTP with devCode auto-fill)
// ------------------------------------------------------------
function LoginView({
  lang,
  toggleLang,
  onVerified,
}: {
  lang: Lang
  toggleLang: () => void
  onVerified: (me: Me) => void
}) {
  const [phone, setPhone] = useState('')
  const [stage, setStage] = useState<'phone' | 'otp'>('phone')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [requestId, setRequestId] = useState('')
  const [code, setCode] = useState('')
  const [resendIn, setResendIn] = useState(0)
  const [otpLeft, setOtpLeft] = useState(0)
  const resendUntil = useRef(0)
  const otpUntil = useRef(0)
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])
  const aliveRef = useRef(true)
  useEffect(() => {
    return () => {
      aliveRef.current = false
    }
  }, [])

  // timestamp-based countdowns — stay accurate even if the tab sleeps
  useEffect(() => {
    const iv = setInterval(() => {
      setResendIn(Math.max(0, Math.ceil((resendUntil.current - Date.now()) / 1000)))
      setOtpLeft(Math.max(0, Math.ceil((otpUntil.current - Date.now()) / 1000)))
    }, 500)
    return () => clearInterval(iv)
  }, [])

  const validPhone = phone.length === 11 && phone.startsWith('01')

  async function sendCode() {
    if (!validPhone || busy) return
    setBusy(true)
    setErr('')
    const r = await api<{ requestId: string; expiresInSec: number; devCode?: string }>(
      '/api/user/auth/otp/start',
      'POST',
      { phone, lang }
    )
    if (!aliveRef.current) return
    setBusy(false)
    if (r.ok && r.body?.requestId) {
      setRequestId(r.body.requestId)
      setStage('otp')
      setCode('')
      const dc = r.body.devCode || ''
      const ttl = r.body.expiresInSec || 300
      resendUntil.current = Date.now() + 60000
      otpUntil.current = Date.now() + ttl * 1000
      setResendIn(60)
      setOtpLeft(ttl)
      if (dc) {
        // OTP auto-fill (the code arrives with the API response in this build)
        setTimeout(() => {
          if (!aliveRef.current) return
          setCode(dc.slice(0, 6))
          otpRefs.current[5]?.focus()
        }, 800)
      } else {
        setTimeout(() => otpRefs.current[0]?.focus(), 50)
      }
    } else if (r.status === 400) {
      setErr(t(lang, 'badPhone'))
    } else {
      setErr(t(lang, 'netErr'))
    }
  }

  async function verify() {
    if (code.length < 6 || busy) return
    setBusy(true)
    setErr('')
    const r = await api<{ user: Me; message?: string }>('/api/user/auth/otp/verify', 'POST', {
      requestId,
      code,
      lang,
    })
    if (!aliveRef.current) return
    setBusy(false)
    if (r.ok && r.body?.user) {
      onVerified(r.body.user)
      goto('#/guest/home')
    } else {
      setErr(r.body?.message || t(lang, 'netErr'))
    }
  }

  return (
    <div className="pt-2">
      <TopBar lang={lang} toggleLang={toggleLang} />
      <div className="mt-8">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">{t(lang, 'loginT')}</h1>
        <p className="mt-1 text-sm text-stone-500">{t(lang, 'loginS')}</p>
      </div>

      {stage === 'phone' ? (
        <div className="mt-6">
          <div className="space-y-1.5">
            <Label htmlFor="hd-phone" className="text-xs font-semibold text-stone-500">
              {t(lang, 'phone')}
            </Label>
            <div className="flex items-stretch overflow-hidden rounded-xl border border-stone-200 bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/25">
              <span className="flex items-center border-r border-stone-200 bg-slate-100 px-3 text-sm font-bold text-stone-500">
                +88
              </span>
              <Input
                id="hd-phone"
                value={phone}
                onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder="01XXXXXXXXX"
                inputMode="tel"
                autoComplete="tel-national"
                className="h-11 rounded-none border-0 shadow-none focus-visible:border-0 focus-visible:ring-0"
              />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2" dir="ltr">
            <button
              type="button"
              onClick={() => setPhone('01700000002')}
              className="rounded-full bg-stone-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-stone-600 hover:bg-stone-200"
            >
              {t(lang, 'demoGuest')}
            </button>
          </div>
          <Button
            disabled={!validPhone || busy}
            onClick={sendCode}
            className="mt-4 h-11 w-full rounded-xl bg-stone-900 text-base font-semibold text-white hover:bg-stone-800"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? t(lang, 'sending') : t(lang, 'sendCode')}
          </Button>
          {err && <p className="mt-3 text-xs font-medium text-rose-600">{err}</p>}
        </div>
      ) : (
        <div className="mt-6">
          <h2 className="text-lg font-bold text-stone-900">{t(lang, 'otpT')}</h2>
          <p className="mt-1 text-sm text-stone-500">
            {t(lang, 'otpS')} · <span className="font-semibold text-stone-700">+88{phone}</span>
          </p>
          <div className="mt-4 flex justify-between gap-1.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <input
                key={i}
                ref={el => {
                  otpRefs.current[i] = el
                }}
                value={code[i] ?? ''}
                inputMode="numeric"
                autoComplete="one-time-code"
                className="h-12 w-full min-w-0 rounded-xl border border-stone-200 bg-white text-center text-lg font-bold text-stone-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/25"
                onChange={e => {
                  const v = e.target.value.replace(/\D/g, '')
                  const chars = code.split('')
                  if (!v) {
                    chars[i] = ''
                    setCode(chars.join(''))
                    return
                  }
                  for (let j = 0; j < v.length && i + j < 6; j++) chars[i + j] = v[j]
                  setCode(chars.join('').slice(0, 6))
                  otpRefs.current[Math.min(i + v.length, 5)]?.focus()
                }}
                onKeyDown={e => {
                  if (e.key === 'Backspace' && !code[i] && i > 0) {
                    e.preventDefault()
                    const chars = code.split('')
                    chars[i - 1] = ''
                    setCode(chars.join(''))
                    otpRefs.current[i - 1]?.focus()
                  }
                }}
                onPaste={e => {
                  e.preventDefault()
                  const p = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
                  if (!p) return
                  setCode(p)
                  otpRefs.current[Math.min(p.length, 5)]?.focus()
                }}
              />
            ))}
          </div>
          {stage === 'otp' && otpLeft > 0 && (
            <p className="mt-1.5 text-[11px] font-semibold text-stone-500">
              {t(lang, 'otpLeft')}{' '}
              <span className="font-mono text-stone-800">
                {lang === 'bn'
                  ? bnNum(`${String(Math.floor(otpLeft / 60)).padStart(2, '0')}:${String(otpLeft % 60).padStart(2, '0')}`)
                  : `${String(Math.floor(otpLeft / 60)).padStart(2, '0')}:${String(otpLeft % 60).padStart(2, '0')}`}
              </span>
            </p>
          )}
          <Button
            disabled={code.length < 6 || busy}
            onClick={verify}
            className="mt-4 h-11 w-full rounded-xl bg-stone-900 text-base font-semibold text-white hover:bg-stone-800"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? t(lang, 'verifying') : t(lang, 'verify')}
          </Button>
          <div className="mt-3 flex items-center justify-between text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setStage('phone')
                setCode('')
                setErr('')
              }}
              className="text-stone-500 underline-offset-2 hover:underline"
            >
              {t(lang, 'changePhone')}
            </button>
            <button
              type="button"
              onClick={sendCode}
              disabled={busy || resendIn > 0}
              className="text-emerald-600 underline-offset-2 hover:underline disabled:opacity-50"
            >
              {resendIn > 0 ? t(lang, 'resendInS').replace('{s}', bnNum(resendIn)) : t(lang, 'resend')}
            </button>
          </div>
          {err && <p className="mt-3 text-xs font-medium text-rose-600">{err}</p>}
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Home (current pack hero + 30d totals)
// ------------------------------------------------------------
function TimeRing({ lang, minutesLeft, pct }: { lang: Lang; minutesLeft: number; pct: number }) {
  const R = 52
  const CIRC = 2 * Math.PI * R
  const p = Math.max(0, Math.min(1, pct))
  return (
    <div className="relative size-32 shrink-0">
      <svg viewBox="0 0 120 120" className="size-32 -rotate-90">
        <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="9" />
        <circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          stroke="#10b981"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(CIRC * p).toFixed(1)} ${CIRC.toFixed(1)}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
        <div className="text-sm font-bold leading-tight text-white">{dur(minutesLeft, lang === 'bn')}</div>
        <div className="mt-0.5 text-[10px] font-medium text-white/50">{t(lang, 'timeLeft')}</div>
      </div>
    </div>
  )
}

function HomeView({ lang, me, toggleLang }: { lang: Lang; me: Me; toggleLang: () => void }) {
  const bn = lang === 'bn'
  const num = (n: number) => (bn ? bnNum(n) : String(n))
  const [dash, setDash] = useState<Dash | null>(null)
  const [state, setState] = useState<'loading' | 'err' | 'ok'>('loading')
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    setState('loading')
    const r = await api<{ dashboard: Dash }>('/api/user/dashboard')
    if (r.status === 401) {
      goto('#/guest/login')
      return
    }
    if (r.ok && r.body?.dashboard) {
      setDash(r.body.dashboard)
      setState('ok')
    } else {
      setState('err')
    }
  }, [])

  useEffect(() => {
    const tm = setTimeout(load, 0)
    return () => clearTimeout(tm)
  }, [load])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])

  const cur = dash?.current ?? null
  let minutesLeft = 0
  let pct = 0
  let pctData = 0
  if (cur) {
    const exp = new Date(cur.expiresAt).getTime()
    const st = new Date(cur.startsAt).getTime()
    if (!Number.isNaN(exp)) {
      minutesLeft = Math.max(0, Math.round((exp - now) / 60000))
      const totalMin = Number.isNaN(st) ? 1 : Math.max(1, Math.round((exp - st) / 60000))
      pct = minutesLeft / totalMin
    }
    if (cur.dataCapMb != null && cur.dataCapMb > 0) {
      pctData = (cur.dataUsedBytes / (cur.dataCapMb * 1048576)) * 100
    }
  }

  const tot = dash?.totals

  return (
    <div className="space-y-5 pt-2">
      <TopBar lang={lang} toggleLang={toggleLang} />
      <div className="mt-1">
        <h1 className="text-2xl font-black tracking-tight text-stone-900">{t(lang, 'homeTitle')}</h1>
        <p className="mt-0.5 text-sm text-stone-500">
          {t(lang, 'greet')} · <span className="font-semibold text-stone-700">{me.phoneMasked}</span>
        </p>
      </div>

      {state === 'loading' ? (
        <>
          <Skeleton className="h-56 rounded-3xl" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-20 rounded-2xl" />
            ))}
          </div>
        </>
      ) : state === 'err' ? (
        <ErrCard lang={lang} onRetry={load} />
      ) : (
        <>
          {cur ? (
            <div className="rounded-3xl bg-stone-950 p-5 shadow-lg shadow-stone-900/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-400">
                  {t(lang, 'currentPack')}
                </span>
                <LiveChip label={t(lang, 'live')} />
              </div>
              <h2 className="mt-1.5 text-2xl font-bold text-white">{cur.planName}</h2>
              <div className="mt-4 flex items-center gap-5">
                <TimeRing lang={lang} minutesLeft={minutesLeft} pct={pct} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-white/50">
                    {t(lang, 'dataUsed')}
                  </div>
                  {cur.dataCapMb != null ? (
                    <>
                      <div className="mt-0.5 text-lg font-bold leading-tight text-white">
                        <span className="text-emerald-400">{bytesHuman(cur.dataUsedBytes)}</span>
                        <span className="text-sm font-medium text-white/45">
                          {' '}
                          / {bytesHuman(cur.dataCapMb * 1048576)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.min(100, pctData)}%` }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="mt-0.5 text-lg font-bold text-emerald-400">
                      {bytesHuman(cur.dataUsedBytes)}
                      <span className="text-sm font-medium text-white/50"> · {t(lang, 'unlimited')}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-white/55">
                    <Gauge className="size-3.5" />
                    {t(lang, 'speed')}
                  </span>
                  <span className="font-semibold text-white">
                    ↓ {mbps(cur.speedDownKbps)} · ↑ {mbps(cur.speedUpKbps)} Mbps
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-white/55">
                    <MapPin className="size-3.5" />
                    {t(lang, 'place')}
                  </span>
                  <span className="max-w-[60%] truncate font-semibold text-white">
                    {cur.locationName || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-white/55">
                    <Clock3 className="size-3.5" />
                    {t(lang, 'ends')}
                  </span>
                  <span className="font-semibold text-white">{dt(cur.expiresAt, bn)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl bg-stone-950 p-5 shadow-lg shadow-stone-900/10">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">
                {t(lang, 'noPackS')}
              </span>
              <h2 className="mt-1.5 text-2xl font-bold text-white">{t(lang, 'noPack')}</h2>
              <div className="mt-4 space-y-3">
                {[
                  { title: t(lang, 'step1t'), desc: t(lang, 'step1d') },
                  { title: t(lang, 'step2t'), desc: '' },
                  { title: t(lang, 'step3t'), desc: '' },
                ].map((s, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-400">
                      {num(i + 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">{s.title}</div>
                      {s.desc && <div className="mt-0.5 text-xs text-white/55">{s.desc}</div>}
                    </div>
                  </div>
                ))}
              </div>
              <Button
                onClick={() => goto('#/guest/plans')}
                className="mt-5 h-11 w-full rounded-xl bg-emerald-500 text-base font-bold text-stone-950 hover:bg-emerald-400"
              >
                {t(lang, 'buyNow')}
              </Button>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-sm font-bold text-stone-500">{t(lang, 'last30')}</h3>
            <div className="grid grid-cols-2 gap-3">
              <Tile label={t(lang, 'sessions')} value={tot ? num(tot.sessions30d) : '—'} />
              <Tile label={t(lang, 'data')} value={tot ? bytesHuman(tot.bytes30d) : '—'} />
              <Tile label={t(lang, 'minutes')} value={tot ? num(tot.minutes30d) : '—'} />
              <Tile label={t(lang, 'spent')} value={tot ? money(tot.spent30dPoisha, bn) : '—'} rose />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Usage (14-day chart + packs + payments + places)
// ------------------------------------------------------------
function Chart14({ lang, daily }: { lang: Lang; daily: DailyPoint[] }) {
  const bn = lang === 'bn'
  const loc = (v: unknown) => (bn ? bnNum(String(v)) : String(v))
  const config: ChartConfiguration = {
    type: 'bar',
    data: {
      labels: daily.map(d => d.day),
      datasets: [
        {
          type: 'bar' as const,
          label: t(lang, 'legendData') + ' (MB)',
          data: daily.map(d => Math.round(d.bytes / 1048576)),
          backgroundColor: 'rgba(16,185,129,0.85)',
          borderRadius: 4,
          maxBarThickness: 14,
          yAxisID: 'y',
          order: 2,
        },
        {
          type: 'line' as const,
          label: t(lang, 'legendSess'),
          data: daily.map(d => d.sessions),
          borderColor: HD_COLORS.rose,
          backgroundColor: '#ffffff',
          pointRadius: 2.5,
          pointBorderWidth: 1.6,
          borderWidth: 2,
          tension: 0.35,
          yAxisID: 'y1',
          order: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#57534e', boxWidth: 12, boxHeight: 12, font: { family: "'Noto Serif Bangla', Georgia, serif", size: 11 } },
        },
        tooltip: {
          backgroundColor: 'rgba(28,25,23,0.94)',
          padding: 10,
          cornerRadius: 10,
          titleFont: { family: "'Noto Serif Bangla', Georgia, serif", size: 12 },
          bodyFont: { family: "'Noto Serif Bangla', Georgia, serif", size: 12 },
          callbacks: {
            title: (items: any[]) => items.map(i => loc(i.label)),
            label: (ctx: any) => {
              const v = Number(ctx.parsed.y ?? 0)
              if (ctx.dataset.type === 'line') return ' ' + loc(v) + ' ' + t(lang, 'legendSess')
              return ' ' + loc(v) + ' MB (' + bytesHuman(v * 1048576) + ')'
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: '#e7e5e4' },
          ticks: { color: '#78716c', maxRotation: 0, autoSkip: true, maxTicksLimit: 5, font: { size: 10 } },
        },
        y: {
          beginAtZero: true,
          position: 'left' as const,
          grid: { color: '#f0eeeb' },
          border: { display: false },
          ticks: { color: '#10b981', maxTicksLimit: 5, font: { size: 10 }, callback: (v: unknown) => loc(v) },
          title: { display: false },
        },
        y1: {
          beginAtZero: true,
          position: 'right' as const,
          grid: { drawOnChartArea: false },
          border: { display: false },
          ticks: { color: '#f43f5e', precision: 0, maxTicksLimit: 5, font: { size: 10 }, callback: (v: unknown) => loc(v) },
        },
      },
    },
  }

  return (
    <div>
      <HDChart config={config} height={210} ariaLabel={t(lang, 'legendData')} />
    </div>
  )
}

function UsageView({ lang, toggleLang }: { lang: Lang; toggleLang: () => void }) {
  const bn = lang === 'bn'
  const [dash, setDash] = useState<Dash | null>(null)
  const [state, setState] = useState<'loading' | 'err' | 'ok'>('loading')

  const load = useCallback(async () => {
    setState('loading')
    const r = await api<{ dashboard: Dash }>('/api/user/dashboard')
    if (r.status === 401) {
      goto('#/guest/login')
      return
    }
    if (r.ok && r.body?.dashboard) {
      setDash(r.body.dashboard)
      setState('ok')
    } else {
      setState('err')
    }
  }, [])

  useEffect(() => {
    const tm = setTimeout(load, 0)
    return () => clearTimeout(tm)
  }, [load])

  const totalBytes = dash?.daily.reduce((s, d) => s + d.bytes, 0) ?? 0

  return (
    <div className="space-y-4 pt-2">
      <TopBar lang={lang} toggleLang={toggleLang} />
      <div className="mt-1">
        <h1 className="text-2xl font-black tracking-tight text-stone-900">{t(lang, 'usageT')}</h1>
      </div>

      {state === 'loading' ? (
        <>
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </>
      ) : state === 'err' ? (
        <ErrCard lang={lang} onRetry={load} />
      ) : dash ? (
        <>
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/60">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-bold text-stone-700">{t(lang, 'last14')}</h3>
              <span className="text-xs font-semibold text-stone-400">
                {t(lang, 'total')} {bytesHuman(totalBytes)}
              </span>
            </div>
            <div className="mt-3">
              <Chart14 lang={lang} daily={dash.daily} />
            </div>
          </div>

          <div className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/60">
            <div className="px-4 pt-4">
              <h3 className="text-sm font-bold text-stone-700">{t(lang, 'recentPacks')}</h3>
            </div>
            {dash.grants.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs font-medium text-stone-400">{t(lang, 'none')}</p>
            ) : (
              <div className="mt-2 divide-y divide-stone-100 pb-1">
                {dash.grants.map(g => {
                  const gb = GRANT_BADGE[g.status] ?? GRANT_BADGE.expired
                  return (
                    <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-stone-800">{g.planName}</div>
                        <div className="mt-0.5 text-xs text-stone-400">
                          {dt(g.startsAt, bn)} – {dt(g.expiresAt, bn)}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-stone-500">
                          {bytesHuman(g.dataUsedBytes)}
                          {g.dataCapMb != null ? ` / ${bytesHuman(g.dataCapMb * 1048576)}` : ''}
                        </div>
                      </div>
                      <Badge className={gb.cls}>{gb.label[lang]}</Badge>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/60">
            <div className="px-4 pt-4">
              <h3 className="text-sm font-bold text-stone-700">{t(lang, 'recentPays')}</h3>
            </div>
            {dash.orders.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs font-medium text-stone-400">{t(lang, 'none')}</p>
            ) : (
              <div className="mt-2 divide-y divide-stone-100 pb-1">
                {dash.orders.map(o => {
                  const pb = PAY_BADGE[o.status] ?? PAY_BADGE.pending
                  return (
                    <div key={o.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-stone-800">{o.planName}</div>
                        <div className="mt-0.5 text-xs text-stone-400">
                          {dt(o.createdAt, bn)} · {gwLabel(o.gateway, lang)}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-bold text-rose-500">{money(o.amountPoisha, bn)}</span>
                        <Badge className={pb.cls}>{pb.label[lang]}</Badge>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/60">
            <div className="px-4 pt-4">
              <h3 className="text-sm font-bold text-stone-700">{t(lang, 'places')}</h3>
            </div>
            {dash.places.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs font-medium text-stone-400">{t(lang, 'none')}</p>
            ) : (
              <div className="mt-2 divide-y divide-stone-100 pb-1">
                {dash.places.map((p, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-stone-500">
                      <MapPin className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-stone-800">{p.name}</div>
                      <div className="truncate text-xs text-stone-400">{p.area}</div>
                    </div>
                    <div className="shrink-0 text-right text-[11px] font-medium text-stone-400">
                      {t(lang, 'lastAt')}: {dt(p.lastAt, bn)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  )
}

// ------------------------------------------------------------
// Plans (shop + gateway sheet)
// ------------------------------------------------------------
function PlansView({ lang, toggleLang }: { lang: Lang; toggleLang: () => void }) {
  const bn = lang === 'bn'
  const num = (n: number) => (bn ? bnNum(n) : String(n))
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [gateways, setGateways] = useState<GatewayId[]>([])
  const [state, setState] = useState<'loading' | 'err' | 'ok'>('loading')
  const [sel, setSel] = useState<Plan | null>(null)
  const [busyGw, setBusyGw] = useState<GatewayId | ''>('')
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    setState('loading')
    const [rp, rg] = await Promise.all([
      api<{ plans: Plan[] }>('/api/user/plans'),
      api<{ gateways: GatewayId[] }>('/api/user/gateways'),
    ])
    if (rp.status === 401) {
      goto('#/guest/login')
      return
    }
    if (rp.ok && rp.body?.plans) {
      setPlans(rp.body.plans)
      if (rg.ok && Array.isArray(rg.body?.gateways)) setGateways(rg.body.gateways)
      setState('ok')
    } else {
      setState('err')
    }
  }, [])

  useEffect(() => {
    const tm = setTimeout(load, 0)
    return () => clearTimeout(tm)
  }, [load])

  async function buy(planId: string, gw: GatewayId) {
    if (busyGw) return
    setBusyGw(gw)
    setErr('')
    const r = await api<{ orderId: string; redirectUrl: string; message?: string }>('/api/user/buy', 'POST', {
      planId,
      gateway: gw,
    })
    if (r.status === 401) {
      goto('#/guest/login')
      return
    }
    if (r.ok && r.body?.redirectUrl && r.body?.orderId) {
      goto(
        r.body.redirectUrl +
          '?g=' +
          gw +
          '&back=' +
          encodeURIComponent('#/guest/paid?order=' + r.body.orderId)
      )
      return
    }
    setBusyGw('')
    setErr(r.body?.message || t(lang, 'netErr'))
  }

  const gwOptions = useMemo(() => {
    const ids = gateways.length ? gateways : GW_META.map(g => g.id as GatewayId)
    return ids.map(id => {
      const meta = GW_META.find(g => g.id === id)
      if (meta) return meta
      const info = gwInfo(id)
      return {
        id: id as GatewayId,
        label: { bn: info.bn, en: info.en } as const,
        desc: {
          bn: info.kind === 'card' ? 'SSLCommerz গেটওয়ে' : 'মোবাইল ওয়ালেট দিয়ে পেমেন্ট',
          en: info.kind === 'card' ? 'via SSLCommerz' : 'Pay with your mobile wallet',
        } as const,
        color: info.color,
        cls: info.kind === 'sandbox'
          ? 'border-2 border-amber-500 bg-white text-amber-700 hover:bg-amber-50'
          : 'bg-stone-800 text-white hover:bg-stone-900',
        subCls: info.kind === 'sandbox' ? 'text-stone-400' : 'text-white/70',
      }
    })
  }, [gateways])

  return (
    <div className="space-y-4 pt-2">
      <TopBar lang={lang} toggleLang={toggleLang} />
      <div className="mt-1">
        <h1 className="text-2xl font-black tracking-tight text-stone-900">{t(lang, 'plansT')}</h1>
        <p className="mt-1 text-xs leading-snug text-stone-500">{t(lang, 'plansNote')}</p>
      </div>

      {state === 'loading' ? (
        <>
          {[0, 1, 2].map(i => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </>
      ) : state === 'err' ? (
        <ErrCard lang={lang} onRetry={load} />
      ) : (
        <>
          <div className="space-y-4 sm:grid sm:grid-cols-2 sm:items-start sm:gap-4 sm:space-y-0">
          {(plans ?? []).map(p => (
            <div key={p.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200/60">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold text-stone-900">{bn ? p.nameBn : p.nameEn}</h3>
                <div className="text-2xl font-extrabold leading-none text-rose-500">
                  {money(p.pricePoisha, bn)}
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-stone-600">
                <li className="flex items-center gap-2">
                  <Clock3 className="size-4 shrink-0 text-emerald-600" />
                  <span className="text-stone-400">{t(lang, 'validity')}</span>
                  <span className="font-semibold text-stone-800">{dur(p.durationMinutes, bn)}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Gauge className="size-4 shrink-0 text-emerald-600" />
                  <span className="text-stone-400">{t(lang, 'speed')}</span>
                  <span className="font-semibold text-stone-800">
                    ↓ {mbps(p.speedDownKbps)} · ↑ {mbps(p.speedUpKbps)} Mbps
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Database className="size-4 shrink-0 text-emerald-600" />
                  <span className="text-stone-400">{t(lang, 'data')}</span>
                  <span className="font-semibold text-stone-800">
                    {p.dataCapMb != null ? bytesHuman(p.dataCapMb * 1048576) : t(lang, 'unlimited')}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Smartphone className="size-4 shrink-0 text-emerald-600" />
                  <span className="font-semibold text-stone-800">
                    {num(p.deviceLimit)} {t(lang, 'devices')}
                  </span>
                </li>
              </ul>
              <Button
                onClick={() => setSel(p)}
                className="mt-4 h-10 w-full rounded-xl bg-stone-900 text-sm font-semibold text-white hover:bg-stone-800"
              >
                {t(lang, 'buy')} · {money(p.pricePoisha, bn)}
              </Button>
            </div>
          ))}
          {plans && plans.length === 0 && (
            <p className="py-10 text-center text-sm font-medium text-stone-400">{t(lang, 'none')}</p>
          )}
          </div>
        </>
      )}

      <Sheet open={!!sel} onOpenChange={o => !o && setSel(null)}>
        <SheetContent side="bottom" className="mx-auto max-w-md rounded-t-3xl border-stone-200 bg-white p-0">
          <div className="p-5 pt-2">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-200" />
            <SheetTitle className="text-base font-bold text-stone-900">{t(lang, 'payWith')}</SheetTitle>
            <SheetDescription className="mt-0.5 text-xs font-medium text-stone-400">
              {sel ? `${bn ? sel.nameBn : sel.nameEn} · ${money(sel.pricePoisha, bn)}` : ''}
            </SheetDescription>
            <div className="mt-4 space-y-2.5">
              {gwOptions.map(gw => (
                <button
                  key={gw.id}
                  type="button"
                  disabled={!!busyGw}
                  onClick={() => sel && buy(sel.id, gw.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition active:scale-[0.99] disabled:opacity-60 ${gw.cls}`}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center">
                    <PayLogo logo={gwInfo(gw.id).logo} label={gw.label[lang]} color={gw.color} size="sm" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{gw.label[lang]}</span>
                    <span className={`block text-[11px] ${gw.subCls}`}>{gw.desc[lang]}</span>
                  </span>
                  {busyGw === gw.id ? (
                    <Loader2 className="size-4 shrink-0 animate-spin" />
                  ) : (
                    <ChevronRight className="size-4 shrink-0 opacity-70" />
                  )}
                </button>
              ))}
            </div>
            {err && <p className="mt-3 text-xs font-medium text-rose-600">{err}</p>}
            <button
              type="button"
              onClick={() => setSel(null)}
              className="mt-3 w-full py-2 text-center text-xs font-semibold text-stone-400 hover:text-stone-600"
            >
              {t(lang, 'cancel')}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

// ------------------------------------------------------------
// Paid (payment result, polls order status)
// ------------------------------------------------------------
function PaidView({ lang, orderId, toggleLang }: { lang: Lang; orderId: string; toggleLang: () => void }) {
  const bn = lang === 'bn'
  const [order, setOrder] = useState<Order | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!orderId) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const tick = async () => {
      const r = await api<{ order: Order }>(`/api/user/orders/${orderId}`)
      if (!alive) return
      if (r.status === 401) {
        goto('#/guest/login')
        return
      }
      if (r.ok && r.body?.order) {
        setOrder(r.body.order)
        setFailed(false)
        if (r.body.order.status === 'pending') timer = setTimeout(tick, 2000)
      } else {
        setFailed(true)
        timer = setTimeout(tick, 2500)
      }
    }
    tick()
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [orderId])

  const summary = order ? (
    <div className="mt-4 w-full rounded-xl bg-stone-50 px-4 py-3 text-left">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-stone-700">{order.planName}</span>
        <span className="font-bold text-rose-500">{money(order.amountPoisha, bn)}</span>
      </div>
      <div className="mt-0.5 text-[11px] font-medium text-stone-400">{gwLabel(order.gateway, lang)}</div>
    </div>
  ) : null

  return (
    <div className="space-y-4 pt-2">
      <TopBar lang={lang} toggleLang={toggleLang} />
      <div className="mt-6">
        {!orderId ? (
          <Card className="rounded-2xl border-0 shadow-sm ring-1 ring-stone-200/60">
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <XCircle className="size-12 text-rose-500" />
              <p className="text-sm font-semibold text-stone-700">{t(lang, 'ordNotFound')}</p>
              <Button
                onClick={() => goto('#/guest/home')}
                className="mt-2 h-10 w-full rounded-xl bg-stone-900 font-semibold text-white hover:bg-stone-800"
              >
                {t(lang, 'goHome')}
              </Button>
            </CardContent>
          </Card>
        ) : !order && !failed ? (
          <Card className="rounded-2xl border-0 shadow-sm ring-1 ring-stone-200/60">
            <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
              <span className="relative flex size-14 items-center justify-center">
                <span className="absolute h-14 w-14 animate-ping rounded-full bg-emerald-200/70" />
                <Loader2 className="relative size-8 animate-spin text-emerald-500" />
              </span>
              <div>
                <p className="text-base font-bold text-stone-900">{t(lang, 'paidVerify')}</p>
                <p className="mt-1 text-xs font-medium text-stone-400">{t(lang, 'paidVerifyS')}</p>
              </div>
            </CardContent>
          </Card>
        ) : order && order.status === 'paid' ? (
          <Card className="rounded-2xl border-0 shadow-sm ring-1 ring-stone-200/60">
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <CheckCircle2 className="size-14 text-emerald-500" />
              <p className="text-lg font-bold text-stone-900">{t(lang, 'paidOk')}</p>
              <p className="text-sm leading-snug text-stone-500">{t(lang, 'paidOkS')}</p>
              {summary}
              <Button
                onClick={() => goto('#/guest/home')}
                className="mt-2 h-11 w-full rounded-xl bg-emerald-500 text-base font-bold text-stone-950 hover:bg-emerald-400"
              >
                {t(lang, 'goHome')}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="rounded-2xl border-0 shadow-sm ring-1 ring-stone-200/60">
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <XCircle className="size-14 text-rose-500" />
              <p className="text-sm leading-snug text-stone-600">{t(lang, 'paidFail')}</p>
              {summary}
              <Button
                onClick={() => goto('#/guest/plans')}
                className="mt-2 h-10 w-full rounded-xl bg-stone-900 font-semibold text-white hover:bg-stone-800"
              >
                {t(lang, 'retryBuy')}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------
// Settings
// ------------------------------------------------------------
function SettingsView({
  lang,
  me,
  setMe,
  changeLang,
  toggleLang,
}: {
  lang: Lang
  me: Me
  setMe: (me: Me | null) => void
  changeLang: (l: Lang) => void
  toggleLang: () => void
}) {
  const bn = lang === 'bn'
  const [busy, setBusy] = useState(false)

  async function doLogout() {
    if (busy) return
    setBusy(true)
    await api('/api/user/auth/logout', 'POST')
    setMe(null)
    goto('#/guest')
  }

  return (
    <div className="space-y-4 pt-2">
      <TopBar lang={lang} toggleLang={toggleLang} />
      <div className="mt-1">
        <h1 className="text-2xl font-black tracking-tight text-stone-900">{t(lang, 'settingsT')}</h1>
      </div>

      <div className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/60">
        <div className="px-4 pt-4 pb-1">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">
            {t(lang, 'account')}
          </h3>
        </div>
        <div className="flex items-center justify-between px-4 py-3.5">
          <span className="flex items-center gap-2 text-sm font-medium text-stone-500">
            <Phone className="size-4" />
            {t(lang, 'phone')}
          </span>
          <span className="text-sm font-bold text-stone-800">{me.phoneMasked}</span>
        </div>
        <Separator className="bg-stone-100" />
        <div className="flex items-center justify-between px-4 py-3.5">
          <span className="flex items-center gap-2 text-sm font-medium text-stone-500">
            <CalendarDays className="size-4" />
            {t(lang, 'memberSince')}
          </span>
          <span className="text-sm font-bold text-stone-800">{dt(me.memberSince, bn)}</span>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/60">
        <div className="text-sm font-bold text-stone-700">{t(lang, 'language')}</div>
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
          {(['bn', 'en'] as Lang[]).map(l => (
            <button
              key={l}
              type="button"
              onClick={() => changeLang(l)}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                lang === l ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
              }`}
            >
              {l === 'bn' ? 'বাংলা' : 'English'}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => goto('#/owner')}
        className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-4 text-left shadow-sm ring-1 ring-stone-200/60 transition active:scale-[0.99]"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
          <Router className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-stone-900">{t(lang, 'hostMode')}</span>
          <span className="block text-xs font-medium text-stone-400">{t(lang, 'hostModeS')}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-stone-300" />
      </button>

      <Button
        variant="outline"
        disabled={busy}
        onClick={doLogout}
        className="h-11 w-full rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
        {t(lang, 'logout')}
      </Button>
    </div>
  )
}

// ------------------------------------------------------------
// Root guest app
// ------------------------------------------------------------
export default function GuestApp({ path }: { path: string }) {
  const [lang, setLang] = useState<Lang>('bn')
  const [me, setMe] = useState<Me | null>(null)
  const [booted, setBooted] = useState(false)

  // Restore language preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hl_lang')
      if (saved === 'bn' || saved === 'en') setTimeout(() => setLang(saved), 0)
    } catch {
      /* ignore */
    }
  }, [])

  const changeLang = useCallback((l: Lang) => {
    setLang(l)
    try {
      localStorage.setItem('hl_lang', l)
    } catch {
      /* ignore */
    }
  }, [])

  const toggleLang = useCallback(() => {
    setLang(prev => {
      const next: Lang = prev === 'bn' ? 'en' : 'bn'
      try {
        localStorage.setItem('hl_lang', next)
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])

  // Boot: check session
  useEffect(() => {
    let alive = true
    api<{ me: Me | null }>('/api/user/me').then(r => {
      if (!alive) return
      if (r.ok && r.body?.me) setMe(r.body.me)
      setBooted(true)
    })
    return () => {
      alive = false
    }
  }, [])

  const onVerified = useCallback((u: Me) => setMe(u), [])

  // Parse sub-route: path = "/guest[/sub[?query]]"
  const rest = path.startsWith('/guest') ? path.slice('/guest'.length) : path
  const qIdx = rest.indexOf('?')
  const subPath = qIdx >= 0 ? rest.slice(0, qIdx) : rest
  const query = qIdx >= 0 ? rest.slice(qIdx) : ''
  const orderId = query ? new URLSearchParams(query).get('order') ?? '' : ''

  // Any protected view without a session -> login
  useEffect(() => {
    if (booted && !me && PROTECTED.includes(subPath)) goto('#/guest/login')
  }, [booted, me, subPath])

  const isStart = subPath === '' || subPath === '/' || subPath === '/start'

  let view: React.ReactNode
  if (isStart) {
    view = <StartView lang={lang} toggleLang={toggleLang} />
  } else if (subPath === '/login') {
    view = <LoginView lang={lang} toggleLang={toggleLang} onVerified={onVerified} />
  } else if (subPath === '/paid') {
    view = <PaidView lang={lang} orderId={orderId} toggleLang={toggleLang} />
  } else if (!booted) {
    view = <PageSkeleton kind={subPath} />
  } else if (!me) {
    view = null
  } else if (subPath === '/home') {
    view = <HomeView lang={lang} me={me} toggleLang={toggleLang} />
  } else if (subPath === '/usage') {
    view = <UsageView lang={lang} toggleLang={toggleLang} />
  } else if (subPath === '/plans') {
    view = <PlansView lang={lang} toggleLang={toggleLang} />
  } else if (subPath === '/settings') {
    view = (
      <SettingsView lang={lang} me={me} setMe={setMe} changeLang={changeLang} toggleLang={toggleLang} />
    )
  } else {
    view = <StartView lang={lang} toggleLang={toggleLang} />
  }

  return (
    <div className="min-h-screen bg-slate-100 text-stone-900">
      <div className={`mx-auto max-w-md px-4 md:max-w-2xl lg:max-w-5xl ${me ? 'pb-28' : 'pb-10'}`}>
        {view}
      </div>
      {me && <BottomNav lang={lang} path={path} />}
    </div>
  )
}
