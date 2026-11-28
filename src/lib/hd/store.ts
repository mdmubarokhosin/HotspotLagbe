// ============================================================
// Hotspot Lagbe — Firebase Realtime Database engine ("master storage")
// ------------------------------------------------------------
// The ENTIRE system (captive portal, guest app, host app and the
// master admin panel) runs on this single store, persisted in ONE
// Firebase Realtime Database tree (hotspot_lagbe/db — see rtdb.ts).
// The admin panel edits this store and every other device/app sees
// the change LIVE through RTDB value events.
//
// PROJECT_RULES.md §2: Firestore is FORBIDDEN — RTDB only.
// PROJECT_RULES.md §4: NO visible TEST MODE banners; OTP devCode
// auto-fill stays (demo accounts auto-seed into RTDB once).
//
// All money values are integers in POISHA (1 taka = 100 poisha).
// All timestamps are ISO strings.
// ============================================================

import { rtdbGet, rtdbPut, rtdbUpdate, rtdbSubscribe, rtdbWipe } from './lsdb' // LOCAL STORAGE EDITION — no Firebase needed

export const HD_EV = 'hl_change'

// ---------- helpers ----------
export function uid(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
export function rndHex(n: number): string {
  let s = ''
  const c = '0123456789abcdef'
  for (let i = 0; i < n * 2; i++) s += c[Math.floor(Math.random() * 16)]
  return s
}
export function rndInt(a: number, b: number): number {
  return Math.floor(a + Math.random() * (b - a + 1))
}
export function iso(d: Date | number): string {
  return new Date(d).toISOString()
}
export function nowIso(): string {
  return new Date().toISOString()
}

// ---------- phone / masking ----------
export function normPhone(v: unknown): string | null {
  if (typeof v !== 'string') return null
  let d = v.replace(/[^\d]/g, '')
  if (d.startsWith('+88')) d = d.slice(3)
  else if (d.startsWith('88') && d.length === 13) d = d.slice(2)
  return /^01[3-9]\d{8}$/.test(d) ? d : null
}
export function maskPhone(p: string): string {
  if (p.length !== 11) return p
  return p.slice(0, 5) + '***' + p.slice(8)
}
export function guestRefFor(userId: string, locationId: string): string {
  let h = 0
  const s = userId + locationId
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h.toString(36).toUpperCase().slice(-3).padStart(3, '0')
}

// ---------- types ----------
export type Lang = 'bn' | 'en'
export type KycStatus = 'none' | 'submitted' | 'verified' | 'rejected'
export type ShareWin = { days: number[]; start: string; end: string }

export interface Flags {
  testMode: boolean // internal: OTP auto-fill (devCode) — never shown as a banner
  mockPayments: boolean // internal: checkout completes through the built-in gateway screen
  shareBps: number // 3000 = 30%
  simOn: boolean // live engine: synthetic walk-ins OFF by default (owner can enable in Admin → Settings)
}

/** Master system settings — EVERY part of the system reads these
 *  (portal, guest app, host app, engine) and the master admin panel
 *  controls all of them from Admin → Settings. Persisted in RTDB as
 *  hotspot_lagbe/db/sys and merged over DEFAULT_SYS at load time. */
export interface SysCfg {
  // brand & support
  brandName: string // shown in the captive portal header / PWA title
  supportPhone: string // portal footer + owner profile support card
  supportEmail: string // portal footer + owner profile support card
  // portal & OTP
  portalDefaultLang: Lang // portal opens in this language (first visit)
  portalMaintenance: boolean // ON = captive portal shows a maintenance notice and blocks logon
  otpTtlSec: number // OTP validity in seconds (120..600)
  otpMaxAttempts: number // wrong-code tries allowed per OTP request (3..10)
  // access
  ownerSignupOpen: boolean // new host registration allowed (existing hosts unaffected)
  guestSignupOpen: boolean // new guest registration allowed (existing guests unaffected)
  // wallet & withdrawals
  minWithdrawPoisha: number // minimum withdrawal amount in poisha (10000 = ৳100)
  // engine automation
  autoApproveKyc: boolean // engine auto-verifies submitted KYC after the review window
  autoPayout: boolean // engine auto-pays past-month draft earnings on the 1st
  // announcements (controlled from Admin → Settings → Announcements)
  portalNoticeBn: string // teal notice banner on the portal login screen (empty = hidden)
  portalNoticeEn: string
  maintenanceNoteBn: string // message shown while portalMaintenance is ON
  maintenanceNoteEn: string
  landingAnnouncementBn: string // amber announcement bar on the marketing landing page (empty = hidden)
  landingAnnouncementEn: string
  // limits & security (controlled from Admin → Settings → Limits)
  maxLocationsPerOwner: number // routers a host may add (1..20)
  kycReviewMin: number // minutes before the engine auto-verifies a submitted KYC (1..1440)
  sessionIdleMin: number // portal token validity window in minutes (15..720)
  maxOtpPerHour: number // OTP requests allowed per phone per hour (1..20)
}

export const DEFAULT_SYS: SysCfg = {
  brandName: 'Hotspot Lagbe',
  supportPhone: '01700000000',
  supportEmail: 'support@hotspotlagbe.com',
  portalDefaultLang: 'bn',
  portalMaintenance: false,
  otpTtlSec: 300,
  otpMaxAttempts: 6,
  ownerSignupOpen: true,
  guestSignupOpen: true,
  minWithdrawPoisha: 10000,
  autoApproveKyc: true,
  autoPayout: true,
  portalNoticeBn: '',
  portalNoticeEn: '',
  maintenanceNoteBn: 'সিস্টেম রক্ষণাবেক্ষণ চলছে — কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  maintenanceNoteEn: 'System maintenance in progress — please try again shortly.',
  landingAnnouncementBn: '',
  landingAnnouncementEn: '',
  maxLocationsPerOwner: 5,
  kycReviewMin: 1,
  sessionIdleMin: 60,
  maxOtpPerHour: 8,
}

/** GitHub-based media hosting config (PROJECT_RULES.md §3) — set up in Admin → Media & Storage. */
export interface MediaCfg {
  repoOwner: string
  repoName: string
  branch: string
  basePath: string // folder inside the repo, e.g. "uploads"
  token: string // GitHub PAT with Contents read/write
  updatedAt: string
}

export interface GatewayCfg {
  id: string // bkash | nagad | sslcommerz | rocket | upay | tap | ok-wallet | marcent | pathao-pay | mcash | cellfin | mock
  label: string
  enabled: boolean
  logo: string | null // /assets/img/mfs/*.png or null (text badge)
  color: string
  kind: 'mfs' | 'card' | 'sandbox'
}

export interface AdminUser {
  id: string
  username: string
  password: string // demo store — production would hash
  name: string
  phone: string
  role: 'master_admin' | 'staff'
  permissions: string[] // staff only; master has ALL
  status: 'active' | 'suspended'
  createdAt: string
  lastLoginAt: string | null
}

export interface Owner {
  id: string
  phone: string
  fullName: string
  lang: Lang
  kycStatus: KycStatus
  kycNote: string | null
  kycSubmittedAt: string | null // set when KYC submitted — engine auto-verifies after review time
  nid: string | null
  payoutMethod: 'bkash' | 'nagad' | null
  payoutNumber: string | null
  pinHash: string | null // "set" | null in demo
  /** withdrawable wallet balance in poisha — credited when a monthly payout is sent,
   *  debited IMMEDIATELY when the owner applies for a withdrawal (refunded on reject). */
  balancePoisha: number
  memberSince: string
  createdAt: string
}

export interface Withdrawal {
  id: string
  ownerId: string
  amountPoisha: number // positive; balance was debited at apply time
  method: 'bkash' | 'nagad'
  payoutNumber: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  note: string | null // admin note (required-ish on reject); owner self-cancel note on 'cancelled'
  decidedAt: string | null
  decidedBy: string | null // admin name; 'owner (self-cancel)' when the owner cancels a pending request
  ref: string | null // payout reference on approve
  createdAt: string
}

export interface Location {
  id: string
  ownerId: string
  name: string
  area: string
  mode: 'main_router' | 'setup_box'
  shareEnabled: boolean
  shareMaxDownKbps: number
  shareMaxUpKbps: number
  maxGuests: number
  hostPriority: boolean
  shareWindows: ShareWin[]
  guestsNow: number
  /** owner-controlled per-location pack catalogue overrides (pack on/off + custom price) */
  planOverrides?: Record<string, { pricePoisha: number | null; disabled: boolean }>
  createdAt: string
}

export interface Device {
  id: string
  locationId: string | null
  nasId: string
  model: string
  hwVersion: string
  status: 'pending' | 'online' | 'offline' | 'rejected'
  claimCode: string
  secret: string
  lastSeenAt: string | null
  createdAt: string
}

export interface PrivateWifi {
  id: string
  locationId: string
  ssid: string
  psk: string
  guestSsid: string
  guestPsk: string
  guestRotateDays: number // 0 | 1 | 7 | 14 | 30 | 60 | 90
  guestRotatedAt: string | null
  approvalMode: boolean
}

export interface PrivateDevice {
  id: string
  locationId: string
  mac: string
  name: string
  status: 'new' | 'approved' | 'denied'
  lastSeenAt: string | null
  createdAt: string
}

export interface GuestUser {
  id: string
  phone: string
  lang: Lang
  memberSince: string
  createdAt: string
}

export interface OtpRequest {
  id: string
  requestId: string
  phone: string
  role: 'owner' | 'user' | 'portal'
  code: string
  lang: Lang
  nasId: string | null
  clientMac: string | null
  acceptTerms: boolean
  attempts: number
  expiresAt: string
  consumed: boolean
  createdAt: string
}

export interface WebSession {
  id: string
  token: string
  role: 'owner' | 'user' | 'admin'
  ownerId: string | null
  userId: string | null
  adminUserId: string | null
  expiresAt: string
  createdAt: string
}

export interface PortalToken {
  id: string
  token: string
  userId: string
  clientMac: string
  nasId: string
  expiresAt: string
  createdAt: string
}

export interface RememberToken {
  id: string
  token: string
  userId: string
  clientMac: string
  nasId: string
  createdAt: string
}

export interface Plan {
  id: string
  nameBn: string
  nameEn: string
  pricePoisha: number
  durationMinutes: number
  speedDownKbps: number
  speedUpKbps: number
  dataCapMb: number | null
  deviceLimit: number
  active: boolean
  sortOrder: number
  createdAt: string
}

export interface Grant {
  id: string
  userId: string
  planId: string | null
  planName: string
  type: 'time' | 'data'
  startsAt: string
  expiresAt: string
  dataCapMb: number | null
  dataUsedBytes: number
  speedDownKbps: number
  speedUpKbps: number
  deviceLimit: number
  status: 'scheduled' | 'active' | 'expired' | 'exhausted'
  locationId: string | null
  orderId: string | null
  createdAt: string
}

export interface Order {
  id: string
  userId: string
  planId: string
  planName: string
  amountPoisha: number
  gateway: string
  status: 'pending' | 'paid' | 'failed' | 'refunded'
  externalRef: string | null
  paidAt: string | null
  origin: 'user' | 'portal'
  nasId: string | null
  createdAt: string
}

export interface SessionLog {
  id: string
  userId: string
  guestRef: string
  locationId: string
  deviceMac: string
  ip: string
  natPortBlock: string
  startedAt: string
  endedAt: string | null
  bytesIn: number
  bytesOut: number
}

export interface MonthlyEarning {
  id: string
  ownerId: string
  month: string // "2026-01"
  grossPoisha: number
  refundsPoisha: number
  shareBps: number
  amountPoisha: number
  ordersCount: number
  guestBytes: number
  guestSessions: number
  status: 'draft' | 'pending' | 'paid'
  payoutRef: string | null
  paidAt: string | null
  createdAt: string
}

export interface Alert {
  id: string
  ownerId: string
  kind: string
  textBn: string
  textEn: string
  readAt: string | null
  createdAt: string
}

export interface Block {
  id: string
  locationId: string
  guestRef: string
  reason: string
  hours: number
  expiresAt: string
  createdAt: string
}

export interface EarlyAccess {
  id: string
  email: string
  createdAt: string
}

export interface AuditEntry {
  id: string
  actorId: string
  actorName: string
  action: string
  target: string
  createdAt: string
}

export interface DB {
  v: number
  flags: Flags
  sys: SysCfg // master system settings (Admin → Settings controls ALL of these)
  adminUsers: AdminUser[]
  gateways: GatewayCfg[]
  owners: Owner[]
  locations: Location[]
  devices: Device[]
  privateWifis: PrivateWifi[]
  privateDevices: PrivateDevice[]
  guestUsers: GuestUser[]
  otpRequests: OtpRequest[]
  sessions: WebSession[]
  portalTokens: PortalToken[]
  rememberTokens: RememberToken[]
  plans: Plan[]
  grants: Grant[]
  orders: Order[]
  sessionLogs: SessionLog[]
  monthlyEarnings: MonthlyEarning[]
  withdrawals: Withdrawal[] // owner withdrawal requests (pending -> approved/rejected)
  alerts: Alert[]
  blocks: Block[]
  earlyAccess: EarlyAccess[]
  audit: AuditEntry[]
  mediaCfg: MediaCfg | null // GitHub media hosting (loaded from this DB — PROJECT_RULES.md §3)
  seededAt: string
}

// ---------- permissions ----------
export const PERMISSIONS: { key: string; bn: string; en: string }[] = [
  { key: 'overview', bn: 'ওভারভিউ দেখা', en: 'View overview' },
  { key: 'owners.view', bn: 'হোস্ট তালিকা', en: 'View owners' },
  { key: 'owners.kyc', bn: 'KYC যাচাই', en: 'Review KYC' },
  { key: 'devices.manage', bn: 'ডিভাইস ম্যানেজ', en: 'Manage devices' },
  { key: 'plans.manage', bn: 'প্যাক ম্যানেজ', en: 'Manage plans' },
  { key: 'orders.view', bn: 'অর্ডার দেখা', en: 'View orders' },
  { key: 'orders.refund', bn: 'রিফান্ড', en: 'Refund orders' },
  { key: 'payouts.manage', bn: 'পেআউট চালানো', en: 'Run payouts' },
  { key: 'users.view', bn: 'গেস্ট দেখা', en: 'View guests' },
  { key: 'sessions.view', bn: 'সেশন লগ', en: 'View session logs' },
  { key: 'sessions.terminate', bn: 'সেশন বন্ধ', en: 'Terminate sessions' },
  { key: 'gateways.manage', bn: 'গেটওয়ে ম্যানেজ', en: 'Manage gateways' },
  { key: 'media.manage', bn: 'মিডিয়া হোস্টিং (GitHub)', en: 'Media hosting (GitHub)' },
  { key: 'simulator.use', bn: 'সিমুলেটর', en: 'Use simulator' },
  { key: 'settings.manage', bn: 'সেটিংস', en: 'Manage settings' },
  { key: 'data.reset', bn: 'ডেমো রিসেট', en: 'Reset demo data' },
  { key: 'staff.manage', bn: 'স্টাফ ম্যানেজ', en: 'Manage staff' },
  { key: 'audit.view', bn: 'অডিট লগ', en: 'View audit log' },
]
export const ALL_PERMS = PERMISSIONS.map(p => p.key)

// ---------- gateways (Bd MFS logo set) ----------
export function defaultGateways(): GatewayCfg[] {
  return [
    { id: 'bkash', label: 'bKash', enabled: true, logo: '/assets/img/mfs/bkash.png', color: '#E2136E', kind: 'mfs' },
    { id: 'nagad', label: 'Nagad', enabled: true, logo: '/assets/img/mfs/nagad.png', color: '#F6921E', kind: 'mfs' },
    { id: 'rocket', label: 'Rocket', enabled: true, logo: '/assets/img/mfs/rocket.png', color: '#8C3494', kind: 'mfs' },
    { id: 'upay', label: 'Upay', enabled: false, logo: '/assets/img/mfs/upay.png', color: '#00A99D', kind: 'mfs' },
    { id: 'tap', label: 'Tap', enabled: false, logo: '/assets/img/mfs/tap.png', color: '#FE5000', kind: 'mfs' },
    { id: 'ok-wallet', label: 'OK Wallet', enabled: false, logo: '/assets/img/mfs/ok-wallet.png', color: '#0B7A3B', kind: 'mfs' },
    { id: 'marcent', label: 'Marcent', enabled: false, logo: '/assets/img/mfs/marcent.png', color: '#1D71B8', kind: 'mfs' },
    { id: 'pathao-pay', label: 'Pathao Pay', enabled: false, logo: '/assets/img/mfs/pathao-pay.png', color: '#ED1F26', kind: 'mfs' },
    { id: 'mcash', label: 'mCash', enabled: false, logo: '/assets/img/mfs/mcash.png', color: '#0E9BD8', kind: 'mfs' },
    { id: 'cellfin', label: 'CellFin', enabled: false, logo: '/assets/img/mfs/cellfin.png', color: '#F36F21', kind: 'mfs' },
    { id: 'sslcommerz', label: 'SSLCommerz', enabled: true, logo: null, color: '#1c1917', kind: 'card' },
    { id: 'mock', label: 'Express Pay', enabled: true, logo: null, color: '#57534e', kind: 'sandbox' },
  ]
}

// ---------- seed (demo accounts auto-input into Firebase RTDB) ----------
// PROJECT_RULES.md §2: only the demo ACCOUNTS + the minimum working
// dataset (plans/gateways/one host location) are seeded. No bulk demo
// history (orders/sessions/earnings) — the owner controls all data.
function buildSeed(): DB {
  const now = new Date()
  const db: DB = {
    v: 2,
    flags: { testMode: true, mockPayments: true, shareBps: 3000, simOn: false },
    sys: { ...DEFAULT_SYS },
    adminUsers: [],
    gateways: defaultGateways(),
    owners: [], locations: [], devices: [], privateWifis: [], privateDevices: [],
    guestUsers: [], otpRequests: [], sessions: [], portalTokens: [], rememberTokens: [],
    plans: [], grants: [], orders: [], sessionLogs: [], monthlyEarnings: [], withdrawals: [],
    alerts: [], blocks: [], earlyAccess: [], audit: [],
    mediaCfg: null,
    seededAt: nowIso(),
  }

  // master admin + staff (demo accounts — editable afterwards by the owner)
  db.adminUsers.push({
    id: uid('au_'), username: 'admin', password: 'admin123', name: 'মাস্টার অ্যাডমিন',
    phone: '01700000000', role: 'master_admin', permissions: [...ALL_PERMS], status: 'active',
    createdAt: iso(now), lastLoginAt: null,
  })
  db.adminUsers.push({
    id: uid('au_'), username: 'staff1', password: 'staff123', name: 'সহায়তা টিম (স্টাফ)',
    phone: '01700000099', role: 'staff',
    permissions: ['overview', 'owners.view', 'orders.view', 'users.view', 'sessions.view'],
    status: 'active',
    createdAt: iso(now), lastLoginAt: null,
  })

  // plans
  const planDefs: [string, string, number, number, number, number, number | null, number][] = [
    ['১ ঘণ্টা', '1 hour', 1500, 60, 5000, 1000, 1024, 1],
    ['৩ ঘণ্টা', '3 hours', 2500, 180, 8000, 1500, 2048, 2],
    ['১ দিন', '1 day', 5000, 1440, 10000, 2000, 5120, 3],
    ['৭ দিন', '7 days', 25000, 10080, 12000, 2500, 20480, 4],
    ['৩০ দিন', '30 days', 80000, 43200, 15000, 3000, null, 5],
  ]
  planDefs.forEach((p, i) => {
    db.plans.push({
      id: uid('pl_'), nameBn: p[0], nameEn: p[1], pricePoisha: p[2], durationMinutes: p[3],
      speedDownKbps: p[4], speedUpKbps: p[5], dataCapMb: p[6], deviceLimit: p[7],
      active: true, sortOrder: i + 1, createdAt: iso(now),
    })
  })

  // demo host (01700000001) + one location + device + private wifi
  const o1: Owner = {
    id: uid('ow_'), phone: '01700000001', fullName: 'মোঃ রফিক উদ্দিন', lang: 'bn',
    kycStatus: 'verified', kycNote: null, kycSubmittedAt: null, nid: '1234567890', payoutMethod: 'bkash', payoutNumber: '01700000001',
    pinHash: null, balancePoisha: 500000, // ৳5,000 — demo wallet so withdrawal can be tried right away
    memberSince: iso(now), createdAt: iso(now),
  }
  db.owners.push(o1)

  const l1: Location = {
    id: uid('lc_'), ownerId: o1.id, name: 'রফিক কফি শপ', area: 'ধানমন্ডি, ঢাকা', mode: 'setup_box',
    shareEnabled: true, shareMaxDownKbps: 8000, shareMaxUpKbps: 2000, maxGuests: 16, hostPriority: true,
    shareWindows: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '08:00', end: '23:00' }], guestsNow: 0,
    createdAt: iso(now),
  }
  db.locations.push(l1)

  const d1: Device = {
    id: uid('dv_'), locationId: l1.id, nasId: 'HL-DEMO-001', model: 'Cudy WR3000', hwVersion: 'v1',
    status: 'online', claimCode: 'CLAIM-DEMO01', secret: 'dev-' + rndHex(12),
    lastSeenAt: nowIso(), createdAt: iso(now),
  }
  db.devices.push(d1)

  db.privateWifis.push({
    id: uid('pw_'), locationId: l1.id, ssid: 'My-WiFi-1', psk: 'changeme123',
    guestSsid: 'Hotspot Lagbe WiFi', guestPsk: 'guest12345',
    guestRotateDays: 0, guestRotatedAt: null, approvalMode: false,
  })

  // demo guest (01700000002)
  db.guestUsers.push({
    id: uid('gu_'), phone: '01700000002', lang: 'bn', memberSince: iso(now), createdAt: iso(now),
  })

  db.alerts.push({
    id: uid('al_'), ownerId: o1.id, kind: 'welcome',
    textBn: 'Hotspot Lagbe-এ স্বাগতম! ডিভাইস সেটআপের জন্য আমাদের টিমের সাথে যোগাযোগ করুন।',
    textEn: 'Welcome to Hotspot Lagbe! Contact our team to set up your device.',
    readAt: null, createdAt: iso(now),
  })

  return db
}

// ---------- business logic (ported from the server) ----------

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export function monthsBack(n: number): string[] {
  const out: string[] = []
  const now = new Date()
  for (let i = 0; i < n; i++) out.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)))
  return out
}

/** Grant lifecycle + caps + device freshness + guestsNow. Mutates db. */
export function housekeeping(db: DB) {
  const now = new Date()
  const nowS = now.toISOString()
  for (const g of db.grants) {
    if (g.status === 'scheduled' && g.startsAt <= nowS) g.status = 'active'
    if (g.status === 'active' && g.expiresAt <= nowS) g.status = 'expired'
    if (g.status === 'active' && g.dataCapMb != null && g.dataUsedBytes >= g.dataCapMb * 1048576) g.status = 'exhausted'
  }
  const cutoff = now.getTime() - 300000 // 5 min
  for (const d of db.devices) {
    if (d.status === 'rejected' || d.status === 'pending') continue
    const seen = d.lastSeenAt ? new Date(d.lastSeenAt).getTime() : 0
    if (d.status === 'online' && seen < cutoff) d.status = 'offline'
    if (d.status === 'offline' && seen >= cutoff) d.status = 'online'
  }
  for (const l of db.locations) {
    const open = db.sessionLogs.filter(s => s.locationId === l.id && (!s.endedAt || s.endedAt > nowS)).length
    l.guestsNow = open
  }
  // migrate owners created before the wallet/withdrawal feature — idempotent default
  for (const o of db.owners) {
    if (typeof o.balancePoisha !== 'number' || !Number.isFinite(o.balancePoisha)) o.balancePoisha = 0
  }
}

// ---- validated system-setting readers (older DBs merge over DEFAULT_SYS) ----
export function sysNum(db: DB, key: 'maxLocationsPerOwner' | 'kycReviewMin' | 'sessionIdleMin' | 'maxOtpPerHour', lo: number, hi: number, dflt: number): number {
  const v = Math.round(Number((db.sys as unknown as Record<string, unknown>)?.[key]))
  return Number.isFinite(v) && v >= lo && v <= hi ? v : dflt
}

export function activeGrantFor(db: DB, userId: string): Grant | null {
  const nowS = nowIso()
  let best: Grant | null = null
  for (const g of db.grants) {
    if (g.userId !== userId || g.status !== 'active' || g.expiresAt <= nowS) continue
    if (!best || g.expiresAt > best.expiresAt) best = g
  }
  return best
}

export function grantBlockedReason(grant: Grant | null): 'no_grant' | 'grant_expired' | 'data_exhausted' | 'grant_inactive' | null {
  if (!grant) return 'no_grant'
  if (grant.status === 'expired') return 'grant_expired'
  if (grant.status === 'exhausted') return 'data_exhausted'
  if (grant.status !== 'active') return 'grant_inactive'
  return null
}

/** Create/extend a session log for a guest logging on at a location. */
export function openSession(db: DB, userId: string, locationId: string, deviceMac: string): SessionLog {
  const nowS = nowIso()
  const existing = db.sessionLogs.find(s => s.userId === userId && s.locationId === locationId && (!s.endedAt || s.endedAt > nowS))
  if (existing) return existing
  const grant = activeGrantFor(db, userId)
  const endedAt = grant ? grant.expiresAt : iso(new Date(Date.now() + 4 * 3600000))
  const s: SessionLog = {
    id: uid('sl_'), userId, guestRef: guestRefFor(userId, locationId), locationId, deviceMac,
    ip: `10.66.${rndInt(10, 209)}.${rndInt(10, 209)}`, natPortBlock: '50000-50300',
    startedAt: nowS, endedAt, bytesIn: 0, bytesOut: 0,
  }
  db.sessionLogs.push(s)
  return s
}

/** Recalculate draft monthly earning rows for all owners for a month. */
export function recalcMonth(db: DB, month: string) {
  const shareBps = db.flags.shareBps
  const mStart = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)
  const mEnd = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)
  const orders = db.orders.filter(o => o.status === 'paid' && o.paidAt && o.paidAt >= mStart.toISOString() && o.paidAt < mEnd.toISOString())
  const totalNet = orders.reduce((s, o) => s + o.amountPoisha, 0)

  const locOwner = new Map<string, string>()
  db.locations.forEach(l => locOwner.set(l.id, l.ownerId))
  const nasOwner = new Map<string, string>()
  db.devices.forEach(d => {
    if (!d.locationId) return
    const oid = locOwner.get(d.locationId)
    if (oid) nasOwner.set(d.nasId, oid)
  })

  const usage = new Map<string, { bytes: number; sessions: number }>()
  for (const l of db.sessionLogs) {
    const oid = locOwner.get(l.locationId)
    if (!oid) continue
    if (l.startedAt < mStart.toISOString() || l.startedAt >= mEnd.toISOString()) continue
    const cur = usage.get(oid) ?? { bytes: 0, sessions: 0 }
    usage.set(oid, { bytes: cur.bytes + l.bytesIn + l.bytesOut, sessions: cur.sessions + 1 })
  }
  const totalBytes = [...usage.values()].reduce((s, v) => s + v.bytes, 0)

  const attributed = new Map<string, number>()
  let unattributed = 0
  for (const o of orders) {
    if (o.origin === 'portal' && o.nasId && nasOwner.has(o.nasId)) {
      const oid = nasOwner.get(o.nasId)!
      attributed.set(oid, (attributed.get(oid) ?? 0) + o.amountPoisha)
    } else unattributed += o.amountPoisha
  }

  for (const owner of db.owners) {
    const gross = attributed.get(owner.id) ?? 0
    const u = usage.get(owner.id)
    const extra = totalBytes > 0 && u ? Math.floor(unattributed * (u.bytes / totalBytes)) : 0
    const ownGross = gross + extra
    const ownOrders = orders.filter(o => o.origin === 'portal' && o.nasId && nasOwner.get(o.nasId) === owner.id).length
    const ownAmount = Math.floor((ownGross * shareBps) / 10000)
    let row = db.monthlyEarnings.find(m => m.ownerId === owner.id && m.month === month)
    if (!row) {
      row = {
        id: uid('me_'), ownerId: owner.id, month, grossPoisha: 0, refundsPoisha: 0, shareBps,
        amountPoisha: 0, ordersCount: 0, guestBytes: 0, guestSessions: 0, status: 'draft',
        payoutRef: null, paidAt: null, createdAt: nowIso(),
      }
      db.monthlyEarnings.push(row)
    }
    if (row.status === 'draft') {
      row.grossPoisha = ownGross
      row.shareBps = shareBps
      row.amountPoisha = ownAmount
      row.ordersCount = ownOrders
      row.guestBytes = u?.bytes ?? 0
      row.guestSessions = u?.sessions ?? 0
    }
  }
  void totalNet
}

export function serializeEarning(r: MonthlyEearningAlias): {
  month: string; amountPoisha: number; grossPoisha: number; refundsPoisha: number
  shareBps: number; ordersCount: number; guestBytes: number; guestSessions: number
  status: string; payoutRef: string | null; paidAt: string | null
} {
  return {
    month: r.month, amountPoisha: r.amountPoisha, grossPoisha: r.grossPoisha,
    refundsPoisha: r.refundsPoisha, shareBps: r.shareBps, ordersCount: r.ordersCount,
    guestBytes: r.guestBytes, guestSessions: r.guestSessions,
    status: r.status, payoutRef: r.payoutRef, paidAt: r.paidAt,
  }
}
type MonthlyEearningAlias = MonthlyEarning

// ---------- persistence (Firebase Realtime Database — RTDB ONLY) ----------
// Boot:   hdBoot() loads the tree once; if it is empty the demo-account
//         seed is written to Firebase automatically (owner edits later).
// Writes: hdSave() dispatches the local event instantly (UI updates
//         immediately) and flushes ONLY the changed top-level collections
//         to RTDB with a short debounce (multi-path update) — so many
//         devices/apps can write at the same time without clobbering
//         each other's collections.
// Reads:  rtdbSubscribe adopts REMOTE CHANGES PER COLLECTION — a key
//         with a pending local change is never overwritten by remote.
const ARRAY_KEYS = [
  'adminUsers', 'gateways', 'owners', 'locations', 'devices', 'privateWifis',
  'privateDevices', 'guestUsers', 'otpRequests', 'sessions', 'portalTokens',
  'rememberTokens', 'plans', 'grants', 'orders', 'sessionLogs', 'monthlyEarnings',
  'withdrawals', 'alerts', 'blocks', 'earlyAccess', 'audit',
] as const

const ALL_KEYS: string[] = ['v', 'flags', 'sys', 'seededAt', 'mediaCfg', ...ARRAY_KEYS]

let cache: DB | null = null
let lastHk = 0
let booted = false
let bootPromise: Promise<void> | null = null
let dirty = false
let flushTimer: ReturnType<typeof setTimeout> | null = null
const lastWire = new Map<string, string>() // per-collection last known wire JSON

function wireOf(key: string, value: unknown): string {
  return JSON.stringify(value ?? null)
}

/** Firebase RTDB drops empty arrays and has no undefined — restore the exact DB shape per key. */
function normalizeKey(key: string, value: unknown): unknown {
  if ((ARRAY_KEYS as readonly string[]).includes(key)) return Array.isArray(value) ? value : []
  if (key === 'flags') return { ...buildSeed().flags, ...(value && typeof value === 'object' ? value : {}) }
  if (key === 'sys') {
    // merge over defaults — keeps older databases valid when new settings ship
    const base = buildSeed().sys
    const cur = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
    const merged: Record<string, unknown> = { ...base }
    for (const k of Object.keys(base)) if (cur[k] !== undefined) merged[k] = cur[k]
    return merged
  }
  if (key === 'mediaCfg') return value && typeof value === 'object' ? value : null
  if (key === 'v') return 2
  return typeof value === 'string' ? value : (value ?? null)
}

function safeDb(v: unknown): DB | null {
  try {
    if (!v || typeof v !== 'object') return null
    const raw = v as Record<string, unknown>
    if (raw.v !== 2 || !Array.isArray(raw.plans)) return null
    const out: Record<string, unknown> = {}
    for (const k of ALL_KEYS) out[k] = normalizeKey(k, raw[k])
    return out as unknown as DB
  } catch { /* ignore */ }
  return null
}

function markWire(db: DB) {
  for (const k of ALL_KEYS) lastWire.set(k, wireOf(k, (db as unknown as Record<string, unknown>)[k]))
}

function scheduleFlush(delay = 1200) {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(flushNow, delay)
}

/** One-time boot: adopt Firebase RTDB state or auto-seed the demo accounts. */
export function hdBoot(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (!bootPromise) {
    bootPromise = (async () => {
      const remote = await rtdbGet()
      const parsed = remote ? safeDb(remote) : null
      if (parsed) {
        cache = parsed
      } else {
        if (!cache) cache = buildSeed()
        await rtdbPut(cache)
      }
      dirty = false
      markWire(cache)
      booted = true
      // live remote sync — every device/app follows the same database,
      // merged per collection (pending local changes always win)
      rtdbSubscribe(remote2 => {
        const p2 = remote2 ? safeDb(remote2) : null
        const c = cache
        if (!p2 || !c) return
        const rec = c as unknown as Record<string, unknown>
        const pre = p2 as unknown as Record<string, unknown>
        let changed = false
        for (const k of ALL_KEYS) {
          const rk = wireOf(k, pre[k])
          if (rk === lastWire.get(k)) continue
          if (dirty && wireOf(k, rec[k]) !== lastWire.get(k)) continue // local pending change wins
          rec[k] = pre[k]
          lastWire.set(k, rk)
          changed = true
        }
        if (changed) window.dispatchEvent(new CustomEvent(HD_EV))
      })
      window.dispatchEvent(new CustomEvent(HD_EV))
    })()
  }
  return bootPromise
}

export function hdLoad(): DB {
  if (typeof window === 'undefined') return buildSeed()
  if (!cache) cache = buildSeed()
  void hdBoot()
  return cache
}

/** update UI now, flush only changed collections to RTDB (debounced) */
export function hdSave() {
  if (typeof window === 'undefined' || !cache) return
  dirty = true
  window.dispatchEvent(new CustomEvent(HD_EV))
  scheduleFlush()
}

async function flushNow() {
  flushTimer = null
  const c = cache
  if (!c || !booted || !dirty) return
  const rec = c as unknown as Record<string, unknown>
  const payload: Record<string, unknown> = {}
  for (const k of ALL_KEYS) {
    const ck = wireOf(k, rec[k])
    if (ck !== lastWire.get(k)) {
      payload[k] = rec[k]
      lastWire.set(k, ck)
    }
  }
  if (Object.keys(payload).length === 0) { dirty = false; return }
  const done = await rtdbUpdate(payload)
  if (!done) { dirty = true; return } // retry on next save
  // local changes made while the request was in flight?
  let more = false
  for (const k of ALL_KEYS) {
    if (wireOf(k, rec[k]) !== lastWire.get(k)) { more = true; break }
  }
  dirty = more
  if (more) scheduleFlush(300)
}

export function hdSubscribe(fn: () => void): () => void {
  const h = () => fn()
  window.addEventListener(HD_EV, h)
  window.addEventListener('storage', h)
  return () => {
    window.removeEventListener(HD_EV, h)
    window.removeEventListener('storage', h)
  }
}

/** run housekeeping at most every 15s and persist */
export function hdTick() {
  const db = hdLoad()
  const t = Date.now()
  if (t - lastHk < 15000) return
  lastHk = t
  housekeeping(db)
  hdSave()
}

/** wipe the Firebase tree, re-seed the demo accounts, end every session */
export async function hdReset() {
  cache = buildSeed()
  lastHk = 0
  dirty = false
  lastWire.clear()
  if (typeof window !== 'undefined') {
    localStorage.removeItem('hl_sess')
  }
  await rtdbWipe()
  await rtdbPut(cache)
  markWire(cache)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(HD_EV))
  }
}

export function hdAudit(db: DB, actorId: string, actorName: string, action: string, target: string) {
  db.audit.unshift({ id: uid('ad_'), actorId, actorName, action, target, createdAt: nowIso() })
  if (db.audit.length > 400) db.audit.length = 400
}
