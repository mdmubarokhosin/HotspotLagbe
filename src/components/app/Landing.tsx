'use client'

// ============================================================================
// Hotspot Lagbe — LANDING (marketing site) at domain.com/
// Marketing page mirrored after the original hotspotde.com structure:
// structure: hero → stats → how-it-works → roles → earnings calculator →
// hardware modes → router guide + installer downloads → security → FAQ →
// footer. Bilingual (bn/en, localStorage 'hl_lang'), Bengali digits in
// bn mode. Live numbers are read straight from the shared localStorage
// store, so the landing always reflects the real system state.
// Links into the apps: #/portal (guest), #/owner (host), #/admin (admin).
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, Check, ChevronDown, Clock, Database, Download, FileText, Globe, Menu,
  Router as RouterIcon, ShieldCheck, Signal, Star, Store, Terminal, TrendingUp,
  Users, Wallet, Wifi, X, Zap,
} from 'lucide-react'
import { bnNum, bytesHuman, dur, goto, mbps, money, onStoreChange } from '@/lib/client'
import { hdLoad } from '@/lib/hd/store'

type Lang = 'bn' | 'en'

// ---------- i18n dictionary ----------
const D = {
  brandTag: { bn: 'কমিউনিটি WiFi শেয়ারিং — বাংলাদেশ', en: 'Community WiFi sharing — Bangladesh' },
  h1a: { bn: 'দোকানের ওয়াই-ফাই,', en: 'Your shop’s Wi-Fi,' },
  h1b: { bn: 'এখন বাড়তি আয়', en: 'now extra income' },
  lead: {
    bn: 'আপনার রাউটারের অব্যবহৃত গতি নিরাপদে শেয়ার করুন। কাছের মানুষ সস্তায় ইন্টারনেট পান, আর প্রতি মাসে আপনার পকেটে আসে টাকা।',
    en: 'Safely share your router’s unused bandwidth. People nearby get cheap internet — and every month money lands in your pocket.',
  },
  ctaStart: { bn: 'শুরু করুন', en: 'Get started' },
  ctaGuest: { bn: 'গেস্ট হিসেবে দেখুন', en: 'Try as a guest' },
  trust1: { bn: 'OTP যাচাইকৃত গেস্ট — নাম-ঠিকানা ছাড়াই', en: 'OTP-verified guests — no names, no hassle' },
  trust2: { bn: 'গেস্ট ট্রাফিক এনক্রিপ্টেড টানেলে, আপনার নেটওয়ার্ক আলাদা', en: 'Guest traffic in an encrypted tunnel — your network stays separate' },
  trust3: { bn: 'প্রতি মাসের ১ তারিখে bKash/Nagad-এ পেআউট', en: 'Payout on the 1st of every month via bKash/Nagad' },
  cardShop: { bn: 'রহিম স্টোর · শেয়ারিং চালু', en: 'Rahim Store · sharing live' },
  cardHost: { bn: 'হোস্ট অ্যাপ', en: 'Host app' },
  cardMonth: { bn: 'এই মাসের আয়', en: 'This month’s earnings' },
  cardVs: { bn: 'গত মাসের চেয়ে বেশি', en: 'up from last month' },
  cardGuests: { bn: 'এখন অতিথি', en: 'Guests now' },
  cardData: { bn: 'শেয়ার করা ডেটা', en: 'Data shared' },
  statOwners: { bn: 'শেয়ারিং মালিক', en: 'Sharing hosts' },
  statSpots: { bn: 'চালু হটস্পট', en: 'Live hotspots' },
  statSessions: { bn: 'গেস্ট সেশন (সেম্পল)', en: 'Guest sessions (sample)' },
  statRate: { bn: 'মালিকের আয়ের হার', en: 'Host revenue share' },
  navHow: { bn: 'কীভাবে কাজ করে', en: 'How it works' },
  navCalc: { bn: 'আয়', en: 'Earnings' },
  navRouter: { bn: 'রাউটার গাইড', en: 'Router guide' },
  navSetup: { bn: 'রাউটার সেটআপ', en: 'Router setup' },
  navSec: { bn: 'নিরাপত্তা', en: 'Security' },
  navFaq: { bn: 'FAQ', en: 'FAQ' },
  navOwner: { bn: 'মালিক অ্যাপ', en: 'Host app' },
  navAdmin: { bn: 'অ্যাডমিন', en: 'Admin' },
  howOver: { bn: 'কীভাবে কাজ করে', en: 'How it works' },
  howTitle: { bn: 'তিন ধাপে শুরু', en: 'Start in three steps' },
  howSub: { bn: 'হোস্ট হোন বা অতিথি — দুই দিকেই পথ সহজ।', en: 'Host or guest — both paths are simple.' },
  howS1t: { bn: 'রাউটার রেডি করুন', en: 'Get your router ready' },
  howS1b: { bn: 'সমর্থিত তালিকা থেকে রাউটার বেছে নিন এবং নিচের ইনস্টলার ZIP দিয়ে OpenWrt সেটআপ করুন — গাইড সহজ, সেটআপ দ্রুত।', en: 'Pick a router from the supported list and set up OpenWrt with the installer ZIP below — easy guide, quick setup.' },
  howS2t: { bn: 'শেয়ারিং চালু করুন', en: 'Turn on sharing' },
  howS2b: { bn: 'Owner App-এ গতি, অতিথি সংখ্যা, প্যাকের দাম ও সময়সূচি ঠিক করে এক ট্যাপে চালু করুন।', en: 'In the Owner App set speed, guest limit, pack prices and schedule — then switch on with one tap.' },
  howS3t: { bn: 'মাসিক আয় পান', en: 'Earn every month' },
  howS3b: { bn: 'অতিথিরা প্যাক কিনলেই আয় জমে। মাস শেষে bKash/Nagad-এ সরাসরি পেমেন্ট।', en: 'Earnings build as guests buy packs. Paid straight to bKash/Nagad at month end.' },
  rolesOver: { bn: 'দুই দিক', en: 'Two sides' },
  rolesTitle: { bn: 'মালিকের জন্য ও গেস্টের জন্য', en: 'For hosts and for guests' },
  rolesSub: { bn: 'যেভাবে ফিট করে সেভাবেই যুক্ত হোন — নেটওয়ার্ক নিয়ন্ত্রণ সবসময় মালিকের হাতে।', en: 'Join whichever way fits you — network control always stays with the host.' },
  ownerTag: { bn: 'হোস্ট', en: 'Host' },
  guestTag: { bn: 'অতিথি', en: 'Guest' },
  ownerTitle: { bn: 'মালিকের জন্য', en: 'For hosts' },
  guestTitle: { bn: 'গেস্টের জন্য', en: 'For guests' },
  ownerCta: { bn: 'মালিক অ্যাপ খুলুন', en: 'Open the Host App' },
  guestCta: { bn: 'গেস্ট পোর্টাল দেখুন', en: 'Open the Guest Portal' },
  ownerL1: { bn: 'গতি, গেস্ট সীমা ও সময়সূচি — পুরো নিয়ন্ত্রণ', en: 'Speed, guest limit and schedule — full control' },
  ownerL2: { bn: 'প্রতিটি লোকেশনে প্যাকের দাম নিজে ঠিক করুন', en: 'Set pack prices per location yourself' },
  ownerL3: { bn: 'রাউটারের SSID, পাসওয়ার্ড, রিবুট — সব অ্যাপ থেকে', en: 'Router SSID, password, reboot — all from the app' },
  ownerL4: { bn: 'মাসিক আয়ের পূর্ণ হিসাব ও চার্ট', en: 'Full monthly earnings ledger and charts' },
  guestL1: { bn: 'ফোন নম্বর + OTP — কোনো অ্যাপ বা নাম লাগবে না', en: 'Phone number + OTP — no app install, no sign-up' },
  guestL2: { bn: 'bKash/Nagad দিয়ে সস্তা প্যাক, সাথে সাথে চালু', en: 'Cheap packs via bKash/Nagad, active instantly' },
  guestL3: { bn: 'প্যাক ফোন নম্বরে বাউন্ড — যেকোনো Hotspot Lagbe-তে চলে', en: 'Packs bound to your number — work at any Hotspot Lagbe' },
  guestL4: { bn: 'ব্যবহারের হিসাব ও রিমাইন্ডার', en: 'Usage history and reminders' },
  calcOver: { bn: 'আয় ক্যালকুলেটর', en: 'Earnings calculator' },
  calcTitle: { bn: 'আপনি কত আয় করতে পারেন?', en: 'How much could you earn?' },
  calcGuests: { bn: 'দৈনিক গেস্ট সংখ্যা', en: 'Guests per day' },
  calcPrice: { bn: 'গড় প্যাকের দাম', en: 'Average pack price' },
  calcHours: { bn: 'শেয়ারিং ঘণ্টা (দিনে)', en: 'Sharing hours per day' },
  calcMonthly: { bn: 'মাসিক সম্ভাব্য আয়', en: 'Estimated monthly earnings' },
  calcYearly: { bn: 'বছরে', en: 'per year' },
  calcPlat: { bn: 'হিসাবটি আয়ের ভাগ কাটার পরের; প্ল্যাটফর্ম প্রতিটি প্যাকের রাজস্থ থেকে মাত্র ৭০% রাখে, বাকি আপনার।', en: 'This estimate is after the revenue split: the platform keeps only 70% of each pack, the rest is yours.' },
  calcNote: { bn: 'হিসাব আনুমানিক — প্রকৃত আয় নির্ভর করে লোকেশন, দাম ও চাহিদার উপর।', en: 'Estimate only — actual earnings depend on location, pricing and demand.' },
  calcCta: { bn: 'মালিক হিসেবে শুরু করুন', en: 'Start as a host' },
  hwOver: { bn: 'হার্ডওয়্যার', en: 'Hardware' },
  hwTitle: { bn: 'হার্ডওয়্যার দুই মোড', en: 'Two hardware modes' },
  hwSub: { bn: 'যেটি আপনার জন্য মানানসই, সেটাই বেছে নিন — দুটোতেই গেস্ট নেটওয়ার্ক আইসোলেটেড।', en: 'Choose whichever fits — guest networks are isolated in both.' },
  hwOwnT: { bn: 'মেইন রাউটার (own-router)', en: 'Main router (own-router)' },
  hwOwnTag: { bn: 'ফুল কন্ট্রোল', en: 'Full control' },
  hwOwnB: { bn: 'আপনার OpenWrt রাউটারই হটস্পট। প্রাইভেট WiFi আলাদা ও সুরক্ষিত থাকে, হোস্ট সবসময় প্রায়োরিটি পান, আর গেস্টরা পান আলাদা আইসোলেটেড “Hotspot Lagbe” SSID।', en: 'Your OpenWrt router is the hotspot. Private Wi-Fi stays separate and safe, the host always has priority, and guests get an isolated “Hotspot Lagbe” SSID.' },
  hwBoxT: { bn: 'সেটআপ বক্স (setup-box)', en: 'Setup box (setup-box)' },
  hwBoxTag: { bn: 'শূন্য ঝামেলা', en: 'Zero hassle' },
  hwBoxB: { bn: 'ছোট বক্সটি আপনার বর্তমান WiFi-এ ক্লায়েন্ট হিসেবে যুক্ত হয় — মালিকের WiFi, IP বা রাউটার সেটিংস কিছুই বদলায় না। গেস্ট ট্রাফিক এনক্রিপ্টেড টানেলে প্ল্যাটফর্মের egress গেটওয়ে দিয়ে বের হয়।', en: 'The small box joins your existing Wi-Fi as a client — your Wi-Fi, IP and router settings stay untouched. Guest traffic exits through the platform’s encrypted egress gateway.' },
  mxOver: { bn: 'রাউটার গাইড', en: 'Router guide' },
  mxTitle: { bn: 'রাউটার কম্প্যাটিবিলিটি ও ইনস্টলার', en: 'Router compatibility & installers' },
  mxSub: { bn: 'আপনার মডেলের ইনস্টলার ZIP ডাউনলোড করুন — ভেতরে ধাপে ধাপে গাইড ও রেডি স্ক্রিপ্ট।', en: 'Download the installer ZIP for your model — step-by-step guide and ready scripts inside.' },
  mxModel: { bn: 'মডেল', en: 'Model' },
  mxRam: { bn: 'RAM', en: 'RAM' },
  mxModes: { bn: 'মোড', en: 'Modes' },
  mxStatus: { bn: 'স্ট্যাটাস', en: 'Status' },
  mxDl: { bn: 'ডাউনলোড', en: 'Download' },
  mxOwn: { bn: 'own-router', en: 'own-router' },
  mxBox: { bn: 'setup-box', en: 'setup-box' },
  mxRecommended: { bn: 'প্রস্তাবিত', en: 'Recommended' },
  mxSupported: { bn: 'সমর্থিত', en: 'Supported' },
  bundleT: { bn: 'অল-ইন-ওয়ান ইনস্টলার বান্ডল', en: 'All-in-one installer bundle' },
  bundleB: { bn: 'সব রাউটারের স্ক্রিপ্ট, গাইড ও কম্প্যাটিবিলিটি ম্যাট্রিক্স এক ZIP-এ — Termux/লিনাক্স/Windows সবখানে চলে।', en: 'Scripts, guides and the compatibility matrix for every router in one ZIP — runs on Termux, Linux and Windows.' },
  bundleDl: { bn: 'বান্ডল ZIP ডাউনলোড', en: 'Download bundle ZIP' },
  guideSteps: { bn: 'ইনস্টলের ধাপ (সংক্ষেপে)', en: 'Install steps (brief)' },
  gs1: { bn: 'রাউটারে OpenWrt ফ্ল্যাশ করুন (মডেলের গাইড ZIP-এ দেওয়া)', en: 'Flash OpenWrt on the router (guide inside the model ZIP)' },
  gs2: { bn: 'install.sh চালান — SSID, চ্যানেল ও uam secret অটো-কনফিগার হবে', en: 'Run install.sh — SSID, channel and uam secret are configured automatically' },
  gs3: { bn: 'Owner App-এ লগইন করে ডিভাইস ক্লেইম করুন (claim code)', en: 'Log in to the Owner App and claim the device (claim code)' },
  gs4: { bn: 'শেয়ারিং চালু করুন — প্রথম গেস্টই শুরু করবে আয়', en: 'Turn on sharing — the first guest starts your earnings' },
  secOver: { bn: 'নিরাপত্তা', en: 'Security' },
  secTitle: { bn: 'নিরাপত্তা ও কমপ্লায়েন্স', en: 'Security & compliance' },
  secSub: { bn: 'আপনার নেটওয়ার্ক আপনারই থাকে — প্রতিটি স্তরে আপনার নিয়ন্ত্রণ।', en: 'Your network stays yours — you control every layer.' },
  secC1t: { bn: 'এনক্রিপ্টেড টানেল, মালিকের IP গোপন', en: 'Encrypted tunnel, host IP hidden' },
  secC1b: { bn: 'অতিথির সব ট্রাফিক এনক্রিপ্টেড টানেলে প্ল্যাটফর্মের গেটওয়ে দিয়ে বের হয় — আপনার সংযোগ বা IP দিয়ে কখনো নয়।', en: 'All guest traffic leaves through the platform’s encrypted gateway — never through your connection or IP.' },
  secC2t: { bn: 'OTP রিয়েল-নাম ভেরিফিকেশন', en: 'OTP real-name verification' },
  secC2b: { bn: 'প্রতিটি গেস্ট নিজের মোবাইল নম্বরে OTP দিয়ে যাচাই হয় — অজানা ব্যবহারকারী ঢুকতে পারে না, দুরুসেব করলে সেশন সাথে সাথে ব্লক।', en: 'Every guest is verified by OTP on their own mobile number — unknown users cannot join, and misuse blocks the session instantly.' },
  secC3t: { bn: 'BTRC কমপ্লায়েন্স — ১ বছরের লগ', en: 'BTRC compliance — 1-year logs' },
  secC3b: { bn: 'সেশন লগ আইন অনুযায়ী ১ বছর সংরক্ষিত থাকে; ব্যবহারকারীর তথ্য শুধু আইনগত দাবিতে সরকারি সংস্থাকে দেওয়া হয়।', en: 'Session logs are retained for one year as required by law; user data is shared only with authorities under legal request.' },
  faqOver: { bn: 'FAQ', en: 'FAQ' },
  faqTitle: { bn: 'সাধারণ প্রশ্ন', en: 'Common questions' },
  faqQ1: { bn: 'কীভাবে আয় হবে?', en: 'How do I earn?' },
  faqA1: { bn: 'আপনার হটস্পটে গেস্টরা প্যাক কিনলে সেই রাজস্থের ৩০% আপনার। প্রতিটি মাসের পূর্ণ হিসাব Owner App-এ দেখা যায়, আর টাকা ঢোকে মাসের ১ তারিখে bKash/Nagad-এ।', en: 'When guests buy packs at your hotspot, 30% of that revenue is yours. The Owner App shows the full monthly ledger, and money arrives via bKash/Nagad on the 1st.' },
  faqQ2: { bn: 'আমার প্যাক কোথায় কোথায় চলে?', en: 'Where does my pack work?' },
  faqA2: { bn: 'প্যাক আপনার ফোন নম্বরের সাথে বাউন্ড থাকে — যেকোনো “Hotspot Lagbe” হটস্পটে একই নম্বর দিয়ে লগইন করলেই চলবে। WiFi-তে থাকা জরুরি নয়, আগে থেকেও কেনা যায়।', en: 'Packs are bound to your phone number — log in with the same number at any “Hotspot Lagbe” hotspot and it works. You can even buy in advance.' },
  faqQ3: { bn: 'আমার WiFi কি নিরাপদ থাকবে?', en: 'Will my Wi-Fi stay safe?' },
  faqA3: { bn: 'হ্যাঁ। গেস্টরা আলাদা আইসোলেটেড নেটওয়ার্কে থাকে — আপনার ব্যক্তিগত WiFi, ফোন বা কম্পিউটার কখনো দেখতে পান না। আপনি চাইলে যেকোনো ডিভাইস ব্লক করতে পারেন।', en: 'Yes. Guests live on a separate isolated network — they can never see your private Wi-Fi, phone or computer. You can block any device anytime.' },
  faqQ4: { bn: 'টাকা কীভাবে ও কখন পাব?', en: 'How and when do I get paid?' },
  faqA4: { bn: 'প্রতি মাসের শুরুতে আগের মাসের আয় bKash বা Nagad-এ পাঠানো হয়। Owner App-এ প্রতিটি মাসের পূর্ণ হিসাব দেখা যায়। KYC ভেরিফাইড হলে পেআউট চালু হয়।', en: 'At the start of each month the previous month’s earnings are sent to bKash or Nagad. The Owner App shows the full ledger. Payouts start once KYC is verified.' },
  faqQ5: { bn: 'কোন রাউটার লাগবে?', en: 'Which router do I need?' },
  faqA5: { bn: 'OpenWrt চলে এমন সমর্থিত রাউটার — Cudy WR3000 v1 সবচেয়ে সহজ। নিচের ম্যাট্রিক্সে আপনার মডেলের ইনস্টলার ZIP ডাউনলোড করুন।', en: 'Any supported OpenWrt-capable router — Cudy WR3000 v1 is the easiest. Download your model’s installer ZIP from the matrix below.' },
  faqQ6: { bn: 'শুরু করতে কত খরচ?', en: 'What does it cost to start?' },
  faqA6: { bn: 'সফটওয়্যার ও প্ল্যাটফর্ম ফ্রি — খরচ শুধু রাউটার হলে। সেটআপ বক্স মোডে পুরনো রাউটারই চলে। কোনো লুকানো চার্জ নেই; আয়ের ভাগ কাটার পরেই বাকিটা আপনার।', en: 'The software and platform are free — the only cost is a router, if you need one. Setup-box mode runs on an old router. No hidden charges; after the revenue split the rest is yours.' },
  footTag: { bn: 'বাংলাদেশের জন্য তৈরি কমিউনিটি ওয়াই-ফাই প্ল্যাটফর্ম।', en: 'Community Wi-Fi platform built for Bangladesh.' },
  footPlatform: { bn: 'প্ল্যাটফর্ম', en: 'Platform' },
  footContent: { bn: 'বিষয়বস্তু', en: 'Content' },
  footLegal: { bn: 'আইনি', en: 'Legal' },
  footSetup: { bn: 'সেটআপ গাইড', en: 'Setup guide' },
  footTerms: { bn: 'শর্তাবলি ও নীতি', en: 'Terms & policy' },
  footPrivacy: { bn: 'গোপনীয়তা নীতি', en: 'Privacy notice' },
  footArch: { bn: 'সিস্টেম আর্কিটেকচার', en: 'System architecture' },
  footMfs: { bn: 'MFS লোগো: Bd-MFS-Logo', en: 'MFS logos: Bd-MFS-Logo' },
  footRights: { bn: 'সর্বস্বত্ব সংরক্ষিত।', en: 'All rights reserved.' },
  // plans showcase
  plOver: { bn: 'প্যাক ও মূল্য', en: 'Plans & pricing' },
  plTitle: { bn: 'সবার জন্য সাশ্রয়ী প্যাক', en: 'Affordable packs for everyone' },
  plSub: { bn: 'কেনা প্যাক আপনার ফোন নম্বরের সাথে থাকে — যেকোনো Hotspot Lagbe ওয়াই-ফাইতে কাজ করে।', en: 'Packs stay with your phone number — they work at any Hotspot Lagbe Wi-Fi.' },
  plBuy: { bn: 'কিনুন', en: 'Buy pack' },
  plPer: { bn: 'মেয়াদ', en: 'Validity' },
  plSpeed: { bn: 'গতি', en: 'Speed' },
  plData: { bn: 'ডেটা', en: 'Data' },
  plCustom: { bn: 'হোস্ট প্রতি মূল্য ভিন্ন হতে পারে', en: 'Prices may vary by hotspot' },
  // firmware card
  fwTitle: { bn: 'OpenWrt কাস্টম ফার্মওয়্যার', en: 'Custom OpenWrt firmware' },
  fwSub: { bn: 'আমাদের নিজস্ব ফার্মওয়্যার প্যাকেজ — hl-agent, LuCI অ্যাপ ও ইমেজ বিল্ডার স্ক্রিপ্টসহ। রাউটার সরাসরি প্ল্যাটফর্মে কানেক্ট হয়।', en: 'Our own firmware package — with hl-agent, a LuCI app and ImageBuilder scripts. The router connects straight to the platform.' },
  fwCta: { bn: 'ফার্মওয়্যার ZIP', en: 'Firmware ZIP' },
  fwTag: { bn: 'হটস্পট লাগবে সিলেক্টেড', en: 'Hotspot Lagbe edition' },
  // testimonials
  testiOver: { bn: 'ইউজারদের কথা', en: 'What people say' },
  testiTitle: { bn: 'কমিউনিটির ভরসা', en: 'Trusted by the community' },
  testi1q: { bn: 'দোকানের এক্সট্রা গতি শেয়ার করে এখন প্রতি মাসে বাড়তি আয় আসে। হিসাব অ্যাপে সুস্পষ্ট।', en: 'Sharing my shop’s spare speed now brings extra income every month. The app’s accounts are crystal clear.' },
  testi1n: { bn: 'রফিক উদ্দিন', en: 'Rafiq Uddin' },
  testi1r: { bn: 'কফি শপ মালিক, ধানমন্ডি', en: 'Coffee shop owner, Dhanmondi' },
  testi2q: { bn: 'চায়ের দোকানে বসে ১৫ টাকায় দিনভর নেট। ঘরে বসে প্যাক কেনা যায় — সময় আর টাকা দুটোই বাঁচে।', en: 'I get all-day internet for ৳15 at the tea stall. Buying packs from home saves both time and money.' },
  testi2n: { bn: 'সুমন আহমেদ', en: 'Sumon Ahmed' },
  testi2r: { bn: 'কলেজ ছাত্র, মিরপুর', en: 'College student, Mirpur' },
  testi3q: { bn: 'রাউটার যোগ করা, গতি-সীমা ও সময়সূচি — সবকিছু আমি নিজেই নিয়ন্ত্রণ করি। সাপোর্টও দারুণ।', en: 'Adding routers, speed limits, schedules — I control everything myself. The support team is great too.' },
  testi3n: { bn: 'নাসরিন বেগম', en: 'Nasrin Begum' },
  testi3r: { bn: 'হোস্ট, উত্তরা', en: 'Host, Uttara' },
  langBn: 'বাংলা',
  langEn: 'EN',
}

// ---------- router compatibility matrix (mirrors config.js) ----------
const ROUTERS = [
  { slug: 'cudy_wr3000', brand: 'Cudy', model: 'WR3000 v1', ram: '256MB', recommended: true },
  { slug: 'tplink_archer_c6', brand: 'TP-Link', model: 'Archer C6/A6', ram: '128MB', recommended: false },
  { slug: 'xiaomi_ax3000t', brand: 'Xiaomi', model: 'AX3000T', ram: '256MB', recommended: false },
  { slug: 'xiaomi_4a_gigabit', brand: 'Xiaomi', model: '4A Gigabit / 4C', ram: '128MB', recommended: false },
  { slug: 'glinet_mt3000', brand: 'GL.iNet', model: 'MT3000', ram: '256MB', recommended: false },
]

const MFS = [
  { src: '/assets/img/mfs/bkash.png', alt: 'bKash' },
  { src: '/assets/img/mfs/nagad.png', alt: 'Nagad' },
  { src: '/assets/img/mfs/rocket.png', alt: 'Rocket' },
  { src: '/assets/img/mfs/upay.png', alt: 'Upay' },
]

// ---------- scroll reveal ----------
function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('[data-rv]'))
    if (!('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('rv-in'))
      return
    }
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('rv-in'); io.unobserve(e.target) }
    }, { threshold: 0.12 })
    els.forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])
}

function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function LangBtn({ lang, set }: { lang: Lang; set: (l: Lang) => void }) {
  return (
    <div className="flex items-center rounded-full border border-stone-200 bg-white p-0.5" role="group" aria-label="Language / ভাষা">
      {(['bn', 'en'] as Lang[]).map(l => (
        <button
          key={l} onClick={() => set(l)}
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${lang === l ? 'bg-teal-700 text-white' : 'text-stone-500 hover:text-stone-700'}`}
        >
          {l === 'bn' ? 'বাং' : 'EN'}
        </button>
      ))}
    </div>
  )
}

function BrandMark({ small }: { small?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 select-none">
      <span className={`grid ${small ? 'size-7' : 'size-8'} place-items-center rounded-lg bg-teal-700 text-white shadow-sm`}>
        <Wifi className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
      </span>
      <span className="text-[15px] font-extrabold tracking-tight text-stone-900">
        <span className="text-rose-500">{'///'}</span>HOTSPOT&nbsp;LAGBE
      </span>
    </span>
  )
}

function MfsStrip({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {MFS.map(m => (
        <img key={m.alt} src={m.src} alt={m.alt} title={m.alt} className="h-6 w-auto rounded-md bg-white px-1 py-0.5 ring-1 ring-stone-200/70" />
      ))}
    </div>
  )
}

function SectionHead({ over, title, sub }: { over: string; title: string; sub?: string }) {
  return (
    <div className="mx-auto mb-8 max-w-2xl text-center" data-rv>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">{over}</p>
      <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">{title}</h2>
      {sub && <p className="mt-2 text-sm leading-relaxed text-stone-500">{sub}</p>}
    </div>
  )
}

function readStoreLive() {
  try {
    const db = hdLoad()
    const plans = [...db.plans]
      .filter(p => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 4)
      .map(p => ({ id: p.id, nameBn: p.nameBn, nameEn: p.nameEn, pricePoisha: p.pricePoisha, durationMinutes: p.durationMinutes, speedDownKbps: p.speedDownKbps, dataCapMb: p.dataCapMb }))
    return {
      owners: db.owners.length,
      spots: db.locations.filter(l => l.shareEnabled).length,
      sessions: db.sessionLogs.length,
      shareBps: db.flags.shareBps,
      plans,
      announcementBn: db.sys?.landingAnnouncementBn || '',
      announcementEn: db.sys?.landingAnnouncementEn || '',
    }
  } catch {
    return { owners: 0, spots: 0, sessions: 0, shareBps: 3000, plans: [] as LivePlan[], announcementBn: '', announcementEn: '' }
  }
}
type LivePlan = { id: string; nameBn: string; nameEn: string; pricePoisha: number; durationMinutes: number; speedDownKbps: number; dataCapMb: number | null }
function initialLang(): Lang {
  try {
    const v = localStorage.getItem('hl_lang')
    if (v === 'bn' || v === 'en') return v
  } catch { /* ignore */ }
  return 'bn'
}

// ============================================================================
export default function Landing() {
  // Landing mounts only after the shell splash (client-only), so reading
  // localStorage in the lazy initializers is safe — no hydration mismatch.
  const [lang, setLang] = useState<Lang>(initialLang)
  const [menuOpen, setMenuOpen] = useState(false)
  const [money_, setMoney_] = useState(0)
  const [calcG, setCalcG] = useState(12)
  const [calcP, setCalcP] = useState(30)
  const [calcH, setCalcH] = useState(18)
  const [liveState, setLiveState] = useState(readStoreLive)
  const { shareBps } = liveState
  const [annClosed, setAnnClosed] = useState(false)
  const t = useCallback((k: keyof typeof D) => D[k][lang], [lang])
  const bn = lang === 'bn'
  const n = useCallback((v: number | string) => (bn ? bnNum(v) : String(v)), [bn])

  // follow live store changes (admin edits reflect on the landing instantly)
  useEffect(() => onStoreChange(() => setLiveState(readStoreLive())), [])

  const setLangP = (l: Lang) => {
    setLang(l)
    try { localStorage.setItem('hl_lang', l) } catch { /* ignore */ }
  }

  // hero money count-up
  useEffect(() => {
    const target = 12470
    const t0 = performance.now()
    const dur = 1100
    let raf = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur)
      const eased = 1 - Math.pow(1 - p, 3)
      setMoney_(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])

  useReveal()

  const calcMonthly = useMemo(
    () => Math.round(calcG * 30 * calcP * (calcH / 24) * (shareBps / 10000)),
    [calcG, calcP, calcH, shareBps],
  )
  const heroBars = useMemo(() => [42, 55, 48, 68, 62, 80, 74], [])

  const navItems: { id: string; label: string }[] = [
    { id: 'how', label: t('navHow') },
    { id: 'calc', label: t('navCalc') },
    { id: '/setup', label: t('navSetup') },
    { id: 'routers', label: t('navRouter') },
    { id: 'security', label: t('navSec') },
    { id: 'faq', label: t('navFaq') },
  ]
  const navGo = (id: string) => {
    if (id.startsWith('#/') || id.startsWith('/')) goto(id.startsWith('#') ? id : '#' + id)
    else scrollToId(id)
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#fafaf9] text-stone-900">
      {/* ================= topbar ================= */}
      <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-[#fafaf9]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Hotspot Lagbe home">
            <BrandMark small />
          </button>
          <nav className="ml-4 hidden items-center gap-4 lg:flex" aria-label="Main">
            {navItems.map(i => (
              <button key={i.id} onClick={() => navGo(i.id)} className="text-[13px] font-semibold text-stone-600 transition hover:text-teal-800">
                {i.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LangBtn lang={lang} set={setLangP} />
            <button
              onClick={() => goto('#/admin')}
              className="hidden rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-bold text-stone-600 transition hover:border-teal-300 hover:text-teal-800 md:block"
            >
              {t('navAdmin')}
            </button>
            <button
              onClick={() => goto('#/portal')}
              className="hidden rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-[12px] font-bold text-stone-700 transition hover:border-stone-400 sm:block"
            >
              {t('ctaGuest')}
            </button>
            <button
              onClick={() => goto('#/owner')}
              className="rounded-full bg-teal-700 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition hover:bg-teal-800"
            >
              {t('navOwner')}
            </button>
            <button className="grid size-9 place-items-center rounded-lg text-stone-600 hover:bg-stone-100 lg:hidden" onClick={() => setMenuOpen(o => !o)} aria-label="Menu" aria-expanded={menuOpen}>
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-stone-200 bg-white px-4 py-2 lg:hidden" aria-label="Mobile">
            {navItems.map(i => (
              <button key={i.id} onClick={() => { setMenuOpen(false); navGo(i.id) }} className="block w-full border-b border-stone-100 py-2.5 text-left text-sm font-semibold text-stone-700 last:border-0">
                {i.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* ================= announcement (Admin → Settings → Announcements) ================= */}
        {(bn ? liveState.announcementBn : liveState.announcementEn || liveState.announcementBn) && !annClosed && (
          <div className="border-b border-amber-200 bg-amber-50">
            <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-amber-400 text-[10px] font-extrabold text-amber-950">!</span>
              <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-amber-900">
                {bn ? liveState.announcementBn : (liveState.announcementEn || liveState.announcementBn)}
              </p>
              <button onClick={() => setAnnClosed(true)} aria-label="Dismiss" className="shrink-0 rounded-full p-1 text-amber-700 hover:bg-amber-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ================= hero ================= */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#ffffff_0%,#f5f7f6_45%,#e7efe9_100%)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-12 sm:pt-16 lg:grid-cols-2">
            <div data-rv>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-[11px] font-bold text-teal-800">
                <Zap className="h-3 w-3" /> {t('brandTag')}
              </span>
              <h1 className="mt-4 text-[34px] font-extrabold leading-[1.15] tracking-tight text-stone-900 sm:text-5xl">
                {t('h1a')}
                <br />
                <span className="bg-gradient-to-r from-teal-700 to-emerald-600 bg-clip-text text-transparent">{t('h1b')}</span>
              </h1>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-stone-600">{t('lead')}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={() => goto('#/owner')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-md shadow-teal-700/20 transition hover:bg-teal-800"
                >
                  {t('ctaStart')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  onClick={() => goto('#/portal')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-bold text-stone-700 transition hover:border-stone-400"
                >
                  <Wifi className="h-4 w-4 text-teal-700" aria-hidden="true" /> {t('ctaGuest')}
                </button>
              </div>
              <ul className="mt-7 space-y-2">
                {[t('trust1'), t('trust2'), t('trust3')].map((x, i) => (
                  <li key={i} className="flex items-start gap-2 text-[13px] text-stone-600">
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="h-2.5 w-2.5 text-emerald-700" /></span>
                    {x}
                  </li>
                ))}
              </ul>
            </div>

            {/* live earnings card */}
            <div className="relative" data-rv>
              <div className="mx-auto w-full max-w-sm rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xl shadow-stone-900/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[12px] font-semibold text-stone-500">
                    <span className="relative flex size-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-emerald-500" /></span>
                    {t('cardShop')}
                  </span>
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">{t('cardHost')}</span>
                </div>
                <p className="mt-4 text-[11px] font-semibold text-stone-400">{t('cardMonth')}</p>
                <p className="mt-0.5 text-4xl font-extrabold tracking-tight text-stone-900" dir="ltr">{money(money_ * 100, bn)}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-[12px] font-bold text-emerald-600">
                  <TrendingUp className="h-3.5 w-3.5" /> {t('cardVs')}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
                    <p className="text-[10px] font-bold text-stone-400">{t('cardGuests')}</p>
                    <p className="mt-0.5 text-xl font-extrabold text-stone-800">{n(7)}</p>
                  </div>
                  <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
                    <p className="text-[10px] font-bold text-stone-400">{t('cardData')}</p>
                    <p className="mt-0.5 text-xl font-extrabold text-stone-800">{n('84.2')} GB</p>
                  </div>
                </div>
                <div className="mt-4 flex h-20 items-end gap-2" aria-hidden="true">
                  {heroBars.map((h, i) => (
                    <div key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-teal-600/80 to-emerald-400/80" style={{ height: `${h}%` }} />
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-stone-400">
                  <span>{bn ? 'গত ৭ দিন' : 'Last 7 days'}</span>
                  <span>{n(30)}%</span>
                </div>
                <div className="mt-4 border-t border-stone-100 pt-3">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-stone-400">{bn ? 'পেমেন্ট গেটওয়ে' : 'Payment gateways'}</p>
                  <MfsStrip />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= stats strip ================= */}
        <section className="border-y border-stone-200/70 bg-white">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 lg:grid-cols-4" data-rv>
            {[
              { icon: Store, k: t('statOwners'), v: n(liveState.owners) },
              { icon: Wifi, k: t('statSpots'), v: n(liveState.spots) },
              { icon: Users, k: t('statSessions'), v: n(liveState.sessions) },
              { icon: Wallet, k: t('statRate'), v: n(shareBps / 100) + '%' },
            ].map((s, i) => (
              <div key={i} className="text-center">
                <p className="text-3xl font-extrabold tracking-tight text-teal-800 sm:text-4xl">{s.v}</p>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-stone-500">
                  <s.icon className="h-3.5 w-3.5 text-stone-400" /> {s.k}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ================= how it works ================= */}
        <section id="how" className="scroll-mt-16 py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('howOver')} title={t('howTitle')} sub={t('howSub')} />
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { icon: RouterIcon, tt: t('howS1t'), bb: t('howS1b') },
                { icon: Signal, tt: t('howS2t'), bb: t('howS2b') },
                { icon: Wallet, tt: t('howS3t'), bb: t('howS3b') },
              ].map((s, i) => (
                <div key={i} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md" data-rv>
                  <div className="flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-800"><s.icon className="h-5 w-5" /></span>
                    <span className="text-3xl font-extrabold text-stone-100">{n(i + 1)}</span>
                  </div>
                  <h3 className="mt-3 text-[15px] font-bold text-stone-900">{s.tt}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-stone-500">{s.bb}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================= roles ================= */}
        <section className="border-y border-stone-200/70 bg-white py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('rolesOver')} title={t('rolesTitle')} sub={t('rolesSub')} />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-teal-200 bg-gradient-to-b from-teal-50/60 to-white p-6 shadow-sm" data-rv>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-lg font-bold text-stone-900"><Store className="h-5 w-5 text-teal-700" /> {t('ownerTitle')}</h3>
                  <span className="rounded-full bg-teal-700 px-2.5 py-0.5 text-[10px] font-bold text-white">{t('ownerTag')}</span>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {[t('ownerL1'), t('ownerL2'), t('ownerL3'), t('ownerL4')].map((x, i) => (
                    <li key={i} className="flex items-start gap-2 text-[13px] text-stone-600">
                      <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="h-2.5 w-2.5 text-emerald-700" /></span>{x}
                    </li>
                  ))}
                </ul>
                <button onClick={() => goto('#/owner')} className="mt-5 w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white transition hover:bg-teal-800">
                  {t('ownerCta')}
                </button>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm" data-rv>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-lg font-bold text-stone-900"><Wifi className="h-5 w-5 text-stone-500" /> {t('guestTitle')}</h3>
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold text-stone-600">{t('guestTag')}</span>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {[t('guestL1'), t('guestL2'), t('guestL3'), t('guestL4')].map((x, i) => (
                    <li key={i} className="flex items-start gap-2 text-[13px] text-stone-600">
                      <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-stone-100"><Check className="h-2.5 w-2.5 text-stone-500" /></span>{x}
                    </li>
                  ))}
                </ul>
                <button onClick={() => goto('#/portal')} className="mt-5 w-full rounded-xl border border-stone-300 bg-white py-3 text-sm font-bold text-stone-700 transition hover:border-stone-400">
                  {t('guestCta')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ================= earnings calculator ================= */}
        <section id="calc" className="scroll-mt-16 py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('calcOver')} title={t('calcTitle')} />
            <div className="grid gap-4 md:grid-cols-2" data-rv>
              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                {[
                  { label: t('calcGuests'), val: calcG, set: setCalcG, min: 1, max: 100, step: 1, suffix: '' },
                  { label: t('calcPrice'), val: calcP, set: setCalcP, min: 5, max: 100, step: 5, suffix: '৳' },
                  { label: t('calcHours'), val: calcH, set: setCalcH, min: 6, max: 24, step: 1, suffix: '' },
                ].map((s, i) => (
                  <div key={i} className={i > 0 ? 'mt-6' : ''}>
                    <div className="flex items-center justify-between">
                      <label htmlFor={`rg-${i}`} className="text-[13px] font-semibold text-stone-700">{s.label}</label>
                      <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[12px] font-extrabold text-teal-800" dir="ltr">
                        {s.suffix === '৳' ? '৳' : ''}{n(s.val)}{s.suffix === '৳' ? '' : ''}
                      </span>
                    </div>
                    <input
                      id={`rg-${i}`} type="range" min={s.min} max={s.max} step={s.step} value={s.val}
                      onChange={e => s.set(Number(e.target.value))}
                      className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full bg-stone-200 accent-teal-700"
                    />
                  </div>
                ))}
                <p className="mt-5 text-[11px] leading-relaxed text-stone-400">{t('calcNote')}</p>
              </div>
              <div className="flex flex-col rounded-2xl border border-teal-200 bg-gradient-to-b from-teal-700 to-teal-900 p-6 text-white shadow-lg shadow-teal-900/20" data-rv>
                <p className="text-[12px] font-semibold text-teal-100/90">{t('calcMonthly')}</p>
                <p className="mt-1 text-5xl font-extrabold tracking-tight" dir="ltr">{money(calcMonthly * 100, bn)}</p>
                <p className="mt-1 text-[13px] text-teal-100/80">{t('calcYearly')}: <span className="font-bold text-white" dir="ltr">{money(calcMonthly * 12 * 100, bn)}</span></p>
                <p className="mt-4 border-t border-teal-800/60 pt-4 text-[12px] leading-relaxed text-teal-100/80">{t('calcPlat')}</p>
                <button onClick={() => goto('#/owner')} className="mt-auto rounded-xl bg-white py-3 text-sm font-bold text-teal-900 transition hover:bg-teal-50" style={{ marginTop: 'auto' }}>
                  {t('calcCta')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ================= plans showcase (live from the store) ================= */}
        {liveState.plans.length > 0 && (
          <section id="plans" className="scroll-mt-16 border-y border-stone-200/70 bg-white py-16">
            <div className="mx-auto max-w-6xl px-4">
              <SectionHead over={t('plOver')} title={t('plTitle')} sub={t('plSub')} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-rv>
                {liveState.plans.map((p, i) => (
                  <div
                    key={p.id}
                    className={`relative flex flex-col rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                      i === 2 ? 'border-teal-300 bg-gradient-to-b from-teal-50/70 to-white ring-1 ring-teal-200' : 'border-stone-200 bg-white'
                    }`}
                  >
                    {i === 2 && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-teal-700 px-2.5 py-0.5 text-[10px] font-bold text-white">{t('mxRecommended')}</span>
                    )}
                    <h3 className="text-[15px] font-bold text-stone-900">{bn ? p.nameBn : p.nameEn}</h3>
                    <p className="mt-2 text-3xl font-extrabold tracking-tight text-teal-800" dir="ltr">{money(p.pricePoisha, bn)}</p>
                    <ul className="mt-3 space-y-1.5 text-[12px] text-stone-500">
                      <li className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-stone-300" /> {t('plPer')}: {dur(p.durationMinutes, bn)}</li>
                      <li className="flex items-center gap-1.5"><Signal className="h-3.5 w-3.5 text-stone-300" /> {t('plSpeed')}: {mbps(p.speedDownKbps)} Mbps</li>
                      <li className="flex items-center gap-1.5"><Database className="h-3.5 w-3.5 text-stone-300" /> {t('plData')}: {p.dataCapMb ? bytesHuman(Number(p.dataCapMb) * 1048576) : (bn ? 'আনলিমিটেড' : 'Unlimited')}</li>
                    </ul>
                    <button
                      onClick={() => goto('#/portal')}
                      className={`mt-4 w-full rounded-xl py-2.5 text-sm font-bold transition ${
                        i === 2 ? 'bg-teal-700 text-white hover:bg-teal-800' : 'border border-stone-300 bg-white text-stone-700 hover:border-teal-300 hover:text-teal-800'
                      }`}
                    >
                      {t('plBuy')}
                    </button>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-center text-[11px] text-stone-400">{t('plCustom')}</p>
            </div>
          </section>
        )}

        {/* ================= hardware modes ================= */}
        <section className="border-y border-stone-200/70 bg-white py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('hwOver')} title={t('hwTitle')} sub={t('hwSub')} />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50/50 to-white p-6 shadow-sm" data-rv>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-[15px] font-bold text-stone-900"><RouterIcon className="h-5 w-5 text-emerald-700" /> {t('hwOwnT')}</h3>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">{t('hwOwnTag')}</span>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-stone-600">{t('hwOwnB')}</p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50/50 to-white p-6 shadow-sm" data-rv>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-[15px] font-bold text-stone-900"><Terminal className="h-5 w-5 text-amber-700" /> {t('hwBoxT')}</h3>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">{t('hwBoxTag')}</span>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-stone-600">{t('hwBoxB')}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ================= router guide + downloads ================= */}
        <section id="routers" className="scroll-mt-16 py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('mxOver')} title={t('mxTitle')} sub={t('mxSub')} />

            <div className="mb-6 flex flex-col items-center gap-4 rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50 to-white p-6 shadow-sm sm:flex-row" data-rv>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-700 text-white shadow-md shadow-teal-700/25"><Download className="h-6 w-6" /></span>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h3 className="text-[15px] font-bold text-stone-900">{t('bundleT')}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-stone-500">{t('bundleB')}</p>
              </div>
              <a
                href="/downloads/hotspot-lagbe-installer-bundle.zip" download
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-md shadow-teal-700/20 transition hover:bg-teal-800"
              >
                <Download className="h-4 w-4" /> {t('bundleDl')}
              </a>
            </div>

            {/* OpenWrt custom firmware card */}
            <div className="mb-6 flex flex-col items-center gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-white p-6 shadow-sm sm:flex-row" data-rv>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-stone-950 text-white shadow-md"><RouterIcon className="h-6 w-6" /></span>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h3 className="text-[15px] font-bold text-stone-900">{t('fwTitle')}</h3>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">{t('fwTag')}</span>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-stone-500">{t('fwSub')}</p>
              </div>
              <a
                href="/downloads/hotspot-lagbe-openwrt-firmware.zip" download
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-stone-950 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-stone-800"
              >
                <Download className="h-4 w-4" /> {t('fwCta')}
              </a>
            </div>

            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm" data-rv>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] uppercase tracking-wide text-stone-500">
                      <th className="px-4 py-3 font-bold">{t('mxModel')}</th>
                      <th className="px-4 py-3 font-bold">{t('mxRam')}</th>
                      <th className="px-4 py-3 font-bold">{t('mxModes')}</th>
                      <th className="px-4 py-3 font-bold">{t('mxStatus')}</th>
                      <th className="px-4 py-3 font-bold">{t('mxDl')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ROUTERS.map(r => (
                      <tr key={r.slug} className="border-b border-stone-100 last:border-0 hover:bg-stone-50/50">
                        <td className="px-4 py-3 font-bold text-stone-800">
                          <span className="flex items-center gap-2"><RouterIcon className="h-4 w-4 text-stone-400" /> {r.brand} {r.model}</span>
                        </td>
                        <td className="px-4 py-3 text-stone-600" dir="ltr">{n(r.ram)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">{t('mxOwn')}</span>
                            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">{t('mxBox')}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${r.recommended ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}>
                            <Check className="h-3 w-3" /> {r.recommended ? t('mxRecommended') : t('mxSupported')}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <a href={`/downloads/${r.slug}-own-router.zip`} download className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-bold text-teal-800 transition hover:bg-teal-100">
                              <Download className="h-3 w-3" /> {t('mxOwn')}
                            </a>
                            <a href={`/downloads/${r.slug}-setup-box.zip`} download className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100">
                              <Download className="h-3 w-3" /> {t('mxBox')}
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm" data-rv>
              <h3 className="text-[15px] font-bold text-stone-900">{t('guideSteps')}</h3>
              <ol className="mt-3 space-y-2.5">
                {[t('gs1'), t('gs2'), t('gs3'), t('gs4')].map((s, i) => (
                  <li key={i} className="flex items-start gap-3 text-[13px] text-stone-600">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-teal-700 text-[10px] font-bold text-white">{n(i + 1)}</span>{s}
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href="/downloads/setup.sh" download className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-[12px] font-bold text-stone-700 transition hover:border-stone-400">
                  <Terminal className="h-3.5 w-3.5 text-teal-700" /> setup.sh
                </a>
                <a href="/downloads/install-windows.cmd" download className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-[12px] font-bold text-stone-700 transition hover:border-stone-400">
                  <Download className="h-3.5 w-3.5 text-teal-700" /> install-windows.cmd
                </a>
                <a href="/downloads/README-router.txt" download className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-[12px] font-bold text-stone-700 transition hover:border-stone-400">
                  <FileText className="h-3.5 w-3.5 text-teal-700" /> README-router.txt
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ================= security ================= */}
        <section id="security" className="scroll-mt-16 border-y border-stone-200/70 bg-white py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('secOver')} title={t('secTitle')} sub={t('secSub')} />
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { icon: ShieldCheck, tt: t('secC1t'), bb: t('secC1b') },
                { icon: Clock, tt: t('secC2t'), bb: t('secC2b') },
                { icon: FileText, tt: t('secC3t'), bb: t('secC3b') },
              ].map((c, i) => (
                <div key={i} className="rounded-2xl border border-stone-200 bg-[#fafaf9] p-5 shadow-sm" data-rv>
                  <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-800"><c.icon className="h-5 w-5" /></span>
                  <h3 className="mt-3 text-[15px] font-bold text-stone-900">{c.tt}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-stone-500">{c.bb}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================= testimonials ================= */}
        <section className="border-y border-stone-200/70 bg-white py-16">
          <div className="mx-auto max-w-6xl px-4">
            <SectionHead over={t('testiOver')} title={t('testiTitle')} />
            <div className="grid gap-4 md:grid-cols-3" data-rv>
              {[1, 2, 3].map(i => (
                <figure key={i} className="rounded-2xl border border-stone-200 bg-[#fafaf9] p-5 shadow-sm">
                  <div className="flex gap-0.5" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map(s => <Star key={s} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />)}
                  </div>
                  <blockquote className="mt-3 text-[13px] leading-relaxed text-stone-600">{t(`testi${i}q` as keyof typeof D)}</blockquote>
                  <figcaption className="mt-3 flex items-center gap-2.5 border-t border-stone-100 pt-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-50 text-[12px] font-extrabold text-teal-800">{t(`testi${i}n` as keyof typeof D).slice(0, 1)}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-bold text-stone-800">{t(`testi${i}n` as keyof typeof D)}</span>
                      <span className="block truncate text-[11px] text-stone-400">{t(`testi${i}r` as keyof typeof D)}</span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* ================= FAQ ================= */}
        <section id="faq" className="scroll-mt-16 py-16">
          <div className="mx-auto max-w-3xl px-4">
            <SectionHead over={t('faqOver')} title={t('faqTitle')} />
            <div className="space-y-2.5">
              {([1, 2, 3, 4, 5, 6] as const).map(i => {
                const q = t(`faqQ${i}` as keyof typeof D)
                const a = t(`faqA${i}` as keyof typeof D)
                return (
                  <details key={i} className="group rounded-xl border border-stone-200 bg-white px-4 shadow-sm" data-rv open={i === 1}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-[14px] font-bold text-stone-800 [&::-webkit-details-marker]:hidden">
                      {q}
                      <ChevronDown className="h-4 w-4 shrink-0 text-teal-700 transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="border-t border-stone-100 py-3.5 text-[13px] leading-relaxed text-stone-500">{a}</p>
                  </details>
                )
              })}
            </div>
          </div>
        </section>

        {/* ================= final CTA ================= */}
        <section className="pb-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-stone-900 p-8 text-center text-white shadow-xl sm:p-12" data-rv>
              <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-emerald-400/10 blur-2xl" />
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('h1b')}</h2>
              <p className="mx-auto mt-2 max-w-md text-[14px] text-teal-100/85">{t('lead')}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button onClick={() => goto('#/owner')} className="rounded-full bg-white px-6 py-3 text-sm font-bold text-teal-900 transition hover:bg-teal-50">{t('ctaStart')}</button>
                <button onClick={() => goto('#/portal')} className="rounded-full border border-teal-300/60 px-6 py-3 text-sm font-bold text-white transition hover:bg-teal-800/40">{t('ctaGuest')}</button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ================= footer ================= */}
      <footer className="mt-auto border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <BrandMark small />
            <p className="mt-3 text-[12px] leading-relaxed text-stone-500">{t('footTag')}</p>
            <MfsStrip className="mt-3" />
          </div>
          <div>
            <h4 className="text-[12px] font-bold uppercase tracking-wide text-stone-800">{t('footPlatform')}</h4>
            <div className="mt-2.5 grid gap-1.5">
              <button onClick={() => goto('#/owner')} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('navOwner')}</button>
              <button onClick={() => goto('#/portal')} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('ctaGuest')}</button>
              <button onClick={() => goto('#/admin')} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('navAdmin')}</button>
              <button onClick={() => goto('#/setup')} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('footSetup')}</button>
            </div>
          </div>
          <div>
            <h4 className="text-[12px] font-bold uppercase tracking-wide text-stone-800">{t('footContent')}</h4>
            <div className="mt-2.5 grid gap-1.5">
              {navItems.map(i => (
                <button key={i.id} onClick={() => scrollToId(i.id)} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{i.label}</button>
              ))}
            </div>
          </div>
          <div>
            <h4 className="text-[12px] font-bold uppercase tracking-wide text-stone-800">{t('footLegal')}</h4>
            <div className="mt-2.5 grid gap-1.5">
              <button onClick={() => goto('#/terms')} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('footTerms')}</button>
              <button onClick={() => goto('#/privacy')} className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('footPrivacy')}</button>
              <a href="/docs/ARCHITECTURE.md" target="_blank" rel="noreferrer" className="text-left text-[13px] font-medium text-stone-500 hover:text-teal-800">{t('footArch')}</a>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-stone-400"><Globe className="h-3 w-3" /> hotspotlagbe.local</div>
          </div>
        </div>
        <div className="border-t border-stone-100">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-stone-400">
            <span>© {n(new Date().getFullYear())} Hotspot Lagbe — {t('footRights')}</span>
            <span>{t('footMfs')}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
