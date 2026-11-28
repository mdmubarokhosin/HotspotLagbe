# Hotspot Lagbe — Production Source (Firebase Realtime Database edition)

Complete production-ready source of the Hotspot Lagbe community Wi-Fi sharing
platform: marketing landing + router guide + installer downloads, captive
portal (CoovaChilli UAM flow), guest app, owner (host) app and the master
admin panel — all in one Next.js 16 (App Router) + TypeScript project.

**Data layer: browser localStorage** — the whole system runs with NO Firebase
account at all. The database (`hotspot_lagbe/db`) persists in this browser and
syncs across tabs via the native `storage` event. Demo accounts auto-seed on
first load; edit them afterwards from the Admin panel.

---

## Quick start

```sh
npm install        # or: bun install
npm run dev        # http://localhost:3000
npm run build && npm start   # static export + zero-dependency server
```

## Apps (hash routes)

| Route | App |
|---|---|
| `#/` | Marketing landing + router guide + installer/firmware downloads |
| `#/setup` | Full router setup guide |
| `#/terms`, `#/privacy` | Terms & privacy policy |
| `#/portal/...` | Captive portal (guests) — OTP logon, pack shop, live session status |
| `#/guest/...` | Guest app — dashboard, packs, 14-day usage chart |
| `#/owner/...` | Owner app — routers (add/edit/delete + device claim), share settings, private Wi-Fi, guests & blocks, earnings (Chart.js), wallet & withdrawals, KYC, profile |
| `#/admin/...` | Master admin panel — controls the ENTIRE system |

## Demo accounts (auto-seeded into RTDB once)

| Role | Credential |
|---|---|
| Host / owner | `01700000001` (OTP auto-fills from the API devCode) |
| Guest | `01700000002` |
| Master admin | `admin` / `admin123` |
| Staff sample | `staff1` / `staff123` |

## No backend needed

Everything runs in the browser. To move this edition to Firebase RTDB later,
swap the import in `src/lib/hd/store.ts` from `./lsdb` back to `./rtdb` and
fill in your `firebaseConfig` in `src/lib/hd/rtdb.ts`.

## Owner router management (OpenWrt firmware)

Owners add their own routers from `#/owner` → Home → *Add a router*. Each
router gets a **claim code**; the custom OpenWrt firmware agent (`hl-agent`,
see `openwrt/` folder and `/downloads/hotspot-lagbe-openwrt-firmware.zip`)
claims the device via `POST /api/device/claim` and heartbeats via
`POST /api/device/heartbeat` — the reply carries the live settings the owner
controls (share on/off, speed caps, guest cap, schedule, guest SSID) and the
agent applies them to the router (SQM + wireless).

## Deploy (Termux → GitHub → Cloudflare Pages)

1. Termux: `pkg install nodejs-lts git && npm install && npm run build`
2. Push to GitHub.
3. Cloudflare Pages: build command `npm run build`, output `out`
   (static export via `next.config.ts`).

## Structure

```
src/app/page.tsx          entry (mounts HashRouter)
src/components/app/       Landing, CaptivePortal, GuestApp, OwnerApp,
                          AdminApp, SetupGuide, LegalPages, MockCheckout
src/components/hd/        HDChart (Chart.js), PayLogo (MFS logos)
src/lib/hd/store.ts       master DB engine (types, seed, business logic)
src/lib/hd/rtdb.ts        Firebase RTDB persistence (Firebase edition)
src/lib/hd/lsdb.ts        localStorage persistence (localStorage edition)
src/lib/hd/api.ts         in-browser API emulator (full REST contract)
src/lib/hd/engine.ts      live system engine (sessions, walk-ins, payouts)
src/lib/hd/media.ts       GitHub repo media hosting + jsDelivr URLs
public/assets/img/mfs/    bKash/Nagad/Rocket/... payment logos
openwrt/                  custom OpenWrt firmware package source
```

## Switching to the localStorage edition

In `src/lib/hd/store.ts` change:

```ts
import { ... } from './rtdb'   →   import { ... } from './lsdb'
```

(The standalone localStorage ZIP ships with this switch already applied.)

MIT license — edit freely for the future.
