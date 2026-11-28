# Hotspot Lagbe — সিস্টেম আর্কিটেকচার (সম্পূর্ণ ব্লুপ্রিন্ট)

এই ডকুমেন্ট ক্লোনের প্রতিটি স্তর ব্যাখ্যা করে: অ্যাপ, প্রোটোকল, ডেটা মডেল,
পেমেন্ট, হার্ডওয়্যার ও কমপ্লায়েন্স — এবং ডেমো মোড থেকে রিয়েল ব্যাকএন্ডে যাওয়ার
রাস্তা দেখায়।

```
                 ┌────────────────────────────────────────────┐
                 │                 INTERNET                    │
                 └────────────────────────────────────────────┘
   www.hotspotde.com        owner.hotspotde.com      portal.hotspotde.com
   (স্ট্যাটিক মার্কেটিং)        (হোস্ট PWA)              (ক্যাপটিভ পোর্টাল+গেস্ট)
        │                          │                          │
        └──────────────┬───────────┴───────────┬──────────────┘
                       ▼                       ▼
                 ┌──────────────────────────────────┐
                 │      API BACKEND (REST/JSON)     │
                 │  auth · plans · orders · grants  │
                 │  KYC · payouts · admin · device  │
                 └───────┬──────────────────┬───────┘
                         │                  │
                  ┌──────▼──────┐    ┌──────▼──────────┐
                  │  DATABASE   │    │  PAYMENT GATEWAY│
                  │ (SQLite/SQL)│    │ bKash/Nagad/SSL │
                  └─────────────┘    └─────────────────┘
                         ▲
              heartbeat/ │ register
        ┌────────────────┴───────────────┐
        │      OPENWRT DEVICE LAYER      │
        │  own-router  অথবা  setup-box   │
        │  CoovaChilli-style UAM portal  │
        │  গেস্ট ট্রাফিক → এনক্রিপ্টেড টানেল │
        └────────────────────────────────┘
```

## ১. অ্যাপ লেয়ার (এই রিপো)

| অ্যাপ | পাথ | রাউটিং | নোট |
|---|---|---|---|
| Landing | `index.html` | স্ট্যাটিক | ক্যালকুলেটর: দৈনিক গেস্ট × গড় দাম × ৩০ দিন × ৩০% |
| Setup | `setup.html` | স্ট্যাটিক | মডেল×মোড ZIP (`{model}-{mode}.zip`) |
| Owner PWA | `owner/` | hash: `#/login #/home #/loc #/loc/:id #/earnings #/kyc #/settings` | installable PWA |
| Portal/Guest | `portal/` | hash: `#/welcome #/otp #/shop #/pay/:id #/status/:id #/dash` | UAM প্যারামিটার থাকলে captive মোড |
| Admin | `admin/` | hash | পাবলিক DNS থেকে বাদ দিন; শুধু অভ্যন্তরীণ নেটওয়ার্ক/VPN |

## ২. ক্যাপটিভ পোর্টাল হ্যান্ডশেক (CoovaChilli-style UAM)

```
গেস্ট ডিভাইস → SSID "Hotspot Lagbe" জয়েন → DNS/HTTP যেকোনো রিকোয়েস্ট
রাউটার redirect → portal/?uamip=10.66.0.1&challenge=<32-hex>&nasid=HD-XXX&userurl=...
পোর্টাল: OTP যাচাই (grant থাকলে) → logonUrl = /logon?response=CHAP...
রাউটার (chilli) গেস্টের MAC কে অথরাইজ করে → ইন্টারনেট খোলা
rememberToken থাকলে পরের বার নীরব অটো-লগইন (resume)
```

ডেমো মোডে `logonUrl` শুধু `#/portal/logon?c=...` সিমুলেশন — ব্রাউজার
টেস্টেবল। প্রোডাকশনে chilli/uamui এই URL পেয়ে MAC অথরাইজ করে।

## ৩. রেস্ট API কন্ট্রাক্ট (ডেমো মোক = রিয়েল এন্ডপয়েন্ট)

এনভেলপ: `{ ok:true, ...payload }` / `{ ok:false, status, message }`। টাকা সব
**poisha** ইন্টিজার (১ টাকা = ১০০ পয়ষা)।

### Auth (৩ ভূমিকা: owner / user / portal)
- `POST /api/{role}/auth/otp/start` `{phone, lang?}` → `{requestId, expiresInSec:300, resendAfterSec:60, devCode?}`
  - রেট-লিমিট: ৬০ সেকেন্ডে ৩টির বেশি হলে `429 too_many`
- `POST /api/owner/auth/otp/verify` `{requestId, code}` → `{user:{...}}` + session cookie (৩০ দিন)
- `POST /api/portal/otp/verify` `{requestId, code, challenge?, userurl?}` → `{portalToken, rememberToken, grant, shopReason, logonUrl, user:{phoneMasked}}`
- `POST /api/portal/resume` `{rememberToken, challenge?...}` → উপরের মতোই (নীরব রিজিউম)

### Owner
- `GET /api/owner/me` → `{me:{id, fullName, phoneMasked, kycStatus, pinEnabled, ...}}`
- `GET /api/owner/locations` → `{locations:[{id, name, area, mode, shareEnabled, shareMaxDownKbps, shareMaxUpKbps, maxGuests, hostPriority, shareWindows[], guestsNow, devices[]}]}`
- `PATCH /api/owner/locations/:id` → শেয়ার টগল/স্পিড/maxGuests(0–64)/hostPriority/shareWindows
- `GET .../guests` → `{guests:[{guestRef, since, bytesIn, bytesOut, blocked}]}` (মাস্কড রেফারেন্স — ফোন নম্বর লুকানো)
- `POST .../blocks` `{guestRef, reason, hours(1–72)}` → `{block:{...}}`
- `GET|PATCH .../private-wifi`, `POST .../private-wifi/rotate` `{which: guest|private}` → WiFi QR ও রোটেশন (1/7/14/30/60/90 দিন)
- `GET|PATCH .../private-devices/:devId` → নতুন ডিভাইস অ্যাপ্রুভ/ডিনাই
- `GET /api/owner/earnings?months=6|12` → `{earnings:[{month, grossPoisha, refundsPoisha, shareBps, amountPoisha, status: paid|draft, payoutRef, paidAt}]}`
- `POST /api/owner/kyc` `{fullName, nid(10/13/17), payoutMethod: bkash|nagad, payoutNumber}` → `{kycStatus:'submitted'}` — none→submitted→verified/rejected; **verified না হলে পেআউট নয়**
- `POST|DELETE /api/owner/pin` — ৪–৬ ডিজিট কুইক-আনলক

### Guest / Portal shop
- `GET /api/portal/plans` / `GET /api/user/plans` → `{plans:[{id, nameBn, nameEn, pricePoisha, durationMinutes, speedDownKbps, speedUpKbps, dataCapMb, deviceLimit}]}`
- `GET /api/user/gateways` → `{gateways:[bkash, nagad, rocket, upay, sslcommerz, mock?]}`
- `POST /api/portal/buy` `{portalToken, planId, gateway}` / `POST /api/user/buy` → `{orderId, redirectUrl:'#/pay/{id}'}`
- `GET /api/portal/order-status?orderId=` → `{status: pending|paid|failed, ok, shopReason, grant:{planName,expiresAt}, logonUrl}`
- `POST /api/pay/complete` `{orderId, outcome: success|fail}` — mock গেটওয়ে কলব্যাক → grant তৈরি (ফোনের সাথে বাউন্ড; যেকোনো Hotspot Lagbe WiFi-তে কাজ করে)

shopReason: `no_grant | grant_expired | data_exhausted | grant_inactive`

- `GET /api/user/dashboard` → `{dashboard:{current, totals{sessions30d,bytes30d,minutes30d,spent30dPoisha}, daily[14]{day,bytes,sessions}, grants[10], orders[10], places[]}}`

### Device layer
- `POST /api/device/register` `{claimCode, model, mode, nasId}` → ক্লেইম যুদ্ধবন্দি হয় মালিকের লোকেশনে
- `POST /api/device/heartbeat` `{nasId, secret, guestsNow, uptimeSys}` — ৫ মিনিট পরপর; ৫ মিনিটের মধ্যে হার্টবিট = অনলাইন

### Admin (অভ্যন্তরীণ)
`/api/admin/login | overview | owners | owners/:id/kyc | plans(:id) | payouts | payouts/run | devices(:id/decision) | sessions | users | orders | settings | simulator`

## ৪. ডেটা মডেল (মূল টেবিল)

```
Owner(phone*, fullName, kycStatus none→submitted→verified|rejected, nid,
      payoutMethod bkash|nagad, payoutNumber, pinHash, memberSince)
Location(ownerId, name, area, mode main_router|setup_box, shareEnabled,
      shareMaxDownKbps, shareMaxUpKbps, maxGuests 0–64, hostPriority,
      shareWindows json [{days[],start,end}], guestsNow)
Device(nasId*, secret, claimCode, model, hwVersion, status online|offline|new|rejected,
      locationId, lastSeenAt)
PrivateWifi(locationId, ssid, psk, guestSsid, guestPsk, guestRotateDays,
      guestRotatedAt, approvalMode)
PrivateDevice(locationId, mac, name, status new|approved|rejected)
GuestUser(phone*, lang, memberSince)   RememberToken(token, userId, mac)
PortalToken(token, userId, ttl 1h)     Session(token, role owner|user|admin, ttl 30d)
Plan(nameBn, nameEn, pricePoisha, durationMinutes, speedDown/UpKbps, dataCapMb,
      deviceLimit, sortOrder, active)
Order(userId, planId, amountPoisha, gateway, status pending→paid|failed,
      externalRef, origin portal|user, nasId)
Grant(userId, planId, planName, startsAt, expiresAt, dataCapMb, dataUsedBytes,
      speedDown/UpKbps, deviceLimit, status active, orderId)
SessionLog(userId, guestRef, locationId, deviceMac, ip, natPortBlock,
      startedAt, endedAt, bytesIn, bytesOut)     ← রিটেনশন ১২ মাস
MonthlyEarning(ownerId, month, grossPoisha, refundsPoisha, shareBps,
      amountPoisha, status paid|draft, payoutRef, paidAt)
Alert(ownerId, kind payout|device|kyc, textBn, textEn, readAt)
Block(locationId, guestRef, reason, hours, expiresAt)
```

## ৫. মনিটাইজেশন ফ্লো

```
গেস্ট → শপ → প্ল্যান + গেটওয়ে (বিকাশ/নগদ/SSL...)
 → order(pending) → গেটওয়ে redirect → কলব্যাক → order(paid)
 → Grant তৈরি (ফোন-বাউন্ড!) → যেকোনো Hotspot Lagbe WiFi-তে লগইন = চালু
মাস শেষে: gross − refunds → owner পায় ৩০% (shareBps=3000), প্ল্যাটফর্ম ৭০%
 (পেমেন্ট খরচ গেটওয়ে দিক থেকে) → প্রতি মাসের ১ তারিখে bKash/Nagad payout
 (payoutRef সহ, শুধু KYC verified মালিক)
```

## ৬. নিরাপত্তা ও কমপ্লায়েন্স

- **গেস্ট ট্রাফিক এনক্রিপ্টেড টানেলে** প্ল্যাটফর্ম egress দিয়ে বের হয় → মালিকের
  হোম IP কখনো এক্সপোজ হয় না (setup-box মোডে বাধ্যতামূলক)
- প্রতি গেস্ট OTP ভেরিফিকেশন = রিয়েল-নাম ভিত্তি
- সেশন লগ (MAC, IP+NAT পোর্ট ব্লক, সময়, বাইট) **১ মাস ১২ মাস** রাখা হয়;
  URL/কনটেন্ট কখনো রাখা হয় না — BTRC/২০০১ সালের টেলিযোগাযোগ আইন সামঞ্জস্য
- CSP (script-src 'self'), HSTS, X-Frame-Options DENY, nosniff (`_headers`)
- অ্যাডমিন লেয়ার পাবলিক ইন্টারনেটে 404 — শুধু অভ্যন্তরীণ/VPN
- KYC ছাড়া পেআউট ব্লকড; NID ১০/১৩/১৭ ডিজিট ভ্যালিডেশন

## ৭. হার্ডওয়্যার মোড

| | main_router (own-router) | setup_box |
|---|---|---|
| কী হয় | নিজের/নতুন OpenWrt রাউটারই হটস্পট | ছোট বক্স বর্তমান WiFi-এ ক্লায়েন্ট হিসেবে যুক্ত |
| মালিকের WiFi/IP | আলাদা থাকে, প্রায়োরিটি সুরক্ষিত | কিছুই বদলায় না |
| গেস্ট নেটওয়ার্ক | রাউটারেই isolated bridge (10.66.0.0/16) | বক্সের SSID, টানেলে egress |
| RAM ন্যূনতম | 128MB, OpenWrt 24.10 | 128MB, OpenWrt 24.10 |
| প্রবেশ | `setup.html` থেকে ZIP → `setup.sh` | একই + HD_UPSTREAM_SSID/PSK |

## ৮. ডেমো → প্রোডাকশন রোডম্যাপ

1. ব্যাকএন্ড: এই রিপোর কন্ট্রাক্ট অনুযায়ী Node/Express (বা CF Workers + D1) লিখুন —
   `mockapi.js`-এর প্রতিটি মেথড এক-এক REST রুটের হুবহু মিরর।
2. `assets/js/config.js` → `API_BASE` সেট করুন; ডেমো মোক অটো-বাইপাস হবে।
3. SMS OTP: SSL Wireless/Adn/TeluSMS গেটওয়ে; কোড শুধু হ্যাশ রাখুন।
4. পেমেন্ট: bKash PGW / Nagad / SSLCommerz প্রোডাকশন ক্রেডেনশিয়াল + কলব্যাক সিকিউরিটি।
5. Egress গেটওয়ার্য: VPS-এ WireGuard hub + NAT + ব্যান্ডউইথ অ্যাকাউন্টিং।
6. OpenWrt বিল্ড: প্রতি মডেলে chilli + wg + watchdog সহ কাস্টম ইমেজ।
7. Admin: পাবলিক DNS থেকে সরিয়ে অভ্যন্তরীণ হোস্ট/VPN + 2FA।
