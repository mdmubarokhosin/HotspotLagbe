// ============================================================
// Hotspot Lagbe — in-browser API emulator (Firebase RTDB backed)
// ------------------------------------------------------------
// Implements the EXACT contract of the original REST API
// (same paths, same request/response shapes, same status codes)
// backed by the shared store persisted in Firebase Realtime
// Database (store.ts -> rtdb.ts). Firestore is never used.
// ============================================================
import {
  hdLoad, hdSave, hdTick, hdReset, hdBoot, hdAudit, uid, rndHex, rndInt, normPhone, maskPhone,
  guestRefFor, housekeeping, activeGrantFor, grantBlockedReason, openSession,
  recalcMonth, serializeEarning, monthsBack, nowIso, iso, sysNum,
  ALL_PERMS, type DB, type AdminUser, type Lang, type Owner, type Withdrawal,
} from './store'

export type ApiRes = { ok: boolean; status: number; body: any }

// ---------- response helpers ----------
function okRes(data: Record<string, unknown> = {}, status = 200): ApiRes {
  return { ok: true, status, body: { ok: true, ...data } }
}
function failRes(status: number, message: string, extra: Record<string, unknown> = {}): ApiRes {
  return { ok: false, status, body: { ok: false, message, ...extra } }
}
/** taka string used inside notification texts ("৳1,234.50") */
function money2(poisha: number): string {
  return '৳' + (poisha / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })
}
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']
/** Bengali-digit taka string for textBn notifications */
function moneyBn(poisha: number): string {
  return money2(poisha).replace(/\d/g, d => BN_DIGITS[Number(d)])
}

// ---------- sessions ----------
const SESS_KEY = 'hl_sess'
const SESSION_DAYS = 30

type ClientSess = { owner?: string; user?: string; admin?: string } // token per role
function readClientSess(): ClientSess {
  if (typeof window === 'undefined') return {}
  try { return JSON.parse(localStorage.getItem(SESS_KEY) || '{}') } catch { return {} }
}
function writeClientSess(s: ClientSess) {
  try { localStorage.setItem(SESS_KEY, JSON.stringify(s)) } catch { /* ignore */ }
}
function createSession(db: DB, role: 'owner' | 'user' | 'admin', ref: { ownerId?: string; userId?: string; adminUserId?: string }): string {
  const token = rndHex(24)
  db.sessions.push({
    id: uid('ss_'), token, role,
    ownerId: ref.ownerId ?? null, userId: ref.userId ?? null, adminUserId: ref.adminUserId ?? null,
    expiresAt: iso(Date.now() + SESSION_DAYS * 86400000), createdAt: nowIso(),
  })
  if (db.sessions.length > 200) db.sessions.splice(0, db.sessions.length - 200)
  const cs = readClientSess()
  cs[role] = token
  writeClientSess(cs)
  return token
}
function destroySession(role: 'owner' | 'user' | 'admin') {
  const cs = readClientSess()
  const token = cs[role]
  const db = hdLoad()
  if (token) db.sessions = db.sessions.filter(s => s.token !== token)
  delete cs[role]
  writeClientSess(cs)
}
function sessOwner(db: DB) {
  const t = readClientSess().owner
  if (!t) return null
  const s = db.sessions.find(x => x.token === t)
  if (!s || s.role !== 'owner' || s.expiresAt < nowIso() || !s.ownerId) return null
  return db.owners.find(o => o.id === s.ownerId) ?? null
}
function sessUser(db: DB) {
  const t = readClientSess().user
  if (!t) return null
  const s = db.sessions.find(x => x.token === t)
  if (!s || s.role !== 'user' || s.expiresAt < nowIso() || !s.userId) return null
  return db.guestUsers.find(u => u.id === s.userId) ?? null
}
function sessAdmin(db: DB): AdminUser | null {
  const t = readClientSess().admin
  if (!t) return null
  const s = db.sessions.find(x => x.token === t)
  if (!s || s.role !== 'admin' || s.expiresAt < nowIso() || !s.adminUserId) return null
  const u = db.adminUsers.find(a => a.id === s.adminUserId)
  if (!u || u.status !== 'active') return null
  return u
}
function hasPerm(u: AdminUser, key: string): boolean {
  if (u.role === 'master_admin') return true
  return u.permissions.includes(key)
}

// ---------- OTP ----------
// TTL & max attempts are system settings (Admin → Settings → Portal & OTP)
function otpTtl(db: DB): number {
  const v = Math.round(Number(db.sys?.otpTtlSec))
  return Number.isFinite(v) && v >= 120 && v <= 600 ? v : 300
}
function otpMax(db: DB): number {
  const v = Math.round(Number(db.sys?.otpMaxAttempts))
  return Number.isFinite(v) && v >= 3 && v <= 10 ? v : 6
}

function startOtpDb(db: DB, opts: { phone: string; role: 'owner' | 'user' | 'portal'; lang?: string; nasId?: string; clientMac?: string; acceptTerms?: boolean }) {
  const code = String(Math.floor(100000 + Math.random() * 900000))
  const requestId = rndHex(16)
  db.otpRequests.push({
    id: uid('otp_'), requestId, phone: opts.phone, role: opts.role, code,
    lang: opts.lang === 'en' ? 'en' : 'bn', nasId: opts.nasId ?? null, clientMac: opts.clientMac ?? null,
    acceptTerms: !!opts.acceptTerms, attempts: 0,
    expiresAt: iso(Date.now() + otpTtl(db) * 1000), consumed: false, createdAt: nowIso(),
  })
  // keep list short
  if (db.otpRequests.length > 60) db.otpRequests.splice(0, db.otpRequests.length - 60)
  return { requestId, expiresInSec: otpTtl(db), resendAfterSec: 60, devCode: code }
}

/** OTP requests allowed per phone per hour (Admin → Settings → Limits) */
function otpRateOk(db: DB, phone: string): boolean {
  const max = sysNum(db, 'maxOtpPerHour', 1, 20, 8)
  const since = iso(Date.now() - 3600000)
  const n = db.otpRequests.filter(r => r.phone === phone && r.createdAt >= since).length
  return n < max
}

/** portal token validity window (Admin → Settings → Limits → session idle) */
function portalTtlMs(db: DB): number {
  return sysNum(db, 'sessionIdleMin', 15, 720, 60) * 60000
}
function verifyOtpDb(db: DB, requestId: string, code: string, role: 'owner' | 'user' | 'portal') {
  const rec = db.otpRequests.find(r => r.requestId === requestId)
  if (!rec || rec.role !== role) return { ok: false as const, status: 404, message: 'otp_not_found' }
  if (rec.consumed || rec.expiresAt < nowIso()) return { ok: false as const, status: 410, message: 'otp_expired' }
  if (rec.attempts >= otpMax(db)) return { ok: false as const, status: 429, message: 'otp_too_many' }
  if (rec.code !== code) {
    rec.attempts += 1
    return { ok: false as const, status: 400, message: 'otp_wrong' }
  }
  rec.consumed = true
  return { ok: true as const, rec }
}

// ---------- payments ----------
const VALID_GW = ['bkash', 'nagad', 'rocket', 'upay', 'tap', 'ok-wallet', 'marcent', 'pathao-pay', 'mcash', 'cellfin', 'sslcommerz', 'mock']
function normalizeGateway(db: DB, g: unknown): string | null {
  const v = String(g ?? '').toLowerCase()
  if (!VALID_GW.includes(v)) return null
  const cfg = db.gateways.find(x => x.id === v)
  if (cfg && !cfg.enabled) return null
  return v
}
function createOrder(db: DB, opts: { userId: string; planId: string; gateway: string; origin: 'user' | 'portal'; nasId?: string; pricePoisha?: number }) {
  const plan = db.plans.find(p => p.id === opts.planId)
  if (!plan || !plan.active) return { ok: false as const, error: 'plan_not_available' }
  const order = {
    id: uid('or_'), userId: opts.userId, planId: plan.id, planName: plan.nameBn,
    amountPoisha: opts.pricePoisha ?? plan.pricePoisha, gateway: opts.gateway, status: 'pending' as const,
    externalRef: null, paidAt: null, origin: opts.origin, nasId: opts.nasId ?? null, createdAt: nowIso(),
  }
  db.orders.push(order)
  return { ok: true as const, error: null, order }
}

// per-location pack override (owner-controlled price / on-off) for a nasId
function locOverrideFor(db: DB, planId: string, nasId: string | null | undefined) {
  if (!nasId) return null
  const device = db.devices.find(d => d.nasId === nasId)
  if (!device?.locationId) return null
  const loc = db.locations.find(l => l.id === device.locationId)
  return loc?.planOverrides?.[planId] ?? null
}
function fulfillOrder(db: DB, orderId: string, externalRef?: string) {
  const order = db.orders.find(o => o.id === orderId)
  if (!order || order.status === 'paid') return order
  const now = Date.now()
  order.status = 'paid'
  order.paidAt = iso(now)
  order.externalRef = externalRef ?? ('MOCK' + rndHex(5).toUpperCase())
  const plan = db.plans.find(p => p.id === order.planId)
  if (plan) {
    db.grants.push({
      id: uid('gr_'), userId: order.userId, planId: plan.id, planName: plan.nameBn, type: 'time',
      startsAt: iso(now), expiresAt: iso(now + plan.durationMinutes * 60000),
      dataCapMb: plan.dataCapMb ?? null, dataUsedBytes: 0,
      speedDownKbps: plan.speedDownKbps, speedUpKbps: plan.speedUpKbps,
      deviceLimit: plan.deviceLimit, status: 'active', locationId: null, orderId: order.id,
      createdAt: iso(now),
    })
  }
  recalcMonth(db, monthsBack(1)[0])
  return order
}

// ---------- serializers ----------
function serGrant(g: NonNullable<ReturnType<typeof activeGrantFor>>) {
  return {
    planName: g.planName, startsAt: g.startsAt, expiresAt: g.expiresAt,
    dataCapMb: g.dataCapMb, dataUsedBytes: g.dataUsedBytes,
    speedDownKbps: g.speedDownKbps, speedUpKbps: g.speedUpKbps,
    deviceLimit: g.deviceLimit, id: g.id, status: g.status, type: g.type,
  }
}
function makeLogonUrl(challenge: string, extra = '') {
  const c = challenge || rndHex(16)
  return `#/portal/logon?c=${encodeURIComponent(c)}${extra ? '&' + extra : ''}`
}
function ensureWifi(db: DB, locId: string) {
  let pw = db.privateWifis.find(w => w.locationId === locId)
  if (!pw) {
    pw = {
      id: uid('pw_'), locationId: locId, ssid: 'My-WiFi', psk: 'changeme123',
      guestSsid: 'Hotspot Lagbe WiFi', guestPsk: 'guest12345', guestRotateDays: 0, guestRotatedAt: null, approvalMode: false,
    }
    db.privateWifis.push(pw)
  }
  return pw
}
function wifiJson(pw: NonNullable<ReturnType<typeof ensureWifi>>) {
  return {
    ssid: pw.ssid, psk: pw.psk, guestSsid: pw.guestSsid, guestPsk: pw.guestPsk,
    guestRotateDays: pw.guestRotateDays, guestRotatedAt: pw.guestRotatedAt, approvalMode: pw.approvalMode,
  }
}

// ---------- router ----------
export async function hdApi(path: string, method = 'GET', data?: unknown): Promise<ApiRes> {
  // Firebase RTDB boot first — no request may run against fallback state
  await hdBoot()
  // small artificial latency so UIs show realistic loading states
  await new Promise(r => setTimeout(r, 60 + Math.random() * 140))
  const db = hdLoad()
  hdTick()

  const m = method.toUpperCase()
  const p = path.split('?')[0].replace(/\/+$/, '') || '/'
  const q = new URLSearchParams(path.includes('?') ? path.slice(path.indexOf('?') + 1) : '')
  const seg = p.replace(/^\/api/, '').split('/').filter(Boolean)
  const b = (data && typeof data === 'object') ? data as Record<string, unknown> : {}

  // --------------- FIRMWARE (OpenWrt device API) ---------------
  // The Hotspot Lagbe custom firmware ("hl-agent") claims the router with
  // the code shown in the host panel, then heartbeats every minute. The
  // response carries the live settings the owner controls (share limits,
  // SSIDs, schedule) so the router always matches the panel.
  if (p === '/api/device/claim' && m === 'POST') {
    const claimCode = String(b.claimCode ?? '').trim().toUpperCase()
    const mac = String(b.mac ?? '').trim()
    const model = String(b.model ?? '').trim().slice(0, 40)
    const fw = String(b.fwVersion ?? '').trim().slice(0, 20)
    if (!claimCode) return failRes(400, 'invalid_claim')
    const device = db.devices.find(d => d.claimCode === claimCode && d.status !== 'rejected')
    if (!device) return failRes(404, 'claim_not_found')
    const loc = device.locationId ? db.locations.find(l => l.id === device.locationId) : null
    if (!loc) return failRes(404, 'location_missing')
    device.status = 'online'
    device.lastSeenAt = nowIso()
    if (model) device.model = model
    if (fw) device.hwVersion = fw
    if (mac) device.secret = device.secret // secret stays as issued
    const pw = db.privateWifis.find(w => w.locationId === loc.id)
    hdAudit(db, device.id, device.nasId, 'device_claim', loc.name)
    hdSave()
    return okRes({
      nasId: device.nasId,
      secret: device.secret,
      location: { id: loc.id, name: loc.name, area: loc.area, mode: loc.mode },
      settings: {
        shareEnabled: loc.shareEnabled,
        shareMaxDownKbps: loc.shareMaxDownKbps,
        shareMaxUpKbps: loc.shareMaxUpKbps,
        maxGuests: loc.maxGuests,
        hostPriority: loc.hostPriority,
        shareWindows: loc.shareWindows,
        privateWifi: pw ? { ssid: pw.ssid, guestSsid: pw.guestSsid } : null,
      },
    })
  }

  if (p === '/api/device/heartbeat' && m === 'POST') {
    const nasId = String(b.nasId ?? '').trim()
    const secret = String(b.secret ?? '').trim()
    if (!nasId || !secret) return failRes(400, 'invalid_input')
    const device = db.devices.find(d => d.nasId === nasId && d.secret === secret && d.status !== 'rejected')
    if (!device) return failRes(401, 'device_invalid')
    housekeeping(db)
    device.status = 'online'
    device.lastSeenAt = nowIso()
    const loc = device.locationId ? db.locations.find(l => l.id === device.locationId) : null
    if (loc) {
      const nowS = nowIso()
      loc.guestsNow = db.sessionLogs.filter(s => s.locationId === loc.id && (!s.endedAt || s.endedAt > nowS)).length
    }
    const pw = loc ? db.privateWifis.find(w => w.locationId === loc.id) : null
    hdSave()
    return okRes({
      ok: true,
      ts: nowIso(),
      guestsNow: loc?.guestsNow ?? 0,
      settings: loc ? {
        shareEnabled: loc.shareEnabled,
        shareMaxDownKbps: loc.shareMaxDownKbps,
        shareMaxUpKbps: loc.shareMaxUpKbps,
        maxGuests: loc.maxGuests,
        hostPriority: loc.hostPriority,
        shareWindows: loc.shareWindows,
        privateWifi: pw ? { ssid: pw.ssid, guestSsid: pw.guestSsid } : null,
      } : null,
    })
  }

  // --------------- PUBLIC / PORTAL ---------------

  // public brand & portal configuration (brand text, support contacts,
  // default language, maintenance flag, announcements — all controlled
  // from Admin → Settings)
  if (p === '/api/portal/brand') {
    const s = db.sys
    const lang: Lang = q.get('lang') === 'en' || s.portalDefaultLang === 'en' ? 'en' : 'bn'
    const notice = lang === 'en' ? (s.portalNoticeEn || s.portalNoticeBn || '') : (s.portalNoticeBn || s.portalNoticeEn || '')
    const maint = lang === 'en' ? (s.maintenanceNoteEn || s.maintenanceNoteBn || '') : (s.maintenanceNoteBn || s.maintenanceNoteEn || '')
    return okRes({
      brand: {
        brandName: s.brandName || 'Hotspot Lagbe',
        supportPhone: s.supportPhone || '',
        supportEmail: s.supportEmail || '',
        defaultLang: s.portalDefaultLang === 'en' ? 'en' : 'bn',
        maintenance: !!s.portalMaintenance,
        notice: notice.trim(),
        maintenanceNote: maint.trim(),
      },
    })
  }

  // live session status for the portal session dashboard (#/portal/status)
  if (p === '/api/portal/status' && m === 'POST') {
    if (!b.portalToken) return failRes(400, 'invalid_input')
    const pt = db.portalTokens.find(x => x.token === String(b.portalToken))
    if (!pt || pt.expiresAt < nowIso()) return failRes(401, 'portal_token_invalid')
    housekeeping(db)
    const grant = activeGrantFor(db, pt.userId)
    const sess = db.sessionLogs.find(s => s.userId === pt.userId && s.deviceMac === pt.clientMac && (!s.endedAt || s.endedAt > nowIso()))
    const device = db.devices.find(d => d.nasId === pt.nasId)
    const loc = device?.locationId ? db.locations.find(l => l.id === device.locationId) : null
    hdSave()
    return okRes({
      grant: grant ? serGrant(grant) : null,
      shopReason: grantBlockedReason(grant),
      session: sess ? { startedAt: sess.startedAt, ip: sess.ip, bytesIn: sess.bytesIn, bytesOut: sess.bytesOut } : null,
      location: loc ? { name: loc.name, area: loc.area, guestsNow: loc.guestsNow, maxGuests: loc.maxGuests } : null,
      device: device ? { nasId: device.nasId, model: device.model, status: device.status } : null,
    })
  }

  if (p === '/api/portal/otp/start' && m === 'POST') {
    // maintenance mode — portal logon paused (controlled from Admin → Settings)
    if (db.sys.portalMaintenance) return failRes(503, 'portal_maintenance')
    const phone = normPhone(b.phone)
    const nasId = String(b.nasId ?? '').trim()
    const clientMac = String(b.clientMac ?? '').trim()
    if (!phone) return failRes(400, 'invalid_phone')
    if (!nasId || !clientMac) return failRes(400, 'invalid_portal_context')
    if (!b.acceptTerms) return failRes(400, 'terms_required')
    const device = db.devices.find(d => d.nasId === nasId)
    if (!device || !device.locationId) return failRes(404, 'nas_not_found')
    // guestSignupOpen OFF = new guest registration paused (existing guests unaffected)
    if (!db.guestUsers.some(u => u.phone === phone) && !db.sys.guestSignupOpen) return failRes(403, 'signup_closed')
    // per-phone hourly OTP limit (Admin → Settings → Limits)
    if (!otpRateOk(db, phone)) return failRes(429, 'otp_rate_limited')
    const res = startOtpDb(db, { phone, role: 'portal', lang: b.lang as string, nasId, clientMac, acceptTerms: true })
    hdSave()
    return okRes(res)
  }

  if (p === '/api/portal/otp/verify' && m === 'POST') {
    if (!b.requestId || !/^\d{6}$/.test(String(b.code ?? ''))) return failRes(400, 'invalid_input')
    const v = verifyOtpDb(db, String(b.requestId), String(b.code), 'portal')
    if (!v.ok) { hdSave(); return failRes(v.status, v.message) }
    housekeeping(db)
    const phone = v.rec.phone
    let user = db.guestUsers.find(u => u.phone === phone)
    if (!user) {
      user = { id: uid('gu_'), phone, lang: v.rec.lang, memberSince: nowIso(), createdAt: nowIso() }
      db.guestUsers.push(user)
    }
    const nasId = v.rec.nasId ?? ''
    const clientMac = v.rec.clientMac ?? ''
    const device = db.devices.find(d => d.nasId === nasId)
    const locationId = device?.locationId ?? null
    if (locationId) {
      const ref = guestRefFor(user.id, locationId)
      const block = db.blocks.find(x => x.locationId === locationId && x.guestRef === ref && x.expiresAt > nowIso())
      if (block) { hdSave(); return failRes(403, 'blocked', { blockedUntil: block.expiresAt }) }
    }
    const grant = activeGrantFor(db, user.id)
    const shopReason = grantBlockedReason(grant)
    const portalToken = rndHex(20)
    db.portalTokens.push({ id: uid('pt_'), token: portalToken, userId: user.id, clientMac, nasId, expiresAt: iso(Date.now() + portalTtlMs(db)), createdAt: nowIso() })
    const rememberToken = rndHex(20)
    db.rememberTokens.push({ id: uid('rt_'), token: rememberToken, userId: user.id, clientMac, nasId, createdAt: nowIso() })
    if (locationId && grant) openSession(db, user.id, locationId, clientMac)
    hdSave()
    return okRes({
      portalToken,
      rememberToken,
      grant: grant ? serGrant(grant) : null,
      shopReason,
      logonUrl: grant ? makeLogonUrl(String(b.challenge ?? ''), 'u=' + encodeURIComponent(String(b.userurl ?? ''))) : null,
      user: { phoneMasked: maskPhone(user.phone) },
    })
  }

  if (p === '/api/portal/resume' && m === 'POST') {
    if (!b.rememberToken || !b.clientMac) return failRes(400, 'invalid_input')
    const rt = db.rememberTokens.find(x => x.token === String(b.rememberToken))
    if (!rt || rt.clientMac !== String(b.clientMac)) return failRes(403, 'resume_invalid')
    housekeeping(db)
    const user = db.guestUsers.find(u => u.id === rt.userId)
    if (!user) return failRes(403, 'resume_invalid')
    const nasId = String(b.nasId ?? rt.nasId ?? '')
    const device = db.devices.find(d => d.nasId === nasId)
    const locationId = device?.locationId ?? null
    if (locationId) {
      const ref = guestRefFor(user.id, locationId)
      const block = db.blocks.find(x => x.locationId === locationId && x.guestRef === ref && x.expiresAt > nowIso())
      if (block) { hdSave(); return failRes(403, 'blocked', { blockedUntil: block.expiresAt }) }
    }
    const grant = activeGrantFor(db, user.id)
    const portalToken = rndHex(20)
    db.portalTokens.push({ id: uid('pt_'), token: portalToken, userId: user.id, clientMac: String(b.clientMac), nasId, expiresAt: iso(Date.now() + portalTtlMs(db)), createdAt: nowIso() })
    if (locationId && grant) openSession(db, user.id, locationId, String(b.clientMac))
    hdSave()
    return okRes({
      ok: true,
      portalToken,
      grant: grant ? serGrant(grant) : null,
      shopReason: grantBlockedReason(grant),
      logonUrl: grant ? makeLogonUrl(String(b.challenge ?? ''), 'u=' + encodeURIComponent(String(b.userurl ?? ''))) : null,
      user: { phoneMasked: maskPhone(user.phone) },
    })
  }

  if (p === '/api/portal/plans') {
    const token = q.get('portalToken') ?? ''
    let pt: DB['portalTokens'][number] | undefined
    if (token) {
      pt = db.portalTokens.find(x => x.token === token)
      if (!pt || pt.expiresAt < nowIso()) return failRes(401, 'portal_token_invalid')
    }
    const plans = [...db.plans].filter(x => x.active).sort((a, x) => a.sortOrder - x.sortOrder)
    return okRes({
      plans: plans
        .filter(x => !locOverrideFor(db, x.id, pt?.nasId)?.disabled)
        .map(x => ({
          id: x.id, nameBn: x.nameBn, nameEn: x.nameEn,
          pricePoisha: locOverrideFor(db, x.id, pt?.nasId)?.pricePoisha ?? x.pricePoisha,
          basePricePoisha: x.pricePoisha,
          durationMinutes: x.durationMinutes, speedDownKbps: x.speedDownKbps, speedUpKbps: x.speedUpKbps,
          dataCapMb: x.dataCapMb, deviceLimit: x.deviceLimit,
        })),
    })
  }

  if (p === '/api/portal/buy' && m === 'POST') {
    if (!b.portalToken || !b.planId) return failRes(400, 'invalid_input')
    const pt = db.portalTokens.find(x => x.token === String(b.portalToken))
    if (!pt || pt.expiresAt < nowIso()) return failRes(401, 'portal_token_invalid')
    const gateway = normalizeGateway(db, b.gateway)
    if (!gateway) return failRes(400, 'invalid_gateway')
    const ov = locOverrideFor(db, String(b.planId), pt.nasId)
    if (ov?.disabled) return failRes(400, 'plan_not_available')
    const res = createOrder(db, { userId: pt.userId, planId: String(b.planId), gateway, origin: 'portal', nasId: pt.nasId, pricePoisha: ov?.pricePoisha ?? undefined })
    if (!res.ok) return failRes(400, res.error)
    hdSave()
    return okRes({ orderId: res.order.id, redirectUrl: `#/pay/${res.order.id}` })
  }

  if (p === '/api/portal/order-status' && m === 'POST') {
    if (!b.portalToken || !b.orderId) return failRes(400, 'invalid_input')
    const pt = db.portalTokens.find(x => x.token === String(b.portalToken))
    if (!pt || pt.expiresAt < nowIso()) return failRes(401, 'portal_token_invalid')
    const order = db.orders.find(o => o.id === String(b.orderId) && o.userId === pt.userId)
    if (!order) return failRes(404, 'not_found')
    housekeeping(db)
    const grant = activeGrantFor(db, pt.userId)
    const shopReason = grantBlockedReason(grant)
    const logonUrl = grant
      ? makeLogonUrl(String(b.challenge || rndHex(16)), b.userurl ? 'u=' + encodeURIComponent(String(b.userurl)) : '')
      : null
    hdSave()
    return okRes({
      status: order.status,
      ok: !!grant,
      shopReason,
      grant: grant ? { planName: grant.planName, expiresAt: grant.expiresAt } : null,
      logonUrl,
    })
  }

  // --------------- GUEST (USER) APP ---------------
  if (p === '/api/user/auth/otp/start' && m === 'POST') {
    const phone = normPhone(b.phone)
    if (!phone) return failRes(400, 'invalid_phone')
    // guestSignupOpen OFF = new guest registration paused (existing guests unaffected)
    if (!db.guestUsers.some(u => u.phone === phone) && !db.sys.guestSignupOpen) return failRes(403, 'signup_closed')
    // per-phone hourly OTP limit (Admin → Settings → Limits)
    if (!otpRateOk(db, phone)) return failRes(429, 'otp_rate_limited')
    const res = startOtpDb(db, { phone, role: 'user', lang: b.lang as string })
    hdSave()
    return okRes(res)
  }

  if (p === '/api/user/auth/otp/verify' && m === 'POST') {
    if (!b.requestId || !/^\d{6}$/.test(String(b.code ?? ''))) return failRes(400, 'invalid_input')
    const v = verifyOtpDb(db, String(b.requestId), String(b.code), 'user')
    if (!v.ok) { hdSave(); return failRes(v.status, v.message) }
    const phone = v.rec.phone
    let user = db.guestUsers.find(u => u.phone === phone)
    if (!user) {
      user = { id: uid('gu_'), phone, lang: v.rec.lang, memberSince: nowIso(), createdAt: nowIso() }
      db.guestUsers.push(user)
    }
    if (b.lang === 'bn' || b.lang === 'en') user.lang = b.lang as Lang
    createSession(db, 'user', { userId: user.id })
    hdSave()
    return okRes({ user: { id: user.id, phoneMasked: maskPhone(user.phone), lang: user.lang, memberSince: user.memberSince } })
  }

  if (p === '/api/user/auth/logout' && m === 'POST') {
    destroySession('user')
    hdSave()
    return okRes({})
  }

  if (p === '/api/user/me') {
    const u = sessUser(db)
    if (!u) return failRes(401, 'unauthorized')
    return okRes({ me: { id: u.id, phoneMasked: maskPhone(u.phone), lang: u.lang, memberSince: u.memberSince } })
  }

  if (p === '/api/user/plans') {
    const plans = [...db.plans].filter(x => x.active).sort((a, x) => a.sortOrder - x.sortOrder)
    return okRes({
      plans: plans.map(x => ({
        id: x.id, nameBn: x.nameBn, nameEn: x.nameEn, pricePoisha: x.pricePoisha,
        durationMinutes: x.durationMinutes, speedDownKbps: x.speedDownKbps, speedUpKbps: x.speedUpKbps,
        dataCapMb: x.dataCapMb, deviceLimit: x.deviceLimit,
      })),
    })
  }

  if (p === '/api/user/gateways') {
    const enabled = db.gateways.filter(g => g.enabled && g.kind !== 'sandbox').map(g => g.id)
    return okRes({ gateways: enabled })
  }

  if (p === '/api/user/buy' && m === 'POST') {
    const u = sessUser(db)
    if (!u) return failRes(401, 'unauthorized')
    const gateway = normalizeGateway(db, b.gateway)
    if (!gateway || !b.planId) return failRes(400, 'invalid_input')
    const res = createOrder(db, { userId: u.id, planId: String(b.planId), gateway, origin: 'user' })
    if (!res.ok) return failRes(400, res.error)
    hdSave()
    return okRes({ orderId: res.order.id, redirectUrl: `#/pay/${res.order.id}` })
  }

  if (seg[0] === 'user' && seg[1] === 'orders' && seg[2] && m === 'GET') {
    const u = sessUser(db)
    if (!u) return failRes(401, 'unauthorized')
    const order = db.orders.find(o => o.id === seg[2] && o.userId === u.id)
    if (!order) return failRes(404, 'not_found')
    return okRes({
      order: { id: order.id, status: order.status, planName: order.planName, amountPoisha: order.amountPoisha, gateway: order.gateway, paidAt: order.paidAt, pricePoisha: order.amountPoisha },
    })
  }

  if (p === '/api/user/dashboard') {
    const u = sessUser(db)
    if (!u) return failRes(401, 'unauthorized')
    housekeeping(db)
    const now = new Date()
    const nowS = now.toISOString()
    const current = activeGrantFor(db, u.id)

    const since30 = iso(now.getTime() - 30 * 86400000)
    const logs30 = db.sessionLogs.filter(l => l.userId === u.id && l.startedAt >= since30)
    const sessions30 = logs30.length
    const bytes30 = logs30.reduce((s, l) => s + l.bytesIn + l.bytesOut, 0)
    let minutes30 = 0
    for (const l of logs30) {
      const end = l.endedAt && l.endedAt < nowS ? l.endedAt : nowS
      minutes30 += Math.max(0, Math.round((new Date(end).getTime() - new Date(l.startedAt).getTime()) / 60000))
    }
    const paidOrders30 = db.orders.filter(o => o.userId === u.id && o.status === 'paid' && o.createdAt >= since30)
    const spent30 = paidOrders30.reduce((s, o) => s + o.amountPoisha, 0)

    const daily: { day: string; bytes: number; sessions: number }[] = []
    for (let d = 13; d >= 0; d--) {
      const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d)
      const dayEnd = new Date(dayStart.getTime() + 86400000)
      const dl = logs30.filter(l => l.startedAt >= dayStart.toISOString() && l.startedAt < dayEnd.toISOString())
      daily.push({
        day: `${String(dayStart.getMonth() + 1).padStart(2, '0')}-${String(dayStart.getDate()).padStart(2, '0')}`,
        bytes: dl.reduce((s, l) => s + l.bytesIn + l.bytesOut, 0),
        sessions: dl.length,
      })
    }

    const grants = db.grants.filter(g => g.userId === u.id).sort((a, b2) => (a.expiresAt < b2.expiresAt ? 1 : -1)).slice(0, 10)
    const orders = db.orders.filter(o => o.userId === u.id).sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1)).slice(0, 10)
    const locIds = [...new Set(logs30.map(l => l.locationId))]
    const places = db.locations.filter(l => locIds.includes(l.id))
    const lastAt = new Map<string, string>()
    for (const l of logs30) {
      const prev = lastAt.get(l.locationId)
      if (!prev || l.startedAt > prev) lastAt.set(l.locationId, l.startedAt)
    }

    const ser = (g: typeof grants[number]) => ({
      id: g.id, planName: g.planName, type: g.type, startsAt: g.startsAt, expiresAt: g.expiresAt,
      dataCapMb: g.dataCapMb, dataUsedBytes: g.dataUsedBytes, speedDownKbps: g.speedDownKbps,
      speedUpKbps: g.speedUpKbps, deviceLimit: g.deviceLimit, status: g.status,
    })

    hdSave()
    return okRes({
      dashboard: {
        current: current ? { ...ser(current), locationName: current.locationId ? (places.find(x => x.id === current.locationId)?.name ?? null) : null } : null,
        totals: { sessions30d: sessions30, bytes30d: bytes30, minutes30d: minutes30, spent30dPoisha: spent30 },
        daily,
        grants: grants.map(ser),
        orders: orders.map(o => ({ id: o.id, planName: o.planName, gateway: o.gateway, amountPoisha: o.amountPoisha, status: o.status, createdAt: o.createdAt })),
        places: places.map(x => ({ name: x.name, area: x.area, lastAt: lastAt.get(x.id) ?? x.createdAt })),
      },
    })
  }

  // --------------- OWNER APP ---------------
  if (p === '/api/owner/auth/otp/start' && m === 'POST') {
    const phone = normPhone(b.phone)
    if (!phone) return failRes(400, 'invalid_phone')
    // ownerSignupOpen OFF = new host registration paused (existing hosts unaffected)
    if (!db.owners.some(o => o.phone === phone) && !db.sys.ownerSignupOpen) return failRes(403, 'signup_closed')
    // per-phone hourly OTP limit (Admin → Settings → Limits)
    if (!otpRateOk(db, phone)) return failRes(429, 'otp_rate_limited')
    const res = startOtpDb(db, { phone, role: 'owner', lang: b.lang as string })
    hdSave()
    return okRes(res)
  }

  if (p === '/api/owner/auth/otp/verify' && m === 'POST') {
    if (!b.requestId || !/^\d{6}$/.test(String(b.code ?? ''))) return failRes(400, 'invalid_input')
    const v = verifyOtpDb(db, String(b.requestId), String(b.code), 'owner')
    if (!v.ok) { hdSave(); return failRes(v.status, v.message) }
    const phone = v.rec.phone
    let owner = db.owners.find(o => o.phone === phone)
    if (!owner) {
      const created: Owner = {
        id: uid('ow_'), phone, fullName: '', lang: v.rec.lang, kycStatus: 'none', kycNote: null,
        kycSubmittedAt: null, nid: null, payoutMethod: null, payoutNumber: null, pinHash: null,
        balancePoisha: 0, memberSince: nowIso(), createdAt: nowIso(),
      }
      owner = created
      db.owners.push(created)
      db.alerts.push({
        id: uid('al_'), ownerId: created.id, kind: 'welcome',
        textBn: 'Hotspot Lagbe-এ স্বাগতম! ডিভাইস সেটআপের জন্য আমাদের টিমের সাথে যোগাযোগ করুন।',
        textEn: 'Welcome to Hotspot Lagbe! Contact our team to set up your device.',
        readAt: null, createdAt: nowIso(),
      })
    }
    if (b.lang === 'bn' || b.lang === 'en') owner.lang = b.lang as Lang
    createSession(db, 'owner', { ownerId: owner.id })
    hdSave()
    return okRes({ user: { id: owner.id, phoneMasked: maskPhone(owner.phone), kycStatus: owner.kycStatus, fullName: owner.fullName, lang: owner.lang } })
  }

  if (p === '/api/owner/auth/logout' && m === 'POST') {
    destroySession('owner')
    hdSave()
    return okRes({})
  }

  if (p === '/api/owner/me') {
    const o = sessOwner(db)
    if (!o) return okRes({ me: null })
    return okRes({
      me: {
        id: o.id, fullName: o.fullName, phoneMasked: maskPhone(o.phone),
        kycStatus: o.kycStatus, kycNote: o.kycNote, payoutMethod: o.payoutMethod, payoutNumber: o.payoutNumber,
        pinEnabled: !!o.pinHash, lang: o.lang, memberSince: o.memberSince,
        balancePoisha: typeof o.balancePoisha === 'number' && Number.isFinite(o.balancePoisha) ? o.balancePoisha : 0,
      },
      // platform support contacts (controlled from Admin → Settings)
      support: { brandName: db.sys.brandName || 'Hotspot Lagbe', supportPhone: db.sys.supportPhone || '', supportEmail: db.sys.supportEmail || '' },
    })
  }

  // ---- powerful profile & settings editor ----
  if (p === '/api/owner/profile' && m === 'PATCH') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    if (b.fullName != null) {
      const fullName = String(b.fullName).trim()
      if (fullName.length < 3) return failRes(400, 'err_name')
      o.fullName = fullName
    }
    if (b.lang != null) {
      if (b.lang !== 'bn' && b.lang !== 'en') return failRes(400, 'invalid_lang')
      o.lang = b.lang
    }
    if (b.payoutMethod != null) {
      if (b.payoutMethod !== 'bkash' && b.payoutMethod !== 'nagad') return failRes(400, 'err_method')
      o.payoutMethod = b.payoutMethod
    }
    if (b.payoutNumber != null) {
      const n2 = normPhone(b.payoutNumber)
      if (!n2) return failRes(400, 'err_pay_number')
      o.payoutNumber = n2
    }
    hdSave()
    return okRes({
      me: {
        id: o.id, fullName: o.fullName, phoneMasked: maskPhone(o.phone),
        kycStatus: o.kycStatus, kycNote: o.kycNote, payoutMethod: o.payoutMethod, payoutNumber: o.payoutNumber,
        pinEnabled: !!o.pinHash, lang: o.lang, memberSince: o.memberSince,
        balancePoisha: typeof o.balancePoisha === 'number' && Number.isFinite(o.balancePoisha) ? o.balancePoisha : 0,
      },
    })
  }

  // ---- wallet: withdrawable balance + withdrawal history ----
  if (p === '/api/owner/wallet' && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    housekeeping(db)
    const mine = db.withdrawals.filter(w => w.ownerId === o.id).sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1))
    const pending = mine.filter(w => w.status === 'pending').reduce((s, w) => s + w.amountPoisha, 0)
    hdSave()
    return okRes({
      balancePoisha: typeof o.balancePoisha === 'number' && Number.isFinite(o.balancePoisha) ? o.balancePoisha : 0,
      pendingPoisha: pending,
      minWithdrawPoisha: Math.max(0, Math.round(Number(db.sys.minWithdrawPoisha) || 0)),
      withdrawals: mine.map(w => ({
        id: w.id, amountPoisha: w.amountPoisha, method: w.method, payoutNumber: w.payoutNumber,
        status: w.status, note: w.note, ref: w.ref, decidedAt: w.decidedAt, createdAt: w.createdAt,
      })),
    })
  }

  // ---- apply for withdrawal ANY time — balance is debited IMMEDIATELY.
  //      Admin approve -> withdrawal successful; admin reject -> money returns
  //      to the profile automatically (see /api/admin/withdrawals/decide). ----
  if (p === '/api/owner/withdraw' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    if (typeof o.balancePoisha !== 'number' || !Number.isFinite(o.balancePoisha)) o.balancePoisha = 0
    if (o.kycStatus !== 'verified') return failRes(403, 'kyc_required')
    const method: 'bkash' | 'nagad' | null = b.method === 'bkash' ? 'bkash' : b.method === 'nagad' ? 'nagad' : null
    const payoutNumber = normPhone(b.payoutNumber ?? o.payoutNumber)
    if (!method) return failRes(400, 'err_method')
    if (!payoutNumber) return failRes(400, 'err_pay_number')
    const amount = Math.round(Number(b.amountPoisha))
    if (!Number.isFinite(amount) || amount <= 0) return failRes(400, 'invalid_amount')
    const minW = Math.max(0, Math.round(Number(db.sys.minWithdrawPoisha) || 0))
    if (amount < minW) return failRes(400, 'amount_min', { minWithdrawPoisha: minW })
    if (amount > o.balancePoisha) return failRes(400, 'insufficient_balance', { balancePoisha: o.balancePoisha })
    // immediate debit — the request then waits in the admin panel queue
    o.balancePoisha -= amount
    const w: Withdrawal = {
      id: uid('wd_'), ownerId: o.id, amountPoisha: amount, method, payoutNumber,
      status: 'pending', note: null, decidedAt: null, decidedBy: null, ref: null,
      createdAt: nowIso(),
    }
    db.withdrawals.push(w)
    o.payoutMethod = method
    o.payoutNumber = payoutNumber
    db.alerts.push({
      id: uid('al_'), ownerId: o.id, kind: 'withdrawal',
      textBn: `উইথড্র আবেদন জমা হয়েছে (${moneyBn(amount)}) — অ্যাডমিন অনুমোদনের অপেক্ষায়। টাকা ব্যালেন্স থেকে কাটা হয়েছে।`,
      textEn: `Withdrawal request submitted (${money2(amount)}) — awaiting admin approval. The amount was deducted from your balance.`,
      readAt: null, createdAt: nowIso(),
    })
    hdSave()
    return okRes({ withdrawal: { id: w.id, amountPoisha: w.amountPoisha, status: w.status, createdAt: w.createdAt }, balancePoisha: o.balancePoisha })
  }

  // ---- owner cancels a PENDING withdrawal request — the amount returns
  //      to the profile balance automatically (admin never sees it as payable) ----
  if (p === '/api/owner/withdraw/cancel' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const w = db.withdrawals.find(x => x.id === String(b.id ?? '') && x.ownerId === o.id)
    if (!w) return failRes(404, 'not_found')
    if (w.status !== 'pending') return failRes(400, 'not_pending')
    w.status = 'cancelled'
    w.note = 'মালিক কর্তৃক বাতিল' // owner self-cancel
    w.decidedAt = nowIso()
    w.decidedBy = 'owner (self-cancel)'
    if (typeof o.balancePoisha !== 'number' || !Number.isFinite(o.balancePoisha)) o.balancePoisha = 0
    o.balancePoisha += w.amountPoisha // automatic refund to the profile balance
    db.alerts.push({
      id: uid('al_'), ownerId: o.id, kind: 'withdrawal',
      textBn: `আপনার উইথড্র আবেদন বাতিল হয়েছে — ${moneyBn(w.amountPoisha)} আবার আপনার ব্যালেন্সে যোগ হয়েছে।`,
      textEn: `Your withdrawal request was cancelled — ${money2(w.amountPoisha)} has been returned to your balance.`,
      readAt: null, createdAt: nowIso(),
    })
    hdSave()
    return okRes({ balancePoisha: o.balancePoisha, withdrawal: { id: w.id, status: w.status } })
  }

  if (p === '/api/owner/locations' && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    housekeeping(db)
    const locs = db.locations.filter(l => l.ownerId === o.id)
    hdSave()
    return okRes({
      locations: locs.map(l => ({
        id: l.id, name: l.name, area: l.area, mode: l.mode,
        shareEnabled: l.shareEnabled, shareMaxDownKbps: l.shareMaxDownKbps, shareMaxUpKbps: l.shareMaxUpKbps,
        maxGuests: l.maxGuests, hostPriority: l.hostPriority, shareWindows: l.shareWindows,
        guestsNow: l.guestsNow,
        planOverrides: l.planOverrides ?? {},
        devices: db.devices.filter(d => d.locationId === l.id && d.status !== 'rejected')
          .map(d => ({ id: d.id, nasId: d.nasId, model: d.model, hwVersion: d.hwVersion, claimCode: d.claimCode, status: d.status, lastSeenAt: d.lastSeenAt })),
      })),
    })
  }

  // ---- router management: owner adds their OWN router/location ----
  if (p === '/api/owner/locations' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const name = String(b.name ?? '').trim()
    const area = String(b.area ?? '').trim()
    const mode = b.mode === 'main_router' ? 'main_router' : b.mode === 'setup_box' ? 'setup_box' : null
    if (name.length < 2 || name.length > 60) return failRes(400, 'invalid_name')
    if (area.length < 2 || area.length > 80) return failRes(400, 'invalid_area')
    if (!mode) return failRes(400, 'invalid_mode')
    // limit: routers per host (Admin → Settings → Limits → max locations per owner)
    const maxLoc = sysNum(db, 'maxLocationsPerOwner', 1, 20, 5)
    const mine = db.locations.filter(l => l.ownerId === o.id)
    if (mine.length >= maxLoc) return failRes(400, 'max_locations', { maxLocations: maxLoc })
    const loc = {
      id: uid('lc_'), ownerId: o.id, name, area, mode: mode as 'main_router' | 'setup_box',
      shareEnabled: true, shareMaxDownKbps: 8000, shareMaxUpKbps: 2000, maxGuests: 16, hostPriority: true,
      shareWindows: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '08:00', end: '23:00' }], guestsNow: 0,
      createdAt: nowIso(),
    }
    db.locations.push(loc)
    // default private-wifi record so the WiFi card is ready right away
    ensureWifi(db, loc.id)
    // first router device entry with a claim code — the OpenWrt firmware
    // (or our team) uses this code to link the physical router
    const device = {
      id: uid('dv_'), locationId: loc.id, nasId: 'HL-' + rndHex(3).toUpperCase() + '-' + String(rndInt(100, 999)),
      model: '', hwVersion: '', status: 'pending' as const,
      claimCode: 'CLAIM-' + rndHex(4).toUpperCase(), secret: 'dev-' + rndHex(12),
      lastSeenAt: null, createdAt: nowIso(),
    }
    db.devices.push(device)
    db.alerts.push({
      id: uid('al_'), ownerId: o.id, kind: 'router',
      textBn: `"${name}" রাউটার যোগ হয়েছে। সেটআপের জন্য ক্লেইম কোড ব্যবহার করুন: ${device.claimCode}`,
      textEn: `Router "${name}" was added. Use the claim code to set it up: ${device.claimCode}`,
      readAt: null, createdAt: nowIso(),
    })
    hdAudit(db, o.id, o.fullName || maskPhone(o.phone), 'router_add', name)
    hdSave()
    return okRes({
      location: { id: loc.id, name: loc.name, area: loc.area, mode: loc.mode },
      device: { id: device.id, nasId: device.nasId, claimCode: device.claimCode, status: device.status },
    }, 201)
  }

  if (p === '/api/owner/plans' && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    hdSave()
    return okRes({
      plans: [...db.plans].filter(x => x.active).sort((a, x) => a.sortOrder - x.sortOrder).map(x => ({
        id: x.id, nameBn: x.nameBn, nameEn: x.nameEn, basePricePoisha: x.pricePoisha,
        durationMinutes: x.durationMinutes, speedDownKbps: x.speedDownKbps, dataCapMb: x.dataCapMb,
      })),
    })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg.length === 3 && m === 'PATCH') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    // router identity editing — the owner can rename / re-address / switch mode
    if (b.name != null) {
      const v = String(b.name).trim()
      if (v.length < 2 || v.length > 60) return failRes(400, 'invalid_name')
      loc.name = v
    }
    if (b.area != null) {
      const v = String(b.area).trim()
      if (v.length < 2 || v.length > 80) return failRes(400, 'invalid_area')
      loc.area = v
    }
    if (b.mode != null) {
      if (b.mode !== 'main_router' && b.mode !== 'setup_box') return failRes(400, 'invalid_mode')
      loc.mode = b.mode
    }
    if (typeof b.shareEnabled === 'boolean') loc.shareEnabled = b.shareEnabled
    if (typeof b.hostPriority === 'boolean') loc.hostPriority = b.hostPriority
    if (b.shareMaxDownKbps != null) {
      const v = Math.round(Number(b.shareMaxDownKbps))
      if (!(v >= 500 && v <= 1000000)) return failRes(400, 'invalid_speed')
      loc.shareMaxDownKbps = v
    }
    if (b.shareMaxUpKbps != null) {
      const v = Math.round(Number(b.shareMaxUpKbps))
      if (!(v >= 250 && v <= 1000000)) return failRes(400, 'invalid_speed')
      loc.shareMaxUpKbps = v
    }
    if (b.maxGuests != null) {
      const v = Number(b.maxGuests)
      if (!(Number.isInteger(v) && v >= 0 && v <= 64)) return failRes(400, 'invalid_guests')
      loc.maxGuests = v
    }
    if (Array.isArray(b.shareWindows)) {
      for (const w of b.shareWindows as { days: number[]; start: string; end: string }[]) {
        if (!Array.isArray(w.days) || w.days.length === 0) return failRes(400, 'invalid_window')
        if (!/^\d\d:\d\d$/.test(w.start ?? '') || !/^\d\d:\d\d$/.test(w.end ?? '') || w.start === w.end) return failRes(400, 'invalid_window')
        if (!w.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) return failRes(400, 'invalid_window')
      }
      loc.shareWindows = (b.shareWindows as { days: number[]; start: string; end: string }[])
        .map(w => ({ days: [...w.days].sort(), start: w.start, end: w.end }))
    }
    if (b.planOverrides != null && typeof b.planOverrides === 'object' && !Array.isArray(b.planOverrides)) {
      const po: Record<string, { pricePoisha: number | null; disabled: boolean }> = {}
      for (const [k, v] of Object.entries(b.planOverrides as Record<string, unknown>)) {
        const plan = db.plans.find(p2 => p2.id === k)
        if (!plan) return failRes(400, 'invalid_plan')
        const o = (v && typeof v === 'object' ? v : {}) as { pricePoisha?: unknown; disabled?: unknown }
        let price: number | null = null
        if (o.pricePoisha != null) {
          price = Math.round(Number(o.pricePoisha))
          if (!(Number.isFinite(price) && price >= 100 && price <= 500000)) return failRes(400, 'invalid_price')
          if (price === plan.pricePoisha) price = null // keep null when same as base
        }
        po[k] = { pricePoisha: price, disabled: o.disabled === true }
      }
      loc.planOverrides = po
    }
    hdSave()
    return okRes({
      location: {
        id: loc.id, name: loc.name, area: loc.area, mode: loc.mode,
        shareEnabled: loc.shareEnabled, shareMaxDownKbps: loc.shareMaxDownKbps, shareMaxUpKbps: loc.shareMaxUpKbps,
        maxGuests: loc.maxGuests, hostPriority: loc.hostPriority, shareWindows: loc.shareWindows,
        guestsNow: loc.guestsNow,
        planOverrides: loc.planOverrides ?? {},
      },
    })
  }

  // ---- router management: owner removes a router/location ----
  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg.length === 3 && m === 'DELETE') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const nowS = nowIso()
    const open = db.sessionLogs.filter(s => s.locationId === loc.id && (!s.endedAt || s.endedAt > nowS))
    if (open.length > 0) return failRes(409, 'location_busy', { guestsNow: open.length })
    // detach/remove everything owned by this location
    db.devices = db.devices.filter(d => d.locationId !== loc.id)
    db.privateWifis = db.privateWifis.filter(w => w.locationId !== loc.id)
    db.privateDevices = db.privateDevices.filter(d => d.locationId !== loc.id)
    db.blocks = db.blocks.filter(x => x.locationId !== loc.id)
    db.locations = db.locations.filter(l => l.id !== loc.id)
    hdAudit(db, o.id, o.fullName || maskPhone(o.phone), 'router_remove', loc.name)
    hdSave()
    return okRes({ removed: loc.id })
  }

  // ---- router management: add another claim device for a location ----
  if (p === '/api/owner/devices' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === String(b.locationId ?? '') && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const locDevices = db.devices.filter(d => d.locationId === loc.id && d.status !== 'rejected')
    if (locDevices.length >= 6) return failRes(400, 'max_devices') // 6 routers per location
    const device = {
      id: uid('dv_'), locationId: loc.id, nasId: 'HL-' + rndHex(3).toUpperCase() + '-' + String(rndInt(100, 999)),
      model: '', hwVersion: '', status: 'pending' as const,
      claimCode: 'CLAIM-' + rndHex(4).toUpperCase(), secret: 'dev-' + rndHex(12),
      lastSeenAt: null, createdAt: nowIso(),
    }
    db.devices.push(device)
    hdAudit(db, o.id, o.fullName || maskPhone(o.phone), 'device_add', device.nasId)
    hdSave()
    return okRes({ device: { id: device.id, nasId: device.nasId, claimCode: device.claimCode, status: device.status } }, 201)
  }

  // ---- router management: rename device model ----
  if (seg[0] === 'owner' && seg[1] === 'devices' && seg[2] && seg.length === 3 && m === 'PATCH') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const device = db.devices.find(d => d.id === seg[2] && d.locationId != null && db.locations.some(l => l.id === d.locationId && l.ownerId === o.id))
    if (!device) return failRes(404, 'not_found')
    if (b.model != null) {
      const v = String(b.model).trim()
      if (v.length > 40) return failRes(400, 'invalid_model')
      device.model = v
    }
    if (b.hwVersion != null) {
      const v = String(b.hwVersion).trim()
      if (v.length > 20) return failRes(400, 'invalid_model')
      device.hwVersion = v
    }
    hdSave()
    return okRes({ device: { id: device.id, nasId: device.nasId, model: device.model, hwVersion: device.hwVersion, status: device.status } })
  }

  // ---- router management: firmware heartbeat test ("check connection") ----
  if (seg[0] === 'owner' && seg[1] === 'devices' && seg[2] && seg[3] === 'heartbeat' && seg.length === 4 && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const device = db.devices.find(d => d.id === seg[2] && d.locationId != null && db.locations.some(l => l.id === d.locationId && l.ownerId === o.id))
    if (!device) return failRes(404, 'not_found')
    if (device.status === 'rejected') return failRes(409, 'device_rejected')
    device.status = 'online'
    device.lastSeenAt = nowIso()
    hdSave()
    return okRes({ device: { id: device.id, nasId: device.nasId, status: device.status, lastSeenAt: device.lastSeenAt } })
  }

  // ---- router management: remove a device from a location ----
  if (seg[0] === 'owner' && seg[1] === 'devices' && seg[2] && seg.length === 3 && m === 'DELETE') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const device = db.devices.find(d => d.id === seg[2] && d.locationId != null && db.locations.some(l => l.id === d.locationId && l.ownerId === o.id))
    if (!device) return failRes(404, 'not_found')
    const loc = db.locations.find(l => l.id === device.locationId)
    if (loc && db.devices.filter(d => d.locationId === loc.id && d.status !== 'rejected').length <= 1) {
      return failRes(409, 'last_device') // a router needs at least one device
    }
    device.status = 'rejected'
    hdAudit(db, o.id, o.fullName || maskPhone(o.phone), 'device_remove', device.nasId)
    hdSave()
    return okRes({ removed: device.id })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg[3] === 'guests' && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    housekeeping(db)
    const nowS = nowIso()
    const logs = db.sessionLogs.filter(l => l.locationId === loc.id && (!l.endedAt || l.endedAt > nowS))
      .sort((a, b2) => (a.startedAt < b2.startedAt ? 1 : -1))
    const byUser = new Map<string, typeof logs[number]>()
    for (const l of logs) if (!byUser.has(l.userId)) byUser.set(l.userId, l)
    hdSave()
    return okRes({
      guests: [...byUser.values()].map(l => ({
        guestRef: l.guestRef, since: l.startedAt, bytesIn: l.bytesIn, bytesOut: l.bytesOut, blocked: false,
      })),
    })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg[3] === 'blocks' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const guestRef = String(b.guestRef ?? '').trim()
    const reason = String(b.reason ?? '').trim()
    const hours = Number(b.hours ?? 24)
    if (guestRef.length < 3) return failRes(400, 'invalid_ref')
    if (reason.length < 3) return failRes(400, 'invalid_reason')
    if (![1, 2, 6, 12, 24, 48, 72].includes(hours)) return failRes(400, 'invalid_hours')
    const block = {
      id: uid('bl_'), locationId: loc.id, guestRef, reason, hours,
      expiresAt: iso(Date.now() + hours * 3600000), createdAt: nowIso(),
    }
    db.blocks.push(block)
    const nowS = nowIso()
    for (const l of db.sessionLogs) {
      if (l.locationId === loc.id && l.guestRef === guestRef && (!l.endedAt || l.endedAt > nowS)) l.endedAt = nowS
    }
    hdSave()
    return okRes({ block: { id: block.id, guestRef, reason, hours, expiresAt: block.expiresAt } })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg[3] === 'private-wifi' && seg.length === 4 && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const pw = ensureWifi(db, loc.id)
    hdSave()
    return okRes({ wifi: wifiJson(pw) })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg[3] === 'private-wifi' && seg.length === 4 && m === 'PATCH') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const pw = ensureWifi(db, loc.id)
    if (b.ssid != null) {
      if (String(b.ssid).trim().length < 2) return failRes(400, 'invalid_ssid')
      pw.ssid = String(b.ssid).trim()
    }
    if (b.psk != null) {
      if (String(b.psk).length < 8) return failRes(400, 'invalid_psk')
      pw.psk = String(b.psk)
    }
    if (b.guestRotateDays != null) {
      const v = Number(b.guestRotateDays)
      if (![0, 1, 7, 14, 30, 60, 90].includes(v)) return failRes(400, 'invalid_rotate_days')
      pw.guestRotateDays = v
    }
    if (typeof b.approvalMode === 'boolean') pw.approvalMode = b.approvalMode
    hdSave()
    return okRes({ wifi: wifiJson(pw) })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg[3] === 'private-wifi' && seg[4] === 'rotate' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const pw = ensureWifi(db, loc.id)
    const which = b.which === 'guest' ? 'guest' : 'main'
    const psk = 'hd-' + Math.random().toString(36).slice(2, 10) + Math.floor(Math.random() * 90 + 10)
    if (which === 'guest') {
      pw.guestPsk = psk
      pw.guestRotatedAt = nowIso()
    } else {
      pw.psk = psk
    }
    db.alerts.push({
      id: uid('al_'), ownerId: o.id, kind: 'wifi',
      textBn: (which === 'guest' ? 'গেস্ট নেটওয়ার্কের' : 'প্রাইভেট ওয়াই-ফাইয়ের') + ' পাসওয়ার্ড বদলানো হয়েছে।',
      textEn: (which === 'guest' ? 'Guest network' : 'Private Wi-Fi') + ' password was rotated.',
      readAt: null, createdAt: nowIso(),
    })
    hdSave()
    return okRes({ psk: which === 'guest' ? pw.guestPsk : pw.psk, which })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[2] && seg[3] === 'private-devices' && seg.length === 4 && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const devs = db.privateDevices.filter(d => d.locationId === loc.id)
    return okRes({
      devices: devs.map(d => ({ id: d.id, mac: d.mac, name: d.name, status: d.status, lastSeenAt: d.lastSeenAt })),
    })
  }

  if (seg[0] === 'owner' && seg[1] === 'locations' && seg[3] === 'private-devices' && seg[4] && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const loc = db.locations.find(l => l.id === seg[2] && l.ownerId === o.id)
    if (!loc) return failRes(404, 'not_found')
    const decision = b.decision === 'deny' ? 'denied' : b.decision === 'approve' ? 'approved' : null
    if (!decision) return failRes(400, 'invalid_decision')
    const dev = db.privateDevices.find(d => d.id === seg[4] && d.locationId === loc.id)
    if (!dev) return failRes(404, 'not_found')
    dev.status = decision as 'approved' | 'denied'
    hdSave()
    return okRes({ status: dev.status })
  }

  if (p === '/api/owner/earnings' && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const months = Number(q.get('months') ?? '6') === 12 ? 12 : 6
    const keys = monthsBack(months)
    recalcMonth(db, keys[0])
    const rows = keys
      .map(mk => db.monthlyEarnings.find(r => r.ownerId === o.id && r.month === mk))
      .filter(Boolean)
      .map(r => serializeEarning(r as NonNullable<typeof r>))
    hdSave()
    return okRes({ earnings: rows })
  }

  if (p === '/api/owner/alerts' && m === 'GET') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const alerts = db.alerts.filter(a => a.ownerId === o.id).sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1)).slice(0, 50)
    const unread = db.alerts.filter(a => a.ownerId === o.id && !a.readAt).length
    return okRes({
      unread,
      alerts: alerts.map(a => ({ id: a.id, kind: a.kind, textBn: a.textBn, textEn: a.textEn, readAt: a.readAt, createdAt: a.createdAt })),
    })
  }

  if (p === '/api/owner/alerts/read' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    for (const a of db.alerts) if (a.ownerId === o.id && !a.readAt) a.readAt = nowIso()
    hdSave()
    return okRes({})
  }

  if (p === '/api/owner/kyc' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const fullName = String(b.fullName ?? '').trim()
    const nid = String(b.nid ?? '').replace(/[\s-]/g, '')
    const method = b.payoutMethod === 'bkash' || b.payoutMethod === 'nagad' ? b.payoutMethod : null
    const payoutNumber = normPhone(b.payoutNumber)
    if (fullName.length < 3) return failRes(400, 'err_name')
    if (!/^(\d{10}|\d{13}|\d{17})$/.test(nid)) return failRes(400, 'err_nid')
    if (!method) return failRes(400, 'err_method')
    if (!payoutNumber) return failRes(400, 'err_pay_number')
    o.fullName = fullName
    o.nid = nid
    o.payoutMethod = method
    o.payoutNumber = payoutNumber
    o.kycStatus = 'submitted'
    o.kycNote = null
    o.kycSubmittedAt = nowIso()
    hdSave()
    return okRes({ kycStatus: o.kycStatus })
  }

  if (p === '/api/owner/pin' && m === 'POST') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    const pin = String(b.pin ?? '')
    if (!/^\d{4,6}$/.test(pin)) return failRes(400, 'invalid_pin')
    o.pinHash = 'set'
    hdSave()
    return okRes({ pinEnabled: true })
  }

  if (p === '/api/owner/pin' && m === 'DELETE') {
    const o = sessOwner(db)
    if (!o) return failRes(401, 'unauthorized')
    o.pinHash = null
    hdSave()
    return okRes({ pinEnabled: false })
  }

  // --------------- PAYMENT CALLBACK (built-in gateway screen) ---------------
  // order info for the checkout screen (shows the amount being paid)
  if (p === '/api/pay/order-info' && m === 'GET') {
    const order = db.orders.find(o => o.id === String(q.get('id') ?? ''))
    if (!order) return failRes(404, 'not_found')
    return okRes({
      order: {
        id: order.id, status: order.status, planName: order.planName,
        amountPoisha: order.amountPoisha, pricePoisha: order.amountPoisha, gateway: order.gateway,
      },
    })
  }

  if (p === '/api/pay/complete' && m === 'POST') {
    if (!b.orderId) return failRes(400, 'invalid_input')
    const order = db.orders.find(o => o.id === String(b.orderId))
    if (!order) return failRes(404, 'not_found')
    if (order.status === 'paid') return okRes({ status: 'paid' })
    if (!db.flags.mockPayments && !db.flags.testMode) return failRes(403, 'gateway_disabled')
    if (b.outcome === 'fail') {
      order.status = 'failed'
      hdSave()
      return okRes({ status: 'failed' })
    }
    const updated = fulfillOrder(db, order.id)
    hdSave()
    return okRes({ status: updated?.status ?? 'paid' })
  }

  // --------------- MASTER ADMIN ---------------
  if (p === '/api/admin/login' && m === 'POST') {
    const un = String(b.username ?? '').trim()
    const pw = String(b.password ?? '')
    const u = db.adminUsers.find(a => a.username.toLowerCase() === un.toLowerCase() || a.phone === un)
    if (!u || u.password !== pw) return failRes(401, 'invalid_credentials')
    if (u.status !== 'active') return failRes(403, 'account_suspended')
    u.lastLoginAt = nowIso()
    createSession(db, 'admin', { adminUserId: u.id })
    hdAudit(db, u.id, u.name, 'login', 'admin panel')
    hdSave()
    return okRes({ username: u.username, user: { id: u.id, name: u.name, role: u.role, permissions: u.permissions } })
  }

  if (p === '/api/admin/logout' && m === 'POST') {
    destroySession('admin')
    hdSave()
    return okRes({})
  }

  if (p === '/api/admin/me') {
    const u = sessAdmin(db)
    if (!u) return failRes(401, 'unauthorized')
    return okRes({ user: { id: u.id, username: u.username, name: u.name, role: u.role, permissions: u.permissions } })
  }

  // every admin route below requires a session
  const admin = sessAdmin(db)
  const adminRoutes = p.startsWith('/api/admin/')
  if (adminRoutes && p !== '/api/admin/login') {
    if (!admin) return failRes(401, 'unauthorized')
  }
  const need = (key: string): ApiRes | null => {
    if (!admin) return failRes(401, 'unauthorized')
    if (!hasPerm(admin, key)) return failRes(403, 'permission_denied')
    return null
  }

  if (p === '/api/admin/overview') {
    housekeeping(db)
    hdSave()
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthS = monthStart.toISOString()
    const paidThisMonth = db.orders.filter(o => o.status === 'paid' && o.paidAt && o.paidAt >= monthS)
    const monthRevenue = paidThisMonth.reduce((s, o) => s + o.amountPoisha, 0)
    const last7: { day: string; revenue: number; orders: number }[] = []
    for (let d = 6; d >= 0; d--) {
      const ds = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d)
      const de = new Date(ds.getTime() + 86400000)
      const os = db.orders.filter(o => o.status === 'paid' && o.paidAt && o.paidAt >= ds.toISOString() && o.paidAt < de.toISOString())
      last7.push({
        day: `${String(ds.getMonth() + 1).padStart(2, '0')}-${String(ds.getDate()).padStart(2, '0')}`,
        revenue: os.reduce((s, o) => s + o.amountPoisha, 0), orders: os.length,
      })
    }
    // 14-day order series for the trend chart
    const last14: { day: string; orders: number; revenue: number }[] = []
    for (let d = 13; d >= 0; d--) {
      const ds = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d)
      const de = new Date(ds.getTime() + 86400000)
      const os = db.orders.filter(o => o.status === 'paid' && o.paidAt && o.paidAt >= ds.toISOString() && o.paidAt < de.toISOString())
      last14.push({
        day: `${String(ds.getMonth() + 1).padStart(2, '0')}-${String(ds.getDate()).padStart(2, '0')}`,
        orders: os.length,
        revenue: os.reduce((s, o) => s + o.amountPoisha, 0),
      })
    }
    const gwAgg = new Map<string, { orders: number; revenuePoisha: number }>()
    for (const o of paidThisMonth) {
      const cur = gwAgg.get(o.gateway) ?? { orders: 0, revenuePoisha: 0 }
      cur.orders += 1
      cur.revenuePoisha += o.amountPoisha
      gwAgg.set(o.gateway, cur)
    }
    const nowS = now.toISOString()
    return okRes({
      overview: {
        owners: db.owners.length,
        locations: db.locations.length,
        devicesOnline: db.devices.filter(d => d.status === 'online').length,
        devicesPending: db.devices.filter(d => d.status === 'pending').length,
        guests: db.guestUsers.length,
        guestsOnline: db.sessionLogs.filter(s => !s.endedAt || s.endedAt > nowS).length,
        kycPending: db.owners.filter(o => o.kycStatus === 'submitted').length,
        monthRevenuePoisha: monthRevenue,
        monthOrders: paidThisMonth.length,
        last7,
        last14,
        gateways: [...gwAgg.entries()].map(([gateway, v]) => ({ gateway, ...v })),
      },
    })
  }

  if (p === '/api/admin/owners' && m === 'GET') {
    const owners = [...db.owners].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1))
    return okRes({
      owners: owners.map(o => ({
        id: o.id, phone: o.phone, fullName: o.fullName, kycStatus: o.kycStatus, kycNote: o.kycNote,
        nid: o.nid, payoutMethod: o.payoutMethod, payoutNumber: o.payoutNumber, memberSince: o.memberSince,
        locations: db.locations.filter(l => l.ownerId === o.id).map(l => ({ id: l.id, name: l.name, shareEnabled: l.shareEnabled })),
      })),
    })
  }

  if (seg[0] === 'admin' && seg[1] === 'owners' && seg[2] && seg[3] === 'kyc' && m === 'POST') {
    const guard = need('owners.kyc')
    if (guard) return guard
    const decision = b.decision === 'verified' || b.decision === 'rejected' ? b.decision : null
    if (!decision) return failRes(400, 'invalid_decision')
    const owner = db.owners.find(o => o.id === seg[2])
    if (!owner) return failRes(404, 'not_found')
    owner.kycStatus = decision
    owner.kycNote = (b.note as string) ?? null
    db.alerts.push({
      id: uid('al_'), ownerId: owner.id, kind: 'kyc',
      textBn: decision === 'verified' ? 'আপনার KYC যাচাই সম্পন্ন হয়েছে। পেআউট চালু হয়েছে।' : 'আপনার KYC বাতিল হয়েছে। ' + String(b.note ?? ''),
      textEn: decision === 'verified' ? 'Your KYC has been verified. Payouts are now enabled.' : 'Your KYC was rejected. ' + String(b.note ?? ''),
      readAt: null, createdAt: nowIso(),
    })
    hdAudit(db, admin!.id, admin!.name, `kyc_${decision}`, owner.phone)
    hdSave()
    return okRes({ kycStatus: owner.kycStatus })
  }

  if (p === '/api/admin/locations' && m === 'GET') {
    return okRes({
      locations: db.locations.map(l => ({
        id: l.id, name: l.name, area: l.area, shareEnabled: l.shareEnabled,
        ownerName: db.owners.find(o => o.id === l.ownerId)?.fullName ?? '',
      })),
    })
  }

  if (p === '/api/admin/devices' && m === 'GET') {
    const devices = [...db.devices].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1))
    return okRes({
      devices: devices.map(d => {
        const loc = d.locationId ? db.locations.find(l => l.id === d.locationId) : null
        return {
          id: d.id, nasId: d.nasId, model: d.model, hwVersion: d.hwVersion, status: d.status,
          claimCode: d.claimCode, lastSeenAt: d.lastSeenAt,
          location: loc ? { id: loc.id, name: loc.name, area: loc.area } : null,
        }
      }),
    })
  }

  if (p === '/api/admin/devices' && m === 'POST') {
    const guard = need('devices.manage')
    if (guard) return guard
    const nasId = 'HL-' + rndHex(3).toUpperCase()
    const claimCode = 'CLAIM-' + rndHex(4).toUpperCase()
    db.devices.push({
      id: uid('dv_'), locationId: (b.locationId as string) ?? null, nasId,
      model: String(b.model ?? 'Add-on Box'), hwVersion: String(b.hwVersion ?? 'v1'),
      status: 'pending', claimCode, secret: 'dev-' + rndHex(12), lastSeenAt: null, createdAt: nowIso(),
    })
    hdAudit(db, admin!.id, admin!.name, 'device_create', nasId)
    hdSave()
    return okRes({ device: { id: 'new', nasId, claimCode } })
  }

  if (seg[0] === 'admin' && seg[1] === 'devices' && seg[2] && seg[3] === 'decision' && m === 'POST') {
    const guard = need('devices.manage')
    if (guard) return guard
    const decision = b.decision === 'reject' ? 'rejected' : b.decision === 'approve' ? 'online' : null
    if (!decision) return failRes(400, 'invalid_decision')
    const dev = db.devices.find(d => d.id === seg[2])
    if (!dev) return failRes(404, 'not_found')
    dev.status = decision as 'online' | 'rejected'
    dev.lastSeenAt = decision === 'online' ? nowIso() : null
    if (decision === 'online' && dev.locationId) {
      const loc = db.locations.find(l => l.id === dev.locationId)
      if (loc) {
        db.alerts.push({
          id: uid('al_'), ownerId: loc.ownerId, kind: 'device',
          textBn: `ডিভাইস ${dev.nasId} অনুমোদিত হয়েছে — শেয়ারিং চালু করার জন্য প্রস্তুত।`,
          textEn: `Device ${dev.nasId} has been approved — ready to start sharing.`,
          readAt: null, createdAt: nowIso(),
        })
      }
    }
    hdAudit(db, admin!.id, admin!.name, `device_${decision}`, dev.nasId)
    hdSave()
    return okRes({ status: dev.status })
  }

  if (p === '/api/admin/plans' && m === 'GET') {
    const plans = [...db.plans].sort((a, b2) => a.sortOrder - b2.sortOrder)
    return okRes({ plans })
  }

  if (p === '/api/admin/plans' && m === 'POST') {
    const guard = need('plans.manage')
    if (guard) return guard
    const nameBn = String(b.nameBn ?? '').trim()
    const nameEn = String(b.nameEn ?? '').trim()
    if (!nameBn || !nameEn || !(Number(b.priceTaka) > 0) || !(Number(b.durationMinutes) > 0)) return failRes(400, 'invalid_input')
    const maxOrder = db.plans.reduce((mx, x) => Math.max(mx, x.sortOrder), 0)
    const plan = {
      id: uid('pl_'), nameBn, nameEn,
      pricePoisha: Math.round(Number(b.priceTaka) * 100),
      durationMinutes: Math.round(Number(b.durationMinutes)),
      speedDownKbps: Math.round(Number(b.speedDownMbps ?? 5) * 1000),
      speedUpKbps: Math.round(Number(b.speedUpMbps ?? 1) * 1000),
      dataCapMb: b.dataCapGb != null && Number(b.dataCapGb) > 0 ? Math.round(Number(b.dataCapGb) * 1024) : null,
      deviceLimit: Math.max(1, Math.round(Number(b.deviceLimit ?? 1))),
      active: true, sortOrder: maxOrder + 1, createdAt: nowIso(),
    }
    db.plans.push(plan)
    hdAudit(db, admin!.id, admin!.name, 'plan_create', nameBn)
    hdSave()
    return okRes({ plan })
  }

  if (seg[0] === 'admin' && seg[1] === 'plans' && seg[2] && m === 'PATCH') {
    const guard = need('plans.manage')
    if (guard) return guard
    const plan = db.plans.find(x => x.id === seg[2])
    if (!plan) return failRes(404, 'not_found')
    if (typeof b.active === 'boolean') plan.active = b.active
    if (b.priceTaka != null) plan.pricePoisha = Math.round(Number(b.priceTaka) * 100)
    if (b.sortOrder != null) plan.sortOrder = Number(b.sortOrder)
    hdAudit(db, admin!.id, admin!.name, 'plan_update', plan.nameBn)
    hdSave()
    return okRes({ plan })
  }

  if (seg[0] === 'admin' && seg[1] === 'plans' && seg[2] && m === 'DELETE') {
    const guard = need('plans.manage')
    if (guard) return guard
    const plan = db.plans.find(x => x.id === seg[2])
    if (!plan) return failRes(404, 'not_found')
    const inUse = db.orders.some(o => o.planId === plan.id)
    if (inUse) {
      plan.active = false
      hdAudit(db, admin!.id, admin!.name, 'plan_deactivate', plan.nameBn)
      hdSave()
      return okRes({ deactivated: true })
    }
    db.plans = db.plans.filter(x => x.id !== plan.id)
    hdAudit(db, admin!.id, admin!.name, 'plan_delete', plan.nameBn)
    hdSave()
    return okRes({ deleted: true })
  }

  if (p === '/api/admin/orders' && m === 'GET') {
    const take = Math.min(200, Number(q.get('take') ?? '50'))
    const orders = [...db.orders].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1)).slice(0, take)
    return okRes({
      orders: orders.map(o => {
        const u = db.guestUsers.find(x => x.id === o.userId)
        const phone = u?.phone ?? '—'
        return {
          id: o.id, planName: o.planName, amountPoisha: o.amountPoisha, gateway: o.gateway,
          status: o.status, origin: o.origin, nasId: o.nasId,
          user: phone.length === 11 ? phone.slice(0, 5) + '***' + phone.slice(8) : phone,
          createdAt: o.createdAt, paidAt: o.paidAt,
        }
      }),
    })
  }

  if (p === '/api/admin/payouts' && m === 'GET') {
    const guard = need('payouts.manage')
    if (guard) return guard
    const keys = monthsBack(6)
    recalcMonth(db, keys[0])
    const rows = db.monthlyEarnings
      .filter(r => keys.includes(r.month))
      .sort((a, b2) => (a.month < b2.month ? 1 : a.month > b2.month ? -1 : a.ownerId.localeCompare(b2.ownerId)))
    hdSave()
    return okRes({
      payouts: rows.map(r => {
        const owner = db.owners.find(o => o.id === r.ownerId)
        return {
          ...serializeEarning(r),
          owner: {
            id: r.ownerId, fullName: owner?.fullName ?? '', phone: owner?.phone ?? '',
            kycStatus: owner?.kycStatus ?? 'none', payoutMethod: owner?.payoutMethod ?? null, payoutNumber: owner?.payoutNumber ?? null,
          },
        }
      }),
    })
  }

  if (p === '/api/admin/payouts/run' && m === 'POST') {
    const guard = need('payouts.manage')
    if (guard) return guard
    const now = new Date()
    const month = /^\d{4}-\d{2}$/.test(String(b.month ?? '')) ? String(b.month) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    recalcMonth(db, month)
    const rows = db.monthlyEarnings.filter(r => r.month === month && (r.status === 'draft' || r.status === 'pending'))
    let count = 0
    for (const r of rows) {
      const owner = db.owners.find(o => o.id === r.ownerId)
      if (!owner || owner.kycStatus !== 'verified') continue
      if (r.amountPoisha <= 0) continue
      r.status = 'paid'
      r.paidAt = nowIso()
      r.payoutRef = `HL-PAY-${month.replace('-', '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
      // credit the host's withdrawable wallet balance (withdraw anytime from the host app)
      if (typeof owner.balancePoisha !== 'number' || !Number.isFinite(owner.balancePoisha)) owner.balancePoisha = 0
      owner.balancePoisha += r.amountPoisha
      db.alerts.push({
        id: uid('al_'), ownerId: r.ownerId, kind: 'payout',
        textBn: `${r.month} মাসের আয় আপনার ব্যালেন্সে যোগ হয়েছে (${moneyBn(r.amountPoisha)}) — যেকোনো সময় উইথড্র করতে পারবেন।`,
        textEn: `${r.month} earnings were added to your balance (${money2(r.amountPoisha)}) — withdraw anytime.`,
        readAt: null, createdAt: nowIso(),
      })
      count++
    }
    hdAudit(db, admin!.id, admin!.name, 'payout_run', `${month} × ${count}`)
    hdSave()
    return okRes({ month, payoutsSent: count })
  }

  // ---- withdrawal requests queue (owner applies -> money debited immediately;
  //      approve = successful payout, reject = money returns automatically) ----
  if (p === '/api/admin/withdrawals' && m === 'GET') {
    const guard = need('payouts.manage')
    if (guard) return guard
    const pending = db.withdrawals.filter(w => w.status === 'pending').length
    const list = [...db.withdrawals].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1)).slice(0, 200)
    return okRes({
      pending,
      withdrawals: list.map(w => {
        const o = db.owners.find(x => x.id === w.ownerId)
        return {
          id: w.id, amountPoisha: w.amountPoisha, method: w.method, payoutNumber: w.payoutNumber,
          status: w.status, note: w.note, ref: w.ref, decidedAt: w.decidedAt, decidedBy: w.decidedBy,
          createdAt: w.createdAt,
          owner: {
            id: w.ownerId, fullName: o?.fullName ?? '', phone: o?.phone ?? '',
            kycStatus: o?.kycStatus ?? 'none',
            balancePoisha: typeof o?.balancePoisha === 'number' ? o.balancePoisha : 0,
          },
        }
      }),
    })
  }

  if (p === '/api/admin/withdrawals/decide' && m === 'POST') {
    const guard = need('payouts.manage')
    if (guard) return guard
    const w = db.withdrawals.find(x => x.id === String(b.id))
    if (!w) return failRes(404, 'not_found')
    if (w.status !== 'pending') return failRes(400, 'already_decided')
    const owner = db.owners.find(o => o.id === w.ownerId)
    if (!owner) return failRes(404, 'owner_not_found')
    const note = String(b.note ?? '').trim() || null
    if (b.decision === 'approved') {
      w.status = 'approved'
      w.decidedAt = nowIso()
      w.decidedBy = admin!.name
      w.note = note
      w.ref = `HL-WD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
      db.alerts.push({
        id: uid('al_'), ownerId: owner.id, kind: 'withdrawal',
        textBn: `উইথড্র সফল হয়েছে — ${moneyBn(w.amountPoisha)} পাঠানো হয়েছে ${w.method === 'nagad' ? 'Nagad' : 'bKash'} ${w.payoutNumber} নম্বরে (রেফ: ${w.ref})।`,
        textEn: `Withdrawal successful — ${money2(w.amountPoisha)} sent to ${w.method === 'nagad' ? 'Nagad' : 'bKash'} ${w.payoutNumber} (ref: ${w.ref}).`,
        readAt: null, createdAt: nowIso(),
      })
      hdAudit(db, admin!.id, admin!.name, 'withdrawal_approve', `${w.id} ${money2(w.amountPoisha)}`)
    } else if (b.decision === 'rejected') {
      w.status = 'rejected'
      w.decidedAt = nowIso()
      w.decidedBy = admin!.name
      w.note = note
      // money returns to the host profile automatically
      if (typeof owner.balancePoisha !== 'number' || !Number.isFinite(owner.balancePoisha)) owner.balancePoisha = 0
      owner.balancePoisha += w.amountPoisha
      db.alerts.push({
        id: uid('al_'), ownerId: owner.id, kind: 'withdrawal',
        textBn: `উইথড্র আবেদন বাতিল হয়েছে — ${moneyBn(w.amountPoisha)} আবার আপনার ব্যালেন্সে যোগ হয়েছে।${note ? ' কারণ: ' + note : ''}`,
        textEn: `Withdrawal rejected — ${money2(w.amountPoisha)} has been returned to your balance.${note ? ' Reason: ' + note : ''}`,
        readAt: null, createdAt: nowIso(),
      })
      hdAudit(db, admin!.id, admin!.name, 'withdrawal_reject', `${w.id} ${money2(w.amountPoisha)}`)
    } else {
      return failRes(400, 'invalid_decision')
    }
    hdSave()
    return okRes({ withdrawal: { id: w.id, status: w.status, decidedAt: w.decidedAt, ref: w.ref } })
  }

  if (p === '/api/admin/users' && m === 'GET') {
    const users = [...db.guestUsers].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1))
    return okRes({
      users: users.map(u => {
        const latestGrant = db.grants.filter(g => g.userId === u.id).sort((a, b2) => (a.expiresAt < b2.expiresAt ? 1 : -1))[0]
        const lastOrder = db.orders.filter(o => o.userId === u.id).sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1))[0]
        return {
          id: u.id, phone: u.phone, memberSince: u.memberSince,
          currentPack: latestGrant ? { planName: latestGrant.planName, status: latestGrant.status, expiresAt: latestGrant.expiresAt } : null,
          lastOrder: lastOrder ? { amountPoisha: lastOrder.amountPoisha, gateway: lastOrder.gateway, status: lastOrder.status, createdAt: lastOrder.createdAt } : null,
        }
      }),
    })
  }

  if (p === '/api/admin/sessions' && m === 'GET') {
    const take = Math.min(200, Number(q.get('take') ?? '50'))
    const nowS = nowIso()
    const logs = [...db.sessionLogs].sort((a, b2) => (a.startedAt < b2.startedAt ? 1 : -1)).slice(0, take)
    const blocks = [...db.blocks].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1)).slice(0, 50)
    return okRes({
      sessions: logs.map(l => {
        const loc = db.locations.find(x => x.id === l.locationId)
        const u = db.guestUsers.find(x => x.id === l.userId)
        const phone = u?.phone ?? '—'
        return {
          id: l.id, guestRef: l.guestRef, location: loc?.name ?? '—', deviceMac: l.deviceMac,
          ip: l.ip, natPortBlock: l.natPortBlock, startedAt: l.startedAt, endedAt: l.endedAt,
          bytesIn: l.bytesIn, bytesOut: l.bytesOut,
          user: phone.length === 11 ? phone.slice(0, 5) + '***' + phone.slice(8) : phone,
          open: !l.endedAt || l.endedAt > nowS,
        }
      }),
      blocks: blocks.map(x => {
        const loc = db.locations.find(l => l.id === x.locationId)
        return { id: x.id, guestRef: x.guestRef, location: loc?.name ?? '—', reason: x.reason, hours: x.hours, expiresAt: x.expiresAt }
      }),
    })
  }

  if (p === '/api/admin/sessions/close' && m === 'POST') {
    const guard = need('sessions.terminate')
    if (guard) return guard
    const log = db.sessionLogs.find(l => l.id === String(b.id))
    if (!log) return failRes(404, 'not_found')
    log.endedAt = nowIso()
    hdAudit(db, admin!.id, admin!.name, 'session_close', log.guestRef)
    hdSave()
    return okRes({ closed: true })
  }

  if (p === '/api/admin/settings' && m === 'GET') {
    return okRes({ flags: { ...db.flags }, sys: { ...db.sys }, earlyAccess: [...db.earlyAccess].sort((a, b2) => (a.createdAt < b2.createdAt ? 1 : -1)) })
  }

  if (p === '/api/admin/settings' && m === 'POST') {
    const guard = need('settings.manage')
    if (guard) return guard
    if (typeof b.simOn === 'boolean') db.flags.simOn = b.simOn
    if (typeof b.testMode === 'boolean') db.flags.testMode = b.testMode
    if (typeof b.mockPayments === 'boolean') db.flags.mockPayments = b.mockPayments
    if (b.shareBps != null) {
      const v = Number(b.shareBps)
      if (!(v >= 0 && v <= 10000)) return failRes(400, 'invalid_share_bps')
      db.flags.shareBps = Math.round(v)
    }
    // master system settings (sys.*) — every field validated, unknown keys ignored
    if (b.sys && typeof b.sys === 'object') {
      const s = b.sys as Record<string, unknown>
      if (s.brandName != null) {
        const v = String(s.brandName).trim()
        if (v.length < 2 || v.length > 40) return failRes(400, 'invalid_brand_name')
        db.sys.brandName = v
      }
      if (s.supportPhone != null) {
        const v = String(s.supportPhone).trim()
        if (v.length > 20) return failRes(400, 'invalid_support_phone')
        db.sys.supportPhone = v
      }
      if (s.supportEmail != null) {
        const v = String(s.supportEmail).trim()
        if (v.length > 60) return failRes(400, 'invalid_support_email')
        db.sys.supportEmail = v
      }
      if (s.portalDefaultLang != null) {
        if (s.portalDefaultLang !== 'bn' && s.portalDefaultLang !== 'en') return failRes(400, 'invalid_lang')
        db.sys.portalDefaultLang = s.portalDefaultLang
      }
      if (typeof s.portalMaintenance === 'boolean') db.sys.portalMaintenance = s.portalMaintenance
      if (s.otpTtlSec != null) {
        const v = Math.round(Number(s.otpTtlSec))
        if (!(v >= 120 && v <= 600)) return failRes(400, 'invalid_otp_ttl')
        db.sys.otpTtlSec = v
      }
      if (s.otpMaxAttempts != null) {
        const v = Math.round(Number(s.otpMaxAttempts))
        if (!(v >= 3 && v <= 10)) return failRes(400, 'invalid_otp_max')
        db.sys.otpMaxAttempts = v
      }
      if (typeof s.ownerSignupOpen === 'boolean') db.sys.ownerSignupOpen = s.ownerSignupOpen
      if (typeof s.guestSignupOpen === 'boolean') db.sys.guestSignupOpen = s.guestSignupOpen
      if (s.minWithdrawPoisha != null) {
        const v = Math.round(Number(s.minWithdrawPoisha))
        if (!(v >= 0 && v <= 10000000)) return failRes(400, 'invalid_min_withdraw')
        db.sys.minWithdrawPoisha = v
      }
      if (typeof s.autoApproveKyc === 'boolean') db.sys.autoApproveKyc = s.autoApproveKyc
      if (typeof s.autoPayout === 'boolean') db.sys.autoPayout = s.autoPayout
      // announcements (portal notice / maintenance note / landing banner)
      const noticeFields: Array<[string, number]> = [
        ['portalNoticeBn', 200], ['portalNoticeEn', 200],
        ['maintenanceNoteBn', 200], ['maintenanceNoteEn', 200],
        ['landingAnnouncementBn', 200], ['landingAnnouncementEn', 200],
      ]
      for (const [k, maxLen] of noticeFields) {
        if ((s as Record<string, unknown>)[k] != null) {
          const v = String((s as Record<string, unknown>)[k]).trim()
          if (v.length > maxLen) return failRes(400, 'invalid_' + k)
          ;(db.sys as unknown as Record<string, string>)[k] = v
        }
      }
      // limits & security
      if (s.maxLocationsPerOwner != null) {
        const v = Math.round(Number(s.maxLocationsPerOwner))
        if (!(v >= 1 && v <= 20)) return failRes(400, 'invalid_max_locations')
        db.sys.maxLocationsPerOwner = v
      }
      if (s.kycReviewMin != null) {
        const v = Math.round(Number(s.kycReviewMin))
        if (!(v >= 1 && v <= 1440)) return failRes(400, 'invalid_kyc_review')
        db.sys.kycReviewMin = v
      }
      if (s.sessionIdleMin != null) {
        const v = Math.round(Number(s.sessionIdleMin))
        if (!(v >= 15 && v <= 720)) return failRes(400, 'invalid_session_idle')
        db.sys.sessionIdleMin = v
      }
      if (s.maxOtpPerHour != null) {
        const v = Math.round(Number(s.maxOtpPerHour))
        if (!(v >= 1 && v <= 20)) return failRes(400, 'invalid_otp_rate')
        db.sys.maxOtpPerHour = v
      }
    }
    hdAudit(db, admin!.id, admin!.name, 'settings_update', JSON.stringify(b).slice(0, 80))
    hdSave()
    return okRes({ flags: { ...db.flags }, sys: { ...db.sys } })
  }

  // ---- broadcast: master panel pushes an announcement to EVERY host's alert feed ----
  if (p === '/api/admin/broadcast' && m === 'POST') {
    const guard = need('settings.manage')
    if (guard) return guard
    const textBn = String(b.textBn ?? '').trim()
    const textEn = String(b.textEn ?? '').trim()
    if (textBn.length < 3 && textEn.length < 3) return failRes(400, 'invalid_message')
    for (const o of db.owners) {
      db.alerts.push({
        id: uid('al_'), ownerId: o.id, kind: 'broadcast',
        textBn: textBn || textEn,
        textEn: textEn || textBn,
        readAt: null, createdAt: nowIso(),
      })
    }
    if (db.alerts.length > 500) db.alerts.splice(0, db.alerts.length - 500)
    hdAudit(db, admin!.id, admin!.name, 'broadcast', textBn.slice(0, 60))
    hdSave()
    return okRes({ sent: db.owners.length })
  }

  if (p === '/api/admin/simulator' && m === 'POST') {
    const guard = need('simulator.use')
    if (guard) return guard
    const action = (b.action as 'tick' | 'join' | 'leave') ?? 'tick'
    const nowS = nowIso()
    const loc = b.locationId
      ? db.locations.find(l => l.id === b.locationId)
      : db.locations[0]
    if (!loc) return failRes(404, 'no_location')
    const device = db.devices.find(d => d.locationId === loc.id)
    const mac = device?.nasId ?? 'HL-SIM'

    const pickUser = () => {
      const users = db.guestUsers.slice(0, 20)
      if (users.length === 0) {
        const nu = { id: uid('gu_'), phone: '01811' + String(Math.floor(100000 + Math.random() * 899999)), lang: 'bn' as Lang, memberSince: nowIso(), createdAt: nowIso() }
        db.guestUsers.push(nu)
        return nu
      }
      return users[Math.floor(Math.random() * users.length)]
    }

    if (action === 'join') {
      const user = pickUser()
      const s = openSession(db, user.id, loc.id, mac)
      if (device) { device.lastSeenAt = nowIso(); device.status = 'online' }
      hdAudit(db, admin!.id, admin!.name, 'sim_join', loc.name)
      hdSave()
      return okRes({ action, guestRef: s.guestRef })
    }
    if (action === 'leave') {
      const open = db.sessionLogs
        .filter(l => l.locationId === loc.id && (!l.endedAt || l.endedAt > nowS))
        .sort((a, b2) => (a.startedAt > b2.startedAt ? 1 : -1))[0]
      if (!open) return failRes(400, 'no_open_session')
      open.endedAt = nowS
      hdAudit(db, admin!.id, admin!.name, 'sim_leave', loc.name)
      hdSave()
      return okRes({ action, guestRef: open.guestRef })
    }
    // tick: burst traffic on an open session (or create one)
    const open = db.sessionLogs.find(l => l.locationId === loc.id && (!l.endedAt || l.endedAt > nowS))
    let guestRef: string
    if (open) {
      guestRef = open.guestRef
    } else {
      const user = pickUser()
      const s = openSession(db, user.id, loc.id, mac)
      guestRef = s.guestRef
    }
    const bytesIn = Math.floor((60 + Math.random() * 400) * 1048576)
    const bytesOut = Math.floor((10 + Math.random() * 90) * 1048576)
    if (open) {
      open.bytesIn += bytesIn
      open.bytesOut += bytesOut
      const grant = db.grants
        .filter(g => g.status === 'active' && db.sessionLogs.some(sl => sl.id === open.id && sl.userId === g.userId))
        .sort((a, b2) => (a.expiresAt < b2.expiresAt ? 1 : -1))[0]
      if (grant) grant.dataUsedBytes += bytesIn + bytesOut
    }
    if (device) { device.lastSeenAt = nowIso(); device.status = 'online' }
    housekeeping(db)
    hdAudit(db, admin!.id, admin!.name, 'sim_tick', loc.name)
    hdSave()
    return okRes({ action: 'tick', locationId: loc.id, guestRef, addedBytes: bytesIn + bytesOut })
  }

  // ---- gateways (NEW: master panel controls the shop) ----
  if (p === '/api/admin/gateways' && m === 'GET') {
    return okRes({ gateways: db.gateways })
  }
  if (p === '/api/admin/gateways' && m === 'PATCH') {
    const guard = need('gateways.manage')
    if (guard) return guard
    const gw = db.gateways.find(g => g.id === String(b.id))
    if (!gw) return failRes(404, 'not_found')
    if (typeof b.enabled === 'boolean') gw.enabled = b.enabled
    hdAudit(db, admin!.id, admin!.name, 'gateway_toggle', `${gw.id}=${gw.enabled}`)
    hdSave()
    return okRes({ gateways: db.gateways })
  }

  // ---- staff & roles (NEW) ----
  if (p === '/api/admin/staff' && m === 'GET') {
    const guard = need('staff.manage')
    if (guard) return guard
    return okRes({
      staff: db.adminUsers.map(u => ({
        id: u.id, username: u.username, name: u.name, phone: u.phone, role: u.role,
        permissions: u.permissions, status: u.status, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
      })),
    })
  }
  if (p === '/api/admin/staff' && m === 'POST') {
    const guard = need('staff.manage')
    if (guard) return guard
    const username = String(b.username ?? '').trim().toLowerCase()
    const name = String(b.name ?? '').trim()
    const password = String(b.password ?? '')
    const role = b.role === 'master_admin' ? 'master_admin' : 'staff'
    if (username.length < 3) return failRes(400, 'invalid_username')
    if (name.length < 2) return failRes(400, 'invalid_name')
    if (password.length < 6) return failRes(400, 'invalid_password')
    if (db.adminUsers.some(u => u.username.toLowerCase() === username)) return failRes(400, 'username_taken')
    const perms = Array.isArray(b.permissions) ? (b.permissions as string[]).filter(x => ALL_PERMS.includes(x)) : []
    const nu: AdminUser = {
      id: uid('au_'), username, password, name, phone: String(b.phone ?? ''), role,
      permissions: role === 'master_admin' ? [...ALL_PERMS] : perms,
      status: 'active', createdAt: nowIso(), lastLoginAt: null,
    }
    db.adminUsers.push(nu)
    hdAudit(db, admin!.id, admin!.name, 'staff_create', `${username} (${role})`)
    hdSave()
    return okRes({ user: { id: nu.id, username: nu.username, name: nu.name, role: nu.role } })
  }
  if (seg[0] === 'admin' && seg[1] === 'staff' && seg[2] && m === 'PATCH') {
    const guard = need('staff.manage')
    if (guard) return guard
    const u = db.adminUsers.find(x => x.id === seg[2])
    if (!u) return failRes(404, 'not_found')
    if (u.role === 'master_admin' && u.id === admin!.id && b.status === 'suspended') return failRes(400, 'cannot_suspend_self')
    if (Array.isArray(b.permissions)) {
      const perms = (b.permissions as string[]).filter(x => ALL_PERMS.includes(x))
      if (u.role === 'master_admin' && u.id === admin!.id && perms.length < ALL_PERMS.length) return failRes(400, 'cannot_demote_self')
      u.permissions = perms
    }
    if (b.status === 'active' || b.status === 'suspended') u.status = b.status
    if (typeof b.name === 'string' && b.name.trim().length >= 2) u.name = b.name.trim()
    if (typeof b.password === 'string' && b.password.length >= 6) u.password = b.password
    hdAudit(db, admin!.id, admin!.name, 'staff_update', u.username)
    hdSave()
    return okRes({ user: { id: u.id, username: u.username } })
  }
  if (seg[0] === 'admin' && seg[1] === 'staff' && seg[2] && m === 'DELETE') {
    const guard = need('staff.manage')
    if (guard) return guard
    const u = db.adminUsers.find(x => x.id === seg[2])
    if (!u) return failRes(404, 'not_found')
    if (u.id === admin!.id) return failRes(400, 'cannot_delete_self')
    if (u.role === 'master_admin' && db.adminUsers.filter(x => x.role === 'master_admin').length <= 1) {
      return failRes(400, 'last_master_admin')
    }
    db.adminUsers = db.adminUsers.filter(x => x.id !== u.id)
    db.sessions = db.sessions.filter(s => s.adminUserId !== u.id)
    hdAudit(db, admin!.id, admin!.name, 'staff_delete', u.username)
    hdSave()
    return okRes({ deleted: true })
  }

  if (p === '/api/admin/audit' && m === 'GET') {
    const guard = need('audit.view')
    if (guard) return guard
    return okRes({ audit: db.audit.slice(0, 100) })
  }

  if (p === '/api/admin/reset' && m === 'POST') {
    const guard = need('data.reset')
    if (guard) return guard
    await hdReset()
    return okRes({ reset: true })
  }

  // ---- media hosting (GitHub repo API — PROJECT_RULES.md §3) ----
  // Config lives in the database (db.mediaCfg) and loads from there.
  if (p === '/api/admin/media' && m === 'GET') {
    const guard = need('media.manage')
    if (guard) return guard
    return okRes({ media: db.mediaCfg })
  }
  if (p === '/api/admin/media' && m === 'POST') {
    const guard = need('media.manage')
    if (guard) return guard
    const repoOwner = String(b.repoOwner ?? '').trim().replace(/^@/, '')
    const repoName = String(b.repoName ?? '').trim()
    const branch = String(b.branch ?? 'main').trim() || 'main'
    const basePath = String(b.basePath ?? 'uploads').trim().replace(/^\/+|\/+$/g, '') || 'uploads'
    const token = String(b.token ?? '').trim()
    if (!/^[A-Za-z\d](?:[A-Za-z\d]|-(?=[A-Za-z\d])){0,38}$/.test(repoOwner)) return failRes(400, 'invalid_repo_owner')
    if (!/^[A-Za-z\d._-]{1,100}$/.test(repoName)) return failRes(400, 'invalid_repo_name')
    if (!/^[A-Za-z\d._/-]{1,100}$/.test(branch)) return failRes(400, 'invalid_branch')
    if (token.length < 20) return failRes(400, 'invalid_token')
    const prev = db.mediaCfg
    db.mediaCfg = { repoOwner, repoName, branch, basePath, token: token || (prev?.token ?? ''), updatedAt: nowIso() }
    hdAudit(db, admin!.id, admin!.name, 'media_cfg_save', `${repoOwner}/${repoName}@${branch}:${basePath}`)
    hdSave()
    return okRes({ media: db.mediaCfg })
  }

  return failRes(404, 'not_found')
}
