'use client'

// ============================================================================
// Hotspot Lagbe — OWNER (host) portal app.
// Hash-routed, mobile-first PWA shell mounted by HashRouter on #/owner/*.
// Views: start chooser → phone/OTP login → home / loc detail / earnings /
// alerts / profile / kyc. All data via @/lib/client helpers, bilingual
// copy from the DICT below, no extra dependencies.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft, Bell, Check, ChevronDown, ChevronRight, Copy, Eye, EyeOff, Globe,
  Home, Languages, Loader2, LogOut, Plus, RefreshCw, Router, ShieldCheck, Store,
  Trash2, TrendingDown, TrendingUp, User, Users, Wallet, Wifi, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, bnNum, bytesHuman, dt, goto, mbps, money, monthLabel, type ApiResult } from '@/lib/client'
import type { ChartConfiguration } from 'chart.js'
import HDChart, { hdChartOptions } from '@/components/hd/HDChart'

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------
type Lang = 'bn' | 'en'
type ToastFn = (m: string, k?: 'ok' | 'err') => void
type UnauthFn = (r: ApiResult) => boolean

type ShareWindow = { days: number[]; start: string; end: string }
type Me = {
  id: string; fullName: string; phoneMasked: string
  kycStatus: 'none' | 'submitted' | 'verified' | 'rejected'
  kycNote: string | null
  payoutMethod: 'bkash' | 'nagad' | null; payoutNumber: string | null
  pinEnabled: boolean; lang: Lang; memberSince: string
  balancePoisha: number
}
type WalletData = {
  balancePoisha: number; pendingPoisha: number; minWithdrawPoisha: number
  withdrawals: { id: string; amountPoisha: number; method: 'bkash' | 'nagad'; payoutNumber: string
    status: 'pending' | 'approved' | 'rejected' | 'cancelled'; note: string | null; ref: string | null
    decidedAt: string | null; createdAt: string }[]
}
type VerifyUser = { id: string; phoneMasked: string; kycStatus: Me['kycStatus']; fullName: string; lang: Lang }
type OwnerDevice = { id: string; nasId: string; model: string; hwVersion?: string; claimCode?: string; status: 'online' | 'offline' | 'pending'; lastSeenAt: string | null }
type Loc = {
  id: string; name: string; area: string; mode: 'main_router' | 'setup_box'
  shareEnabled: boolean; shareMaxDownKbps: number; shareMaxUpKbps: number
  maxGuests: number; hostPriority: boolean; shareWindows: ShareWindow[]
  guestsNow: number; devices: OwnerDevice[]
  planOverrides?: Record<string, { pricePoisha: number | null; disabled: boolean }>
}
type Guest = { guestRef: string; since: string; bytesIn: number; bytesOut: number }
type Wifi = {
  ssid: string; psk: string; guestSsid: string; guestPsk: string
  guestRotateDays: number; guestRotatedAt: string | null; approvalMode: boolean
}
type PrivDev = { id: string; mac: string; name: string; status: 'new' | 'approved' | 'denied'; lastSeenAt: string }
type Earning = {
  month: string; amountPoisha: number; grossPoisha: number; refundsPoisha: number
  shareBps: number; ordersCount: number; guestBytes: number; guestSessions: number
  status: 'draft' | 'pending' | 'paid'; payoutRef: string | null; paidAt: string | null
}
type AlertRow = { id: string; kind: string; textBn: string; textEn: string; readAt: string | null; createdAt: string }

// ----------------------------------------------------------------------------
// i18n dictionary
// ----------------------------------------------------------------------------
const DICT: Record<Lang, Record<string, string>> = {
  bn: {
    brandTag: 'মালিক',
    startTitle: 'আপনি কী করতে চান?',
    startEarnTitle: 'আয় করুন',
    startEarnSub: 'আমি হটস্পট দিবো',
    startEarnDesc: 'দোকান বা বাসার ওয়াই-ফাই শেয়ার করে প্রতি মাসে আয় করুন।',
    startUseTitle: 'ইন্টারনেট নিন',
    startUseSub: 'আমি হটস্পট নিবো',
    startUseDesc: 'কাছের হটস্পট থেকে সাশ্রয়ী মূল্যে ইন্টারনেট কিনে ব্যবহার করুন।',
    startFoot: 'পরে সেটিংস থেকে যেকোনো সময় মোড বদলাতে পারবেন।',
    loginTitle: 'মালিক লগইন',
    benefit1: 'প্রতি মাসে স্বচ্ছ হিসাব ও সরাসরি পেমেন্ট',
    benefit2: 'গতি, গেস্ট সীমা ও সময়সূচি — পুরো নিয়ন্ত্রণ আপনার হাতে',
    benefit3: 'গেস্টদের ফোন নম্বর বা ডিভাইস তথ্য কখনো দেখানো হয় না',
    phone: 'ফোন নম্বর',
    phonePh: '01XXXXXXXXX',
    sendOtp: 'OTP পাঠান',
    otpSent: 'আপনার ফোনে ৬ সংখ্যার কোড পাঠানো হয়েছে',
    verify: 'যাচাই করুন',
    resend: 'আবার পাঠান',
    resendIn: 'আবার পাঠাতে পারবেন',
    changePhone: 'ফোন নম্বর বদলান',
    err_phone: 'সঠিক ফোন নম্বর দিন',
    otp_wrong: 'কোড ভুল হয়েছে',
    otp_expired: 'কোডের মেয়াদ শেষ — আবার পাঠান',
    demo: 'ডেমো হোস্ট: 01700000001',
    kycHold: 'KYC নিশ্চিত হওয়া পর্যন্ত পেআউট বন্ধ থাকবে',
    kycBtn: 'KYC করুন',
    navHome: 'হোম', navEarn: 'আয়', navAlerts: 'নোটিফিকেশন', navProfile: 'প্রোফাইল',
    monthEarn: 'এই মাসের আয়',
    vsLast: 'গত মাসের চেয়ে',
    data: 'ডেটা', sessions: 'সেশন', payout: 'পেআউট',
    seeAll: 'সব দেখুন', seeLoc: 'লোকেশন দেখুন',
    guestsNowLbl: 'এখন অতিথি', guests: 'অতিথি',
    capacity: 'ধারণক্ষমতা', ofMax: 'সর্বোচ্চ',
    monthChart: 'মাসিক আয়',
    myLocs: 'আমার লোকেশন',
    noLocs: 'কোনো লোকেশন নেই — ডিভাইস সেটআপের জন্য সাপোর্টে যোগাযোগ করুন।',
    device_none: 'ডিভাইস নেই', online: 'অনলাইন', offline: 'অফলাইন', devPending: 'সেটআপ বাকি',
    share: 'শেয়ার',
    backHome: 'হোম',
    outOfSchedule: 'সময়সূচির বাইরে — বিরতি চলছে',
    shareSettings: 'শেয়ার সেটিংস',
    curSpeeds: 'বর্তমান গতি',
    maxDown: 'সর্বোচ্চ ডাউনলোড (Mbps)',
    maxUp: 'সর্বোচ্চ আপলোড (Mbps)',
    maxGuests: 'সর্বোচ্চ গেস্ট (০–৬৪)',
    hostPriority: 'হোস্ট প্রায়োরিটি',
    hostPriorityHint: 'নেটওয়ার্ক ব্যস্ত হলে আপনার নিজের ব্যবহার আগে চলবে',
    windows: 'সময়সূচি উইন্ডো',
    windowsHint: 'উইন্ডো না থাকলে সবসময় শেয়ার চালু থাকে',
    addWindow: 'উইন্ডো যোগ করুন',
    remove: 'সরান',
    save: 'সংরক্ষণ করুন',
    saved: 'সংরক্ষণ হয়েছে',
    err_speed_down: 'গতি কমপক্ষে ০.৫ Mbps হতে হবে',
    err_speed_up: 'আপলোড কমপক্ষে ০.২৫ Mbps হতে হবে',
    err_guests: 'সর্বোচ্চ গেস্ট ০–৬৪ এর মধ্যে হতে হবে',
    err_window: 'প্রতিটি উইন্ডোতে অন্তত একটি দিন ও ভিন্ন শুরু-শেষ সময় দিন',
    curGuests: 'এখনকার অতিথি',
    noGuests: 'এখন কোনো অতিথি নেই',
    since: 'শুরু', usage: 'ব্যবহার',
    block: 'ব্লক', blockTitle: 'অতিথি ব্লক করুন',
    reason: 'কারণ', reasonPh: 'কারণ লিখুন…', hours: 'সময়',
    blockConfirm: 'ব্লক করুন', blockedMsg: 'ব্লক করা হয়েছে',
    err_reason: 'কারণ অন্তত ৩ অক্ষরের লিখুন',
    cancel: 'বাতিল',
    privateWifi: 'প্রাইভেট ওয়াই-ফাই',
    mainNet: 'মেইন নেটওয়ার্ক', guestNet: 'গেস্ট নেটওয়ার্ক',
    pass: 'পাসওয়ার্ড', copy: 'কপি', copied: 'কপি হয়েছে',
    rotate: 'রোটেট', rotateTitle: 'পাসওয়ার্ড বদলাবেন?',
    rotateMainDesc: 'মেইন নেটওয়ার্কের নতুন পাসওয়ার্ড তৈরি হবে। পুরনো পাসওয়ার্ড আর কাজ করবে না।',
    rotateGuestDesc: 'গেস্ট নেটওয়ার্কের নতুন পাসওয়ার্ড তৈরি হবে। পুরনো পাসওয়ার্ড আর কাজ করবে না।',
    newPsk: 'নতুন পাসওয়ার্ড',
    rotated: 'পাসওয়ার্ড বদলানো হয়েছে',
    autoRotate: 'অটো-রোটেট', lastRotated: 'শেষ রোটেট',
    approvalMode: 'অনুমোদন মোড',
    approvalHint: 'নতুন ডিভাইস অনুমোদন ছাড়া জুক্ত হবে না',
    privDevices: 'প্রাইভেট ডিভাইস', noDevices: 'কোনো ডিভাইস নেই',
    approve: 'অনুমোদন', deny: 'আটকান',
    pd_new: 'নতুন', pd_approved: 'অনুমোদিত', pd_denied: 'আটকানো',
    earnTitle: 'আয়',
    totalEarn: 'মোট আয়',
    inMonths: 'মাসে',
    orders: 'অর্ডার',
    st_paid: 'পেমেন্ট হয়েছে', st_pending: 'অপেক্ষমাণ', st_draft: 'চলমান',
    gross: 'মোট (গ্রস)', refunds: 'রিফান্ড', shareLbl: 'শেয়ার', guestData: 'গেস্ট ডেটা',
    total: 'সর্বমোট',
    sixMonths: '৬ মাস', twelveMonths: '১২ মাস',
    paidAt: 'পেমেন্ট',
    noEarnings: 'এখনো আয়ের তথ্য নেই।',
    alertsTitle: 'নোটিফিকেশন',
    unreadLbl: 'অপঠিত',
    markRead: 'সব পড়া হয়েছে',
    noAlerts: 'কোনো নোটিফিকেশন নেই।',
    profileTitle: 'প্রোফাইল',
    name: 'নাম', phoneLbl: 'ফোন', kycLbl: 'KYC', payMethod: 'পেমেন্ট মাধ্যম',
    memberSince: 'সদস্য হয়েছেন', noName: 'নাম নেই',
    kyc_verified: 'যাচাই হয়েছে', kyc_submitted: 'জমা দেওয়া হয়েছে', kyc_rejected: 'বাতিল', kyc_none: 'করতে হবে',
    kycTitle: 'KYC তথ্য', kycDesc: 'পেআউটের জন্য প্রয়োজনীয় তথ্য',
    fullName: 'পুরো নাম', nid: 'NID নম্বর (১০/১৩/১৭ সংখ্যা)',
    method: 'পেমেন্ট মাধ্যম', payNumber: 'পেমেন্ট নম্বর',
    bkash: 'bKash', nagad: 'Nagad',
    submitKyc: 'জমা দিন',
    kycDone: 'জমা হয়েছে — যাচাইয়ের অপেক্ষায়',
    err_name: 'পুরো নাম লিখুন (কমপক্ষে ৩ অক্ষর)',
    err_nid: 'NID ১০, ১৩ বা ১৭ সংখ্যার হতে হবে',
    err_method: 'পেমেন্ট মাধ্যম বাছুন',
    err_pay_number: 'সঠিক পেমেন্ট নম্বর দিন (01XXXXXXXXX)',
    kycWaitMsg: 'আপনার তথ্য যাচাইয়ের অপেক্ষায় আছে।',
    pinLbl: 'PIN লক', pinOn: 'চালু আছে', pinOff: 'বন্ধ',
    pinSet: 'PIN সেট করুন', pinHint: '৪–৬ সংখ্যার PIN', pinDisable: 'PIN বন্ধ করুন',
    pinSaved: 'PIN সেট হয়েছে', pinRemoved: 'PIN বন্ধ হয়েছে', err_pin: '৪–৬ সংখ্যার PIN দিন',
    modeSwitch: 'মোড বদলান',
    goGuest: 'ব্যবহারকারী মোডে যান', goGuestSub: 'ইনটারনেট কিনতে ও ব্যবহার করতে',
    logout: 'লগআউট', logoutDone: 'লগআউট হয়েছে',
    langLbl: 'ভাষা',
    locNotFound: 'লোকেশন পাওয়া যায়নি।',
    netErr: 'সংযোগ সমস্যা — আবার চেষ্টা করুন',
    retry: 'আবার চেষ্টা করুন',
    walletTitle: 'উইথড্রযোগ্য ব্যালেন্স',
    wdPending: 'অপেক্ষমাণ উইথড্র',
    wdBtn: 'উইথড্র করুন',
    wdTitle: 'উইথড্র আবেদন',
    wdDesc: 'আবেদনের সাথে সাথেই টাকা ব্যালেন্স থেকে কেটে যাবে। অ্যাডমিন অনুমোদন করলে টাকা পাঠানো হবে; বাতিল করলে টাকা আপনাআপনি ব্যালেন্সে ফিরে আসবে।',
    wdAmount: 'অ্যামাউন্ট (টাকা)',
    wdMethod: 'পেমেন্ট মাধ্যম',
    wdNumber: 'পেমেন্ট নম্বর',
    wdApply: 'আবেদন জমা দিন',
    wdApplied: 'উইথড্র আবেদন জমা হয়েছে — অ্যাডমিন অনুমোদনের অপেক্ষায়',
    wdHistory: 'উইথড্র হিস্ট্রি',
    wd_none: 'এখনো কোনো উইথড্র নেই।',
    wd_pending: 'অপেক্ষমাণ',
    wd_approved: 'সফল',
    wd_rejected: 'বাতিল',
    wd_cancelled: 'বাতিল (আপনি)',
    wdRef: 'রেফ',
    wdCancel: 'বাতিল করুন',
    wdCancelQ: 'উইথড্র আবেদন বাতিল করবেন?',
    wdCancelDesc: 'বাতিল করলে টাকা সাথে সাথে আবার আপনার ব্যালেন্সে চলে আসবে।',
    wdCancelledDone: 'আবেদন বাতিল হয়েছে — টাকা ব্যালেন্সে ফিরে এসেছে',
    wdMinNow: 'সর্বনিম্ন',
    supportLbl: 'সহায়তা ও যোগাযোগ',
    supportHint: 'যেকোনো সমস্যায় সাপোর্ট টিমের সাথে কথা বলুন',
    supportCall: 'কল / হোয়াটসঅ্যাপ',
    supportMail: 'ইমেইল',
    wdKycNote: 'উইথড্র করতে KYC যাচাই প্রয়োজন',
    wdMinHint: 'সর্বনিম্ন ৳১০০ · সর্বোচ্চ আপনার ব্যালেন্স',
    wdAll: 'সব টাকা',
    err_amount: 'সঠিক অ্যামাউন্ট দিন (সর্বনিম্ন ৳১০০)',
    err_insufficient: 'ব্যালেন্স যথেষ্ট নয়',
    err_wd_generic: 'আবেদন করা যায়নি — আবার চেষ্টা করুন',
    editSettings: 'প্রোফাইল সেটিংস',
    editSettingsDesc: 'নাম ও পেমেন্ট তথ্য যেকোনো সময় বদলান',
    editName: 'পুরো নাম',
    editNumber: 'পেমেন্ট নম্বর',
    profileSaved: 'প্রোফাইল আপডেট হয়েছে',
    legalLbl: 'আইনি ও নীতি',
    termsLn: 'শর্তাবলি',
    privacyLn: 'গোপনীয়তা নীতি',
    setupLn: 'রাউটার সেটআপ গাইড',
    balanceLbl: 'ব্যালেন্স',
    addRouter: 'নতুন রাউটার যোগ করুন',
    addRouterSub: 'আপনার ওয়াই-ফাই শেয়ার করে আয় শুরু করুন',
    routerName: 'রাউটার/দোকানের নাম',
    routerNamePh: 'যেমন: রফিক কফি শপ',
    routerArea: 'এলাকা',
    routerAreaPh: 'যেমন: ধানমন্ডি, ঢাকা',
    routerMode: 'সেটআপ মোড',
    mode_main_router: 'মেইন রাউটার — আমার মূল ওয়াই-ফাই',
    mode_setup_box: 'সেটআপ বক্স — আলাদা বক্স',
    createRouter: 'রাউটার যোগ করুন',
    routerAdded: 'রাউটার যোগ হয়েছে',
    err_router_name: 'নাম কমপক্ষে ২ অক্ষরের দিন',
    err_router_area: 'এলাকা কমপক্ষে ২ অক্ষরের দিন',
    err_max_locations: 'সর্বোচ্চ রাউটার সীমা পূর্ণ — সাপোর্টে যোগাযোগ করুন',
    routerIdentity: 'রাউটার তথ্য ও সেটিংস',
    routerIdentityHint: 'নাম, এলাকা ও সেটআপ মোড যেকোনো সময় বদলান',
    editRouter: 'সম্পাদনা',
    routerSaved: 'রাউটার তথ্য আপডেট হয়েছে',
    deleteRouter: 'রাউটার মুছুন',
    deleteRouterQ: 'রাউটার মুছে ফেলবেন?',
    deleteRouterDesc: 'রাউটার, এর ডিভাইস ও ওয়াই-ফাই সেটিংস সব মুছে যাবে। অতিথি কানেক্টেড থাকলে মোছা যাবে না।',
    routerDeleted: 'রাউটার মুছে ফেলা হয়েছে',
    locationBusy: 'এখন অতিথি কানেক্টেড — আগে সেশন শেষ হতে দিন',
    routerDevices: 'রাউটার ডিভাইস',
    routerDevicesHint: 'ফার্মওয়্যার এই ক্লেইম কোড দিয়ে প্ল্যাটফর্মে কানেক্ট হয়',
    addDevice: 'নতুন ডিভাইস',
    claimCode: 'ক্লেইম কোড',
    claimHint: 'OpenWrt ফার্মওয়্যার সেটআপে এই কোড লাগবে',
    lastSeen: 'শেষ দেখা',
    checkConn: 'কানেকশন টেস্ট',
    connOk: 'কানেকশন ঠিক আছে — ডিভাইস অনলাইন',
    removeDevice: 'ডিভাইস সরান',
    removeDeviceQ: 'ডিভাইস সরাবেন?',
    removeDeviceDesc: 'ডিভাইসটি প্ল্যাটফর্ম থেকে সরে যাবে।',
    deviceRemoved: 'ডিভাইস সরানো হয়েছে',
    lastDevice: 'অন্তত একটি ডিভাইস থাকতে হবে',
    deviceModel: 'মডেল',
    setupFirmware: 'ফার্মওয়্যার সেটআপ গাইড',
    maxLoc: 'সর্বোচ্চ',
  },
  en: {
    brandTag: 'Owner',
    startTitle: 'What do you want to do?',
    startEarnTitle: 'Earn',
    startEarnSub: 'I want to host a hotspot',
    startEarnDesc: 'Share your shop or home Wi-Fi and earn every month.',
    startUseTitle: 'Get internet',
    startUseSub: 'I want to use a hotspot',
    startUseDesc: 'Buy affordable internet from a nearby hotspot.',
    startFoot: 'You can switch mode anytime later from settings.',
    loginTitle: 'Owner login',
    benefit1: 'Transparent monthly accounts and direct payouts',
    benefit2: 'Speed, guest limits and schedule — full control in your hands',
    benefit3: 'Guest phone numbers or device info are never shown',
    phone: 'Phone number',
    phonePh: '01XXXXXXXXX',
    sendOtp: 'Send OTP',
    otpSent: 'We sent a 6-digit code to your phone',
    verify: 'Verify',
    resend: 'Resend code',
    resendIn: 'You can resend in',
    changePhone: 'Change phone number',
    err_phone: 'Enter a valid phone number',
    otp_wrong: 'Wrong code',
    otp_expired: 'Code expired — please resend',
    demo: 'Demo host: 01700000001',
    kycHold: 'Payouts stay paused until KYC is verified',
    kycBtn: 'Do KYC',
    navHome: 'Home', navEarn: 'Earnings', navAlerts: 'Alerts', navProfile: 'Profile',
    monthEarn: 'This month’s earnings',
    vsLast: 'vs last month',
    data: 'Data', sessions: 'Sessions', payout: 'Payout',
    seeAll: 'See all', seeLoc: 'View location',
    guestsNowLbl: 'Guests now', guests: 'guests',
    capacity: 'Capacity', ofMax: 'of max',
    monthChart: 'Monthly earnings',
    myLocs: 'My locations',
    noLocs: 'No locations yet — contact support to set up a device.',
    device_none: 'No device', online: 'Online', offline: 'Offline', devPending: 'Setup pending',
    share: 'Share',
    backHome: 'Home',
    outOfSchedule: 'Outside schedule — sharing is paused',
    shareSettings: 'Share settings',
    curSpeeds: 'Current speed',
    maxDown: 'Max download (Mbps)',
    maxUp: 'Max upload (Mbps)',
    maxGuests: 'Max guests (0–64)',
    hostPriority: 'Host priority',
    hostPriorityHint: 'When the network is busy, your own usage goes first',
    windows: 'Schedule windows',
    windowsHint: 'With no window, sharing stays on all the time',
    addWindow: 'Add window',
    remove: 'Remove',
    save: 'Save',
    saved: 'Saved',
    err_speed_down: 'Speed must be at least 0.5 Mbps',
    err_speed_up: 'Upload must be at least 0.25 Mbps',
    err_guests: 'Max guests must be 0–64',
    err_window: 'Each window needs at least one day and a different start/end time',
    curGuests: 'Guests right now',
    noGuests: 'No guests right now',
    since: 'Since', usage: 'Usage',
    block: 'Block', blockTitle: 'Block guest',
    reason: 'Reason', reasonPh: 'Write a reason…', hours: 'Duration',
    blockConfirm: 'Block', blockedMsg: 'Blocked',
    err_reason: 'Reason needs at least 3 characters',
    cancel: 'Cancel',
    privateWifi: 'Private Wi-Fi',
    mainNet: 'Main network', guestNet: 'Guest network',
    pass: 'Password', copy: 'Copy', copied: 'Copied',
    rotate: 'Rotate', rotateTitle: 'Change password?',
    rotateMainDesc: 'A new password will be generated for the main network. The old one stops working.',
    rotateGuestDesc: 'A new password will be generated for the guest network. The old one stops working.',
    newPsk: 'New password',
    rotated: 'Password changed',
    autoRotate: 'Auto-rotate', lastRotated: 'Last rotated',
    approvalMode: 'Approval mode',
    approvalHint: 'New devices cannot join without your approval',
    privDevices: 'Private devices', noDevices: 'No devices',
    approve: 'Approve', deny: 'Deny',
    pd_new: 'New', pd_approved: 'Approved', pd_denied: 'Denied',
    earnTitle: 'Earnings',
    totalEarn: 'Total earnings',
    inMonths: 'months',
    orders: 'Orders',
    st_paid: 'Paid', st_pending: 'Pending', st_draft: 'Running',
    gross: 'Gross', refunds: 'Refunds', shareLbl: 'Share', guestData: 'Guest data',
    total: 'Total',
    sixMonths: '6 months', twelveMonths: '12 months',
    paidAt: 'Paid at',
    noEarnings: 'No earnings data yet.',
    alertsTitle: 'Notifications',
    unreadLbl: 'unread',
    markRead: 'Mark all read',
    noAlerts: 'No notifications yet.',
    profileTitle: 'Profile',
    name: 'Name', phoneLbl: 'Phone', kycLbl: 'KYC', payMethod: 'Payout method',
    memberSince: 'Member since', noName: 'No name',
    kyc_verified: 'Verified', kyc_submitted: 'Submitted', kyc_rejected: 'Rejected', kyc_none: 'Required',
    kycTitle: 'KYC information', kycDesc: 'Required for payouts',
    fullName: 'Full name', nid: 'NID number (10/13/17 digits)',
    method: 'Payout method', payNumber: 'Payout number',
    bkash: 'bKash', nagad: 'Nagad',
    submitKyc: 'Submit',
    kycDone: 'Submitted — awaiting verification',
    err_name: 'Enter your full name (at least 3 characters)',
    err_nid: 'NID must be 10, 13 or 17 digits',
    err_method: 'Choose a payout method',
    err_pay_number: 'Enter a valid payout number (01XXXXXXXXX)',
    kycWaitMsg: 'Your information is awaiting verification.',
    pinLbl: 'PIN lock', pinOn: 'On', pinOff: 'Off',
    pinSet: 'Set PIN', pinHint: '4–6 digit PIN', pinDisable: 'Disable PIN',
    pinSaved: 'PIN set', pinRemoved: 'PIN disabled', err_pin: 'Enter a 4–6 digit PIN',
    modeSwitch: 'Switch mode',
    goGuest: 'Go to user mode', goGuestSub: 'Buy and use internet',
    logout: 'Log out', logoutDone: 'Logged out',
    langLbl: 'Language',
    locNotFound: 'Location not found.',
    netErr: 'Connection problem — please retry',
    retry: 'Retry',
    walletTitle: 'Withdrawable balance',
    wdPending: 'Pending withdrawals',
    wdBtn: 'Withdraw',
    wdTitle: 'Withdrawal request',
    wdDesc: 'The amount is deducted from your balance immediately. Admin approval sends the money; rejection returns it to your balance automatically.',
    wdAmount: 'Amount (BDT)',
    wdMethod: 'Payout method',
    wdNumber: 'Payout number',
    wdApply: 'Submit request',
    wdApplied: 'Withdrawal request submitted — awaiting admin approval',
    wdHistory: 'Withdrawal history',
    wd_none: 'No withdrawals yet.',
    wd_pending: 'Pending',
    wd_approved: 'Successful',
    wd_rejected: 'Rejected',
    wd_cancelled: 'Cancelled (you)',
    wdRef: 'Ref',
    wdCancel: 'Cancel request',
    wdCancelQ: 'Cancel this withdrawal request?',
    wdCancelDesc: 'Cancelling returns the money to your balance immediately.',
    wdCancelledDone: 'Request cancelled — money returned to your balance',
    wdMinNow: 'Minimum',
    supportLbl: 'Support & contact',
    supportHint: 'Talk to the support team for any problem',
    supportCall: 'Call / WhatsApp',
    supportMail: 'Email',
    wdKycNote: 'KYC verification is required to withdraw',
    wdMinHint: 'Minimum ৳100 · up to your balance',
    wdAll: 'Everything',
    err_amount: 'Enter a valid amount (minimum ৳100)',
    err_insufficient: 'Insufficient balance',
    err_wd_generic: 'Could not submit — please retry',
    editSettings: 'Profile settings',
    editSettingsDesc: 'Edit your name and payout details anytime',
    editName: 'Full name',
    editNumber: 'Payout number',
    profileSaved: 'Profile updated',
    legalLbl: 'Legal & policies',
    termsLn: 'Terms & Conditions',
    privacyLn: 'Privacy Policy',
    setupLn: 'Router setup guide',
    balanceLbl: 'Balance',
    addRouter: 'Add a router',
    addRouterSub: 'Start earning by sharing your Wi-Fi',
    routerName: 'Router / shop name',
    routerNamePh: 'e.g. Rafiq Coffee Shop',
    routerArea: 'Area',
    routerAreaPh: 'e.g. Dhanmondi, Dhaka',
    routerMode: 'Setup mode',
    mode_main_router: 'Main router — my primary Wi-Fi',
    mode_setup_box: 'Setup box — a separate box',
    createRouter: 'Add router',
    routerAdded: 'Router added',
    err_router_name: 'Name needs at least 2 characters',
    err_router_area: 'Area needs at least 2 characters',
    err_max_locations: 'Router limit reached — contact support',
    routerIdentity: 'Router details & settings',
    routerIdentityHint: 'Rename, re-address or switch the setup mode anytime',
    editRouter: 'Edit',
    routerSaved: 'Router details updated',
    deleteRouter: 'Remove router',
    deleteRouterQ: 'Remove this router?',
    deleteRouterDesc: 'The router, its devices and Wi-Fi settings will be removed. Cannot remove while guests are connected.',
    routerDeleted: 'Router removed',
    locationBusy: 'Guests are connected — wait until sessions end',
    routerDevices: 'Router devices',
    routerDevicesHint: 'The firmware connects to the platform with this claim code',
    addDevice: 'New device',
    claimCode: 'Claim code',
    claimHint: 'You will need this code in the OpenWrt firmware setup',
    lastSeen: 'Last seen',
    checkConn: 'Test connection',
    connOk: 'Connection OK — device is online',
    removeDevice: 'Remove device',
    removeDeviceQ: 'Remove this device?',
    removeDeviceDesc: 'The device will leave the platform.',
    deviceRemoved: 'Device removed',
    lastDevice: 'At least one device is required',
    deviceModel: 'Model',
    setupFirmware: 'Firmware setup guide',
    maxLoc: 'max',
  },
}
const trOf = (lang: Lang) => (k: string) => DICT[lang][k] ?? DICT.bn[k] ?? k

// Day names; index 0 = শোমবার (Saturday) … 6 = শুক্রবার (Friday)
const DAYS_BN = ['শোম', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি']
const DAYS_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const dayNames = (lang: Lang) => (lang === 'bn' ? DAYS_BN : DAYS_EN)

// ----------------------------------------------------------------------------
// Small helpers
// ----------------------------------------------------------------------------

function normPhone(v: string): string {
  let p = v.replace(/\D/g, '')
  if (p.startsWith('880')) p = '0' + p.slice(3)
  return p
}
// JS getDay(): Sun=0..Sat=6 → our index: Sat=0..Fri=6
const bdDayIdx = (now = new Date()) => (now.getDay() + 1) % 7

function inWindows(wins: ShareWindow[], now = new Date()): boolean {
  if (!wins || wins.length === 0) return true
  const idx = bdDayIdx(now)
  const mins = now.getHours() * 60 + now.getMinutes()
  for (const w of wins) {
    if (!Array.isArray(w.days) || !w.days.includes(idx)) continue
    const [sh, sm] = String(w.start || '00:00').split(':').map(Number)
    const [eh, em] = String(w.end || '00:00').split(':').map(Number)
    const s = (sh || 0) * 60 + (sm || 0)
    const e = (eh || 0) * 60 + (em || 0)
    if (s === e) continue
    if (s < e ? mins >= s && mins < e : mins >= s || mins < e) return true
  }
  return false
}

function pctVs(cur: number, prev: number): number | null {
  if (!prev || prev <= 0) return null
  return Math.round(((cur - prev) / prev) * 100)
}
const hoursLabel = (h: number, lang: Lang) => (lang === 'bn' ? bnNum(h) + ' ঘণ্টা' : h + ' h')
const rotLabel = (d: number, lang: Lang) => {
  if (d === 0) return lang === 'bn' ? 'কখনো না' : 'Never'
  return lang === 'bn' ? 'প্রতি ' + bnNum(d) + ' দিনে' : 'Every ' + d + ' days'
}

// ----------------------------------------------------------------------------
// Tiny presentational components
// ----------------------------------------------------------------------------
function ErrBox({ msg, retryText, retry }: { msg: string; retryText: string; retry: () => void }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
      <p className="font-medium">{msg}</p>
      <Button variant="outline" size="sm" className="mt-2 h-8 border-rose-300 text-rose-700 hover:bg-rose-100" onClick={retry}>
        <RefreshCw className="h-3.5 w-3.5" /> {retryText}
      </Button>
    </div>
  )
}

function PageSkeleton() {
  return (
    <div className="space-y-3 pt-2">
      <Skeleton className="h-36 rounded-2xl" />
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-44 rounded-2xl" />
    </div>
  )
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-stone-400">{k}</span>
      <span className="font-semibold text-stone-700">{v}</span>
    </div>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
      <span className="shrink-0 text-stone-400">{k}</span>
      <span className="text-right font-semibold text-stone-700">{v}</span>
    </div>
  )
}

function KycBadge({ s, t }: { s: Me['kycStatus']; t: (k: string) => string }) {
  const map: Record<string, { c: string; k: string }> = {
    verified: { c: 'bg-emerald-100 text-emerald-800', k: 'kyc_verified' },
    submitted: { c: 'bg-amber-100 text-amber-800', k: 'kyc_submitted' },
    rejected: { c: 'bg-rose-100 text-rose-700', k: 'kyc_rejected' },
    none: { c: 'bg-stone-200 text-stone-600', k: 'kyc_none' },
  }
  const it = map[s] ?? map.none
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${it.c}`}>{t(it.k)}</span>
}

function StBadge({ s, t }: { s: Earning['status']; t: (k: string) => string }) {
  const map: Record<string, { c: string; k: string }> = {
    paid: { c: 'bg-emerald-100 text-emerald-800', k: 'st_paid' },
    pending: { c: 'bg-amber-100 text-amber-800', k: 'st_pending' },
    draft: { c: 'bg-stone-200 text-stone-600', k: 'st_draft' },
  }
  const it = map[s] ?? map.draft
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${it.c}`}>{t(it.k)}</span>
}

function PdBadge({ s, t }: { s: PrivDev['status']; t: (k: string) => string }) {
  const map: Record<string, { c: string; k: string }> = {
    new: { c: 'bg-amber-100 text-amber-800', k: 'pd_new' },
    approved: { c: 'bg-emerald-100 text-emerald-800', k: 'pd_approved' },
    denied: { c: 'bg-stone-200 text-stone-600', k: 'pd_denied' },
  }
  const it = map[s] ?? map.denied
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${it.c}`}>{t(it.k)}</span>
}

function DeviceChip({ loc, t, dark }: { loc: Loc; t: (k: string) => string; dark?: boolean }) {
  const d = loc.devices?.[0]
  if (!d) {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${dark ? 'bg-white/10 text-stone-400' : 'bg-stone-100 text-stone-400'}`}>
        {t('device_none')}
      </span>
    )
  }
  if (d.status === 'online') {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {t('online')}
      </span>
    )
  }
  if (d.status === 'pending') {
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-50 text-amber-700'}`}>
        {t('devPending')}
      </span>
    )
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${dark ? 'bg-white/10 text-stone-400' : 'bg-stone-100 text-stone-500'}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-stone-400" /> {t('offline')}
    </span>
  )
}

function KycBanner({ t }: { t: (k: string) => string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3">
      <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600" />
      <p className="flex-1 text-[11px] font-medium leading-snug text-amber-800">{t('kycHold')}</p>
      <Button size="sm" className="h-7 shrink-0 bg-amber-500 px-2.5 text-[11px] text-white hover:bg-amber-600" onClick={() => goto('#/owner/kyc')}>
        {t('kycBtn')}
      </Button>
    </div>
  )
}

// Monthly earnings chart — original Chart.js (bar, newest month last)
function Bars({ data, lang }: { data: { label: string; v: number }[]; lang: Lang }) {
  const config = useMemo<ChartConfiguration>(() => ({
    type: 'bar',
    data: {
      labels: data.map(d => d.label),
      datasets: [{
        label: lang === 'bn' ? 'আয় (৳)' : 'Earned (BDT)',
        data: data.map(d => d.v),
        backgroundColor: data.map((_, i) => (i === data.length - 1 ? '#f43f5e' : '#fecdd3')),
        borderRadius: 6,
        maxBarThickness: 30,
      }],
    },
    options: hdChartOptions(lang, v => '৳' + Math.round(v)) as any,
  }), [data, lang])
  return <HDChart config={config} height={190} ariaLabel={lang === 'bn' ? 'মাসিক আয়' : 'Monthly earnings'} />
}
const chartData = (rows: Earning[], lang: Lang) =>
  rows.slice().reverse().map(x => ({ label: monthLabel(x.month, lang === 'bn').split(' ')[0], v: Number(x.amountPoisha) / 100 }))

// Capacity ring
function Ring({ p, children }: { p: number; children?: ReactNode }) {
  const c = 2 * Math.PI * 18
  const dash = (c * Math.min(100, Math.max(0, p))) / 100
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 44 44" className="h-20 w-20 -rotate-90">
        <circle cx="22" cy="22" r="18" fill="none" stroke="#e7e5e4" strokeWidth="5" />
        <circle cx="22" cy="22" r="18" fill="none" stroke="#059669" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${dash} ${c}`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

// 6 single-char OTP boxes: auto-advance, backspace, paste
function OtpBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<Array<HTMLInputElement | null>>([])
  return (
    <div className="flex gap-2" dir="ltr">
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={el => { refs.current[i] = el }}
          value={value[i] ?? ''}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          aria-label={'OTP ' + (i + 1)}
          className="h-12 w-full min-w-0 rounded-xl border border-stone-200 bg-white text-center text-lg font-bold text-stone-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          onChange={e => {
            const d = e.target.value.replace(/\D/g, '').slice(-1)
            if (!d) return
            onChange(value.slice(0, i) + d + value.slice(i + 1))
            if (i < 5) refs.current[i + 1]?.focus()
          }}
          onKeyDown={e => {
            if (e.key !== 'Backspace') return
            e.preventDefault()
            if (value[i]) {
              onChange(value.slice(0, i) + value.slice(i + 1))
            } else if (i > 0) {
              onChange(value.slice(0, i - 1) + value.slice(i))
              refs.current[i - 1]?.focus()
            }
          }}
          onPaste={e => {
            e.preventDefault()
            const txt = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if (!txt) return
            onChange(txt)
            refs.current[Math.min(5, txt.length)]?.focus()
          }}
        />
      ))}
    </div>
  )
}

// Wi-Fi network box (SSID + PSK with show/hide + copy + rotate)
// ---- Packs & prices (owner-controlled per-location pack catalogue) --------
// The master admin defines the global catalogue; the host fine-tunes each
// location: custom price (poisha) or turn a pack off entirely. Guests at
// this location's hotspot see exactly these prices via /api/portal/plans.
type OwnerPlan = {
  id: string; nameBn: string; nameEn: string; basePricePoisha: number
  durationMinutes: number; speedDownKbps: number; dataCapMb: number | null
}
const PK = {
  title: { bn: 'প্যাক ও দাম', en: 'Packs & prices' },
  hint: {
    bn: 'এই লোকেশনের হটস্পটে গেস্টরা ঠিক এই দামেই প্যাক কিনবে। দাম খালি রাখলে প্ল্যাটফর্মের বেস দাম প্রয়োগ হবে।',
    en: 'Guests at this hotspot pay exactly these prices. Leave a price empty to apply the platform base price.',
  },
  price: { bn: 'দাম (৳)', en: 'Price (৳)' },
  base: { bn: 'বেস', en: 'base' },
  custom: { bn: 'কাস্টম', en: 'custom' },
  off: { bn: 'বন্ধ', en: 'off' },
  available: { bn: 'কেনা যাবে', en: 'available' },
  save: { bn: 'সংরক্ষণ করুন', en: 'Save' },
  saved: { bn: 'প্যাক ক্যাটালগ আপডেট হয়েছে', en: 'Pack catalogue updated' },
  netErr: { bn: 'সংরক্ষণ করা যায়নি — আবার চেষ্টা করুন', en: 'Could not save — please retry' },
  loadErr: { bn: 'প্যাক লোড করা যায়নি', en: 'Failed to load packs' },
  errPrice: { bn: 'দাম ১–৫০০০ টাকার মধ্যে হতে হবে', en: 'Price must be ৳1–৳5000' },
  resetAll: { bn: 'সব বেস দামে ফিরিয়ে আনুন', en: 'Reset all to base prices' },
  metaDur: { bn: 'সময়', en: 'Time' },
  metaSpeed: { bn: 'গতি', en: 'Speed' },
  metaData: { bn: 'ডেটা', en: 'Data' },
  unlimited: { bn: 'আনলিমিটেড', en: 'Unlimited' },
}
function pkDur(minutes: number, bn: boolean): string {
  const n = (v: number) => (bn ? bnNum(v) : String(v))
  if (minutes % 1440 === 0) return n(minutes / 1440) + (bn ? ' দিন' : 'd')
  if (minutes % 60 === 0) return n(minutes / 60) + (bn ? ' ঘণ্টা' : 'h')
  return n(minutes) + (bn ? ' মিনিট' : 'm')
}
function PacksCard({ locId, lang, toast, unauth }: { locId: string; lang: Lang; toast: ToastFn; unauth: UnauthFn }) {
  const bn = lang === 'bn'
  const [plans, setPlans] = useState<OwnerPlan[] | null>(null)
  const [priceTaka, setPriceTaka] = useState<Record<string, string>>({})
  const [disabled, setDisabled] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState(false)
  const [loadFail, setLoadFail] = useState(false)

  const load = useCallback(async () => {
    const rp = await api<{ plans: OwnerPlan[] }>('/api/owner/plans')
    if (unauth(rp)) return
    if (!rp.ok || !rp.body?.plans) { setLoadFail(true); return }
    const rl = await api<{ locations: Loc[] }>('/api/owner/locations')
    if (unauth(rl)) return
    const loc = rl.ok && rl.body ? rl.body.locations.find(l => l.id === locId) : null
    const ov = loc?.planOverrides ?? {}
    setPlans(rp.body.plans)
    const pr: Record<string, string> = {}
    const ds: Record<string, boolean> = {}
    for (const p of rp.body.plans) {
      pr[p.id] = ov[p.id]?.pricePoisha != null ? String(ov[p.id]!.pricePoisha! / 100) : ''
      ds[p.id] = ov[p.id]?.disabled === true
    }
    setPriceTaka(pr); setDisabled(ds)
  }, [locId, unauth])

  useEffect(() => { const tm = setTimeout(() => { void load() }, 0); return () => clearTimeout(tm) }, [load])

  const dirty = useMemo(() => {
    if (!plans) return false
    return plans.some(p => {
      const base = p.basePricePoisha / 100
      const v = toEnDigits(priceTaka[p.id] ?? '').trim()
      const eff = v === '' ? base : Number(v)
      return eff !== base || disabled[p.id]
    })
  }, [plans, priceTaka, disabled])

  const save = async () => {
    if (!plans) return
    const po: Record<string, { pricePoisha: number | null; disabled: boolean }> = {}
    for (const p of plans) {
      const v = toEnDigits(priceTaka[p.id] ?? '').trim()
      let pricePoisha: number | null = null
      if (v !== '') {
        const taka = Number(v)
        if (!Number.isFinite(taka) || taka < 1 || taka > 5000) { toast(PK.errPrice[lang], 'err'); return }
        pricePoisha = Math.round(taka * 100)
        if (pricePoisha === p.basePricePoisha) pricePoisha = null
      }
      po[p.id] = { pricePoisha, disabled: disabled[p.id] === true }
    }
    setSaving(true)
    const r = await api<{ location: Loc }>(`/api/owner/locations/${locId}`, 'PATCH', { planOverrides: po })
    setSaving(false)
    if (unauth(r)) return
    if (!r.ok) { toast(PK.netErr[lang], 'err'); return }
    toast(PK.saved[lang])
  }

  const resetAll = () => {
    if (!plans) return
    const pr: Record<string, string> = {}
    const ds: Record<string, boolean> = {}
    for (const p of plans) { pr[p.id] = ''; ds[p.id] = false }
    setPriceTaka(pr); setDisabled(ds)
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h3 className="flex items-center gap-2 text-sm font-bold text-stone-800">
        <Store className="h-4 w-4 text-teal-700" /> {PK.title[lang]}
      </h3>
      <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{PK.hint[lang]}</p>
      {!plans && !loadFail && (
        <div className="mt-3 space-y-2"><Skeleton className="h-12 rounded-xl" /><Skeleton className="h-12 rounded-xl" /></div>
      )}
      {loadFail && (
        <div className="mt-3 flex items-center justify-between rounded-xl border border-stone-200 p-3">
          <p className="text-xs text-stone-500">{PK.loadErr[lang]}</p>
          <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-3 w-3" /> {t_pkRetry(bn)}
          </Button>
        </div>
      )}
      {plans && (
        <>
          <div className="mt-3 space-y-2">
            {plans.map(p => {
              const v = priceTaka[p.id] ?? ''
              const off = disabled[p.id] === true
              const custom = toEnDigits(v).trim() !== '' && Number(toEnDigits(v)) !== p.basePricePoisha / 100
              return (
                <div key={p.id} className={`rounded-xl border p-3 transition ${off ? 'border-stone-200 bg-stone-50 opacity-70' : 'border-stone-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-stone-800">{bn ? p.nameBn : p.nameEn}</p>
                    <div className="flex items-center gap-2">
                      {custom && !off && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-700">{PK.custom[lang]}</span>}
                      <span className="text-[10px] text-stone-400">{money(p.basePricePoisha, bn)} {PK.base[lang]}</span>
                      <Switch checked={!off} onCheckedChange={c => setDisabled(d => ({ ...d, [p.id]: !c }))} />
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-stone-500">
                    <span>{PK.metaDur[lang]}: {pkDur(p.durationMinutes, bn)}</span>
                    <span>· {PK.metaSpeed[lang]}: {mbps(p.speedDownKbps)} Mbps</span>
                    <span>· {PK.metaData[lang]}: {p.dataCapMb == null ? PK.unlimited[lang] : bn ? bnNum(p.dataCapMb) + ' MB' : p.dataCapMb + ' MB'}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Label className="shrink-0 text-[10px] font-semibold text-stone-500">{PK.price[lang]}</Label>
                    <Input
                      inputMode="decimal" dir="ltr" placeholder={String(p.basePricePoisha / 100)}
                      value={v} disabled={off}
                      onChange={e => setPriceTaka(x => ({ ...x, [p.id]: e.target.value.replace(/[^০-৯0-9.]/g, '') }))}
                      className="h-8 w-24 text-xs"
                    />
                    <span className={`text-[10px] font-semibold ${off ? 'text-rose-500' : 'text-emerald-600'}`}>
                      {off ? PK.off[lang] : PK.available[lang]}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Button className="h-9 flex-1 bg-teal-700 hover:bg-teal-800 text-xs" disabled={saving || !dirty} onClick={() => void save()}>
              {saving && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
              {PK.save[lang]}
            </Button>
            <Button variant="outline" className="h-9 border-stone-300 text-xs text-stone-600" disabled={saving || !dirty} onClick={resetAll}>
              {PK.resetAll[lang]}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
function t_pkRetry(bn: boolean) { return bn ? 'আবার' : 'Retry' }
const EN_D: Record<string, string> = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' }
function toEnDigits(s: string): string { return s.replace(/[০-৯]/g, d => EN_D[d] ?? d) }

function NetBox({ title, ssid, psk, show, onToggleShow, onRotate, highlight, t, toast }: {
  title: string; ssid: string; psk: string; show: boolean; highlight: boolean
  onToggleShow: () => void; onRotate: () => void
  t: (k: string) => string; toast: ToastFn
}) {
  const cp = (v: string) => {
    try {
      void navigator.clipboard.writeText(v)
      toast(t('copied'))
    } catch { /* ignore */ }
  }
  return (
    <div className={`mt-3 rounded-xl border p-3 ${highlight ? 'border-emerald-300 bg-emerald-50' : 'border-stone-200 bg-stone-50'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-stone-700">
          {title}
          {highlight && <span className="ml-1 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">{t('newPsk')}</span>}
        </p>
        <button onClick={onRotate} className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline">
          <RefreshCw className="h-3 w-3" /> {t('rotate')}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1.5 text-xs" dir="ltr">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">SSID</span>
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-mono font-semibold text-stone-800">{ssid}</span>
          <button onClick={() => cp(ssid)} title={t('copy')} className="shrink-0 text-stone-400 hover:text-stone-600">
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">{t('pass')}</span>
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-mono font-semibold text-stone-800">{show ? psk : '••••••••••'}</span>
          <button onClick={onToggleShow} className="shrink-0 text-stone-400 hover:text-stone-600">
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
          <button onClick={() => cp(psk)} title={t('copy')} className="shrink-0 text-stone-400 hover:text-stone-600">
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// Views
// ============================================================================

// ---- 1) Start chooser ------------------------------------------------------
function StartView({ lang }: { lang: Lang }) {
  const t = trOf(lang)
  return (
    <div className="flex flex-col gap-4 pt-2">
      <section className="rounded-2xl bg-stone-950 p-6 text-white">
        <p className="text-lg font-extrabold tracking-tight">
          {'///HOTSPOT LAGBE'} <span className="font-medium text-stone-400">· {t('brandTag')}</span>
        </p>
        <h1 className="mt-8 text-2xl font-bold leading-snug">{t('startTitle')}</h1>
      </section>

      <button
        onClick={() => goto('#/owner/login')}
        className="rounded-2xl border border-rose-200 bg-white p-5 text-left shadow-sm transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50">
            <Store className="h-5 w-5 text-rose-500" />
          </span>
          <div className="flex-1">
            <p className="font-bold text-stone-900">{t('startEarnTitle')}</p>
            <p className="text-xs font-medium text-stone-500">{t('startEarnSub')}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-stone-500">{t('startEarnDesc')}</p>
      </button>

      <button
        onClick={() => goto('#/guest')}
        className="rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-sm transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
            <Wifi className="h-5 w-5 text-emerald-600" />
          </span>
          <div className="flex-1">
            <p className="font-bold text-stone-900">{t('startUseTitle')}</p>
            <p className="text-xs font-medium text-stone-500">{t('startUseSub')}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-stone-300" />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-stone-500">{t('startUseDesc')}</p>
      </button>

      <p className="px-2 text-center text-[11px] leading-relaxed text-stone-400">{t('startFoot')}</p>
    </div>
  )
}

// ---- 2) Login (phone → OTP) ------------------------------------------------
function LoginView({ lang, unauth, onVerified }: {
  lang: Lang; unauth: UnauthFn
  onVerified: (u: VerifyUser) => void
}) {
  const t = trOf(lang)
  const [phone, setPhone] = useState('')
  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [requestId, setRequestId] = useState('')
  const [otp, setOtp] = useState('')
  const [resendIn, setResendIn] = useState(0)
  const resendUntil = useRef(0)
  const verifying = useRef(false)
  const fillTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (fillTimer.current) clearTimeout(fillTimer.current) }, [])

  useEffect(() => {
    if (resendIn <= 0) return
    const iv = setInterval(() => {
      setResendIn(Math.max(0, Math.ceil((resendUntil.current - Date.now()) / 1000)))
    }, 250)
    return () => clearInterval(iv)
  }, [resendIn])

  const start = async () => {
    const p = normPhone(phone)
    if (!/^0?1[3-9]\d{8}$/.test(p)) { setErr(t('err_phone')); return }
    setErr(null)
    setBusy(true)
    const r = await api<{ requestId: string; resendAfterSec: number; devCode?: string }>('/api/owner/auth/otp/start', 'POST', { phone: p, lang })
    setBusy(false)
    if (unauth(r)) return
    if (!r.ok || !r.body?.requestId) { setErr(t('err_phone')); return }
    setRequestId(r.body.requestId)
    setStep('otp')
    setOtp('')
    const rs = (r.body.resendAfterSec || 30) * 1000
    resendUntil.current = Date.now() + rs
    setResendIn(r.body.resendAfterSec || 30)
    if (r.body.devCode) {
      // OTP auto-fill (the code arrives with the API response in this build)
      if (fillTimer.current) clearTimeout(fillTimer.current)
      const code = r.body.devCode
      fillTimer.current = setTimeout(() => setOtp(code), 900)
    }
  }

  const doVerify = async () => {
    if (verifying.current || otp.length !== 6 || !requestId) return
    verifying.current = true
    setBusy(true)
    setErr(null)
    const r = await api<{ user?: VerifyUser; message?: string }>('/api/owner/auth/otp/verify', 'POST', { requestId, code: otp, lang })
    setBusy(false)
    verifying.current = false
    if (r.status === 401) return
    const b = r.body
    if (r.ok && b?.user) { onVerified(b.user); return }
    setErr(b?.message === 'otp_expired' ? t('otp_expired') : t('otp_wrong'))
  }

  // auto-verify once 6 digits are in (manual typing or devCode autofill)
  useEffect(() => {
    if (step === 'otp' && otp.length === 6 && !busy) setTimeout(() => { void doVerify() }, 0)
  }, [otp, step])

  return (
    <div className="flex flex-col gap-3 pt-2">
      <section className="rounded-2xl bg-stone-950 p-5 text-white">
        <p className="text-sm font-extrabold tracking-tight">{'///HOTSPOT LAGBE'}</p>
        <h2 className="mt-4 text-xl font-bold">{t('loginTitle')}</h2>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <ul className="space-y-2.5">
          {(['benefit1', 'benefit2', 'benefit3'] as const).map(k => (
            <li key={k} className="flex items-start gap-2 text-xs leading-relaxed text-stone-600">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        {step === 'phone' ? (
          <div className="space-y-3">
            <div>
              <Label htmlFor="owner-phone" className="text-xs font-semibold text-stone-600">{t('phone')}</Label>
              <Input
                id="owner-phone"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder={t('phonePh')}
                inputMode="tel"
                dir="ltr"
                className="mt-1.5 font-mono"
                onKeyDown={e => { if (e.key === 'Enter') void start() }}
              />
            </div>
            {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
            <Button className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={busy} onClick={() => void start()}>
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {t('sendOtp')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-stone-500">
              {t('otpSent')} <span className="font-mono font-semibold text-stone-700">{normPhone(phone)}</span>
            </p>
            <OtpBoxes value={otp} onChange={setOtp} />
            {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
            <Button className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={busy || otp.length !== 6} onClick={() => void doVerify()}>
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {t('verify')}
            </Button>
            <div className="flex items-center justify-between text-[11px]">
              <button onClick={() => void start()} disabled={resendIn > 0 || busy} className="font-semibold text-emerald-700 disabled:text-stone-300">
                {resendIn > 0 ? `${t('resendIn')} ${bnNum(resendIn)}s` : t('resend')}
              </button>
              <button onClick={() => { setStep('phone'); setOtp(''); setErr(null) }} className="text-stone-400 hover:underline">
                {t('changePhone')}
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-3">
        <p className="text-[11px] leading-relaxed text-stone-500">{t('demo')}</p>
        <div className="mt-2 flex gap-2" dir="ltr">
          {['01700000001'].map(p => (
            <button
              key={p}
              onClick={() => { setPhone(p); setErr(null) }}
              className="rounded-full bg-stone-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-stone-600 hover:bg-stone-200"
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---- 3) Home ---------------------------------------------------------------
// ---- 3b) Add-Router dialog (owner adds their own router) -------------------
function AddRouterDialog({ open, onOpenChange, lang, toast, unauth, onCreated }: {
  open: boolean; onOpenChange: (v: boolean) => void; lang: Lang; toast: ToastFn
  unauth: UnauthFn; onCreated: (locId: string) => void
}) {
  const t = trOf(lang)
  const [name, setName] = useState('')
  const [area, setArea] = useState('')
  const [mode, setMode] = useState<'main_router' | 'setup_box'>('setup_box')
  const [busy, setBusy] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)

  const submit = async () => {
    setFormErr(null)
    if (name.trim().length < 2) { setFormErr(t('err_router_name')); return }
    if (area.trim().length < 2) { setFormErr(t('err_router_area')); return }
    setBusy(true)
    const r = await api<{ location: { id: string; name: string }; device: { claimCode: string }; message?: string }>(
      '/api/owner/locations', 'POST', { name: name.trim(), area: area.trim(), mode },
    )
    setBusy(false)
    if (unauth(r)) return
    if (!r.ok) {
      const msg = String(r.body?.message ?? '')
      if (msg === 'max_locations') setFormErr(t('err_max_locations'))
      else if (msg === 'invalid_name') setFormErr(t('err_router_name'))
      else if (msg === 'invalid_area') setFormErr(t('err_router_area'))
      else setFormErr(t('netErr'))
      return
    }
    const newLocId = r.body?.location?.id ?? ''
    setName(''); setArea(''); setMode('setup_box')
    onOpenChange(false)
    toast(t('routerAdded'))
    onCreated(newLocId)
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!busy) onOpenChange(v) }}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Router className="h-4 w-4 text-emerald-600" />{t('addRouter')}</DialogTitle>
          <DialogDescription>{t('addRouterSub')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('routerName')}</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder={t('routerNamePh')} maxLength={60} className="mt-1.5" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('routerArea')}</Label>
            <Input value={area} onChange={e => setArea(e.target.value)} placeholder={t('routerAreaPh')} maxLength={80} className="mt-1.5" />
          </div>
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('routerMode')}</Label>
            <Select value={mode} onValueChange={v => setMode(v as 'main_router' | 'setup_box')}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="setup_box">{t('mode_setup_box')}</SelectItem>
                <SelectItem value="main_router">{t('mode_main_router')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {formErr && <p className="text-xs font-medium text-rose-600">{formErr}</p>}
        </div>
        <DialogFooter className="flex-row gap-2">
          <Button variant="outline" className="flex-1" disabled={busy} onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700" disabled={busy} onClick={() => void submit()}>
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            {t('createRouter')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HomeView({ me, lang, toast, unauth }: {
  me: Me; lang: Lang; toast: ToastFn; unauth: UnauthFn
}) {
  const t = trOf(lang)
  const [data, setData] = useState<{ e: Earning[]; l: Loc[] } | null>(null)
  const [err, setErr] = useState(false)
  const [addOpen, setAddOpen] = useState(false)

  const load = useCallback(async () => {
    setErr(false)
    setData(null)
    const [re, rl] = await Promise.all([
      api<{ earnings: Earning[] }>('/api/owner/earnings?months=6'),
      api<{ locations: Loc[] }>('/api/owner/locations'),
    ])
    if (unauth(re) || unauth(rl)) return
    if (!re.ok || !rl.ok || !re.body || !rl.body) { setErr(true); return }
    setData({ e: re.body.earnings ?? [], l: rl.body.locations ?? [] })
  }, [unauth])
  useEffect(() => { const tm = setTimeout(() => { void load() }, 0); return () => clearTimeout(tm) }, [load])

  const toggleShare = async (loc: Loc, v: boolean) => {
    setData(p => (p ? { ...p, l: p.l.map(x => (x.id === loc.id ? { ...x, shareEnabled: v } : x)) } : p))
    const r = await api<{ location: Loc }>(`/api/owner/locations/${loc.id}`, 'PATCH', { shareEnabled: v })
    if (unauth(r)) return
    if (!r.ok) {
      toast(t('netErr'), 'err')
      void load()
    }
  }

  const e0 = data?.e?.[0]
  const cur = e0 ? Number(e0.amountPoisha) : 0
  const prev = data?.e?.[1] ? Number(data.e[1].amountPoisha) : 0
  const pv = pctVs(cur, prev)
  const locs = data?.l ?? []
  const guestTotal = locs.reduce((s, l) => s + (l.guestsNow || 0), 0)
  const capTotal = locs.reduce((s, l) => s + (l.maxGuests || 0), 0)
  const capPct = capTotal > 0 ? Math.min(100, Math.round((guestTotal / capTotal) * 100)) : 0
  const chart = useMemo(() => chartData(data?.e ?? [], lang), [data, lang])

  if (!data) {
    return err ? (
      <div className="pt-3"><ErrBox msg={t('netErr')} retryText={t('retry')} retry={() => void load()} /></div>
    ) : (
      <div className="space-y-3 pt-2">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 pt-1 lg:grid lg:grid-cols-2 lg:items-start">
      {me.kycStatus !== 'verified' && <KycBanner t={t} />}

      {/* Dark hero: this month earnings */}
      <section className="rounded-2xl bg-stone-950 p-5 text-white lg:col-span-2">
        <p className="text-[11px] font-medium text-stone-400">{t('monthEarn')}</p>
        <div className="mt-1 flex items-center gap-2">
          <p className="text-4xl font-extrabold leading-tight text-rose-400">{money(cur)}</p>
          {pv !== null && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${pv >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
              {pv >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {pv >= 0 ? '+' : '-'}{bnNum(Math.abs(pv))}%
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[10px] text-stone-500">{t('vsLast')}</p>
        <div className="mt-4 grid grid-cols-3 divide-x divide-white/10 rounded-xl bg-white/5 py-2.5 text-center">
          <div>
            <p className="text-[9px] font-medium uppercase tracking-wide text-stone-400">{t('data')}</p>
            <p className="text-xs font-bold">{bytesHuman(Number(e0?.guestBytes ?? 0))}</p>
          </div>
          <div>
            <p className="text-[9px] font-medium uppercase tracking-wide text-stone-400">{t('sessions')}</p>
            <p className="text-xs font-bold">{bnNum(Number(e0?.guestSessions ?? 0))}</p>
          </div>
          <div>
            <p className="text-[9px] font-medium uppercase tracking-wide text-stone-400">{t('payout')}</p>
            <p className="text-xs font-bold text-rose-400">{money(cur)}</p>
          </div>
        </div>
      </section>

      {/* Bar chart card */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-800">{t('monthChart')}</h3>
          <button onClick={() => goto('#/owner/earnings')} className="text-[11px] font-semibold text-emerald-700 hover:underline">
            {t('seeAll')} →
          </button>
        </div>
        <div className="mt-3">
          {data.e.length === 0 ? <p className="py-6 text-center text-xs text-stone-400">{t('noEarnings')}</p> : <Bars data={chart} lang={lang} />}
        </div>
      </section>

      {/* Pink quick card: guests now */}
      <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
        <p className="text-xs font-semibold text-rose-700">{t('guestsNowLbl')}</p>
        <div className="mt-1 flex items-end justify-between">
          <p className="text-3xl font-extrabold leading-none text-rose-600">{bnNum(guestTotal)}</p>
          {locs.length > 0 && (
            <button onClick={() => goto('#/owner/loc/' + locs[0].id)} className="text-[11px] font-semibold text-rose-600 underline underline-offset-2">
              {t('seeLoc')} →
            </button>
          )}
        </div>
      </section>

      {/* Capacity gauge */}
      <section className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm">
        <Ring p={capPct}>
          <p className="text-sm font-extrabold leading-none text-stone-900">{bnNum(guestTotal)}</p>
          <p className="text-[9px] text-stone-400">/ {bnNum(capTotal)}</p>
        </Ring>
        <div className="min-w-0">
          <p className="text-sm font-bold text-stone-800">{t('capacity')}</p>
          <p className="mt-0.5 text-xs text-stone-500">{bnNum(capPct)}% {t('ofMax')}</p>
        </div>
        <Users className="ml-auto h-5 w-5 shrink-0 text-stone-300" />
      </section>

      {/* My locations */}
      <div className="mt-1 flex items-center justify-between px-1">
        <h3 className="text-sm font-bold text-stone-800">{t('myLocs')}</h3>
        <span className="text-[10px] font-semibold text-stone-400">{bnNum(locs.length)}</span>
      </div>
      <button
        onClick={() => setAddOpen(true)}
        className="flex items-center gap-3 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4 text-left transition active:scale-[0.99] hover:bg-emerald-50"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600">
          <Plus className="h-5 w-5 text-white" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-emerald-800">{t('addRouter')}</span>
          <span className="block truncate text-[11px] text-emerald-700/80">{t('addRouterSub')}</span>
        </span>
        <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-emerald-500" />
      </button>
      {locs.length === 0 && (
        <p className="rounded-2xl bg-white p-5 text-center text-xs leading-relaxed text-stone-400 shadow-sm">{t('noLocs')}</p>
      )}
      {locs.map(loc => (
        <div
          key={loc.id}
          onClick={() => goto('#/owner/loc/' + loc.id)}
          className="cursor-pointer rounded-2xl bg-white p-4 shadow-sm transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100">
              <Store className="h-5 w-5 text-stone-500" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-stone-900">{loc.name}</p>
              <p className="truncate text-[11px] text-stone-500">{loc.area}</p>
              <div className="mt-1"><DeviceChip loc={loc} t={t} /></div>
            </div>
            <div className="text-center">
              <p className="text-2xl font-extrabold leading-none text-stone-900">{bnNum(loc.guestsNow)}</p>
              <p className="mt-0.5 text-[9px] font-medium text-stone-400">{t('guests')}</p>
            </div>
            <div className="flex flex-col items-center gap-1" onClick={e => e.stopPropagation()}>
              <Switch checked={loc.shareEnabled} onCheckedChange={v => void toggleShare(loc, v)} />
              <span className="text-[9px] font-medium text-stone-400">{t('share')}</span>
            </div>
          </div>
        </div>
      ))}

      {/* Add-router dialog */}
      <AddRouterDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        lang={lang}
        toast={toast}
        unauth={unauth}
        onCreated={locId => { if (locId) goto('#/owner/loc/' + locId) }}
      />
    </div>
  )
}

// ---- 4) Location detail ----------------------------------------------------
function LocView({ locId, lang, toast, unauth }: {
  locId: string; lang: Lang; toast: ToastFn; unauth: UnauthFn
}) {
  const t = trOf(lang)
  const [loc, setLoc] = useState<Loc | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [err, setErr] = useState(false)
  const [guests, setGuests] = useState<Guest[] | null>(null)
  const [wifi, setWifi] = useState<Wifi | null>(null)
  const [pdevs, setPdevs] = useState<PrivDev[] | null>(null)

  // share settings form
  const [downM, setDownM] = useState('')
  const [upM, setUpM] = useState('')
  const [maxG, setMaxG] = useState('0')
  const [hp, setHp] = useState(false)
  const [wins, setWins] = useState<ShareWindow[]>([])
  const [formErr, setFormErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inited = useRef('')

  // block dialog
  const [blockFor, setBlockFor] = useState<Guest | null>(null)
  const [blockReason, setBlockReason] = useState('')
  const [blockHours, setBlockHours] = useState('24')

  // wifi ui state
  const [showMain, setShowMain] = useState(false)
  const [showGuest, setShowGuest] = useState(false)
  const [rotateFor, setRotateFor] = useState<'main' | 'guest' | null>(null)
  const [newPsk, setNewPsk] = useState<{ which: 'main' | 'guest'; psk: string } | null>(null)

  // router identity edit + delete + devices
  const [editOpen, setEditOpen] = useState(false)
  const [edName, setEdName] = useState('')
  const [edArea, setEdArea] = useState('')
  const [edMode, setEdMode] = useState<'main_router' | 'setup_box'>('setup_box')
  const [edBusy, setEdBusy] = useState(false)
  const [edErr, setEdErr] = useState<string | null>(null)
  const [delOpen, setDelOpen] = useState(false)
  const [rmDev, setRmDev] = useState<OwnerDevice | null>(null)
  const [busyDev, setBusyDev] = useState<string | null>(null)

  const load = useCallback(async () => {
    setErr(false)
    setNotFound(false)
    setLoc(null)
    setGuests(null)
    setWifi(null)
    setPdevs(null)
    inited.current = ''
    const rl = await api<{ locations: Loc[] }>('/api/owner/locations')
    if (unauth(rl)) return
    if (!rl.ok || !rl.body) { setErr(true); return }
    const found = (rl.body.locations ?? []).find(l => l.id === locId)
    if (!found) { setNotFound(true); return }
    setLoc(found)
    const [rg, rw, rd] = await Promise.all([
      api<{ guests: Guest[] }>(`/api/owner/locations/${locId}/guests`),
      api<{ wifi: Wifi }>(`/api/owner/locations/${locId}/private-wifi`),
      api<{ devices: PrivDev[] }>(`/api/owner/locations/${locId}/private-devices`),
    ])
    if (unauth(rg) || unauth(rw) || unauth(rd)) return
    if (rg.ok && rg.body) setGuests(rg.body.guests ?? [])
    if (rw.ok && rw.body) setWifi(rw.body.wifi)
    if (rd.ok && rd.body) setPdevs(rd.body.devices ?? [])
  }, [locId, unauth])
  useEffect(() => { const tm = setTimeout(() => { void load() }, 0); return () => clearTimeout(tm) }, [load])

  // init settings form once per location
  useEffect(() => {
    if (!loc || inited.current === loc.id) return
    inited.current = loc.id
    setTimeout(() => {
      setDownM(String(Number(loc.shareMaxDownKbps) / 1000))
      setUpM(String(Number(loc.shareMaxUpKbps) / 1000))
      setMaxG(String(loc.maxGuests))
      setHp(!!loc.hostPriority)
      setWins((loc.shareWindows ?? []).map(w => ({ days: [...w.days], start: w.start, end: w.end })))
    }, 0)
  }, [loc])

  const refreshGuests = async () => {
    const r = await api<{ guests: Guest[] }>(`/api/owner/locations/${locId}/guests`)
    if (unauth(r)) return
    if (r.ok && r.body) setGuests(r.body.guests ?? [])
  }

  const toggleShare = async (v: boolean) => {
    if (!loc) return
    setLoc({ ...loc, shareEnabled: v })
    const r = await api<{ location: Loc }>(`/api/owner/locations/${locId}`, 'PATCH', { shareEnabled: v })
    if (unauth(r)) return
    const b = r.body
    if (!r.ok || !b?.location) {
      setLoc(p => (p ? { ...p, shareEnabled: !v } : p))
      toast(t('netErr'), 'err')
      return
    }
    const upd = b.location
    setLoc(p => (p ? { ...p, ...upd, devices: p.devices } : p))
  }

  const save = async () => {
    if (!loc) return
    setFormErr(null)
    const d = Number(downM), u = Number(upM), g = Number(maxG)
    if (!(d >= 0.5)) { setFormErr(t('err_speed_down')); return }
    if (!(u >= 0.25)) { setFormErr(t('err_speed_up')); return }
    if (!Number.isInteger(g) || g < 0 || g > 64) { setFormErr(t('err_guests')); return }
    for (const w of wins) {
      if (!w.days.length || !/^\d\d:\d\d$/.test(w.start) || !/^\d\d:\d\d$/.test(w.end) || w.start === w.end) {
        setFormErr(t('err_window')); return
      }
    }
    setSaving(true)
    const r = await api<{ location: Loc }>(`/api/owner/locations/${locId}`, 'PATCH', {
      hostPriority: hp,
      shareMaxDownKbps: Math.round(d * 1000),
      shareMaxUpKbps: Math.round(u * 1000),
      maxGuests: g,
      shareWindows: wins.map(w => ({ days: [...w.days], start: w.start, end: w.end })),
    })
    setSaving(false)
    if (unauth(r)) return
    const b = r.body
    if (!r.ok || !b?.location) { setFormErr(t('netErr')); return }
    const upd = b.location
    setLoc(p => (p ? { ...p, ...upd, devices: p.devices } : p))
    toast(t('saved'))
  }

  // window editor helpers
  const addWin = () => setWins(w => [...w, { days: [0, 1, 2, 3, 4], start: '09:00', end: '22:00' }])
  const rmWin = (i: number) => setWins(w => w.filter((_, k) => k !== i))
  const togDay = (wi: number, di: number) =>
    setWins(ws => ws.map((w, k) => (k === wi ? { ...w, days: w.days.includes(di) ? w.days.filter(d => d !== di) : [...w.days, di] } : w)))
  const setWinField = (wi: number, f: 'start' | 'end', v: string) =>
    setWins(ws => ws.map((w, k) => (k === wi ? { ...w, [f]: v } : w)))

  // block guest
  const doBlock = async () => {
    if (!blockFor) return
    if (blockReason.trim().length < 3) { toast(t('err_reason'), 'err'); return }
    const r = await api(`/api/owner/locations/${locId}/blocks`, 'POST', {
      guestRef: blockFor.guestRef, reason: blockReason.trim(), hours: Number(blockHours),
    })
    if (unauth(r)) return
    setBlockFor(null)
    setBlockReason('')
    if (!r.ok) { toast(t('netErr'), 'err'); return }
    toast(t('blockedMsg'))
    void refreshGuests()
  }

  // wifi rotate
  const doRotate = async () => {
    if (!rotateFor) return
    const which = rotateFor
    const r = await api<{ psk: string; which: 'main' | 'guest' }>(`/api/owner/locations/${locId}/private-wifi/rotate`, 'POST', { which })
    if (unauth(r)) return
    setRotateFor(null)
    const b = r.body
    if (!r.ok || !b?.psk) { toast(t('netErr'), 'err'); return }
    setNewPsk({ which: b.which, psk: b.psk })
    if (b.which === 'main') setShowMain(true)
    else setShowGuest(true)
    toast(t('rotated'))
    // refresh rotatedAt
    const rw = await api<{ wifi: Wifi }>(`/api/owner/locations/${locId}/private-wifi`)
    if (rw.ok && rw.body?.wifi) setWifi(rw.body.wifi)
  }

  // private devices approve/deny
  const decide = async (devId: string, decision: 'approve' | 'deny') => {
    const r = await api<{ status: PrivDev['status'] }>(`/api/owner/locations/${locId}/private-devices/${devId}`, 'POST', { decision })
    if (unauth(r)) return
    const b = r.body
    if (!r.ok) { toast(t('netErr'), 'err'); return }
    const st: PrivDev['status'] = b?.status ?? (decision === 'approve' ? 'approved' : 'denied')
    setPdevs(p => (p ?? []).map(d => (d.id === devId ? { ...d, status: st } : d)))
  }

  // ---- router identity: open edit dialog ----
  const openEdit = () => {
    if (!loc) return
    setEdName(loc.name); setEdArea(loc.area); setEdMode(loc.mode); setEdErr(null)
    setEditOpen(true)
  }

  // ---- router identity: save ----
  const saveIdentity = async () => {
    if (!loc) return
    setEdErr(null)
    if (edName.trim().length < 2) { setEdErr(t('err_router_name')); return }
    if (edArea.trim().length < 2) { setEdErr(t('err_router_area')); return }
    setEdBusy(true)
    const r = await api<{ location: Partial<Loc>; message?: string }>(`/api/owner/locations/${locId}`, 'PATCH', {
      name: edName.trim(), area: edArea.trim(), mode: edMode,
    })
    setEdBusy(false)
    if (unauth(r)) return
    if (!r.ok || !r.body?.location) {
      const msg = String(r.body?.message ?? '')
      setEdErr(msg === 'invalid_name' ? t('err_router_name') : msg === 'invalid_area' ? t('err_router_area') : t('netErr'))
      return
    }
    const upd = r.body.location
    setLoc(p => (p ? { ...p, ...upd, devices: p.devices } : p))
    setEditOpen(false)
    toast(t('routerSaved'))
  }

  // ---- router delete ----
  const doDeleteLoc = async () => {
    const r = await api<{ removed: string; message?: string }>(`/api/owner/locations/${locId}`, 'DELETE')
    if (unauth(r)) return
    if (!r.ok) {
      setDelOpen(false)
      toast(String(r.body?.message) === 'location_busy' ? t('locationBusy') : t('netErr'), 'err')
      return
    }
    setDelOpen(false)
    toast(t('routerDeleted'))
    goto('#/owner/home')
  }

  // ---- devices: add / rename / heartbeat / remove ----
  const addDevice = async () => {
    setBusyDev('new')
    const r = await api<{ device: OwnerDevice; message?: string }>('/api/owner/devices', 'POST', { locationId: locId })
    setBusyDev(null)
    if (unauth(r)) return
    if (!r.ok || !r.body?.device) {
      toast(String(r.body?.message) === 'max_devices' ? t('err_max_locations') : t('netErr'), 'err')
      return
    }
    const dev = r.body.device
    setLoc(p => (p ? { ...p, devices: [...p.devices, dev] } : p))
    toast(t('routerAdded'))
  }

  const renameDevice = async (dev: OwnerDevice, model: string) => {
    setBusyDev(dev.id)
    const r = await api<{ device: OwnerDevice; message?: string }>(`/api/owner/devices/${dev.id}`, 'PATCH', { model: model.trim().slice(0, 40) })
    setBusyDev(null)
    if (unauth(r)) return
    if (!r.ok || !r.body?.device) { toast(t('netErr'), 'err'); return }
    const newModel = r.body.device.model
    setLoc(p => (p ? { ...p, devices: p.devices.map(d => (d.id === dev.id ? { ...d, model: newModel } : d)) } : p))
  }

  const heartbeat = async (dev: OwnerDevice) => {
    setBusyDev(dev.id)
    const r = await api<{ device: OwnerDevice; message?: string }>(`/api/owner/devices/${dev.id}/heartbeat`, 'POST', {})
    setBusyDev(null)
    if (unauth(r)) return
    if (!r.ok || !r.body?.device) { toast(t('netErr'), 'err'); return }
    const seen = r.body.device.lastSeenAt
    setLoc(p => (p ? { ...p, devices: p.devices.map(d => (d.id === dev.id ? { ...d, status: 'online', lastSeenAt: seen } : d)) } : p))
    toast(t('connOk'))
  }

  const doRemoveDevice = async () => {
    if (!rmDev) return
    const target = rmDev
    setBusyDev(target.id)
    const r = await api<{ removed: string; message?: string }>(`/api/owner/devices/${target.id}`, 'DELETE')
    setBusyDev(null)
    if (unauth(r)) return
    setRmDev(null)
    if (!r.ok) {
      toast(String(r.body?.message) === 'last_device' ? t('lastDevice') : t('netErr'), 'err')
      return
    }
    setLoc(p => (p ? { ...p, devices: p.devices.filter(d => d.id !== target.id) } : p))
    toast(t('deviceRemoved'))
  }

  if (err || notFound) {
    return (
      <div className="pt-3">
        <button onClick={() => goto('#/owner/home')} className="mb-3 flex items-center gap-1 text-xs font-semibold text-stone-500">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('backHome')}
        </button>
        <ErrBox msg={notFound ? t('locNotFound') : t('netErr')} retryText={t('retry')} retry={() => void load()} />
      </div>
    )
  }
  if (!loc) {
    return (
      <div className="space-y-3 pt-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    )
  }

  const outside = loc.shareEnabled && (loc.shareWindows?.length ?? 0) > 0 && !inWindows(loc.shareWindows)

  return (
    <div className="flex flex-col gap-3 pt-1 lg:grid lg:grid-cols-2 lg:items-start">
      <button onClick={() => goto('#/owner/home')} className="flex items-center gap-1 text-xs font-semibold text-stone-500 lg:col-span-2">
        <ArrowLeft className="h-3.5 w-3.5" /> {t('backHome')}
      </button>

      {/* Hero */}
      <section className="rounded-2xl bg-stone-950 p-5 text-white lg:col-span-2">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-medium text-stone-400">{loc.area}</p>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-stone-300">
            <Router className="h-3 w-3" />
            <DeviceChip loc={loc} t={t} dark />
          </span>
        </div>
        <div className="mt-3 flex items-end justify-between">
          <div>
            <p className="text-[11px] text-stone-400">{t('guestsNowLbl')}</p>
            <p className="text-4xl font-extrabold leading-tight">{bnNum(loc.guestsNow)}</p>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Switch checked={loc.shareEnabled} onCheckedChange={v => void toggleShare(v)} />
            <span className="text-[10px] font-medium text-stone-400">{t('share')}</span>
          </div>
        </div>
        {outside && (
          <p className="mt-3 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] text-stone-300">{t('outOfSchedule')}</p>
        )}
      </section>

      {/* Router identity & settings */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-800">{t('routerIdentity')}</h3>
          <Button size="sm" variant="outline" className="h-7 border-stone-200 px-2.5 text-[11px] font-semibold text-stone-600" onClick={openEdit}>
            {t('editRouter')}
          </Button>
        </div>
        <p className="mt-0.5 text-[10px] text-stone-400">{t('routerIdentityHint')}</p>
        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2">
            <span className="text-stone-400">{t('routerName')}</span>
            <span className="min-w-0 truncate font-semibold text-stone-800">{loc.name}</span>
          </div>
          <div className="flex justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2">
            <span className="text-stone-400">{t('routerArea')}</span>
            <span className="min-w-0 truncate font-semibold text-stone-800">{loc.area}</span>
          </div>
          <div className="flex justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2">
            <span className="text-stone-400">{t('routerMode')}</span>
            <span className="min-w-0 truncate font-semibold text-stone-800">{loc.mode === 'main_router' ? t('mode_main_router') : t('mode_setup_box')}</span>
          </div>
        </div>
        <button
          onClick={() => setDelOpen(true)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 py-2 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50"
        >
          <Trash2 className="h-3.5 w-3.5" /> {t('deleteRouter')}
        </button>
      </section>

      {/* Router devices (claim codes + firmware connection) */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-800">{t('routerDevices')}</h3>
          <Button size="sm" variant="outline" className="h-7 shrink-0 border-emerald-200 px-2.5 text-[11px] font-semibold text-emerald-700" disabled={busyDev === 'new'} onClick={() => void addDevice()}>
            {busyDev === 'new' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
            {t('addDevice')}
          </Button>
        </div>
        <p className="mt-0.5 text-[10px] text-stone-400">{t('routerDevicesHint')}</p>
        <div className="mt-3 space-y-2.5">
          {loc.devices.map(d => (
            <div key={d.id} className="rounded-xl border border-stone-200 p-3">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${d.status === 'online' ? 'bg-emerald-500' : d.status === 'pending' ? 'bg-amber-400' : 'bg-stone-300'}`} />
                <p className="min-w-0 flex-1 truncate font-mono text-xs font-bold text-stone-800" dir="ltr">{d.nasId}</p>
                <span className="shrink-0 text-[9px] text-stone-400">{t('lastSeen')}: {d.lastSeenAt ? dt(d.lastSeenAt) : '—'}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Input
                  defaultValue={d.model}
                  placeholder={t('deviceModel')}
                  maxLength={40}
                  className="h-8 flex-1 text-xs"
                  onBlur={e => { if (e.target.value.trim() !== d.model) void renameDevice(d, e.target.value) }}
                />
                <button
                  title={t('copy')}
                  onClick={() => { void navigator.clipboard.writeText(d.claimCode ?? '').then(() => toast(t('copied'))) }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-500 hover:bg-stone-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  title={t('checkConn')}
                  disabled={busyDev === d.id}
                  onClick={() => void heartbeat(d)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
                >
                  {busyDev === d.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
                <button
                  title={t('removeDevice')}
                  onClick={() => setRmDev(d)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 truncate text-[10px] text-stone-400">
                {t('claimCode')}: <span className="font-mono font-bold text-stone-600" dir="ltr">{d.claimCode}</span> · {t('claimHint')}
              </p>
            </div>
          ))}
          {loc.devices.length === 0 && <p className="py-4 text-center text-[11px] text-stone-400">{t('noDevices')}</p>}
        </div>
        <a href="#/setup" className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:underline">
          {t('setupFirmware')} →
        </a>
      </section>

      {/* Share settings */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-stone-800">{t('shareSettings')}</h3>
        <p className="mt-0.5 text-[10px] text-stone-400" dir="ltr">
          {t('curSpeeds')}: {mbps(loc.shareMaxDownKbps)} ↓ / {mbps(loc.shareMaxUpKbps)} ↑
        </p>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('maxDown')}</Label>
            <Input
              type="number" inputMode="decimal" step="0.5" min="0.5" dir="ltr"
              value={downM} onChange={e => setDownM(e.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('maxUp')}</Label>
            <Input
              type="number" inputMode="decimal" step="0.25" min="0.25" dir="ltr"
              value={upM} onChange={e => setUpM(e.target.value)}
              className="mt-1.5"
            />
          </div>
        </div>

        <div className="mt-3">
          <Label className="text-xs font-semibold text-stone-600">{t('maxGuests')}</Label>
          <Input
            type="number" inputMode="numeric" min="0" max="64" dir="ltr"
            value={maxG} onChange={e => setMaxG(e.target.value)}
            className="mt-1.5 w-28"
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3">
          <div className="pr-2">
            <p className="text-xs font-semibold text-stone-700">{t('hostPriority')}</p>
            <p className="mt-0.5 text-[10px] leading-snug text-stone-400">{t('hostPriorityHint')}</p>
          </div>
          <Switch checked={hp} onCheckedChange={setHp} />
        </div>

        {/* Schedule windows */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-stone-700">{t('windows')}</p>
            <span className="text-[10px] text-stone-400">{t('windowsHint')}</span>
          </div>
          {wins.map((w, wi) => (
            <fieldset key={wi} className="mt-2 rounded-xl border border-stone-200 p-3">
              <div className="flex flex-wrap gap-1.5">
                {dayNames(lang).map((dn, di) => (
                  <label key={di} className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-medium ${w.days.includes(di) ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-stone-200 text-stone-500'}`}>
                    <Checkbox checked={w.days.includes(di)} onCheckedChange={() => togDay(wi, di)} className="h-3 w-3" />
                    {dn}
                  </label>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Input type="time" value={w.start} onChange={e => setWinField(wi, 'start', e.target.value)} className="h-8 flex-1 text-xs" dir="ltr" />
                <span className="text-stone-300">–</span>
                <Input type="time" value={w.end} onChange={e => setWinField(wi, 'end', e.target.value)} className="h-8 flex-1 text-xs" dir="ltr" />
                <button
                  onClick={() => rmWin(wi)}
                  title={t('remove')}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </fieldset>
          ))}
          <Button variant="outline" size="sm" className="mt-2 h-8 border-dashed border-stone-300 text-xs text-stone-600" onClick={addWin}>
            <Plus className="h-3.5 w-3.5" /> {t('addWindow')}
          </Button>
        </div>

        {formErr && <p className="mt-3 text-xs font-medium text-rose-600">{formErr}</p>}
        <Button className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700" disabled={saving} onClick={() => void save()}>
          {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          {t('save')}
        </Button>
      </section>

      {/* Packs & prices (per-location catalogue control) */}
      <PacksCard locId={loc.id} lang={lang} toast={toast} unauth={unauth} />

      {/* Current guests */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-800">{t('curGuests')}</h3>
          <button onClick={() => void refreshGuests()} className="flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-stone-700">
            <RefreshCw className="h-3 w-3" /> {t('retry')}
          </button>
        </div>
        {!guests ? (
          <div className="mt-3 space-y-2">
            <Skeleton className="h-10 rounded-xl" />
            <Skeleton className="h-10 rounded-xl" />
          </div>
        ) : guests.length === 0 ? (
          <p className="py-6 text-center text-xs text-stone-400">{t('noGuests')}</p>
        ) : (
          <div className="mt-1">
            {guests.map(g => (
              <div key={g.guestRef} className="flex items-center gap-3 border-b border-stone-100 py-2.5 last:border-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-100 text-[11px] font-bold text-stone-600" dir="ltr">
                  {g.guestRef.slice(-2)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-bold text-stone-800" dir="ltr">{g.guestRef}</p>
                  <p className="truncate text-[10px] text-stone-400">
                    {t('since')}: {dt(g.since)} · {t('usage')}: {bytesHuman(Number(g.bytesIn) + Number(g.bytesOut))}
                  </p>
                </div>
                <Button
                  size="sm" variant="outline"
                  className="h-7 shrink-0 border-rose-200 px-2.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                  onClick={() => { setBlockFor(g); setBlockReason('') }}
                >
                  {t('block')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Private Wi-Fi (main_router only) */}
      {loc.mode === 'main_router' && wifi && (
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-stone-800">
            <Wifi className="h-4 w-4 text-emerald-600" /> {t('privateWifi')}
          </h3>

          <NetBox
            title={t('mainNet')}
            ssid={wifi.ssid}
            psk={newPsk?.which === 'main' ? newPsk.psk : wifi.psk}
            show={showMain}
            highlight={newPsk?.which === 'main'}
            onToggleShow={() => setShowMain(v => !v)}
            onRotate={() => setRotateFor('main')}
            t={t} toast={toast}
          />
          <NetBox
            title={t('guestNet')}
            ssid={wifi.guestSsid}
            psk={newPsk?.which === 'guest' ? newPsk.psk : wifi.guestPsk}
            show={showGuest}
            highlight={newPsk?.which === 'guest'}
            onToggleShow={() => setShowGuest(v => !v)}
            onRotate={() => setRotateFor('guest')}
            t={t} toast={toast}
          />

          {/* auto-rotate */}
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-stone-700">{t('autoRotate')}</p>
              <p className="mt-0.5 truncate text-[10px] text-stone-400">
                {wifi.guestRotatedAt ? `${t('lastRotated')}: ${dt(wifi.guestRotatedAt)}` : '—'}
              </p>
            </div>
            <Select
              value={String(wifi.guestRotateDays)}
              onValueChange={async v => {
                const r = await api<{ wifi: Wifi }>(`/api/owner/locations/${locId}/private-wifi`, 'PATCH', { guestRotateDays: Number(v) })
                if (unauth(r)) return
                if (r.ok && r.body?.wifi) { setWifi(r.body.wifi); toast(t('saved')) }
                else toast(t('netErr'), 'err')
              }}
            >
              <SelectTrigger className="h-8 w-[128px] shrink-0 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[0, 1, 7, 14, 30, 60, 90].map(d => (
                  <SelectItem key={d} value={String(d)}>{rotLabel(d, lang)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* approval mode */}
          <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3">
            <div className="pr-2">
              <p className="text-xs font-semibold text-stone-700">{t('approvalMode')}</p>
              <p className="mt-0.5 text-[10px] leading-snug text-stone-400">{t('approvalHint')}</p>
            </div>
            <Switch
              checked={wifi.approvalMode}
              onCheckedChange={async v => {
                const prev = wifi.approvalMode
                setWifi({ ...wifi, approvalMode: v })
                const r = await api<{ wifi: Wifi }>(`/api/owner/locations/${locId}/private-wifi`, 'PATCH', { approvalMode: v })
                if (unauth(r)) return
                if (r.ok && r.body?.wifi) setWifi(r.body.wifi)
                else { setWifi({ ...wifi, approvalMode: prev }); toast(t('netErr'), 'err') }
              }}
            />
          </div>

          {/* private devices */}
          <div className="mt-3">
            <p className="text-xs font-bold text-stone-700">{t('privDevices')}</p>
            {!pdevs ? (
              <div className="mt-2 space-y-2">
                <Skeleton className="h-9 rounded-xl" />
                <Skeleton className="h-9 rounded-xl" />
              </div>
            ) : pdevs.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-stone-400">{t('noDevices')}</p>
            ) : (
              pdevs.map(d => (
                <div key={d.id} className="mt-2 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[11px] font-semibold text-stone-700" dir="ltr">{d.mac}</p>
                    <p className="truncate text-[9px] text-stone-400">{d.name} · {dt(d.lastSeenAt)}</p>
                  </div>
                  <PdBadge s={d.status} t={t} />
                  {d.status === 'new' && (
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" className="h-7 bg-emerald-600 px-2 text-[11px] font-semibold text-white hover:bg-emerald-700" onClick={() => void decide(d.id, 'approve')}>
                        {t('approve')}
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 border-stone-200 px-2 text-[11px] font-semibold text-stone-500" onClick={() => void decide(d.id, 'deny')}>
                        {t('deny')}
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Block dialog */}
      <Dialog open={!!blockFor} onOpenChange={o => { if (!o) setBlockFor(null) }}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('blockTitle')}</DialogTitle>
            <DialogDescription>
              <span className="font-mono font-bold text-stone-700" dir="ltr">{blockFor?.guestRef}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('reason')}</Label>
              <Input value={blockReason} onChange={e => setBlockReason(e.target.value)} placeholder={t('reasonPh')} className="mt-1.5" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('hours')}</Label>
              <Select value={blockHours} onValueChange={setBlockHours}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[1, 2, 6, 12, 24, 48, 72].map(h => (
                    <SelectItem key={h} value={String(h)}>{hoursLabel(h, lang)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setBlockFor(null)}>{t('cancel')}</Button>
            <Button className="flex-1 bg-rose-600 hover:bg-rose-700" disabled={blockReason.trim().length < 3} onClick={() => void doBlock()}>
              {t('blockConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rotate dialog */}
      <Dialog open={!!rotateFor} onOpenChange={o => { if (!o) setRotateFor(null) }}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('rotateTitle')}</DialogTitle>
            <DialogDescription>{rotateFor === 'guest' ? t('rotateGuestDesc') : t('rotateMainDesc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setRotateFor(null)}>{t('cancel')}</Button>
            <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700" onClick={() => void doRotate()}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> {t('rotate')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Router identity edit dialog */}
      <Dialog open={editOpen} onOpenChange={v => { if (!edBusy) setEditOpen(v) }}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('routerIdentity')}</DialogTitle>
            <DialogDescription>{t('routerIdentityHint')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('routerName')}</Label>
              <Input value={edName} onChange={e => setEdName(e.target.value)} maxLength={60} className="mt-1.5" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('routerArea')}</Label>
              <Input value={edArea} onChange={e => setEdArea(e.target.value)} maxLength={80} className="mt-1.5" />
            </div>
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('routerMode')}</Label>
              <Select value={edMode} onValueChange={v => setEdMode(v as 'main_router' | 'setup_box')}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="setup_box">{t('mode_setup_box')}</SelectItem>
                  <SelectItem value="main_router">{t('mode_main_router')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {edErr && <p className="text-xs font-medium text-rose-600">{edErr}</p>}
          </div>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1" disabled={edBusy} onClick={() => setEditOpen(false)}>{t('cancel')}</Button>
            <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700" disabled={edBusy} onClick={() => void saveIdentity()}>
              {edBusy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Router delete confirm */}
      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-rose-700">{t('deleteRouterQ')}</DialogTitle>
            <DialogDescription>{t('deleteRouterDesc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setDelOpen(false)}>{t('cancel')}</Button>
            <Button className="flex-1 bg-rose-600 hover:bg-rose-700" onClick={() => void doDeleteLoc()}>{t('deleteRouter')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Device remove confirm */}
      <Dialog open={!!rmDev} onOpenChange={o => { if (!o) setRmDev(null) }}>
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('removeDeviceQ')}</DialogTitle>
            <DialogDescription>
              <span className="font-mono font-bold text-stone-700" dir="ltr">{rmDev?.nasId}</span> — {t('removeDeviceDesc')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setRmDev(null)}>{t('cancel')}</Button>
            <Button className="flex-1 bg-rose-600 hover:bg-rose-700" disabled={busyDev === rmDev?.id} onClick={() => void doRemoveDevice()}>
              {busyDev === rmDev?.id && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {t('removeDevice')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ---- 5) Earnings -----------------------------------------------------------
function WdBadge({ s, t }: { s: WalletData['withdrawals'][number]['status']; t: (k: string) => string }) {
  const map: Record<string, { c: string; k: string }> = {
    pending: { c: 'bg-amber-100 text-amber-800', k: 'wd_pending' },
    approved: { c: 'bg-emerald-100 text-emerald-800', k: 'wd_approved' },
    rejected: { c: 'bg-rose-100 text-rose-700', k: 'wd_rejected' },
    cancelled: { c: 'bg-stone-200 text-stone-600', k: 'wd_cancelled' },
  }
  const it = map[s] ?? map.pending
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${it.c}`}>{t(it.k)}</span>
}

function EarningsView({ me, lang, toast, unauth }: { me: Me; lang: Lang; toast: ToastFn; unauth: UnauthFn }) {
  const t = trOf(lang)
  const [months, setMonths] = useState<6 | 12>(6)
  const [rows, setRows] = useState<Earning[] | null>(null)
  const [err, setErr] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  // wallet + withdrawal (apply anytime — debited immediately, admin decides later)
  const [wallet, setWallet] = useState<WalletData | null>(null)
  const [wdOpen, setWdOpen] = useState(false)
  const [wdAmount, setWdAmount] = useState('')
  const [wdMethod, setWdMethod] = useState<'bkash' | 'nagad'>(me.payoutMethod ?? 'bkash')
  const [wdNumber, setWdNumber] = useState(me.payoutNumber ?? '')
  const [wdErr, setWdErr] = useState('')
  const [wdBusy, setWdBusy] = useState(false)
  // cancel a pending withdrawal (money returns to the balance automatically)
  const [wdCancelTarget, setWdCancelTarget] = useState<WalletData['withdrawals'][number] | null>(null)
  const [wdCancelBusy, setWdCancelBusy] = useState(false)

  const load = useCallback(async () => {
    setErr(false)
    setRows(null)
    const r = await api<{ earnings: Earning[] }>(`/api/owner/earnings?months=${months}`)
    if (unauth(r)) return
    if (!r.ok || !r.body) { setErr(true); return }
    setRows(r.body.earnings ?? [])
  }, [months, unauth])
  useEffect(() => { const tm = setTimeout(() => { void load() }, 0); return () => clearTimeout(tm) }, [load])

  const loadWallet = useCallback(async () => {
    const r = await api<WalletData>('/api/owner/wallet')
    if (unauth(r)) return
    if (r.ok && r.body) setWallet(r.body)
  }, [unauth])
  useEffect(() => { const tm = setTimeout(() => { void loadWallet() }, 0); return () => clearTimeout(tm) }, [loadWallet])

  const balance = wallet?.balancePoisha ?? me.balancePoisha ?? 0
  const minWdPoisha = wallet?.minWithdrawPoisha ?? 10000
  const kycOk = me.kycStatus === 'verified'

  const wdSubmit = async () => {
    setWdErr('')
    const taka = Math.round(Number(toEnDigits(wdAmount.replace(/[, ]/g, ''))))
    if (!Number.isFinite(taka) || taka <= 0) { setWdErr(t('err_amount')); return }
    if (taka * 100 < minWdPoisha) { setWdErr(t('wdMinNow') + ' ' + money(minWdPoisha)); return }
    if (taka * 100 > balance) { setWdErr(t('err_insufficient')); return }
    if (!/^01[3-9]\d{8}$/.test(wdNumber)) { setWdErr(t('err_pay_number')); return }
    setWdBusy(true)
    const r = await api<any>('/api/owner/withdraw', 'POST', {
      amountPoisha: taka * 100, method: wdMethod, payoutNumber: wdNumber,
    })
    setWdBusy(false)
    if (unauth(r)) return
    if (!r.ok) {
      const m = String(r.body?.message ?? '')
      if (m === 'insufficient_balance') setWdErr(t('err_insufficient'))
      else if (m === 'kyc_required') setWdErr(t('wdKycNote'))
      else setWdErr(t('err_wd_generic'))
      return
    }
    setWdOpen(false)
    setWdAmount('')
    toast(t('wdApplied'))
    void loadWallet()
  }

  // cancel a pending withdrawal — the amount returns to the balance automatically
  const wdCancel = async () => {
    if (!wdCancelTarget || wdCancelBusy) return
    setWdCancelBusy(true)
    const r = await api<{ balancePoisha: number }>('/api/owner/withdraw/cancel', 'POST', { id: wdCancelTarget.id })
    setWdCancelBusy(false)
    if (unauth(r)) return
    if (!r.ok) { toast(t('netErr'), 'err'); return }
    setWdCancelTarget(null)
    toast(t('wdCancelledDone'))
    void loadWallet()
  }

  const list = rows ?? []
  const total = list.reduce((s, x) => s + Number(x.amountPoisha), 0)
  const orders = list.reduce((s, x) => s + (x.ordersCount || 0), 0)
  const chart = chartData(list, lang)

  return (
    <div className="flex flex-col gap-3 pt-1 lg:grid lg:grid-cols-2 lg:items-start">
      {/* withdrawable wallet — apply anytime */}
      <section className="rounded-2xl bg-stone-950 p-5 text-white lg:col-span-2">
        <p className="text-[11px] font-medium text-stone-400">{t('walletTitle')}</p>
        <p className="mt-1 text-4xl font-extrabold leading-tight text-emerald-400">{money(balance)}</p>
        {wallet && wallet.pendingPoisha > 0 && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
            <Wallet className="h-3 w-3" /> {t('wdPending')}: {money(wallet.pendingPoisha)}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {kycOk ? (
            <button
              onClick={() => { setWdErr(''); setWdOpen(true) }}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-500"
            >
              <Wallet className="h-3.5 w-3.5" /> {t('wdBtn')}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" /> {t('wdKycNote')}
            </span>
          )}
          <span className="text-[10px] text-stone-500">{t('wdMinNow')} {money(minWdPoisha)}</span>
        </div>
      </section>

      {/* segmented range */}
      <div className="flex rounded-full bg-white p-1 shadow-sm lg:col-span-2">
        {[6, 12].map(m => (
          <button
            key={m}
            onClick={() => setMonths(m as 6 | 12)}
            className={`flex-1 rounded-full py-1.5 text-xs font-bold transition ${months === m ? 'bg-stone-950 text-white' : 'text-stone-500'}`}
          >
            {m === 6 ? t('sixMonths') : t('twelveMonths')}
          </button>
        ))}
      </div>

      {!rows ? (
        err ? (
          <ErrBox msg={t('netErr')} retryText={t('retry')} retry={() => void load()} />
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </div>
        )
      ) : (
        <>
          {/* hero */}
          <section className="rounded-2xl bg-stone-950 p-5 text-white">
            <p className="text-[11px] font-medium text-stone-400">
              {t('totalEarn')} ({bnNum(list.length)} {t('inMonths')})
            </p>
            <p className="mt-1 text-4xl font-extrabold leading-tight text-rose-400">{money(total)}</p>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-stone-300">
              <Wallet className="h-3 w-3" /> {t('orders')}: {bnNum(orders)}
            </div>
          </section>

          {/* chart */}
          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-stone-800">{t('monthChart')}</h3>
            <div className="mt-3">
              {list.length === 0 ? <p className="py-6 text-center text-xs text-stone-400">{t('noEarnings')}</p> : <Bars data={chart} lang={lang} />}
            </div>
          </section>

          {/* rows */}
          <section className="rounded-2xl bg-white shadow-sm">
            {list.length === 0 && <p className="p-6 text-center text-xs text-stone-400">{t('noEarnings')}</p>}
            {list.map(e => (
              <div key={e.month} className="border-b border-stone-100 last:border-0">
                <button className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setOpen(o => (o === e.month ? null : e.month))}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-stone-800">{monthLabel(e.month, lang === 'bn')}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <StBadge s={e.status} t={t} />
                      {e.payoutRef && <span className="font-mono text-[9px] text-stone-400" dir="ltr">{e.payoutRef}</span>}
                    </div>
                  </div>
                  <p className="shrink-0 text-sm font-extrabold text-rose-600">{money(e.amountPoisha)}</p>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-stone-300 transition-transform ${open === e.month ? 'rotate-180' : ''}`} />
                </button>
                {open === e.month && (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-stone-100 bg-stone-50/60 px-4 py-3 text-xs">
                    <Kv k={t('gross')} v={money(e.grossPoisha)} />
                    <Kv k={t('refunds')} v={money(e.refundsPoisha)} />
                    <Kv k={t('shareLbl')} v={bnNum(e.shareBps / 100) + '%'} />
                    <Kv k={t('guestData')} v={bytesHuman(Number(e.guestBytes))} />
                    <Kv k={t('sessions')} v={bnNum(e.guestSessions)} />
                    {e.paidAt && <Kv k={t('paidAt')} v={dt(e.paidAt)} />}
                  </div>
                )}
              </div>
            ))}
            <div className="flex items-center justify-between border-t-2 border-stone-200 px-4 py-3">
              <p className="text-xs font-bold text-stone-600">{t('total')}</p>
              <p className="text-base font-extrabold text-rose-600">{money(total)}</p>
            </div>
          </section>
        </>
      )}

      {/* withdrawal history */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-stone-800">{t('wdHistory')}</h3>
        {!wallet ? (
          <div className="mt-3 space-y-2">
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-12 rounded-xl" />
          </div>
        ) : wallet.withdrawals.length === 0 ? (
          <p className="mt-3 text-center text-xs text-stone-400">{t('wd_none')}</p>
        ) : (
          <div className="mt-2 flex flex-col">
            {wallet.withdrawals.slice(0, 12).map(w => (
              <div key={w.id} className="flex items-center gap-3 border-b border-stone-100 py-2.5 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-stone-800">{money(w.amountPoisha)} <span className="text-[10px] font-medium text-stone-400">{w.method === 'nagad' ? t('nagad') : t('bkash')} · {w.payoutNumber}</span></p>
                  <p className="text-[10px] text-stone-400">
                    {dt(w.createdAt)}
                    {w.ref && <> · {t('wdRef')}: <span className="font-mono" dir="ltr">{w.ref}</span></>}
                  </p>
                  {w.note && (w.status === 'rejected' || w.status === 'cancelled') && <p className="mt-0.5 text-[10px] text-stone-400">{w.note}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <WdBadge s={w.status} t={t} />
                  {w.status === 'pending' && (
                    <button
                      onClick={() => setWdCancelTarget(w)}
                      className="rounded-full border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-50"
                    >
                      {t('wdCancel')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* cancel pending withdrawal confirm */}
      <Dialog open={!!wdCancelTarget} onOpenChange={v => { if (!v) setWdCancelTarget(null) }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">{t('wdCancelQ')}</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">{t('wdCancelDesc')}</DialogDescription>
          </DialogHeader>
          {wdCancelTarget && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-stone-800">{money(wdCancelTarget.amountPoisha)}</span>
                <span className="text-[11px] text-stone-500">{wdCancelTarget.method === 'nagad' ? 'Nagad' : 'bKash'} · <span className="font-mono" dir="ltr">{wdCancelTarget.payoutNumber}</span></span>
              </div>
            </div>
          )}
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1 border-stone-200 text-xs font-semibold text-stone-600" onClick={() => setWdCancelTarget(null)} disabled={wdCancelBusy}>
              {t('cancel')}
            </Button>
            <Button className="flex-1 bg-rose-600 text-xs font-bold hover:bg-rose-700" onClick={() => void wdCancel()} disabled={wdCancelBusy}>
              {wdCancelBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} {t('wdCancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* withdrawal dialog */}
      <Dialog open={wdOpen} onOpenChange={v => { if (!v) setWdOpen(false) }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">{t('wdTitle')}</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">{t('wdDesc')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('wdAmount')}</Label>
              <div className="mt-1.5 flex gap-2">
                <Input
                  value={wdAmount}
                  onChange={e => setWdAmount(e.target.value)}
                  inputMode="decimal" dir="ltr" placeholder="500"
                  className="font-mono"
                />
                <Button
                  variant="outline" type="button"
                  className="shrink-0 border-stone-200 text-[11px] font-bold text-stone-600"
                  onClick={() => setWdAmount(String(Math.floor(balance / 100)))}
                >
                  {t('wdAll')}
                </Button>
              </div>
              <p className="mt-1 text-[10px] text-stone-400">{t('wdMinNow')} {money(minWdPoisha)} · {t('walletTitle')}: {money(balance)}</p>
            </div>
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('wdMethod')}</Label>
              <Select value={wdMethod} onValueChange={v => setWdMethod(v === 'nagad' ? 'nagad' : 'bkash')}>
                <SelectTrigger className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bkash">{t('bkash')}</SelectItem>
                  <SelectItem value="nagad">{t('nagad')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-semibold text-stone-600">{t('wdNumber')}</Label>
              <Input
                value={wdNumber}
                onChange={e => setWdNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
                inputMode="numeric" dir="ltr" placeholder="01XXXXXXXXX"
                className="mt-1.5 font-mono"
              />
            </div>
            {wdErr && <p className="text-[11px] font-semibold text-rose-600">{wdErr}</p>}
          </div>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1 border-stone-200 text-xs font-semibold text-stone-600" onClick={() => setWdOpen(false)} disabled={wdBusy}>
              {t('cancel')}
            </Button>
            <Button className="flex-1 bg-emerald-600 text-xs font-bold hover:bg-emerald-700" onClick={() => void wdSubmit()} disabled={wdBusy}>
              {wdBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {t('wdApply')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ---- 6) Alerts -------------------------------------------------------------
function AlertsView({ lang, toast, unauth, onRead }: {
  lang: Lang; toast: ToastFn; unauth: UnauthFn; onRead: () => void
}) {
  const t = trOf(lang)
  const [data, setData] = useState<{ unread: number; alerts: AlertRow[] } | null>(null)
  const [err, setErr] = useState(false)
  const [marking, setMarking] = useState(false)

  const load = useCallback(async () => {
    setErr(false)
    setData(null)
    const r = await api<{ unread: number; alerts: AlertRow[] }>('/api/owner/alerts')
    if (unauth(r)) return
    if (!r.ok || !r.body) { setErr(true); return }
    setData({ unread: r.body.unread ?? 0, alerts: r.body.alerts ?? [] })
  }, [unauth])
  useEffect(() => { const tm = setTimeout(() => { void load() }, 0); return () => clearTimeout(tm) }, [load])

  const markAll = async () => {
    setMarking(true)
    const r = await api('/api/owner/alerts/read', 'POST')
    setMarking(false)
    if (unauth(r)) return
    if (!r.ok) { toast(t('netErr'), 'err'); return }
    onRead()
    void load()
  }

  return (
    <div className="flex flex-col gap-3 pt-1 lg:grid lg:grid-cols-2 lg:items-start">
      <section className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100">
            <Bell className="h-4 w-4 text-stone-500" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-stone-800">{t('alertsTitle')}</h3>
            {data && data.unread > 0 && (
              <p className="text-[10px] font-semibold text-rose-600">{bnNum(data.unread)} {t('unreadLbl')}</p>
            )}
          </div>
        </div>
        <Button
          size="sm" variant="outline"
          className="h-8 border-stone-200 text-[11px] font-semibold text-stone-600"
          disabled={!data || data.unread === 0 || marking}
          onClick={() => void markAll()}
        >
          {marking && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
          {t('markRead')}
        </Button>
      </section>

      {!data ? (
        err ? (
          <ErrBox msg={t('netErr')} retryText={t('retry')} retry={() => void load()} />
        ) : (
          <Skeleton className="h-64 rounded-2xl" />
        )
      ) : data.alerts.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-xs text-stone-400 shadow-sm">{t('noAlerts')}</p>
      ) : (
        <section className="rounded-2xl bg-white shadow-sm">
          {data.alerts.map(a => {
            const unread = !a.readAt
            return (
              <div key={a.id} className="flex items-start gap-3 border-b border-stone-100 px-4 py-3 last:border-0">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${unread ? 'bg-emerald-50' : 'bg-stone-100'}`}>
                  <Bell className={`h-4 w-4 ${unread ? 'text-emerald-600' : 'text-stone-400'}`} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs leading-relaxed ${unread ? 'font-semibold text-stone-800' : 'text-stone-500'}`}>
                    {lang === 'bn' ? a.textBn : a.textEn}
                  </p>
                  <p className="mt-0.5 text-[10px] text-stone-400">{dt(a.createdAt)}</p>
                </div>
                {unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

// ---- KYC form (shared by profile + kyc views) ------------------------------
function KycForm({ me, lang, toast, unauth, onDone }: {
  me: Me; lang: Lang; toast: ToastFn; unauth: UnauthFn
  onDone: () => void
}) {
  const t = trOf(lang)
  const [fullName, setFullName] = useState(me.fullName || '')
  const [nid, setNid] = useState('')
  const [method, setMethod] = useState<string>(me.payoutMethod ?? '')
  const [payNumber, setPayNumber] = useState(me.payoutNumber || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    setErr(null)
    setBusy(true)
    const r = await api<{ kycStatus: string; message?: string }>('/api/owner/kyc', 'POST', {
      fullName: fullName.trim(),
      nid: nid.replace(/[\s-]/g, ''),
      payoutMethod: method === 'bkash' || method === 'nagad' ? method : undefined,
      payoutNumber: payNumber,
    })
    setBusy(false)
    if (unauth(r)) return
    if (r.ok) { toast(t('kycDone')); onDone(); return }
    const m = r.body?.message
    setErr(
      m === 'err_name' ? t('err_name')
        : m === 'err_nid' ? t('err_nid')
          : m === 'err_method' ? t('err_method')
            : m === 'err_pay_number' ? t('err_pay_number')
              : t('netErr'),
    )
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h3 className="text-sm font-bold text-stone-800">{t('kycTitle')}</h3>
      <p className="mt-0.5 text-[10px] text-stone-400">{t('kycDesc')}</p>
      <div className="mt-3 space-y-3">
        <div>
          <Label className="text-xs font-semibold text-stone-600">{t('fullName')}</Label>
          <Input value={fullName} onChange={e => setFullName(e.target.value)} className="mt-1.5" />
        </div>
        <div>
          <Label className="text-xs font-semibold text-stone-600">{t('nid')}</Label>
          <Input
            value={nid} onChange={e => setNid(e.target.value.replace(/\D/g, ''))}
            inputMode="numeric" dir="ltr" className="mt-1.5 font-mono"
          />
        </div>
        <div>
          <Label className="text-xs font-semibold text-stone-600">{t('method')}</Label>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger className="mt-1.5"><SelectValue placeholder={t('method')} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="bkash">{t('bkash')}</SelectItem>
              <SelectItem value="nagad">{t('nagad')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs font-semibold text-stone-600">{t('payNumber')}</Label>
          <Input
            value={payNumber}
            onChange={e => setPayNumber(e.target.value)}
            inputMode="tel" dir="ltr" placeholder="01XXXXXXXXX"
            className="mt-1.5 font-mono"
          />
        </div>
        {err && <p className="text-xs font-medium text-rose-600">{err}</p>}
        <Button className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={busy} onClick={() => void submit()}>
          {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          {t('submitKyc')}
        </Button>
      </div>
    </section>
  )
}

// ---- 7a) KYC view ----------------------------------------------------------
function KycView({ me, reloadMe, lang, toast, unauth }: {
  me: Me; reloadMe: () => Promise<Me | null>; lang: Lang; toast: ToastFn; unauth: UnauthFn
}) {
  const t = trOf(lang)
  return (
    <div className="flex flex-col gap-3 pt-1">
      <button onClick={() => goto('#/owner/profile')} className="flex items-center gap-1 text-xs font-semibold text-stone-500">
        <ArrowLeft className="h-3.5 w-3.5" /> {t('profileTitle')}
      </button>

      <section className="rounded-2xl bg-stone-950 p-5 text-white">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg font-bold">{t('kycTitle')}</h2>
        </div>
        <p className="mt-1 text-xs text-stone-400">{t('kycDesc')}</p>
        <div className="mt-3"><KycBadge s={me.kycStatus} t={t} /></div>
        {me.kycNote && (
          <p className="mt-3 rounded-lg bg-rose-500/15 px-3 py-2 text-[11px] leading-relaxed text-rose-200">{me.kycNote}</p>
        )}
      </section>

      {me.kycStatus === 'none' || me.kycStatus === 'rejected' ? (
        <KycForm me={me} lang={lang} toast={toast} unauth={unauth} onDone={() => { void reloadMe(); goto('#/owner/profile') }} />
      ) : (
        <section className="rounded-2xl bg-white p-4 text-xs text-stone-500 shadow-sm">{t('kycWaitMsg')}</section>
      )}
    </div>
  )
}

// ---- 7b) Profile -----------------------------------------------------------
function ProfileView({ me, reloadMe, changeLang, onLogout, lang, toast, unauth }: {
  me: Me; reloadMe: () => Promise<Me | null>
  changeLang: (l: Lang) => void; onLogout: () => void
  lang: Lang; toast: ToastFn; unauth: UnauthFn
}) {
  const t = trOf(lang)
  const [pin, setPin] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const [pinEnabled, setPinEnabled] = useState(me.pinEnabled)

  // platform support contacts (controlled from Admin → Settings — /api/owner/me returns `support`)
  const [support, setSupport] = useState<{ brandName: string; supportPhone: string; supportEmail: string } | null>(null)
  useEffect(() => {
    let dead = false
    ;(async () => {
      const r = await api<{ support?: { brandName: string; supportPhone: string; supportEmail: string } }>('/api/owner/me')
      if (unauth(r)) return
      if (r.ok && r.body?.support && !dead) setSupport(r.body.support)
    })()
    return () => { dead = true }
  }, [unauth])

  // powerful profile settings editor (name / payout method / payout number)
  const [pName, setPName] = useState(me.fullName || '')
  const [pMethod, setPMethod] = useState<'bkash' | 'nagad'>(me.payoutMethod ?? 'bkash')
  const [pNumber, setPNumber] = useState(me.payoutNumber ?? '')
  const [pBusy, setPBusy] = useState(false)

  useEffect(() => { void reloadMe() }, [reloadMe])
  useEffect(() => { setTimeout(() => setPinEnabled(me.pinEnabled), 0) }, [me.pinEnabled])
  useEffect(() => {
    setTimeout(() => {
      setPName(me.fullName || '')
      setPMethod(me.payoutMethod ?? 'bkash')
      setPNumber(me.payoutNumber ?? '')
    }, 0)
  }, [me.fullName, me.payoutMethod, me.payoutNumber])

  const profileSave = async () => {
    if (pName.trim().length < 3) { toast(t('err_name'), 'err'); return }
    if (!/^01[3-9]\d{8}$/.test(pNumber)) { toast(t('err_pay_number'), 'err'); return }
    setPBusy(true)
    const r = await api<any>('/api/owner/profile', 'PATCH', {
      fullName: pName.trim(), payoutMethod: pMethod, payoutNumber: pNumber,
    })
    setPBusy(false)
    if (unauth(r)) return
    if (!r.ok) {
      const m = String(r.body?.message ?? '')
      toast(m === 'err_name' ? t('err_name') : m === 'err_pay_number' ? t('err_pay_number') : t('netErr'), 'err')
      return
    }
    await reloadMe()
    toast(t('profileSaved'))
  }

  const setPinSave = async () => {
    if (!/^\d{4,6}$/.test(pin)) { toast(t('err_pin'), 'err'); return }
    setPinBusy(true)
    const r = await api('/api/owner/pin', 'POST', { pin })
    setPinBusy(false)
    if (unauth(r)) return
    if (!r.ok) { toast(t('err_pin'), 'err'); return }
    setPin('')
    setPinEnabled(true)
    toast(t('pinSaved'))
  }
  const pinRemove = async () => {
    setPinBusy(true)
    const r = await api('/api/owner/pin', 'DELETE')
    setPinBusy(false)
    if (unauth(r)) return
    if (!r.ok) { toast(t('netErr'), 'err'); return }
    setPinEnabled(false)
    toast(t('pinRemoved'))
  }
  const doLogout = async () => {
    await api('/api/owner/auth/logout', 'POST')
    onLogout()
  }

  const payLabel = me.payoutMethod
  ? (me.payoutMethod === 'bkash' ? t('bkash') : t('nagad')) + (me.payoutNumber ? ' · ' + me.payoutNumber : '')
  : '—'

  return (
    <div className="flex flex-col gap-3 pt-1 lg:grid lg:grid-cols-2 lg:items-start">
      {/* identity card */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-stone-100">
            <User className="h-5 w-5 text-stone-500" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-stone-900">{me.fullName || t('noName')}</p>
            <p className="font-mono text-xs text-stone-400" dir="ltr">{me.phoneMasked}</p>
          </div>
          <KycBadge s={me.kycStatus} t={t} />
        </div>
        <Separator className="my-3" />
        <Row k={t('phoneLbl')} v={<span className="font-mono" dir="ltr">{me.phoneMasked}</span>} />
        <Row k={t('balanceLbl')} v={<span className="font-bold text-emerald-600">{money(me.balancePoisha ?? 0)}</span>} />
        <Row k={t('kycLbl')} v={<KycBadge s={me.kycStatus} t={t} />} />
        <Row k={t('payMethod')} v={payLabel} />
        {me.memberSince && <Row k={t('memberSince')} v={dt(me.memberSince)} />}
      </section>

      {me.kycStatus !== 'verified' && <KycBanner t={t} />}

      {/* KYC form (none / rejected) */}
      {me.kycStatus === 'none' || me.kycStatus === 'rejected' ? (
        <KycForm me={me} lang={lang} toast={toast} unauth={unauth} onDone={() => { void reloadMe() }} />
      ) : me.kycStatus === 'submitted' ? (
        <section className="rounded-2xl bg-white p-4 text-xs text-stone-500 shadow-sm">{t('kycWaitMsg')}</section>
      ) : null}

      {/* profile settings editor — powerful: name + payout details anytime */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-stone-800">{t('editSettings')}</h3>
        <p className="mt-0.5 text-[11px] text-stone-400">{t('editSettingsDesc')}</p>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('editName')}</Label>
            <Input
              value={pName}
              onChange={e => setPName(e.target.value)}
              className="mt-1.5" placeholder={t('fullName')}
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('wdMethod')}</Label>
            <Select value={pMethod} onValueChange={v => setPMethod(v === 'nagad' ? 'nagad' : 'bkash')}>
              <SelectTrigger className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bkash">{t('bkash')}</SelectItem>
                <SelectItem value="nagad">{t('nagad')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-stone-600">{t('editNumber')}</Label>
            <Input
              value={pNumber}
              onChange={e => setPNumber(e.target.value.replace(/\D/g, '').slice(0, 11))}
              inputMode="numeric" dir="ltr" placeholder="01XXXXXXXXX"
              className="mt-1.5 font-mono"
            />
          </div>
          <Button
            className="h-10 bg-emerald-600 text-xs font-bold hover:bg-emerald-700"
            disabled={pBusy}
            onClick={() => void profileSave()}
          >
            {pBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {t('save')}
          </Button>
        </div>
      </section>

      {/* PIN */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-800">{t('pinLbl')}</h3>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pinEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-500'}`}>
            {pinEnabled ? t('pinOn') : t('pinOff')}
          </span>
        </div>
        {!pinEnabled ? (
          <div className="mt-3 flex items-end gap-2">
            <div className="flex-1">
              <Label className="text-xs font-semibold text-stone-600">{t('pinHint')}</Label>
              <Input
                value={pin}
                onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" dir="ltr" className="mt-1.5 font-mono tracking-widest"
              />
            </div>
            <Button className="h-10 bg-emerald-600 hover:bg-emerald-700" disabled={pinBusy} onClick={() => void setPinSave()}>
              {t('pinSet')}
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            className="mt-3 w-full border-stone-200 text-xs font-semibold text-stone-600"
            disabled={pinBusy}
            onClick={() => void pinRemove()}
          >
            {t('pinDisable')}
          </Button>
        )}
      </section>

      {/* support & contact */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-stone-800">{t('supportLbl')}</h3>
        <p className="mt-0.5 text-[10px] text-stone-400">{t('supportHint')}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {support?.supportPhone && (
            <a
              href={'tel:' + support.supportPhone}
              className="flex items-center gap-3 rounded-xl border border-stone-200 p-3 transition hover:bg-stone-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                <Wifi className="h-4 w-4 text-emerald-600" />
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-medium text-stone-400">{t('supportCall')}</span>
                <span className="block truncate text-xs font-bold text-stone-800" dir="ltr">{support.supportPhone}</span>
              </span>
            </a>
          )}
          {support?.supportEmail && (
            <a
              href={'mailto:' + support.supportEmail}
              className="flex items-center gap-3 rounded-xl border border-stone-200 p-3 transition hover:bg-stone-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100">
                <User className="h-4 w-4 text-stone-500" />
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-medium text-stone-400">{t('supportMail')}</span>
                <span className="block truncate text-xs font-bold text-stone-800" dir="ltr">{support.supportEmail}</span>
              </span>
            </a>
          )}
        </div>
      </section>

      {/* legal & policies */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-stone-800">{t('legalLbl')}</h3>
        <div className="mt-2 flex flex-col">
          <button onClick={() => goto('#/terms')} className="flex items-center gap-3 border-b border-stone-100 py-2.5 text-left">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100">
              <ShieldCheck className="h-4 w-4 text-stone-500" />
            </span>
            <span className="flex-1 text-xs font-bold text-stone-800">{t('termsLn')}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
          </button>
          <button onClick={() => goto('#/privacy')} className="flex items-center gap-3 border-b border-stone-100 py-2.5 text-left">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100">
              <Eye className="h-4 w-4 text-stone-500" />
            </span>
            <span className="flex-1 text-xs font-bold text-stone-800">{t('privacyLn')}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
          </button>
          <button onClick={() => goto('#/setup')} className="flex items-center gap-3 py-2.5 text-left">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100">
              <Router className="h-4 w-4 text-stone-500" />
            </span>
            <span className="flex-1 text-xs font-bold text-stone-800">{t('setupLn')}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
          </button>
        </div>
      </section>

      {/* mode switch + language + logout */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-bold text-stone-800">{t('modeSwitch')}</h3>
        <button
          onClick={() => goto('#/guest')}
          className="mt-3 flex w-full items-center gap-3 rounded-xl border border-stone-200 p-3 text-left transition active:scale-[0.99]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
            <Globe className="h-4 w-4 text-emerald-600" />
          </span>
          <div className="flex-1">
            <p className="text-xs font-bold text-stone-800">{t('goGuest')}</p>
            <p className="text-[10px] text-stone-400">{t('goGuestSub')}</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
        </button>

        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs font-semibold text-stone-600">{t('langLbl')}</p>
          <div className="flex rounded-full bg-stone-100 p-0.5">
            {(['bn', 'en'] as Lang[]).map(l => (
              <button
                key={l}
                onClick={() => changeLang(l)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${lang === l ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-400'}`}
              >
                {l === 'bn' ? 'বাংলা' : 'English'}
              </button>
            ))}
          </div>
        </div>

        <Button
          variant="outline"
          className="mt-4 w-full border-rose-200 font-semibold text-rose-600 hover:bg-rose-50"
          onClick={() => void doLogout()}
        >
          <LogOut className="h-4 w-4" /> {t('logout')}
        </Button>
      </section>
    </div>
  )
}

// ============================================================================
// App shell
// ============================================================================
export default function OwnerApp({ path }: { path: string }) {
  const [lang, setLang] = useState<Lang>('bn')
  const [me, setMe] = useState<Me | null>(null)
  const [meLoaded, setMeLoaded] = useState(false)
  const [unread, setUnread] = useState(0)
  const [toastMsg, setToastMsg] = useState<{ m: string; k: 'ok' | 'err' } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const t = useMemo(() => trOf(lang), [lang])
  const route = useMemo(() => {
    const s = path.replace(/^\/owner/, '')
    return !s || s === '/' ? '/start' : s
  }, [path])
  const locId = route.startsWith('/loc/') ? decodeURIComponent(route.slice(5)) : ''

  const showToast = useCallback((m: string, k: 'ok' | 'err' = 'ok') => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToastMsg({ m, k })
    toastTimer.current = setTimeout(() => setToastMsg(null), 2600)
  }, [])

  const unauth = useCallback((r: ApiResult) => {
    if (r.status === 401) {
      setMe(null)
      setUnread(0)
      setMeLoaded(true)
      goto('#/owner/login')
      return true
    }
    return false
  }, [])

  const reloadMe = useCallback(async (): Promise<Me | null> => {
    const r = await api<{ me: Me | null }>('/api/owner/me')
    if (unauth(r)) return null
    const m = (r.ok && r.body ? r.body.me : null) as Me | null
    setMe(m)
    return m
  }, [unauth])

  // boot: language + session probe
  useEffect(() => {
    try {
      const v = localStorage.getItem('hl_lang')
      setTimeout(() => {
        if (v === 'en' || v === 'bn') setLang(v)
      }, 0)
    } catch { /* private mode */ }
    void (async () => {
      const r = await api<{ me: Me | null }>('/api/owner/me')
      if (r.ok && r.body?.me) {
        setMe(r.body.me)
        if (r.body.me.lang === 'en' || r.body.me.lang === 'bn') setLang(r.body.me.lang)
      } else {
        setMe(null)
      }
      setMeLoaded(true)
    })()
  }, [])

  // unread badge
  useEffect(() => {
    if (!me) { setTimeout(() => setUnread(0), 0); return }
    let dead = false
    api<{ unread: number }>('/api/owner/alerts').then(r => {
      if (!dead && r.ok && r.body) setUnread(r.body.unread ?? 0)
    }).catch(() => { /* ignore */ })
    return () => { dead = true }
  }, [me, path])

  // auth gate
  useEffect(() => {
    if (!meLoaded) return
    const needsAuth = route !== '/start' && route !== '/login'
    if (needsAuth && !me) goto('#/owner/login')
  }, [meLoaded, me, route])

  const toggleLang = () =>
    setLang(p => {
      const n: Lang = p === 'bn' ? 'en' : 'bn'
      try { localStorage.setItem('hl_lang', n) } catch { /* ignore */ }
      return n
    })
  const changeLang = (l: Lang) => {
    setLang(l)
    try { localStorage.setItem('hl_lang', l) } catch { /* ignore */ }
  }
  const onVerified = useCallback((u: VerifyUser) => {
    setMe({
      id: u.id,
      fullName: u.fullName || '',
      phoneMasked: u.phoneMasked,
      kycStatus: u.kycStatus,
      kycNote: null,
      payoutMethod: null,
      payoutNumber: null,
      pinEnabled: false,
      lang: u.lang === 'en' ? 'en' : 'bn',
      memberSince: new Date().toISOString(),
      balancePoisha: 0,
    })
    goto('#/owner/home')
  }, [])
  const onLogout = useCallback(() => {
    setMe(null)
    setUnread(0)
    showToast(trOf(lang)('logoutDone'))
    goto('#/owner')
  }, [lang, showToast])

  // pick view
  let view: ReactNode
  if (route === '/login') {
    view = <LoginView lang={lang} unauth={unauth} onVerified={onVerified} />
  } else if (route === '/start') {
    view = <StartView lang={lang} />
  } else if (!meLoaded || !me) {
    view = <PageSkeleton />
  } else if (route === '/home') {
    view = <HomeView me={me} lang={lang} toast={showToast} unauth={unauth} />
  } else if (locId) {
    view = <LocView key={locId} locId={locId} lang={lang} toast={showToast} unauth={unauth} />
  } else if (route === '/earnings') {
    view = <EarningsView me={me} lang={lang} toast={showToast} unauth={unauth} />
  } else if (route === '/alerts') {
    view = <AlertsView lang={lang} toast={showToast} unauth={unauth} onRead={() => setUnread(0)} />
  } else if (route === '/profile') {
    view = <ProfileView me={me} reloadMe={reloadMe} changeLang={changeLang} onLogout={onLogout} lang={lang} toast={showToast} unauth={unauth} />
  } else if (route === '/kyc') {
    view = <KycView me={me} reloadMe={reloadMe} lang={lang} toast={showToast} unauth={unauth} />
  } else {
    view = <StartView lang={lang} />
  }

  const navHidden = route === '/start' || route === '/login'
  const navItems = [
    { key: '/home', icon: Home, label: t('navHome'), href: '#/owner/home' },
    { key: '/earnings', icon: Wallet, label: t('navEarn'), href: '#/owner/earnings' },
    { key: '/alerts', icon: Bell, label: t('navAlerts'), href: '#/owner/alerts' },
    { key: '/profile', icon: User, label: t('navProfile'), href: '#/owner/profile' },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col md:max-w-2xl lg:max-w-6xl">
        {/* header: brand + language toggle */}
        <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-slate-100/90 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold tracking-tight text-stone-900">
              {'///HOTSPOT LAGBE'} <span className="font-medium text-stone-400">· {t('brandTag')}</span>
            </p>
            <button
              onClick={toggleLang}
              className="flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-stone-600 shadow-sm"
            >
              <Languages className="h-3.5 w-3.5" />
              {lang === 'bn' ? 'EN' : 'বাং'}
            </button>
          </div>
        </header>

        {/* content */}
        <main className="flex-1 px-4 pb-28">{view}</main>

        {/* footer */}
        <footer className="mt-auto pb-3 pt-2 text-center text-[10px] text-stone-400">
          {'///HOTSPOT LAGBE'} · {t('brandTag')} · v1.0
        </footer>

        {/* bottom tab nav (logged in only) */}
        {!navHidden && me && meLoaded && (
          <nav className="fixed inset-x-0 bottom-0 z-40">
            <div className="mx-auto max-w-md border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
              <div className="grid grid-cols-4">
                {navItems.map(it => {
                  const active = route === it.key
                  const Icon = it.icon
                  return (
                    <button
                      key={it.key}
                      onClick={() => goto(it.href)}
                      className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition ${active ? 'text-emerald-600' : 'text-stone-400'}`}
                    >
                      <span className="relative">
                        <Icon className="h-5 w-5" />
                        {it.key === '/alerts' && unread > 0 && (
                          <span className="absolute -right-2.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                            {bnNum(unread)}
                          </span>
                        )}
                      </span>
                      {it.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </nav>
        )}

        {/* inline toast */}
        {toastMsg && (
          <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-6">
            <div className={`rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg ${toastMsg.k === 'err' ? 'bg-rose-600' : 'bg-stone-900'}`}>
              {toastMsg.m}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
