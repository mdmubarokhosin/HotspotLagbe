// Shared client-side helpers.
// All /api/* calls are served by the in-browser emulator
// (src/lib/hd/api.ts) on top of the shared store persisted in
// Firebase Realtime Database — the whole system runs with zero
// backend server (Termux / Cloudflare Pages ready).
import { hdApi } from '@/lib/hd/api'

export type ApiResult<T = any> = { ok: boolean; status: number; body: T | null; net?: boolean }

export async function api<T = any>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', data?: unknown): Promise<ApiResult<T>> {
  const r = await hdApi(path, method, data)
  return { ok: r.ok, status: r.status, body: r.body as T }
}

export function goto(hash: string) {
  if (window.location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else {
    window.location.hash = hash
  }
}

export function parseHash(): string {
  const h = window.location.hash || '#/'
  return h.replace(/^#/, '') || '/'
}

// Bengali digits
const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']
export function bnNum(v: number | string): string {
  return String(v).replace(/\d/g, d => BN[Number(d)])
}

export function money(poisha: number | bigint, bn = true): string {
  const t = Number(poisha) / 100
  const s = t.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return '৳' + (bn ? bnNum(s) : s)
}

export function bytesHuman(bytes: number | bigint): string {
  let b = Number(bytes)
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (b >= 1024 && i < units.length - 1) { b /= 1024; i++ }
  return (i === 0 ? String(Math.round(b)) : b.toFixed(1)) + ' ' + units[i]
}

export function mbps(kbps: number): string {
  return (Math.round(kbps / 100) / 10).toFixed(1).replace(/\.0$/, '')
}

export function dt(input: string | Date, bn = true): string {
  const d = new Date(input)
  const s = `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return bn ? bnNum(s) : s
}

export function dur(minutes: number, bn = true): string {
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  const m = minutes % 60
  const parts: string[] = []
  if (d) parts.push((bn ? bnNum(d) : d) + (bn ? ' দিন' : 'd'))
  if (h) parts.push((bn ? bnNum(h) : h) + (bn ? ' ঘণ্টা' : 'h'))
  if (m && !d) parts.push((bn ? bnNum(m) : m) + (bn ? ' মিনিট' : 'm'))
  return parts.join(' ') || (bn ? bnNum(0) + ' মিনিট' : '0m')
}

/** HH:MM:SS remaining until `until`, localized to bn/en digits. */
export function remainStr(until: string | number, bn = true): string {
  const ms = new Date(until).getTime() - Date.now()
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  const pad = (x: number) => String(x).padStart(2, '0')
  return bn ? bnNum(`${pad(h)}:${pad(m)}:${pad(s)}`) : `${pad(h)}:${pad(m)}:${pad(s)}`
}

export const MONTHS_BN = ['জানু', 'ফেব', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলা', 'আগ', 'সেপ্ট', 'অক্টো', 'নভে', 'ডিসে']
export const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function monthLabel(mk: string, bn: boolean): string {
  const [y, m] = mk.split('-').map(Number)
  return (bn ? MONTHS_BN[m - 1] : MONTHS_EN[m - 1]) + ' ' + (bn ? bnNum(y) : y)
}

/** subscribe to live store changes (cross-app + cross-tab sync) */
export function onStoreChange(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const h = () => fn()
  window.addEventListener('hl_change', h)
  window.addEventListener('storage', h)
  return () => {
    window.removeEventListener('hl_change', h)
    window.removeEventListener('storage', h)
  }
}
