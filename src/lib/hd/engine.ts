// ============================================================
// Hotspot Lagbe — live system engine ("dynamic & automatic")
// ------------------------------------------------------------
// One global interval keeps the WHOLE system alive:
//   • open guest sessions consume bandwidth (grant caps too)
//   • walk-in guests join/leave sharing hotspots automatically
//   • walk-in purchases create paid orders -> monthly earnings,
//     admin charts, landing stats and the host app update live
//   • newly submitted KYC is auto-reviewed (verified) with an alert
//   • past-month draft earnings are paid out automatically (1st)
// Every app (landing, portal, guest, host, admin) listens to the
// same store, so all screens update in real time.
// ============================================================
import {
  hdLoad, hdSave, hdBoot, housekeeping, recalcMonth, openSession,
  uid, rndInt, iso, nowIso, monthsBack, sysNum,
  type DB, type GuestUser, type Plan,
} from './store'

const TICK_MS = 4000
let started = false

function pickPlan(db: DB): Plan | null {
  const active = db.plans.filter(p => p.active)
  if (active.length === 0) return null
  // small packs sell more (like real life)
  const w = [4, 3, 3, 2, 1, 1, 1]
  const idx = Math.min(active.length - 1, Math.floor(Math.random() * w.length))
  return active[idx] ?? active[0]
}

/** reuse the synthetic walk-in guest pool (max ~16, keeps lists tidy) */
function pickWalkInGuest(db: DB): GuestUser {
  const real = db.guestUsers.slice(0, 8)
  const synth = db.guestUsers.filter(u => /^01[3-9]\d{8}$/.test(u.phone) && db.sessionLogs.some(s => s.userId === u.id))
  const pool = [...real, ...db.guestUsers.slice(8, 20)]
  if (pool.length > 0 && (Math.random() < 0.6 || synth.length >= 16)) {
    return pool[Math.floor(Math.random() * pool.length)]
  }
  const pre = ['013', '014', '015', '016', '018', '019'][rndInt(0, 5)]
  const nu: GuestUser = {
    id: uid('gu_'), phone: pre + String(rndInt(10000000, 99999999)), lang: 'bn',
    memberSince: nowIso(), createdAt: nowIso(),
  }
  db.guestUsers.push(nu)
  if (db.guestUsers.length > 60) db.guestUsers.splice(8, db.guestUsers.length - 60)
  return nu
}

function walkInOrder(db: DB, userId: string, plan: Plan, nasId: string) {
  const gateways = ['bkash', 'nagad', 'sslcommerz', 'bkash', 'rocket', 'nagad']
  const at = Date.now()
  const order = {
    id: uid('or_'), userId, planId: plan.id, planName: plan.nameBn,
    amountPoisha: plan.pricePoisha, gateway: gateways[rndInt(0, gateways.length - 1)],
    status: 'paid' as const, externalRef: 'TXN' + rndInt(100000, 999999),
    paidAt: iso(at), origin: 'portal' as const, nasId, createdAt: iso(at),
  }
  db.orders.push(order)
  if (db.orders.length > 500) db.orders.splice(0, db.orders.length - 500)
  // activate the grant for the walk-in guest as well (keeps session logs honest)
  db.grants.push({
    id: uid('gr_'), userId, planId: plan.id, planName: plan.nameBn, type: 'time',
    startsAt: iso(at), expiresAt: iso(at + plan.durationMinutes * 60000),
    dataCapMb: plan.dataCapMb ?? null, dataUsedBytes: 0,
    speedDownKbps: plan.speedDownKbps, speedUpKbps: plan.speedUpKbps,
    deviceLimit: plan.deviceLimit, status: 'active', locationId: null, orderId: order.id,
    createdAt: iso(at),
  })
  if (db.grants.length > 400) db.grants.splice(0, db.grants.length - 400)
}

function autoVerifyKyc(db: DB) {
  if (!db.sys.autoApproveKyc) return // engine automation toggle — Admin → Settings
  const reviewMs = sysNum(db, 'kycReviewMin', 1, 1440, 1) * 60000 // Admin → Settings → Limits
  for (const o of db.owners) {
    if (o.kycStatus !== 'submitted' || !o.kycSubmittedAt) continue
    if (Date.now() - new Date(o.kycSubmittedAt).getTime() < reviewMs) continue
    o.kycStatus = 'verified'
    o.kycSubmittedAt = null
    db.alerts.push({
      id: uid('al_'), ownerId: o.id, kind: 'kyc',
      textBn: 'আপনার KYC যাচাই সম্পন্ন হয়েছে। পেআউট চালু হয়েছে।',
      textEn: 'Your KYC has been verified. Payouts are now enabled.',
      readAt: null, createdAt: nowIso(),
    })
  }
  if (db.alerts.length > 160) db.alerts.splice(0, db.alerts.length - 160)
}

function autoPayPastMonths(db: DB) {
  if (!db.sys.autoPayout) return // engine automation toggle — Admin → Settings
  const current = monthsBack(1)[0]
  for (const r of db.monthlyEarnings) {
    if (r.month >= current || r.status === 'paid' || r.amountPoisha <= 0) continue
    const owner = db.owners.find(o => o.id === r.ownerId)
    if (!owner || owner.kycStatus !== 'verified') continue
    r.status = 'paid'
    r.paidAt = nowIso()
    r.payoutRef = `HL-PAY-${r.month.replace('-', '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    // credit the host's withdrawable wallet balance (withdraw anytime from the host app)
    if (typeof owner.balancePoisha !== 'number' || !Number.isFinite(owner.balancePoisha)) owner.balancePoisha = 0
    owner.balancePoisha += r.amountPoisha
    db.alerts.push({
      id: uid('al_'), ownerId: r.ownerId, kind: 'payout',
      textBn: `${r.month} মাসের আয় আপনার ব্যালেন্সে যোগ হয়েছে — যেকোনো সময় উইথড্র করতে পারবেন।`,
      textEn: `${r.month} earnings were added to your balance — withdraw anytime.`,
      readAt: null, createdAt: nowIso(),
    })
  }
}

function trimSessionLogs(db: DB) {
  if (db.sessionLogs.length <= 700) return
  const nowS = nowIso()
  const ended = db.sessionLogs
    .filter(s => s.endedAt && s.endedAt <= nowS)
    .sort((a, b2) => (a.startedAt < b2.startedAt ? 1 : -1))
  const excess = db.sessionLogs.length - 700
  const drop = new Set(ended.slice(0, excess).map(s => s.id))
  db.sessionLogs = db.sessionLogs.filter(s => !drop.has(s.id))
}

function tick() {
  if (typeof document !== 'undefined' && document.hidden) return
  const db = hdLoad()
  if (!db.flags.simOn) {
    housekeeping(db)
    hdSave()
    return
  }
  const now = Date.now()
  const nowS = nowIso()

  // 1) live traffic on every open session
  for (const s of db.sessionLogs) {
    if (s.endedAt && s.endedAt <= nowS) continue
    const loc = db.locations.find(l => l.id === s.locationId)
    if (!loc || !loc.shareEnabled) continue
    const kbps = loc.shareMaxDownKbps || 4000
    const mb = (kbps / 8) * (TICK_MS / 1000) / 1024 * (0.25 + Math.random())
    const bytes = Math.floor(mb * 1048576)
    const up = Math.floor(bytes * 0.12)
    s.bytesIn += bytes - up
    s.bytesOut += up
    const g = db.grants.find(x => x.userId === s.userId && x.status === 'active')
    if (g) g.dataUsedBytes += bytes
  }

  // 2) walk-in guests at sharing locations
  for (const loc of db.locations) {
    if (!loc.shareEnabled) continue
    const device = db.devices.find(d => d.locationId === loc.id && (d.status === 'online' || d.status === 'offline'))
    if (!device) continue
    if (device.status !== 'online') {
      // online devices keep their heartbeat; offline ones only revive via admin
      continue
    }
    device.lastSeenAt = nowS
    const open = db.sessionLogs.filter(s => s.locationId === loc.id && (!s.endedAt || s.endedAt > nowS))
    // guests leave after a while
    if (open.length > 0 && Math.random() < 0.12) {
      const victim = open[Math.floor(Math.random() * open.length)]
      if (now - new Date(victim.startedAt).getTime() > 8 * 60000) victim.endedAt = nowS
    }
    // new walk-in joins (respect capacity + sharing windows)
    if (open.length < loc.maxGuests && Math.random() < 0.16) {
      const u = pickWalkInGuest(db)
      openSession(db, u.id, loc.id, device.nasId)
      const plan = pickPlan(db)
      if (plan && Math.random() < 0.6) walkInOrder(db, u.id, plan, device.nasId)
    }
  }

  // 3) automatic KYC review + payouts + current month rollup
  autoVerifyKyc(db)
  autoPayPastMonths(db)
  recalcMonth(db, monthsBack(1)[0])
  housekeeping(db)
  trimSessionLogs(db)
  hdSave()
}

/** start the engine once (idempotent) — mounted by the app shell.
 *  Waits for the Firebase RTDB boot first so no tick ever runs
 *  against fallback state or overwrites the real remote database. */
export function startEngine() {
  if (started || typeof window === 'undefined') return
  started = true
  void hdBoot().then(() => {
    // first tick quickly so freshly seeded data feels alive, then steady cadence
    setTimeout(tick, 1500)
    setInterval(tick, TICK_MS)
  })
}
