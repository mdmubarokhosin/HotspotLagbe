'use client'

// ============================================================
// Hotspot Lagbe — Gateway checkout screen (payment confirmation)
// Hash route: #/pay/{orderId}?g={gateway}&back={encodedReturnHash}
// The order is confirmed through POST /api/pay/complete, which
// fulfils it and activates the pack. In a production deployment
// this screen is replaced by the hosted page of the chosen
// bKash / Nagad / SSLCommerz gateway (same redirect contract).
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, goto, money, bnNum } from '@/lib/client'
import PayLogo from '@/components/hd/PayLogo'
import { gwInfo } from '@/lib/hd/gw'

type Lang = 'bn' | 'en'

type MDict = {
  title: string
  gateway: string
  item: string
  amount: string
  amountHint: string
  order: string
  payBtn: string
  cancelBtn: string
  processing: string
  success: string
  successSub: string
  cancelled: string
  cancelledSub: string
  back: string
  home: string
  errNet: string
  expireIn: string
  timedOut: string
}

const DICT: Record<Lang, MDict> = {
  bn: {
    title: 'পেমেন্ট চেকআউট',
    gateway: 'পেমেন্ট গেটওয়ে',
    item: 'প্যাক পেমেন্ট',
    amount: 'পরিমাণ',
    amountHint: 'পরিমাণ লোড হচ্ছে…',
    order: 'অর্ডার আইডি',
    payBtn: 'পেমেন্ট কনফার্ম করুন',
    cancelBtn: 'পেমেন্ট বাতিল করুন',
    processing: 'প্রসেস হচ্ছে…',
    success: 'পেমেন্ট সফল',
    successSub: 'ফিরে পাঠানো হচ্ছে…',
    cancelled: 'পেমেন্ট বাতিল হয়েছে',
    cancelledSub: 'কোনো টাকা কাটেনি।',
    back: 'ফিরে যান',
    home: 'হোম',
    errNet: 'সমস্যা হয়েছে — আবার চেষ্টা করুন',
    expireIn: 'সময় বাকি',
    timedOut: 'সময় শেষ — পেমেন্ট বাতিল হয়েছে',
  },
  en: {
    title: 'Payment checkout',
    gateway: 'Payment gateway',
    item: 'Pack payment',
    amount: 'Amount',
    amountHint: 'Loading the amount…',
    order: 'Order ID',
    payBtn: 'Confirm payment',
    cancelBtn: 'Cancel payment',
    processing: 'Processing…',
    success: 'Payment successful',
    successSub: 'Redirecting back…',
    cancelled: 'Payment cancelled',
    cancelledSub: 'No money was charged.',
    back: 'Go back',
    home: 'Home',
    errNet: 'Something went wrong — please try again',
    expireIn: 'Time left',
    timedOut: 'Time is up — payment was cancelled',
  },
}

type GwMeta = { label: string; logo: string | null; bg: string | null; payBg: string }
function gwMeta(id: string): GwMeta {
  const info = gwInfo(id)
  return {
    label: info.en,
    logo: info.logo,
    bg: info.kind === 'sandbox' ? null : info.color,
    payBg: info.kind === 'sandbox' ? '#1c1917' : info.color,
  }
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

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

export default function MockCheckout({ path }: { path: string }) {
  const [lang, setLangState] = useState<Lang>('bn')
  const t = DICT[lang]
  const qi = path.indexOf('?')
  const seg = qi === -1 ? path : path.slice(0, qi)
  const orderId = safeDecode(seg.split('/')[2] || '')
  const q = new URLSearchParams(qi === -1 ? '' : path.slice(qi + 1))
  const gw = gwMeta((q.get('g') || 'mock').toLowerCase())

  const [amount, setAmount] = useState<number | null>(null)
  const [phase, setPhase] = useState<'form' | 'processing' | 'success' | 'failed'>('form')
  const [netErr, setNetErr] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [leftSec, setLeftSec] = useState(300)

  // gateway checkout sessions expire after 5 minutes (like real PGWs)
  const expiresRef = useRef<number>(0)
  useEffect(() => {
    expiresRef.current = Date.now() + 300_000
    const tm = setTimeout(() => { setLeftSec(300); setTimedOut(false) }, 0)
    return () => clearTimeout(tm)
  }, [orderId])
  useEffect(() => {
    if (phase !== 'form') return
    const iv = setInterval(() => {
      const s = Math.max(0, Math.round((expiresRef.current - Date.now()) / 1000))
      setLeftSec(s)
      if (s <= 0) {
        setTimedOut(true)
        setPhase('failed')
      }
    }, 1000)
    return () => clearInterval(iv)
  }, [phase, orderId])

  // `back` may arrive URL-encoded ('%23%2Fguest%2Fpaid%3F...') or already
  // decoded ('#/portal/paid?order=..&c=..') — handle both.
  const backUrl = useMemo(() => {
    let b = q.get('back') || ''
    if (b && /%/.test(b)) b = safeDecode(b)
    if (!b) b = '#/'
    if (!b.startsWith('#')) b = '#' + b
    return b
  }, [q])

  // language (localStorage 'hl_lang', default 'bn')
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

  // Best-effort amount lookup: user session first, then sandbox order-info
  // (portal buyers have no user session).
  useEffect(() => {
    if (!orderId) return
    let dead = false
    ;(async () => {
      let poisha: number | null | undefined = null
      const r = await api('/api/user/orders/' + encodeURIComponent(orderId))
      if (dead) return
      if (r.ok && r.body) poisha = r.body?.order?.pricePoisha ?? r.body?.pricePoisha
      if (poisha == null) {
        const r2 = await api('/api/pay/order-info?id=' + encodeURIComponent(orderId))
        if (dead) return
        if (r2.ok && r2.body) poisha = r2.body?.order?.pricePoisha
      }
      if (poisha != null && !Number.isNaN(Number(poisha))) setAmount(Number(poisha))
    })()
    return () => {
      dead = true
    }
  }, [orderId])

  async function complete(outcome: 'success' | 'fail') {
    if (phase === 'processing' || !orderId) return
    setPhase('processing')
    setNetErr(false)
    const r = await api('/api/pay/complete', 'POST', { orderId, outcome })
    const st = r.body?.status
    if (r.ok && st === 'paid') {
      setPhase('success')
      window.setTimeout(() => goto(backUrl), 1000)
      return
    }
    if (r.ok && st === 'failed') {
      setPhase('failed')
      return
    }
    if (outcome === 'fail') {
      setPhase('failed')
      return
    }
    setPhase('form')
    setNetErr(true)
  }

  return (
    <div className="flex min-h-screen flex-col bg-stone-100">
      <div className="h-2.5 w-full shrink-0 bg-stone-900" />
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 pb-1 pt-4 md:max-w-lg">
        <div className="flex items-center gap-2">
          <div className="text-base font-extrabold tracking-tight text-stone-900">
            <span className="text-emerald-600">{"///"}</span>HOTSPOT&nbsp;LAGBE
          </div>
          <span className="text-[11px] text-stone-400">{t.title}</span>
        </div>
        <LangToggle lang={lang} onChange={setLang} />
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-6 pt-3 md:max-w-lg">
        {phase === 'success' ? (
          <div className="rounded-2xl bg-emerald-900 p-6 text-center text-white shadow-lg">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-700">
              <Check className="size-6" />
            </div>
            <h2 className="mt-3 text-lg font-bold">{t.success}</h2>
            <p className="mt-1 flex items-center justify-center gap-2 text-sm text-emerald-200">
              <Loader2 className="size-4 animate-spin" />
              {t.successSub}
            </p>
          </div>
        ) : phase === 'failed' ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <X className="size-6" />
            </div>
            <h2 className="mt-3 text-lg font-bold text-stone-900">{timedOut ? t.timedOut : t.cancelled}</h2>
            <p className="mt-1 text-sm text-stone-500">{t.cancelledSub}</p>
            <Button className="mt-4 h-10 w-full rounded-xl bg-stone-900 text-white hover:bg-stone-800" onClick={() => goto(backUrl)}>
              {t.back}
            </Button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl bg-white shadow">
            {/* gateway header */}
            <div className="flex items-center gap-3 border-b border-stone-200 bg-stone-50 px-5 py-4">
              <PayLogo logo={gw.logo} label={gw.label} color={gw.bg ?? '#57534e'} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-stone-900">{gw.label}</div>
                <div className="text-[11px] text-stone-500">
                  {t.gateway} · Hotspot Lagbe
                </div>
              </div>
            </div>
            <div className="px-5 py-5">
              <div className="text-xs text-stone-500">{t.item}</div>
              <div className="mt-0.5 text-3xl font-extrabold tracking-tight text-stone-900">
                {amount != null ? money(amount, lang === 'bn') : '৳ —'}
              </div>
              {amount == null && <div className="mt-0.5 text-[11px] text-stone-400">{t.amountHint}</div>}
              <div className="mt-4 space-y-1.5 rounded-xl bg-stone-100 p-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-stone-500">{t.order}</span>
                  <span className="break-all text-right font-mono text-stone-800">{orderId || '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-stone-500">{t.gateway}</span>
                  <span className="text-right font-medium text-stone-800">{gw.label}</span>
                </div>
              </div>
              {netErr && <p className="mt-2 text-xs text-rose-600">{t.errNet}</p>}
              <div className="mt-3 flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3 py-2">
                <span className="text-xs text-stone-500">{t.expireIn}</span>
                <span className={`font-mono text-sm font-bold ${leftSec <= 60 ? 'text-rose-600' : 'text-stone-800'}`}>
                  {lang === 'bn'
                    ? bnNum(`${String(Math.floor(leftSec / 60)).padStart(2, '0')}:${String(leftSec % 60).padStart(2, '0')}`)
                    : `${String(Math.floor(leftSec / 60)).padStart(2, '0')}:${String(leftSec % 60).padStart(2, '0')}`}
                </span>
              </div>
              <Button
                disabled={phase === 'processing' || !orderId}
                onClick={() => complete('success')}
                className="mt-4 h-11 w-full rounded-xl text-base font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: gw.payBg }}
              >
                {phase === 'processing' && <Loader2 className="size-4 animate-spin" />}
                {phase === 'processing' ? t.processing : t.payBtn}
              </Button>
              <Button
                variant="outline"
                disabled={phase === 'processing'}
                onClick={() => complete('fail')}
                className="mt-2 h-10 w-full rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              >
                {t.cancelBtn}
              </Button>
            </div>
          </div>
        )}
        <div className="mt-4 text-center">
          <a href="#/" className="text-xs text-stone-500 underline-offset-2 hover:text-stone-800 hover:underline">
            {t.home}
          </a>
        </div>
      </main>
    </div>
  )
}
