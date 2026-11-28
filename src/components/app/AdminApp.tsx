'use client'

// ============================================================
// Hotspot Lagbe — MASTER ADMIN PANEL
//   #/admin/...   (hash-routed; section kept in internal state)
// Controls the ENTIRE system through the shared Firebase Realtime
// Database store — every change here is instantly visible in the
// captive portal, guest app and host app (live RTDB sync).
//
// Role-based access:
//   master_admin -> everything
//   staff        -> only the permissions granted by the master
//                   (owners/KYC/devices/plans/orders/payouts/
//                    guests/sessions/gateways/media/settings/
//                    reset/staff/audit — each independently grantable)
//
// Charts: original Chart.js (chart.js.org) via HDChart.
// Palette: stone / teal / rose / amber / emerald — no blue, no indigo.
// Mobile-first: bottom navigation + "more" sheet; sidebar on desktop.
// ============================================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  LayoutDashboard, Users, Router, Ticket, Receipt, Wallet, UserCircle,
  ScrollText, Settings, LogOut, RefreshCw, Plus, Copy, Check, ShieldCheck,
  ShieldX, Trash2, Play, LogIn, Loader2, AlertTriangle, MoreHorizontal,
  CreditCard, UserCog, KeyRound, Download, Ban, CircleStop, Languages, Crown,
  CloudUpload, FileText, ExternalLink, Banknote,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { toast } from '@/hooks/use-toast'
import { api, goto, money, bytesHuman, dt, bnNum, monthLabel, onStoreChange } from '@/lib/client'
import { PERMISSIONS, hdLoad, type Lang as TLang, type SysCfg } from '@/lib/hd/store'
import HDChart, { hdChartOptions, HD_COLORS } from '@/components/hd/HDChart'
import PayLogo from '@/components/hd/PayLogo'
import { ghTest, ghUploadFiles, ghList, ghDelete, jsDelivrUrl, type MediaCfg, type MediaFile } from '@/lib/hd/media'

// ------------------------------------------------------------
// types
// ------------------------------------------------------------
type Lang = TLang
type TFn = (k: string) => string
type ApiRes = { ok: boolean; status: number; body: any }
type SecKey =
  | 'overview' | 'owners' | 'devices' | 'plans' | 'orders' | 'payouts' | 'withdrawals'
  | 'guests' | 'sessions' | 'gateways' | 'media' | 'staff' | 'settings' | 'audit'

interface Me { id: string; username: string; name: string; role: 'master_admin' | 'staff'; permissions: string[] }

interface Overview {
  owners: number; locations: number; devicesOnline: number; devicesPending: number
  guests: number; guestsOnline: number; kycPending: number
  monthRevenuePoisha: number; monthOrders: number
  last7: { day: string; revenue: number; orders: number }[]
  last14: { day: string; orders: number; revenue: number }[]
  gateways: { gateway: string; orders: number; revenuePoisha: number }[]
}
interface LocRef { id: string; name: string; shareEnabled: boolean }
interface OwnerRow {
  id: string; phone: string; fullName: string
  kycStatus: 'none' | 'submitted' | 'verified' | 'rejected'; kycNote: string | null
  nid: string | null; payoutMethod: string | null; payoutNumber: string | null
  memberSince: string; locations: LocRef[]
}
interface DeviceRow {
  id: string; nasId: string; model: string; hwVersion: string
  status: 'pending' | 'online' | 'offline' | 'rejected'; claimCode: string
  lastSeenAt: string | null; location: { id: string; name: string; area: string } | null
}
interface LocOption { id: string; name: string; area: string; ownerName: string }
interface PlanRow {
  id: string; nameBn: string; nameEn: string; pricePoisha: number; durationMinutes: number
  speedDownKbps: number; speedUpKbps: number; dataCapMb: number | null
  deviceLimit: number; active: boolean; sortOrder: number
}
interface OrderRow {
  id: string; planName: string; amountPoisha: number; gateway: string; status: string
  origin: string; nasId: string | null; user: string; createdAt: string; paidAt: string | null
}
interface PayoutRow {
  month: string; amountPoisha: number; grossPoisha: number; shareBps: number
  ordersCount: number; guestBytes: number; guestSessions: number
  status: 'draft' | 'pending' | 'paid'; payoutRef: string | null; paidAt: string | null
  owner: { id: string; fullName: string; phone: string; kycStatus: string; payoutMethod: string | null; payoutNumber: string | null }
}
interface WithdrawalRow {
  id: string; amountPoisha: number; method: 'bkash' | 'nagad'; payoutNumber: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'; note: string | null; ref: string | null
  decidedAt: string | null; decidedBy: string | null; createdAt: string
  owner: { id: string; fullName: string; phone: string; kycStatus: string; balancePoisha: number }
}
interface GuestRow {
  id: string; phone: string; memberSince: string
  currentPack: { planName: string; status: string; expiresAt: string } | null
  lastOrder: { amountPoisha: number; gateway: string; status: string; createdAt: string } | null
}
interface SessionRow {
  id: string; guestRef: string; location: string; deviceMac: string; ip: string
  natPortBlock: string; startedAt: string; endedAt: string | null; open: boolean
  bytesIn: number; bytesOut: number; user: string
}
interface BlockRow { id: string; guestRef: string; location: string; reason: string; hours: number; expiresAt: string }
interface GatewayRow { id: string; label: string; enabled: boolean; logo: string | null; color: string; kind: 'mfs' | 'card' | 'sandbox' }
interface StaffRow {
  id: string; username: string; name: string; phone: string; role: 'master_admin' | 'staff'
  permissions: string[]; status: 'active' | 'suspended'; createdAt: string; lastLoginAt: string | null
}
interface AuditRow { id: string; actorName: string; action: string; target: string; createdAt: string }
interface SettingsData { flags: { simOn: boolean; shareBps: number }; sys: SysCfg; earlyAccess: { email: string; createdAt: string }[] }

// ------------------------------------------------------------
// style constants (no blue/indigo anywhere)
// ------------------------------------------------------------
const INP = 'border-stone-300'
const BTN_DARK = 'bg-stone-900 text-white hover:bg-stone-800'
const BTN_OK = 'bg-emerald-600 text-white hover:bg-emerald-700'
const BTN_NO = 'border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700'
const B_OUT = 'bg-white border-stone-300 text-stone-600 hover:bg-stone-50'
const BD_OK = 'border-emerald-200 bg-emerald-50 text-emerald-700'
const BD_WARN = 'border-amber-200 bg-amber-50 text-amber-700'
const BD_NO = 'border-red-200 bg-red-50 text-red-700'
const BD_MUT = 'border-stone-200 bg-stone-100 text-stone-600'

// ------------------------------------------------------------
// i18n
// ------------------------------------------------------------
const T: Record<string, { bn: string; en: string }> = {
  panel: { bn: 'মাস্টার অ্যাডমিন', en: 'Master Admin' },
  internal: { bn: 'অভ্যন্তরীণ ব্যবহার', en: 'Internal use only' },
  connected: { bn: 'সম্পূর্ণ সিস্টেম এই প্যানেলের সাথে সংযুক্ত', en: 'Entire system connected to this panel' },
  login: { bn: 'প্রবেশ', en: 'Sign in' }, username: { bn: 'ইউজারনেম / ফোন', en: 'Username / phone' },
  password: { bn: 'পাসওয়ার্ড', en: 'Password' }, logout: { bn: 'লগআউট', en: 'Sign out' },
  refresh: { bn: 'রিফ্রেশ', en: 'Refresh' }, retry: { bn: 'আবার চেষ্টা', en: 'Retry' },
  errorNet: { bn: 'ডেটা আনা যায়নি', en: 'Failed to load data' },
  permDenied: { bn: 'এই অংশের অনুমতি নেই', en: 'No permission for this section' },
  overview: { bn: 'ওভারভিউ', en: 'Overview' }, owners: { bn: 'হোস্ট', en: 'Owners' },
  devices: { bn: 'ডিভাইস', en: 'Devices' }, plans: { bn: 'প্যাক', en: 'Plans' },
  orders: { bn: 'অর্ডার', en: 'Orders' }, payouts: { bn: 'পেআউট', en: 'Payouts' },
  guests: { bn: 'গেস্ট', en: 'Guests' }, sessions: { bn: 'সেশন / বিটিআরসি', en: 'Sessions / BTRC' },
  gateways: { bn: 'গেটওয়ে', en: 'Gateways' }, media: { bn: 'মিডিয়া হোস্টিং', en: 'Media' }, staff: { bn: 'স্টাফ ও রোল', en: 'Staff & roles' },
  settings: { bn: 'সেটিংস', en: 'Settings' }, audit: { bn: 'অডিট লগ', en: 'Audit log' },
  more: { bn: 'আরও', en: 'More' },
  secOverview: { bn: 'প্ল্যাটফর্ম সারসংক্ষেপ, চার্ট ও সিমুলেটর', en: 'Platform summary, charts and simulator' },
  secOwners: { bn: 'হোস্ট তালিকা ও KYC যাচাই', en: 'Host list and KYC review' },
  secDevices: { bn: 'রাউটার অনুমোদন ও ক্লেইম কোড', en: 'Router approvals and claim codes' },
  secPlans: { bn: 'প্যাক, দাম ও গতি নিয়ন্ত্রণ', en: 'Packs, pricing and speed control' },
  secOrders: { bn: 'সর্বশেষ অর্ডার', en: 'Latest orders' },
  secPayouts: { bn: 'মাসিক শেয়ার সেটেলমেন্ট', en: 'Monthly share settlement' },
  secGuests: { bn: 'নিবন্ধিত গেস্ট', en: 'Registered guests' },
  secSessions: { bn: 'BTRC মেটাডেটা লগ ও ব্লক', en: 'BTRC metadata logs and blocks' },
  secGateways: { bn: 'পেমেন্ট গেটওয়ে চালু/বন্ধ', en: 'Enable/disable payment gateways' },
  secMedia: { bn: 'GitHub রিপো API দিয়ে ইমেজ/ফাইল হোস্টিং — jsDelivr CDN দিয়ে সার্ভ', en: 'Host images/files via the GitHub repo API — served through jsDelivr CDN' },
  ghTitle: { bn: 'GitHub রিপো সেটআপ', en: 'GitHub repository setup' },
  ghHint: { bn: 'রিপো, ব্রাঞ্চ, ফোল্ডার ও API key ডাটাবেইজে (Realtime Database) সেভ হয়। ফাইল আপলোড হয় আপনার নিজের রিপোতে একটি কমিট হিসেবে, সার্ভ হয় jsDelivr CDN দিয়ে।', en: 'Repo, branch, folder and API key are saved in the database (Realtime Database). Files upload to your own repo as a commit and are served via jsDelivr CDN.' },
  ghRepoOwner: { bn: 'রিপো মালিক (username/org)', en: 'Repo owner (username/org)' },
  ghRepoName: { bn: 'রিপো নাম', en: 'Repository name' },
  ghBranch: { bn: 'ব্রাঞ্চ', en: 'Branch' },
  ghBasePath: { bn: 'ফোল্ডার (repo-র ভেতরে)', en: 'Folder (inside the repo)' },
  ghToken: { bn: 'GitHub API key (PAT)', en: 'GitHub API key (PAT)' },
  ghTokenHint: { bn: 'Contents read+write অনুমতিসহ Personal Access Token — খালি রাখলে সেভ করা টোকেনই থাকবে।', en: 'Personal Access Token with Contents read+write — leave blank to keep the saved token.' },
  ghTest: { bn: 'কানেকশন টেস্ট', en: 'Test connection' },
  ghTesting: { bn: 'টেস্ট হচ্ছে…', en: 'Testing…' },
  ghOk: { bn: 'কানেকশন ঠিক আছে — আপলোডের জন্য প্রস্তুত', en: 'Connection OK — ready to upload' },
  ghSave: { bn: 'সেটআপ সেভ', en: 'Save setup' },
  cdnBase: { bn: 'jsDelivr CDN বেজ পাথ', en: 'jsDelivr CDN base path' },
  uploadTitle: { bn: 'ফাইল আপলোড', en: 'Upload files' },
  uploadHint: { bn: 'একাধিক ইমেজ/ফাইল সিলেক্ট বা ড্র্যাগ করুন — সবগুলো এক কমিটে আপলোড হয়।', en: 'Select or drag multiple images/files — all upload in a single commit.' },
  chooseFiles: { bn: 'ফাইল বাছুন', en: 'Choose files' },
  uploadBtn: { bn: 'আপলোড করুন', en: 'Upload' },
  uploading: { bn: 'আপলোড হচ্ছে…', en: 'Uploading…' },
  uploadDone: { bn: 'আপলোড সম্পন্ন — CDN URL তৈরি হয়েছে', en: 'Upload complete — CDN URLs created' },
  uploadFail: { bn: 'আপলোড ব্যর্থ', en: 'Upload failed' },
  filesTitle: { bn: 'হোস্ট করা ফাইল', en: 'Hosted files' },
  noCfg: { bn: 'প্রথমে GitHub রিপো সেটআপ সেভ করুন', en: 'Save the GitHub repo setup first' },
  noFiles: { bn: 'এই ফোল্ডারে এখনো কোনো ফাইল নেই', en: 'No files in this folder yet' },
  deleteFileQ: { bn: 'ফাইলটি GitHub রিপো থেকে ডিলিট হবে?', en: 'Delete this file from the GitHub repo?' },
  fileDeleted: { bn: 'ফাইল ডিলিট হয়েছে', en: 'File deleted' },
  errRepoOwner: { bn: 'রিপো মালিকের নাম ভুল', en: 'Invalid repo owner' },
  errRepoName: { bn: 'রিপো নাম ভুল', en: 'Invalid repository name' },
  errBranch: { bn: 'ব্রাঞ্চ পাওয়া যায়নি', en: 'Branch not found' },
  errToken: { bn: 'টোকেন খুব ছোট/ভুল', en: 'Token too short/invalid' },
  secStaff: { bn: 'স্টাফ যোগ করুন ও কন্ট্রোল দিন', en: 'Add staff and grant controls' },
  secSettings: { bn: 'শেয়ার, সিমুলেশন ও ডেটা', en: 'Share, simulation and data' },
  secAudit: { bn: 'প্যানেলের প্রতিটি পদক্ষেপ', en: 'Every panel action' },
  actions: { bn: 'একশন', en: 'Actions' }, name: { bn: 'নাম', en: 'Name' },
  phone: { bn: 'ফোন', en: 'Phone' }, kyc: { bn: 'KYC', en: 'KYC' },
  nid: { bn: 'NID', en: 'NID' }, locations: { bn: 'লোকেশন', en: 'Locations' },
  date: { bn: 'তারিখ', en: 'Date' }, guest: { bn: 'গেস্ট', en: 'Guest' },
  gateway: { bn: 'গেটওয়ে', en: 'Gateway' }, amount: { bn: 'অ্যামাউন্ট', en: 'Amount' },
  origin: { bn: 'অরিজিন', en: 'Origin' }, status: { bn: 'স্ট্যাটাস', en: 'Status' },
  approve: { bn: 'অনুমোদন', en: 'Approve' }, reject: { bn: 'বাতিল', en: 'Reject' },
  cancel: { bn: 'বাতিল করুন', en: 'Cancel' }, confirm: { bn: 'নিশ্চিত করুন', en: 'Confirm' },
  save: { bn: 'সেভ', en: 'Save' }, saved: { bn: 'সেভ হয়েছে', en: 'Saved' },
  active: { bn: 'সক্রিয়', en: 'Active' }, sort: { bn: 'ক্রম', en: 'Order' },
  totalHosts: { bn: 'মোট হোস্ট', en: 'Total hosts' }, totalLocations: { bn: 'লোকেশন', en: 'Locations' },
  devicesOnline: { bn: 'ডিভাইস অনলাইন', en: 'Devices online' }, pendingShort: { bn: 'অপেক্ষমাণ', en: 'pending' },
  guestsTotal: { bn: 'গেস্ট (মোট)', en: 'Guests (total)' }, nowOnline: { bn: 'এখন অনলাইন', en: 'Online now' },
  kycPending: { bn: 'KYC অপেক্ষমাণ', en: 'KYC pending' },
  monthRevenue: { bn: 'এই মাসের রেভিনিউ', en: 'This month revenue' }, ordersShort: { bn: 'অর্ডার', en: 'orders' },
  revenue7: { bn: 'শেষ ৭ দিনের রেভিনিউ', en: 'Last 7 days revenue' },
  orders14: { bn: 'শেষ ১৪ দিনের অর্ডার', en: 'Last 14 days orders' },
  gatewaySplit: { bn: 'গেটওয়ে অনুযায়ী (এই মাস)', en: 'By gateway (this month)' },
  simulator: { bn: 'ফিল্ড সিমুলেটর', en: 'Field simulator' },
  simulatorDesc: { bn: 'লাইভ গেস্ট ও ট্রাফিক তৈরি করুন — হোস্ট/গেস্ট অ্যাপে সাথে সাথে দেখা যাবে', en: 'Create live guests and traffic — visible instantly in host/guest apps' },
  location: { bn: 'লোকেশন', en: 'Location' },
  simTick: { bn: 'ট্রাফিক টিক', en: 'Traffic tick' }, simJoin: { bn: 'গেস্ট ঢুকুন', en: 'Guest join' },
  simLeave: { bn: 'গেস্ট বের', en: 'Guest leave' }, simDone: { bn: 'হয়েছে', en: 'done' },
  kycVerified: { bn: 'ভেরিফায়েড', en: 'Verified' }, kycSubmitted: { bn: 'সাবমিটেড', en: 'Submitted' },
  kycRejected: { bn: 'বাতিল', en: 'Rejected' }, kycNone: { bn: 'নেই', en: 'None' },
  kycReview: { bn: 'KYC রিভিউ', en: 'KYC review' },
  kycNotePh: { bn: 'নোট (ঐচ্ছিক)', en: 'Note (optional)' },
  payment: { bn: 'পেআউট', en: 'Payout' },
  data: { bn: 'ডেটা', en: 'Data' },
  kycApproved: { bn: 'KYC অনুমোদিত হয়েছে', en: 'KYC approved' },
  kycRejectedMsg: { bn: 'KYC বাতিল করা হয়েছে', en: 'KYC rejected' },
  devOnline: { bn: 'অনলাইন', en: 'Online' }, devOffline: { bn: 'অফলাইন', en: 'Offline' },
  devPending: { bn: 'অপেক্ষমাণ', en: 'Pending' }, devRejected: { bn: 'বাতিল', en: 'Rejected' },
  lastSeen: { bn: 'শেষ দেখা', en: 'Last seen' }, claimCode: { bn: 'ক্লেইম কোড', en: 'Claim code' },
  newDevice: { bn: 'নতুন ডিভাইস', en: 'New device' }, model: { bn: 'মডেল', en: 'Model' },
  hwVersion: { bn: 'HW ভার্সন', en: 'HW version' },
  deviceAdded: { bn: 'নতুন ডিভাইস যোগ হয়েছে — ক্লেইম কোড কপি করুন', en: 'Device added — copy the claim code' },
  copied: { bn: 'কপি হয়েছে', en: 'Copied' }, copy: { bn: 'কপি', en: 'Copy' },
  newPlan: { bn: 'নতুন প্যাক', en: 'New pack' }, planNameBn: { bn: 'নাম (বাংলা)', en: 'Name (BN)' },
  planNameEn: { bn: 'নাম (English)', en: 'Name (EN)' }, priceTaka: { bn: 'দাম (টাকা)', en: 'Price (BDT)' },
  durationMin: { bn: 'মেয়াদ (মিনিট)', en: 'Duration (minutes)' }, downMbps: { bn: 'স্পিড ↓ Mbps', en: 'Speed ↓ Mbps' },
  upMbps: { bn: 'স্পিড ↑ Mbps', en: 'Speed ↑ Mbps' },
  dataCapGb: { bn: 'ডেটা ক্যাপ GB (খালি = আনলিমিটেড)', en: 'Data cap GB (blank = unlimited)' },
  deviceLimit: { bn: 'ডিভাইস লিমিট', en: 'Device limit' }, create: { bn: 'তৈরি করুন', en: 'Create' },
  delete: { bn: 'মুছুন', en: 'Delete' }, edit: { bn: 'এডিট', en: 'Edit' },
  deletePlanQ: { bn: 'প্যাকটি মুছে ফেলবেন?', en: 'Delete this pack?' },
  deletePlanWarn: { bn: 'ব্যবহার হচ্ছে হলে নিষ্ক্রিয় করা হবে।', en: 'If in use it will be deactivated instead.' },
  planInUse: { bn: 'ব্যবহার হচ্ছে — নিষ্ক্রিয় করা হয়েছে', en: 'In use — deactivated instead' },
  planDeleted: { bn: 'প্যাক মুছে ফেলা হয়েছে', en: 'Pack deleted' },
  paid: { bn: 'পেমেন্ট হয়েছে', en: 'Paid' }, pendingPay: { bn: 'অপেক্ষমাণ', en: 'Pending' },
  failed: { bn: 'ব্যর্থ', en: 'Failed' },
  allStatus: { bn: 'সব স্ট্যাটাস', en: 'All statuses' },
  runPayout: { bn: 'এই মাসের পেআউট চালান', en: 'Run this month payouts' },
  runPayoutQ: { bn: 'পেআউট চালানো হবে?', en: 'Run payouts?' },
  runPayoutWarn: { bn: 'KYC ভেরিফায়েড হোস্টদের চলমান মাসের শেয়ার পাঠানো হবে।', en: 'Verified hosts will receive their share for the selected month.' },
  payoutsSent: { bn: 'টি পেআউট পাঠানো হয়েছে', en: ' payouts sent' },
  payoutNote: { bn: 'KYC verified না হলে পেআউট বাদ যায়; পরের রানে আবার চেষ্টা হয়।', en: 'Payouts skip non-verified KYC; retried on the next run.' },
  // withdrawal requests (owner wallet)
  withdrawals: { bn: 'উইথড্র রিকোয়েস্ট', en: 'Withdrawal requests' },
  secWithdrawals: { bn: 'হোস্টদের উইথড্র আবেদন — টাকা আবেদনের সময়ই কাটা হয়; অনুমোদন করলে পাঠানো হয়, বাতিল করলে টাকা অটোমেটিক প্রোফাইলে ফিরে যায়।', en: 'Host withdrawal requests — money was debited at apply time; approving sends it, rejecting returns it to the profile automatically.' },
  wdQueue: { bn: 'অপেক্ষমাণ আবেদন', en: 'Pending requests' },
  wdHistory: { bn: 'সিদ্ধান্ত হয়েছে', en: 'Decided' },
  wd_none: { bn: 'কোনো উইথড্র রিকোয়েস্ট নেই', en: 'No withdrawal requests' },
  wd_pending: { bn: 'অপেক্ষমাণ', en: 'Pending' },
  wd_approved: { bn: 'সফল', en: 'Successful' },
  wd_rejected: { bn: 'বাতিল', en: 'Rejected' },
  wd_cancelled: { bn: 'বাতিল (হোস্ট)', en: 'Cancelled (host)' },
  wdRef: { bn: 'রেফ', en: 'Ref' },
  wdNotePh: { bn: 'নোট (ঐচ্ছিক — বাতিল করলে হোস্ট দেখবে)', en: 'Note (optional — shown to the host on reject)' },
  wdApproveQ: { bn: 'উইথড্র অনুমোদন করবেন?', en: 'Approve this withdrawal?' },
  wdApproveWarn: { bn: 'টাকা সফল হিসেবে চিহ্নিত হবে এবং হোস্টকে নোটিফিকেশন যাবে। ব্যালেন্স আবেদনের সময়ই কাটা হয়েছে।', en: 'The request is marked successful and the host is notified. The balance was already debited at apply time.' },
  wdRejectQ: { bn: 'উইথড্র বাতিল করবেন?', en: 'Reject this withdrawal?' },
  wdRejectWarn: { bn: 'টাকা অটোমেটিক হোস্টের ব্যালেন্সে (প্রোফাইলে) ফিরে যাবে এবং নোটিফিকেশন যাবে।', en: 'The money returns to the host balance (profile) automatically and they are notified.' },
  wdApproved: { bn: 'উইথড্র সফল হয়েছে', en: 'Withdrawal approved' },
  wdRejected: { bn: 'উইথড্র বাতিল — টাকা ফেরত দেওয়া হয়েছে', en: 'Withdrawal rejected — money refunded' },
  balance: { bn: 'ব্যালেন্স', en: 'Balance' },
  decidedBy: { bn: 'সিদ্ধান্ত', en: 'Decided' },
  payDraft: { bn: 'ড্রাফট', en: 'Draft' }, payPaid: { bn: 'পাঠানো', en: 'Paid' },
  gross: { bn: 'গ্রস', en: 'Gross' }, share: { bn: 'শেয়ার', en: 'Share' },
  months6: { bn: 'মোট (৬ মাস)', en: 'Totals (6 months)' },
  memberSince: { bn: 'মেম্বার সিন', en: 'Member since' }, currentPack: { bn: 'চলমান প্যাক', en: 'Current pack' },
  lastOrder: { bn: 'শেষ অর্ডার', en: 'Last order' },
  sessionLogs: { bn: 'সেশন লগ', en: 'Session logs' }, blocks: { bn: 'ব্লক তালিকা', en: 'Blocks' },
  natPort: { bn: 'NAT পোর্ট', en: 'NAT port' }, start: { bn: 'শুরু', en: 'Start' },
  end: { bn: 'শেষ', en: 'End' }, reason: { bn: 'কারণ', en: 'Reason' },
  hours: { bn: 'মেয়াদ (ঘণ্টা)', en: 'Duration (h)' }, expires: { bn: 'মেয়াদোত্তি', en: 'Expires' },
  closeSession: { bn: 'সেশন বন্ধ', en: 'Terminate' },
  closeSessionQ: { bn: 'এই সেশনটি বন্ধ করবেন?', en: 'Terminate this session?' },
  closeSessionWarn: { bn: 'গেস্ট সাথে সাথে ইন্টারনেট হারাবে।', en: 'The guest will lose internet immediately.' },
  sessionClosed: { bn: 'সেশন বন্ধ হয়েছে', en: 'Session terminated' },
  privacyNote: { bn: 'শুধু মেটাডেটা সংরক্ষিত (১ বছর) — URL/কনটেন্ট লগ করা হয় না।', en: 'Only metadata is retained (1 year) — URLs/content are never logged.' },
  simLive: { bn: 'লাইভ সিমুলেশন (অটো)', en: 'Live simulation (auto)' },
  simLiveHint: { bn: 'গেস্ট যোগ-বিয়োগ, ট্রাফিক ও নতুন অর্ডার স্বয়ংক্রিয়ভাবে চলবে', en: 'Guest joins/leaves, traffic and new orders run automatically' },
  shareBps: { bn: 'হোস্ট শেয়ার (bps)', en: 'Host share (bps)' },
  // ---- master system settings (Admin → Settings controls ALL of these) ----
  setBrand: { bn: 'ব্র্যান্ড ও সাপোর্ট', en: 'Brand & support' },
  setBrandHint: { bn: 'পোর্টাল হেডার, ফুটার ও সাপোর্ট কার্ডে সাথে সাথে প্রযোজ্য হবে', en: 'Applies live to the portal header, footer and support cards' },
  brandName: { bn: 'ব্র্যান্ড নাম', en: 'Brand name' },
  supportPhone: { bn: 'সাপোর্ট ফোন', en: 'Support phone' },
  supportEmail: { bn: 'সাপোর্ট ইমেইল', en: 'Support email' },
  setPortal: { bn: 'পোর্টাল ও OTP', en: 'Portal & OTP' },
  portalLang: { bn: 'পোর্টালের ডিফল্ট ভাষা', en: 'Portal default language' },
  otpTtl: { bn: 'OTP মেয়াদ (সেকেন্ড)', en: 'OTP validity (seconds)' },
  otpMax: { bn: 'OTP সর্বোচ্চ চেষ্টা', en: 'OTP max attempts' },
  maintenance: { bn: 'মেইনটেনেন্স মোড (পোর্টাল বন্ধ)', en: 'Maintenance mode (pause portal)' },
  maintenanceHint: { bn: 'চালু থাকলে পোর্টাল নতুন লগইন বন্ধ রাখবে ও রক্ষণাবেক্ষণের নোটিশ দেবে', en: 'When ON the portal pauses new logons and shows a maintenance notice' },
  setAccess: { bn: 'রেজিস্ট্রেশন', en: 'Registration' },
  ownerSignup: { bn: 'নতুন হোস্ট রেজিস্ট্রেশন', en: 'New host registration' },
  guestSignup: { bn: 'নতুন গেস্ট রেজিস্ট্রেশন', en: 'New guest registration' },
  signupHint: { bn: 'বন্ধ থাকলে পুরনো ইউজাররা লগইন করতে পারবে — শুধু নতুন অ্যাকাউন্ট আটকাবে', en: 'When OFF existing users can still log in — only new accounts pause' },
  setWallet: { bn: 'ওয়ালেট ও উইথড্র', en: 'Wallet & withdrawals' },
  minWithdraw: { bn: 'সর্বনিম্ন উইথড্র (৳)', en: 'Minimum withdrawal (৳)' },
  setAuto: { bn: 'অটোমেশন (ইঞ্জিন)', en: 'Automation (engine)' },
  autoKyc: { bn: 'KYC অটো-ভেরিফিকেশন', en: 'Auto-verify KYC' },
  autoKycHint: { bn: 'জমা দেওয়া KYC স্বয়ংক্রিয়ভাবে যাচাই হবে', en: 'Submitted KYC is verified automatically' },
  autoPayoutSet: { bn: 'মাসিক আয় অটো-পেআউট', en: 'Monthly payout automation' },
  autoPayoutHint: { bn: 'গত মাসের ড্রাফট আয় ১ তারিখে স্বয়ংক্রিয়ভাবে পরিশোধ হবে', en: 'Past-month draft earnings pay out automatically on the 1st' },
  setAnnounce: { bn: 'ঘোষণা ও নোটিশ', en: 'Announcements & notices' },
  setAnnounceHint: { bn: 'পোর্টাল নোটিশ, মেইনটেনেন্স বার্তা ও ল্যান্ডিং ব্যানার — খালি রাখলে দেখানো হবে না', en: 'Portal notice, maintenance message and landing banner — leave empty to hide' },
  portalNoticeBn: { bn: 'পোর্টাল নোটিশ (বাংলা)', en: 'Portal notice (Bangla)' },
  portalNoticeEn: { bn: 'পোর্টাল নোটিশ (English)', en: 'Portal notice (English)' },
  maintNoteBn: { bn: 'মেইনটেনেন্স বার্তা (বাংলা)', en: 'Maintenance message (Bangla)' },
  maintNoteEn: { bn: 'মেইনটেনেন্স বার্তা (English)', en: 'Maintenance message (English)' },
  landingBannerBn: { bn: 'ল্যান্ডিং ব্যানার (বাংলা)', en: 'Landing banner (Bangla)' },
  landingBannerEn: { bn: 'ল্যান্ডিং ব্যানার (English)', en: 'Landing banner (English)' },
  setLimits: { bn: 'লিমিট ও সিকিউরিটি', en: 'Limits & security' },
  maxLocPerOwner: { bn: 'সর্বোচ্চ রাউটার/হোস্ট', en: 'Max routers / host' },
  kycReviewMin: { bn: 'KYC অটো-যাচাই সময় (মিনিট)', en: 'KYC auto-review window (min)' },
  sessionIdleMin: { bn: 'পোর্টাল টোকেন মেয়াদ (মিনিট)', en: 'Portal token lifetime (min)' },
  maxOtpPerHour: { bn: 'OTP সর্বোচ্চ/ঘণ্টা/ফোন', en: 'OTP max per hour / phone' },
  broadcast: { bn: 'সব হোস্টকে ঘোষণা পাঠান', en: 'Broadcast to all hosts' },
  broadcastHint: { bn: 'বার্তাটি সব হোস্টের নোটিফিকেশন ফিডে চলে যাবে', en: 'The message is pushed to every host\u2019s notification feed' },
  broadcastBn: { bn: 'বার্তা (বাংলা)', en: 'Message (Bangla)' },
  broadcastEn: { bn: 'বার্তা (English)', en: 'Message (English)' },
  sendBroadcast: { bn: 'পাঠান', en: 'Send' },
  broadcastSent: { bn: 'ঘোষণা পাঠানো হয়েছে', en: 'Broadcast sent' },
  errBroadcast: { bn: 'অন্তত একটি ভাষায় বার্তা লিখুন (৩ অক্ষর)', en: 'Write the message in at least one language (3 chars)' },
  savedSys: { bn: 'সেটিংস সংরক্ষিত — সব অ্যাপে সাথে সাথে প্রযোজ্য', en: 'Settings saved — applied live to every app' },
  earlyAccess: { bn: 'Early access তালিকা', en: 'Early access list' },
  empty: { bn: 'কিছু নেই', en: 'Nothing yet' },
  defaultHint: { bn: 'ডিফল্ট: admin / admin123 · স্টাফ নমুনা: staff1 / staff123', en: 'Default: admin / admin123 · sample staff: staff1 / staff123' },
  invalidCreds: { bn: 'ভুল ইউজারনেম বা পাসওয়ার্ড', en: 'Invalid username or password' },
  suspendedAc: { bn: 'অ্যাকাউন্ট সাসপেন্ডেড', en: 'Account suspended' },
  resetDemo: { bn: 'ডেমো ডেটা রিসেট', en: 'Reset demo data' },
  resetDemoQ: { bn: 'সব ডেমো ডেটা রিসেট হবে?', en: 'Reset all demo data?' },
  resetDemoWarn: { bn: 'সব লোকাল ডেটা মুছে ফ্রেশ সিড আসবে এবং সব সেশন শেষ হবে।', en: 'All local data is replaced with a fresh seed and every session ends.' },
  resetIn: { bn: 'সেকেন্ড অপেক্ষা করুন…', en: 'seconds…' },
  resetDone: { bn: 'ডেমো ডেটা রিসেট হয়েছে', en: 'Demo data reset' },
  exportData: { bn: 'ডেটা এক্সপোর্ট (JSON)', en: 'Export data (JSON)' },
  // staff section
  staffTitle: { bn: 'স্টাফ ও রোল বেইজড কন্ট্রোল', en: 'Staff and role-based control' },
  addStaff: { bn: 'নতুন স্টাফ', en: 'New staff' },
  role: { bn: 'রোল', en: 'Role' }, roleMaster: { bn: 'মাস্টার অ্যাডমিন', en: 'Master admin' },
  roleStaff: { bn: 'স্টাফ', en: 'Staff' },
  permissions: { bn: 'অনুমতিসমূহ', en: 'Permissions' },
  permsHint: { bn: 'মাস্টার অ্যাডমিন সব অনুমতি পান; স্টাফকে নিচের সুইচ দিয়ে নির্দিষ্ট কন্ট্রোল দিন।', en: 'Master admin gets everything; grant specific controls to staff below.' },
  passwordSet: { bn: 'পাসওয়ার্ড সেট (কমপক্ষে ৬ অক্ষর)', en: 'Set password (min 6 chars)' },
  newPassword: { bn: 'নতুন পাসওয়ার্ড (খালি = অপরিবর্তন)', en: 'New password (blank = unchanged)' },
  suspend: { bn: 'সাসপেন্ড', en: 'Suspend' }, activate: { bn: 'সক্রিয় করুন', en: 'Activate' },
  staffCreated: { bn: 'স্টাফ যোগ হয়েছে', en: 'Staff added' },
  staffUpdated: { bn: 'স্টাফ আপডেট হয়েছে', en: 'Staff updated' },
  staffDeleted: { bn: 'স্টাফ মুছে ফেলা হয়েছে', en: 'Staff removed' },
  deleteStaffQ: { bn: 'স্টাফকে মুছে ফেলবেন?', en: 'Remove this staff?' },
  lastLogin: { bn: 'শেষ লগইন', en: 'Last login' },
  usernameStaff: { bn: 'ইউজারনেম', en: 'Username' },
  masterAdmin: { bn: 'মাস্টার', en: 'Master' },
  errUsername: { bn: 'ইউজারনেম কমপক্ষে ৩ অক্ষর', en: 'Username too short' },
  errName: { bn: 'নাম কমপক্ষে ২ অক্ষর', en: 'Name too short' },
  errPassword: { bn: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষর', en: 'Password too short' },
  errTaken: { bn: 'ইউজারনেম আগে থেকেই আছে', en: 'Username already taken' },
  errGeneric: { bn: 'সমস্যা হয়েছে — আবার চেষ্টা করুন', en: 'Something went wrong — try again' },
}

// ------------------------------------------------------------
// nav
// ------------------------------------------------------------
const NAV: { key: SecKey; icon: any; label: string; perm: string }[] = [
  { key: 'overview', icon: LayoutDashboard, label: 'overview', perm: 'overview' },
  { key: 'owners', icon: Users, label: 'owners', perm: 'owners.view' },
  { key: 'devices', icon: Router, label: 'devices', perm: 'devices.manage' },
  { key: 'plans', icon: Ticket, label: 'plans', perm: 'plans.manage' },
  { key: 'orders', icon: Receipt, label: 'orders', perm: 'orders.view' },
  { key: 'payouts', icon: Wallet, label: 'payouts', perm: 'payouts.manage' },
  { key: 'withdrawals', icon: Banknote, label: 'withdrawals', perm: 'payouts.manage' },
  { key: 'guests', icon: UserCircle, label: 'guests', perm: 'users.view' },
  { key: 'sessions', icon: ScrollText, label: 'sessions', perm: 'sessions.view' },
  { key: 'gateways', icon: CreditCard, label: 'gateways', perm: 'gateways.manage' },
  { key: 'media', icon: CloudUpload, label: 'media', perm: 'media.manage' },
  { key: 'staff', icon: UserCog, label: 'staff', perm: 'staff.manage' },
  { key: 'settings', icon: Settings, label: 'settings', perm: 'settings.manage' },
  { key: 'audit', icon: KeyRound, label: 'audit', perm: 'audit.view' },
]

const SCROLL = 'hd-scroll'

// ------------------------------------------------------------
// shared small components
// ------------------------------------------------------------
function ScrollTable({ children, maxH = 'max-h-96' }: { children: React.ReactNode; maxH?: string }) {
  return <div className={`${SCROLL} ${maxH} overflow-y-auto overflow-x-auto rounded-xl border border-stone-200 bg-white`}>{children}</div>
}
function TH({ cols }: { cols: string[] }) {
  return (
    <TableHeader className="sticky top-0 z-10 bg-stone-50">
      <TableRow className="hover:bg-transparent">
        {cols.map((c, i) => <TableHead key={i} className="text-stone-500">{c}</TableHead>)}
      </TableRow>
    </TableHeader>
  )
}
function EmptyRow({ span, t }: { span: number; t: TFn }) {
  return <TableRow><TableCell colSpan={span} className="py-8 text-center text-sm text-stone-400">{t('empty')}</TableCell></TableRow>
}
function SkelRows({ n = 6 }: { n?: number }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: n }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
    </div>
  )
}
function ErrBox({ msg, onRetry, t }: { msg?: string; onRetry: () => void; t: TFn }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
      <div className="flex items-center gap-2 text-sm text-red-700"><AlertTriangle className="size-4 shrink-0" />{msg || t('errorNet')}</div>
      <Button size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-100 hover:text-red-800" onClick={onRetry}>{t('retry')}</Button>
    </div>
  )
}
function Kpi({ label, value, sub, icon, chip, live }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode; chip?: React.ReactNode; live?: boolean
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-stone-500">{label}</span>
        {icon && <span className="text-stone-300">{icon}</span>}
      </div>
      <div className="mt-1 flex items-center gap-2">
        {live && (
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
          </span>
        )}
        <span className="text-2xl font-bold tracking-tight text-stone-900">{value}</span>
        {chip}
      </div>
      {sub && <div className="mt-0.5 text-xs text-stone-400">{sub}</div>}
    </div>
  )
}
function KycBadge({ s, t }: { s: string; t: TFn }) {
  const key = s === 'verified' ? 'kycVerified' : s === 'submitted' ? 'kycSubmitted' : s === 'rejected' ? 'kycRejected' : 'kycNone'
  const cls = s === 'verified' ? BD_OK : s === 'submitted' ? BD_WARN : s === 'rejected' ? BD_NO : BD_MUT
  return <Badge variant="outline" className={cls}>{t(key)}</Badge>
}
function DevBadge({ s, t }: { s: string; t: TFn }) {
  const key = s === 'online' ? 'devOnline' : s === 'offline' ? 'devOffline' : s === 'pending' ? 'devPending' : 'devRejected'
  const cls = s === 'online' ? BD_OK : s === 'pending' ? BD_WARN : s === 'rejected' ? BD_NO : BD_MUT
  return <Badge variant="outline" className={cls}>{t(key)}</Badge>
}
function OrderBadge({ s, t }: { s: string; t: TFn }) {
  if (s === 'paid') return <Badge variant="outline" className={BD_OK}>{t('paid')}</Badge>
  if (s === 'failed') return <Badge variant="outline" className={BD_NO}>{t('failed')}</Badge>
  return <Badge variant="outline" className={BD_WARN}>{t('pendingPay')}</Badge>
}
function PayBadge({ s, t }: { s: string; t: TFn }) {
  if (s === 'paid') return <Badge variant="outline" className={BD_OK}>{t('payPaid')}</Badge>
  if (s === 'pending') return <Badge variant="outline" className={BD_WARN}>{t('pendingPay')}</Badge>
  return <Badge variant="outline" className={BD_MUT}>{t('payDraft')}</Badge>
}
function SectionHead({ title, desc, right }: { title: string; desc?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-stone-900">{title}</h1>
        {desc && <p className="mt-0.5 text-sm text-stone-500">{desc}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  )
}
function Fld({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-stone-600">{label}</Label>
      {children}
    </div>
  )
}
function Note({ icon, tone, children }: { icon: React.ReactNode; tone: 'amber' | 'stone'; children: React.ReactNode }) {
  const cls = tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-stone-200 bg-stone-50 text-stone-600'
  return <div className={`flex items-start gap-2 rounded-xl border px-4 py-2.5 text-sm ${cls}`}>{icon}<span>{children}</span></div>
}

/** labeled settings row with an instant-save switch (module-level — react-hooks/static-components) */
function RowSwitch({ on, onToggle, title, hint }: { on: boolean; onToggle: (v: boolean) => void; title: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-stone-800">{title}</div>
        {hint && <div className="text-xs text-stone-400">{hint}</div>}
      </div>
      <Switch checked={on} onCheckedChange={onToggle} />
    </div>
  )
}

const GW_LABEL: Record<string, string> = {
  bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', upay: 'Upay', tap: 'Tap',
  'ok-wallet': 'OK Wallet', marcent: 'Marcent', 'pathao-pay': 'Pathao Pay', mcash: 'mCash',
  cellfin: 'CellFin', sslcommerz: 'SSLCommerz', mock: 'Express Pay',
}

// ------------------------------------------------------------
// login
// ------------------------------------------------------------
function LoginView({ t, lang, onLang, onDone }: { t: TFn; lang: Lang; onLang: (l: Lang) => void; onDone: (me: Me) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errMsg, setErrMsg] = useState('')

  async function submit() {
    if (busy || !username || !password) return
    setBusy(true)
    setErrMsg('')
    const r = await api('/api/admin/login', 'POST', { username: username.trim(), password })
    setBusy(false)
    const u = r.body?.user
    if (r.ok && u) { onDone(u as Me); return }
    setErrMsg(r.body?.message === 'account_suspended' ? t('suspendedAc') : t('invalidCreds'))
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-stone-100 px-4">
      <Card className="w-full max-w-sm rounded-2xl border-stone-200 shadow-sm">
        <CardHeader className="pb-2 text-center">
          <div className="mb-1 text-xs font-bold tracking-[0.2em] text-rose-500">{'///HOTSPOT LAGBE'}</div>
          <CardTitle className="flex items-center justify-center gap-2 text-lg font-bold text-stone-900">
            <ShieldCheck className="size-5 text-teal-700" />{t('panel')}
          </CardTitle>
          <CardDescription className="text-xs">{t('internal')} · {t('connected')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
            <Fld label={t('username')}>
              <Input id="ad-user" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" className={INP} />
            </Fld>
            <Fld label={t('password')}>
              <Input id="ad-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={INP} />
            </Fld>
            {errMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertTriangle className="size-4 shrink-0" />{errMsg}
              </div>
            )}
            <Button type="submit" className={`w-full ${BTN_DARK}`} disabled={busy || !username || !password}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}{t('login')}
            </Button>
            <p className="text-center text-[11px] leading-relaxed text-stone-400">{t('defaultHint')}</p>
          </form>
        </CardContent>
      </Card>
      <button
        onClick={() => onLang(lang === 'bn' ? 'en' : 'bn')}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 hover:border-teal-600 hover:text-teal-700"
      >
        <Languages className="size-3.5" />{lang === 'bn' ? 'English' : 'বাংলা'}
      </button>
    </div>
  )
}

// ------------------------------------------------------------
// Overview (KPIs + Chart.js charts + simulator)
// ------------------------------------------------------------
function OverviewView({ t, lang, rev, canSim }: { t: TFn; lang: Lang; rev: number; canSim: boolean }) {
  const [ov, setOv] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [locs, setLocs] = useState<LocOption[]>([])
  const [simLoc, setSimLoc] = useState('')
  const [simBusy, setSimBusy] = useState(false)
  const [simMsg, setSimMsg] = useState('')

  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setErr(false) }
    setBusy(true)
    const r = await api('/api/admin/overview')
    const rl = await api('/api/admin/locations')
    setBusy(false)
    if (r.ok && r.body?.overview) { setOv(r.body.overview); setErr(false) }
    else if (r.status !== 401 && !silent) setErr(true)
    if (rl.ok && rl.body?.locations) {
      setLocs(rl.body.locations as LocOption[])
      setSimLoc(cur => cur || (rl.body.locations[0]?.id ?? ''))
    }
    if (!silent) setLoading(false)
  }, [])

  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])
  // live auto-refresh every 15s
  useEffect(() => {
    const iv = setInterval(() => load(true), 15000)
    return () => clearInterval(iv)
  }, [load])

  async function sim(action: 'tick' | 'join' | 'leave') {
    if (simBusy || !simLoc) return
    setSimBusy(true)
    setSimMsg('')
    const r = await api('/api/admin/simulator', 'POST', { locationId: simLoc, action })
    setSimBusy(false)
    if (r.ok) {
      const extra = r.body?.guestRef ? ` · ${t('guest')} ${r.body.guestRef}` : ''
      setSimMsg(`${t('simDone')}${extra}`)
      load(true)
    } else {
      setSimMsg(r.body?.message || t('errorNet'))
    }
  }

  const bn = lang === 'bn'
  const rev7Data = useMemo(() => ({
    labels: ov?.last7.map(d => d.day) ?? [],
    datasets: [{
      label: t('monthRevenue'),
      data: ov?.last7.map(d => d.revenue / 100) ?? [],
      backgroundColor: HD_COLORS.rose,
      borderRadius: 6,
      maxBarThickness: 34,
    }],
  }), [ov, t])

  const orders14Data = useMemo(() => ({
    labels: ov?.last14.map(d => d.day) ?? [],
    datasets: [{
      label: t('ordersShort'),
      data: ov?.last14.map(d => d.orders) ?? [],
      borderColor: HD_COLORS.teal,
      backgroundColor: 'rgba(13,148,136,0.12)',
      fill: true,
      tension: 0.35,
      pointRadius: 2,
      borderWidth: 2,
    }],
  }), [ov, t])

  const gwData = useMemo(() => ({
    labels: ov?.gateways.map(g => GW_LABEL[g.gateway] ?? g.gateway) ?? [],
    datasets: [{
      data: ov?.gateways.map(g => g.revenuePoisha / 100) ?? [],
      backgroundColor: [HD_COLORS.rose, HD_COLORS.amber, HD_COLORS.violet, HD_COLORS.teal, HD_COLORS.orange, HD_COLORS.stone, HD_COLORS.lime],
      borderWidth: 0,
    }],
  }), [ov])

  const rev7Opts = useMemo(() => hdChartOptions(lang, v => '৳' + Math.round(v)), [lang])
  const orders14Opts = useMemo(() => hdChartOptions(lang), [lang])
  const gwOpts = useMemo(() => ({
    responsive: true, maintainAspectRatio: false, cutout: '62%',
    animation: { animateRotate: false, duration: 300 },
    plugins: {
      legend: { position: 'bottom' as const, labels: { color: '#57534e', boxWidth: 12, font: { size: 11 } } },
      tooltip: {
        backgroundColor: 'rgba(28,25,23,0.94)', padding: 10, cornerRadius: 10,
        callbacks: {
          label: (ctx: any) => ` ${bnNum2(ctx.parsed, bn)} ৳`,
          title: (items: any[]) => items.map(i => (bn ? bnNum(String(i.label)) : String(i.label))),
        },
      },
    },
  }), [bn])

  return (
    <div>
      <SectionHead
        title={t('overview')}
        desc={t('secOverview')}
        right={<RefreshBtn onClick={() => load()} busy={busy} t={t} />}
      />
      {err && <div className="mb-4"><ErrBox onRetry={() => load()} t={t} /></div>}
      {loading && !ov ? (
        <SkelRows n={8} />
      ) : ov ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label={t('totalHosts')} value={bnNum(ov.owners)} icon={<Users className="size-4" />} />
            <Kpi label={t('totalLocations')} value={bnNum(ov.locations)} icon={<Router className="size-4" />} />
            <Kpi label={t('devicesOnline')} value={bnNum(ov.devicesOnline)} icon={<Router className="size-4" />} sub={`+ ${bnNum(ov.devicesPending)} ${t('pendingShort')}`} live={ov.devicesOnline > 0} />
            <Kpi label={t('guestsTotal')} value={bnNum(ov.guests)} icon={<UserCircle className="size-4" />} sub={`${t('nowOnline')}: ${bnNum(ov.guestsOnline)}`} live={ov.guestsOnline > 0} />
            <Kpi label={t('monthRevenue')} value={money(ov.monthRevenuePoisha, bn)} icon={<Wallet className="size-4" />} />
            <Kpi label={t('ordersShort')} value={bnNum(ov.monthOrders)} icon={<Receipt className="size-4" />} sub={t('monthRevenue')} />
            <Kpi label={t('kycPending')} value={bnNum(ov.kycPending)} icon={<ShieldCheck className="size-4" />} chip={ov.kycPending > 0 ? <Badge variant="outline" className={BD_WARN}>{t('pendingShort')}</Badge> : undefined} />
            <Kpi label={t('nowOnline')} value={bnNum(ov.guestsOnline)} icon={<Play className="size-4" />} live={ov.guestsOnline > 0} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className={CARD}>
              <CardHeader className="pb-0"><CardTitle className={CARD_T}>{t('revenue7')}</CardTitle></CardHeader>
              <CardContent className="pt-3">
                <HDChart config={{ type: 'bar', data: rev7Data, options: rev7Opts as any }} height={220} ariaLabel={t('revenue7')} />
              </CardContent>
            </Card>
            <Card className={CARD}>
              <CardHeader className="pb-0"><CardTitle className={CARD_T}>{t('gatewaySplit')}</CardTitle></CardHeader>
              <CardContent className="pt-3">
                {ov.gateways.length > 0 ? (
                  <HDChart config={{ type: 'doughnut', data: gwData, options: gwOpts as any }} height={220} ariaLabel={t('gatewaySplit')} />
                ) : (
                  <div className="flex h-[220px] items-center justify-center text-sm text-stone-400">{t('empty')}</div>
                )}
              </CardContent>
            </Card>
            <Card className={CARD}>
              <CardHeader className="pb-0"><CardTitle className={CARD_T}>{t('orders14')}</CardTitle></CardHeader>
              <CardContent className="pt-3">
                <HDChart config={{ type: 'line', data: orders14Data, options: orders14Opts as any }} height={200} ariaLabel={t('orders14')} />
              </CardContent>
            </Card>

            {/* simulator */}
            {canSim && (
            <Card className={CARD}>
              <CardHeader className="pb-2">
                <CardTitle className={`${CARD_T} flex items-center gap-2`}><Play className="size-4 text-teal-700" />{t('simulator')}</CardTitle>
                <CardDescription className="text-xs">{t('simulatorDesc')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={simLoc} onValueChange={setSimLoc}>
                  <SelectTrigger className={`w-full ${INP}`}><SelectValue placeholder={t('location')} /></SelectTrigger>
                  <SelectContent>
                    {locs.map(l => <SelectItem key={l.id} value={l.id}>{l.name} — {l.ownerName}</SelectItem>)}
                  </SelectContent>
                </Select>
                <div className="grid grid-cols-3 gap-2">
                  <Button size="sm" className={BTN_DARK} onClick={() => sim('join')} disabled={simBusy}><Plus className="size-4" />{t('simJoin')}</Button>
                  <Button size="sm" variant="outline" className={B_OUT} onClick={() => sim('tick')} disabled={simBusy}><RefreshCw className={`size-4 ${simBusy ? 'animate-spin' : ''}`} />{t('simTick')}</Button>
                  <Button size="sm" variant="outline" className="border-stone-300 text-stone-600 hover:bg-stone-50" onClick={() => sim('leave')} disabled={simBusy}><CircleStop className="size-4" />{t('simLeave')}</Button>
                </div>
                {simMsg && <p className="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600">{simMsg}</p>}
              </CardContent>
            </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function bnNum2(v: number, bn: boolean) { return bn ? bnNum(String(v)) : String(v) }
function RefreshBtn({ onClick, busy, t }: { onClick: () => void; busy?: boolean; t: TFn }) {
  return (
    <Button variant="outline" size="sm" className={B_OUT} onClick={onClick} disabled={busy}>
      <RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} />{t('refresh')}
    </Button>
  )
}

const CARD = 'rounded-2xl border-stone-200 shadow-sm'
const CARD_T = 'text-sm font-semibold text-stone-700'

// ------------------------------------------------------------
// Owners + KYC
// ------------------------------------------------------------
function OwnersView({ t, lang, rev, canKyc }: { t: TFn; lang: Lang; rev: number; canKyc: boolean }) {
  const [owners, setOwners] = useState<OwnerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [sel, setSel] = useState<OwnerRow | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/owners')
    if (r.ok && r.body?.owners) { setOwners(r.body.owners); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  async function decide(decision: 'verified' | 'rejected') {
    if (!sel || busy) return
    setBusy(true)
    const r = await api(`/api/admin/owners/${sel.id}/kyc`, 'POST', { decision, note: note || undefined })
    setBusy(false)
    if (r.ok) {
      toast({ title: decision === 'verified' ? t('kycApproved') : t('kycRejectedMsg') })
      setSel(null); setNote('')
      load()
    } else {
      toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
    }
  }

  return (
    <div>
      <SectionHead title={t('owners')} desc={t('secOwners')} right={<RefreshBtn onClick={load} t={t} />} />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && owners.length === 0 ? <SkelRows /> : (
        <div className="space-y-3">
          {owners.map(o => (
            <div key={o.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-stone-900">{o.fullName || '—'}</span>
                    <KycBadge s={o.kycStatus} t={t} />
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">{bnNum(o.phone)} · {t('memberSince')} {dt(o.memberSince, bn)}</div>
                  <div className="mt-1 text-xs text-stone-500">{t('locations')}: {o.locations.map(l => l.name).join(', ') || '—'}</div>
                  {o.payoutMethod && (
                    <div className="mt-1 text-xs text-stone-500">{t('payment')}: {o.payoutMethod === 'nagad' ? 'Nagad' : 'bKash'} · {bnNum(o.payoutNumber ?? '')}</div>
                  )}
                  {o.kycNote && <div className="mt-1 text-xs text-red-600">{o.kycNote}</div>}
                </div>
                {canKyc && o.kycStatus !== 'verified' && (
                  <Button size="sm" className={BTN_DARK} onClick={() => { setSel(o); setNote('') }}>
                    <ShieldCheck className="size-4" />{t('kycReview')}
                  </Button>
                )}
              </div>
            </div>
          ))}
          {owners.length === 0 && <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('empty')}</div>}
        </div>
      )}

      <Dialog open={!!sel} onOpenChange={(v) => { if (!v) setSel(null) }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ShieldCheck className="size-5 text-teal-700" />{t('kycReview')}</DialogTitle>
            <DialogDescription>
              {sel?.fullName || '—'} · {sel ? bnNum(sel.phone) : ''}<br />
              NID: {sel?.nid ? bnNum(sel.nid) : '—'} · {sel?.payoutMethod === 'nagad' ? 'Nagad' : 'bKash'}: {sel?.payoutNumber ? bnNum(sel.payoutNumber) : '—'}
            </DialogDescription>
          </DialogHeader>
          <Fld label={t('kycNotePh')}>
            <Input value={note} onChange={(e) => setNote(e.target.value)} className={INP} />
          </Fld>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className={`flex-1 ${BTN_NO}`} onClick={() => decide('rejected')} disabled={busy}>
              <ShieldX className="size-4" />{t('reject')}
            </Button>
            <Button className={`flex-1 ${BTN_OK}`} onClick={() => decide('verified')} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}{t('approve')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ------------------------------------------------------------
// Devices
// ------------------------------------------------------------
function DevicesView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [devices, setDevices] = useState<DeviceRow[]>([])
  const [locs, setLocs] = useState<LocOption[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [model, setModel] = useState('Cudy WR3000')
  const [hw, setHw] = useState('v1')
  const [locId, setLocId] = useState('')
  const [newCode, setNewCode] = useState('')
  const [busy, setBusy] = useState(false)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const [rd, rl] = await Promise.all([api('/api/admin/devices'), api('/api/admin/locations')])
    if (rd.ok && rd.body?.devices) { setDevices(rd.body.devices); setErr(false) } else setErr(true)
    if (rl.ok && rl.body?.locations) {
      setLocs(rl.body.locations)
      setLocId(cur => cur || (rl.body.locations[0]?.id ?? ''))
    }
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  async function create() {
    if (busy) return
    setBusy(true)
    const r = await api('/api/admin/devices', 'POST', { model, hwVersion: hw, locationId: locId || undefined })
    setBusy(false)
    if (r.ok && r.body?.device) {
      setNewCode(r.body.device.claimCode)
      toast({ title: t('deviceAdded') })
      load()
    } else {
      toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
    }
  }

  async function decision(id: string, d: 'approve' | 'reject') {
    const r = await api(`/api/admin/devices/${id}/decision`, 'POST', { decision: d })
    if (r.ok) load()
    else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  function copy(code: string) {
    try { navigator.clipboard?.writeText(code) } catch { /* ignore */ }
    toast({ title: t('copied') })
  }

  return (
    <div>
      <SectionHead
        title={t('devices')} desc={t('secDevices')}
        right={
          <>
            <RefreshBtn onClick={load} t={t} />
            <Button size="sm" className={BTN_DARK} onClick={() => { setAddOpen(true); setNewCode('') }}><Plus className="size-4" />{t('newDevice')}</Button>
          </>
        }
      />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && devices.length === 0 ? <SkelRows /> : (
        <div className="space-y-3">
          {devices.map(d => (
            <div key={d.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-stone-900">{d.nasId}</span>
                    <DevBadge s={d.status} t={t} />
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">{d.model} · {d.hwVersion}{d.location ? ` · ${d.location.name}` : ''}</div>
                  <div className="mt-0.5 text-xs text-stone-400">
                    {t('claimCode')}: <span className="font-mono text-stone-700">{d.claimCode}</span>
                    {d.lastSeenAt && ` · ${t('lastSeen')} ${dt(d.lastSeenAt, bn)}`}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className={B_OUT} onClick={() => copy(d.claimCode)}><Copy className="size-4" />{t('copy')}</Button>
                  {d.status === 'pending' && (
                    <>
                      <Button size="sm" className={BTN_OK} onClick={() => decision(d.id, 'approve')}><Check className="size-4" />{t('approve')}</Button>
                      <Button size="sm" variant="outline" className={BTN_NO} onClick={() => decision(d.id, 'reject')}><Ban className="size-4" />{t('reject')}</Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
          {devices.length === 0 && <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('empty')}</div>}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t('newDevice')}</DialogTitle>
            <DialogDescription>{t('secDevices')}</DialogDescription>
          </DialogHeader>
          {newCode ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center">
                <div className="text-xs text-emerald-700">{t('claimCode')}</div>
                <div className="mt-1 font-mono text-xl font-bold tracking-wider text-emerald-900">{newCode}</div>
              </div>
              <Button className={`w-full ${BTN_DARK}`} onClick={() => copy(newCode)}><Copy className="size-4" />{t('copy')}</Button>
              <Button variant="outline" className={`w-full ${B_OUT}`} onClick={() => setAddOpen(false)}>{t('cancel')}</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <Fld label={t('model')}><Input value={model} onChange={(e) => setModel(e.target.value)} className={INP} /></Fld>
              <Fld label={t('hwVersion')}><Input value={hw} onChange={(e) => setHw(e.target.value)} className={INP} /></Fld>
              <Fld label={t('location')}>
                <Select value={locId} onValueChange={setLocId}>
                  <SelectTrigger className={`w-full ${INP}`}><SelectValue placeholder={t('location')} /></SelectTrigger>
                  <SelectContent>
                    {locs.map(l => <SelectItem key={l.id} value={l.id}>{l.name} — {l.ownerName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Fld>
              <DialogFooter>
                <Button variant="outline" className={B_OUT} onClick={() => setAddOpen(false)}>{t('cancel')}</Button>
                <Button className={BTN_DARK} onClick={create} disabled={busy || !locId}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{t('create')}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ------------------------------------------------------------
// Plans
// ------------------------------------------------------------
function PlansView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [delPlan, setDelPlan] = useState<PlanRow | null>(null)
  const [editPlan, setEditPlan] = useState<PlanRow | null>(null)
  const [editPrice, setEditPrice] = useState('')
  const empty = { nameBn: '', nameEn: '', priceTaka: '', durationMinutes: '', speedDownMbps: '8', speedUpMbps: '2', dataCapGb: '', deviceLimit: '2' }
  const [form, setForm] = useState({ ...empty })
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/plans')
    if (r.ok && r.body?.plans) { setPlans(r.body.plans); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  async function create() {
    if (busy) return
    setBusy(true)
    const r = await api('/api/admin/plans', 'POST', {
      nameBn: form.nameBn, nameEn: form.nameEn,
      priceTaka: Number(form.priceTaka), durationMinutes: Number(form.durationMinutes),
      speedDownMbps: Number(form.speedDownMbps), speedUpMbps: Number(form.speedUpMbps),
      dataCapGb: form.dataCapGb ? Number(form.dataCapGb) : null,
      deviceLimit: Number(form.deviceLimit),
    })
    setBusy(false)
    if (r.ok) { setAddOpen(false); setForm({ ...empty }); toast({ title: t('saved') }); load() }
    else toast({ title: t('errGeneric'), variant: 'destructive' })
  }

  async function patch(id: string, data: Record<string, unknown>) {
    const r = await api(`/api/admin/plans/${id}`, 'PATCH', data)
    if (r.ok) { load(); return true }
    toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
    return false
  }

  async function del() {
    if (!delPlan) return
    const r = await api(`/api/admin/plans/${delPlan.id}`, 'DELETE')
    if (r.ok) {
      toast({ title: r.body?.deactivated ? t('planInUse') : t('planDeleted') })
      setDelPlan(null)
      load()
    } else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  return (
    <div>
      <SectionHead
        title={t('plans')} desc={t('secPlans')}
        right={
          <>
            <RefreshBtn onClick={load} t={t} />
            <Button size="sm" className={BTN_DARK} onClick={() => setAddOpen(true)}><Plus className="size-4" />{t('newPlan')}</Button>
          </>
        }
      />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && plans.length === 0 ? <SkelRows /> : (
        <div className="space-y-3">
          {plans.map(p => (
            <div key={p.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-stone-900">{p.nameBn} / {p.nameEn}</span>
                    <Badge variant="outline" className={p.active ? BD_OK : BD_MUT}>{p.active ? t('active') : t('pendingPay')}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    {money(p.pricePoisha, bn)} · {bnNum(p.durationMinutes)} {bn ? 'মিনিট' : 'min'} · ↓{bnNum((p.speedDownKbps / 1000).toFixed(1))}Mbps ↑{bnNum((p.speedUpKbps / 1000).toFixed(1))}Mbps · {p.dataCapMb ? `${bnNum((p.dataCapMb / 1024).toFixed(0))}GB` : (bn ? 'আনলিমিটেড' : 'Unlimited')} · {bnNum(p.deviceLimit)} {t('deviceLimit')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Switch checked={p.active} onCheckedChange={(v) => patch(p.id, { active: v })} aria-label={t('active')} />
                  <Button size="sm" variant="outline" className={B_OUT} onClick={() => { setEditPlan(p); setEditPrice(String(p.pricePoisha / 100)) }}>
                    ৳ {t('edit')}
                  </Button>
                  <Button size="sm" variant="outline" className={BTN_NO} onClick={() => setDelPlan(p)}><Trash2 className="size-4" /></Button>
                </div>
              </div>
            </div>
          ))}
          {plans.length === 0 && <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('empty')}</div>}
        </div>
      )}

      {/* create */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t('newPlan')}</DialogTitle>
            <DialogDescription>{t('secPlans')}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Fld label={t('planNameBn')}><Input value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} className={INP} /></Fld>
            <Fld label={t('planNameEn')}><Input value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} className={INP} /></Fld>
            <Fld label={t('priceTaka')}><Input type="number" inputMode="decimal" value={form.priceTaka} onChange={(e) => setForm({ ...form, priceTaka: e.target.value })} className={INP} /></Fld>
            <Fld label={t('durationMin')}><Input type="number" inputMode="numeric" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} className={INP} /></Fld>
            <Fld label={t('downMbps')}><Input type="number" inputMode="decimal" value={form.speedDownMbps} onChange={(e) => setForm({ ...form, speedDownMbps: e.target.value })} className={INP} /></Fld>
            <Fld label={t('upMbps')}><Input type="number" inputMode="decimal" value={form.speedUpMbps} onChange={(e) => setForm({ ...form, speedUpMbps: e.target.value })} className={INP} /></Fld>
            <Fld label={t('dataCapGb')}><Input type="number" inputMode="decimal" value={form.dataCapGb} onChange={(e) => setForm({ ...form, dataCapGb: e.target.value })} className={INP} /></Fld>
            <Fld label={t('deviceLimit')}><Input type="number" inputMode="numeric" value={form.deviceLimit} onChange={(e) => setForm({ ...form, deviceLimit: e.target.value })} className={INP} /></Fld>
          </div>
          <DialogFooter>
            <Button variant="outline" className={B_OUT} onClick={() => setAddOpen(false)}>{t('cancel')}</Button>
            <Button className={BTN_DARK} onClick={create} disabled={busy || !form.nameBn || !form.nameEn || !form.priceTaka || !form.durationMinutes}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{t('create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* price edit */}
      <Dialog open={!!editPlan} onOpenChange={(v) => { if (!v) setEditPlan(null) }}>
        <DialogContent className="max-w-xs rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editPlan?.nameBn}</DialogTitle>
            <DialogDescription>{t('priceTaka')}</DialogDescription>
          </DialogHeader>
          <Fld label={t('priceTaka')}>
            <Input type="number" inputMode="decimal" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className={INP} />
          </Fld>
          <DialogFooter>
            <Button variant="outline" className={B_OUT} onClick={() => setEditPlan(null)}>{t('cancel')}</Button>
            <Button
              className={BTN_DARK}
              onClick={async () => {
                if (!editPlan) return
                const okp = await patch(editPlan.id, { priceTaka: Number(editPrice) })
                if (okp) { toast({ title: t('saved') }); setEditPlan(null) }
              }}
            >
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* delete confirm */}
      <AlertDialog open={!!delPlan} onOpenChange={(v) => { if (!v) setDelPlan(null) }}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deletePlanQ')}</AlertDialogTitle>
            <AlertDialogDescription>{delPlan?.nameBn} — {t('deletePlanWarn')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className={`flex-1 ${BTN_NO}`} onClick={del}>{t('delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Orders
// ------------------------------------------------------------
function OrdersView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/orders?take=120')
    if (r.ok && r.body?.orders) { setOrders(r.body.orders); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  const shown = orders.filter(o => filter === 'all' || o.status === filter)
  const chips: { k: string; label: string }[] = [
    { k: 'all', label: t('allStatus') }, { k: 'paid', label: t('paid') },
    { k: 'pending', label: t('pendingPay') }, { k: 'failed', label: t('failed') },
  ]

  return (
    <div>
      <SectionHead title={t('orders')} desc={t('secOrders')} right={<RefreshBtn onClick={load} t={t} />} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {chips.map(c => (
          <button
            key={c.k}
            onClick={() => setFilter(c.k)}
            aria-pressed={filter === c.k}
            className={`h-9 rounded-full px-3.5 text-sm font-bold border transition ${filter === c.k ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-600 border-stone-300 hover:border-stone-500'}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && orders.length === 0 ? <SkelRows /> : (
        <ScrollTable>
          <Table>
            <TH cols={[t('date'), t('guest'), t('pack'), t('amount'), t('gateway'), t('origin'), t('status')]} />
            <TableBody>
              {shown.map(o => (
                <TableRow key={o.id}>
                  <TableCell className="whitespace-nowrap text-xs">{dt(o.createdAt, bn)}</TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">{o.user}</TableCell>
                  <TableCell className="text-xs">{o.planName}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs font-bold">{money(o.amountPoisha, bn)}</TableCell>
                  <TableCell className="text-xs">{GW_LABEL[o.gateway] ?? o.gateway}</TableCell>
                  <TableCell className="text-xs">{o.origin === 'portal' ? (bn ? 'পোর্টাল' : 'Portal') : (bn ? 'অ্যাপ' : 'App')}</TableCell>
                  <TableCell><OrderBadge s={o.status} t={t} /></TableCell>
                </TableRow>
              ))}
              {shown.length === 0 && <EmptyRow span={7} t={t} />}
            </TableBody>
          </Table>
        </ScrollTable>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Payouts (+ 6-month Chart.js chart)
// ------------------------------------------------------------
function PayoutsView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [rows, setRows] = useState<PayoutRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [month, setMonth] = useState('')
  const [runOpen, setRunOpen] = useState(false)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/payouts')
    if (r.ok && r.body?.payouts) {
      const list = r.body.payouts as PayoutRow[]
      setRows(list)
      const now = new Date()
      setMonth(cur => cur || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
      setErr(false)
    } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  const months = useMemo(() => [...new Set(rows.map(r => r.month))], [rows])
  const chartData = useMemo(() => {
    const ms = [...new Set(rows.map(r => r.month))].sort()
    const gross = ms.map(mk => rows.filter(r => r.month === mk).reduce((s, r) => s + r.grossPoisha, 0) / 100)
    const share = ms.map(mk => rows.filter(r => r.month === mk).reduce((s, r) => s + r.amountPoisha, 0) / 100)
    return {
      labels: ms,
      datasets: [
        { label: t('gross'), data: gross, backgroundColor: HD_COLORS.stone, borderRadius: 6, maxBarThickness: 26 },
        { label: t('share'), data: share, backgroundColor: HD_COLORS.emerald, borderRadius: 6, maxBarThickness: 26 },
      ],
    }
  }, [rows, t])
  const chartOpts = useMemo(() => hdChartOptions(lang, v => '৳' + Math.round(v)), [lang])

  async function run() {
    if (busy || !month) return
    setBusy(true)
    const r = await api('/api/admin/payouts/run', 'POST', { month })
    setBusy(false)
    if (r.ok) {
      toast({ title: `${bnNum(r.body?.payoutsSent ?? 0)} ${t('payoutsSent')}` })
      setRunOpen(false)
      load()
    } else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  const shown = rows.filter(r => r.month === month)

  return (
    <div>
      <SectionHead
        title={t('payouts')} desc={t('secPayouts')}
        right={
          <>
            <RefreshBtn onClick={load} t={t} />
            <Button size="sm" className={BTN_OK} onClick={() => setRunOpen(true)}><Wallet className="size-4" />{t('runPayout')}</Button>
          </>
        }
      />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && rows.length === 0 ? <SkelRows /> : (
        <div className="space-y-4">
          <Card className={CARD}>
            <CardHeader className="pb-0"><CardTitle className={CARD_T}>{t('months6')}</CardTitle></CardHeader>
            <CardContent className="pt-3">
              <HDChart config={{ type: 'bar', data: chartData, options: chartOpts as any }} height={220} ariaLabel={t('payouts')} />
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className={`w-44 ${INP}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {months.map(mk => <SelectItem key={mk} value={mk}>{monthLabel(mk, bn)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            {shown.map(r => (
              <div key={r.owner.id + r.month} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-stone-900">{r.owner.fullName || '—'}</span>
                      <KycBadge s={r.owner.kycStatus} t={t} />
                      <PayBadge s={r.status} t={t} />
                    </div>
                    <div className="mt-0.5 text-xs text-stone-500">
                      {monthLabel(r.month, bn)} · {t('gross')} {money(r.grossPoisha, bn)} · {t('share')} <b>{money(r.amountPoisha, bn)}</b> ({bnNum(Math.round(r.shareBps / 100))}%)
                    </div>
                    <div className="mt-0.5 text-xs text-stone-400">
                      {bnNum(r.ordersCount)} {t('ordersShort')} · {bytesHuman(r.guestBytes)} · {r.owner.payoutMethod === 'nagad' ? 'Nagad' : 'bKash'} {r.owner.payoutNumber ? bnNum(r.owner.payoutNumber) : '—'}
                      {r.payoutRef && ` · ${r.payoutRef}`}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {shown.length === 0 && <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('empty')}</div>}
          </div>
          <Note icon={<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />} tone="amber">{t('payoutNote')}</Note>
        </div>
      )}

      <AlertDialog open={runOpen} onOpenChange={setRunOpen}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('runPayoutQ')}</AlertDialogTitle>
            <AlertDialogDescription>{month ? monthLabel(month, bn) : ''} — {t('runPayoutWarn')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className={`flex-1 ${BTN_OK}`} onClick={(e) => { e.preventDefault(); run() }}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Wallet className="size-4" />}{t('confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Withdrawal requests (owner wallet — debited at apply, approve/reject)
// ------------------------------------------------------------
function WithdrawalsView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [rows, setRows] = useState<WithdrawalRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [target, setTarget] = useState<{ row: WithdrawalRow; decision: 'approved' | 'rejected' } | null>(null)
  const [note, setNote] = useState('')
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/withdrawals')
    if (r.ok && r.body?.withdrawals) setRows(r.body.withdrawals as WithdrawalRow[])
    else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  const pending = rows.filter(r => r.status === 'pending')
  const decided = rows.filter(r => r.status !== 'pending')

  const decide = async () => {
    if (!target || busyId) return
    setBusyId(target.row.id)
    const r = await api('/api/admin/withdrawals/decide', 'POST', { id: target.row.id, decision: target.decision, note })
    setBusyId(null)
    if (r.ok) {
      toast({ title: target.decision === 'approved' ? t('wdApproved') : t('wdRejected') })
      setTarget(null)
      setNote('')
      load()
    } else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  function WdStatus({ s }: { s: WithdrawalRow['status'] }) {
    const cls = s === 'approved' ? BD_OK : s === 'rejected' ? BD_NO : s === 'cancelled' ? BD_MUT : BD_WARN
    const label = s === 'approved' ? t('wd_approved') : s === 'rejected' ? t('wd_rejected') : s === 'cancelled' ? t('wd_cancelled') : t('wd_pending')
    return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${cls}`}>{label}</span>
  }

  return (
    <div>
      <SectionHead title={t('withdrawals')} desc={t('secWithdrawals')} right={<RefreshBtn onClick={load} t={t} />} />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && rows.length === 0 ? <SkelRows /> : (
        <div className="space-y-4">
          {/* pending queue */}
          <Card className={CARD}>
            <CardHeader className="pb-0">
              <CardTitle className={`${CARD_T} flex items-center gap-2`}>
                {t('wdQueue')}
                {pending.length > 0 && (
                  <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">{bnNum(pending.length)}</span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              {pending.length === 0 ? (
                <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('wd_none')}</div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {pending.map(w => (
                    <div key={w.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-stone-900">{w.owner.fullName || '—'}</span>
                            <KycBadge s={w.owner.kycStatus} t={t} />
                          </div>
                          <div className="mt-0.5 text-xs text-stone-500">{w.owner.phone}</div>
                        </div>
                        <p className="text-lg font-extrabold text-emerald-700">{money(w.amountPoisha, bn)}</p>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                        <span className="inline-flex items-center gap-1.5">
                          <PayLogo logo={`/assets/img/mfs/${w.method}.png`} label={w.method === 'nagad' ? 'Nagad' : 'bKash'} color={w.method === 'nagad' ? '#F6921E' : '#E2136E'} size="sm" />
                          {w.method === 'nagad' ? 'Nagad' : 'bKash'} <b className="font-mono">{w.payoutNumber}</b>
                        </span>
                        <span>{t('balance')}: {money(w.owner.balancePoisha, bn)}</span>
                        <span>{dt(w.createdAt, bn)}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" className={BTN_OK} onClick={() => { setNote(''); setTarget({ row: w, decision: 'approved' }) }}>
                          <Check className="size-4" /> {t('approve')}
                        </Button>
                        <Button size="sm" variant="outline" className={BTN_NO} onClick={() => { setNote(''); setTarget({ row: w, decision: 'rejected' }) }}>
                          <Ban className="size-4" /> {t('reject')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* decided history */}
          <Card className={CARD}>
            <CardHeader className="pb-0"><CardTitle className={CARD_T}>{t('wdHistory')}</CardTitle></CardHeader>
            <CardContent className="pt-3">
              {decided.length === 0 ? (
                <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('wd_none')}</div>
              ) : (
                <ScrollTable>
                  <Table>
                    <TH cols={[t('name'), t('amount'), t('gateway'), t('wdRef'), t('status'), t('decidedBy'), t('date')]} />
                    <TableBody>
                      {decided.map(w => (
                        <TableRow key={w.id}>
                          <TableCell className="font-semibold text-stone-800">
                            {w.owner.fullName || '—'}
                            <span className="block text-xs font-normal text-stone-400">{w.owner.phone}</span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-bold">{money(w.amountPoisha, bn)}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <PayLogo logo={`/assets/img/mfs/${w.method}.png`} label={w.method === 'nagad' ? 'Nagad' : 'bKash'} color={w.method === 'nagad' ? '#F6921E' : '#E2136E'} size="sm" />
                              <span className="font-mono">{w.payoutNumber}</span>
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs">{w.ref ?? '—'}</TableCell>
                          <TableCell><WdStatus s={w.status} /></TableCell>
                          <TableCell className="text-xs text-stone-500">{w.decidedBy ?? '—'}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-stone-500">{dt(w.decidedAt ?? w.createdAt, bn)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollTable>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* approve / reject confirm */}
      <AlertDialog open={!!target} onOpenChange={v => { if (!v) setTarget(null) }}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{target?.decision === 'approved' ? t('wdApproveQ') : t('wdRejectQ')}</AlertDialogTitle>
            <AlertDialogDescription>
              {target ? `${money(target.row.amountPoisha, bn)} — ${target.row.owner.fullName || target.row.owner.phone}. ` : ''}
              {target?.decision === 'approved' ? t('wdApproveWarn') : t('wdRejectWarn')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input value={note} onChange={e => setNote(e.target.value)} placeholder={t('wdNotePh')} className={INP} />
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className={`flex-1 ${target?.decision === 'approved' ? BTN_OK : BTN_NO}`}
              onClick={(e) => { e.preventDefault(); decide() }}
            >
              {busyId ? <Loader2 className="size-4 animate-spin" /> : target?.decision === 'approved' ? <Check className="size-4" /> : <Ban className="size-4" />}
              {t('confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Guests
// ------------------------------------------------------------
function GuestsView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [users, setUsers] = useState<GuestRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/users')
    if (r.ok && r.body?.users) { setUsers(r.body.users); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  return (
    <div>
      <SectionHead title={t('guests')} desc={t('secGuests')} right={<RefreshBtn onClick={load} t={t} />} />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && users.length === 0 ? <SkelRows /> : (
        <ScrollTable>
          <Table>
            <TH cols={[t('phone'), t('memberSince'), t('currentPack'), t('lastOrder')]} />
            <TableBody>
              {users.map(u => (
                <TableRow key={u.id}>
                  <TableCell className="whitespace-nowrap font-bold">{bnNum(u.phone)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{dt(u.memberSince, bn)}</TableCell>
                  <TableCell className="text-xs">
                    {u.currentPack ? (
                      <span className="flex flex-col gap-0.5">
                        <span className="font-semibold">{u.currentPack.planName}</span>
                        <Badge variant="outline" className={u.currentPack.status === 'active' ? BD_OK : BD_MUT}>
                          {u.currentPack.status === 'active' ? t('active') : u.currentPack.status}
                        </Badge>
                      </span>
                    ) : '—'}
                  </TableCell>
                  <TableCell className="text-xs">
                    {u.lastOrder ? `${money(u.lastOrder.amountPoisha, bn)} · ${GW_LABEL[u.lastOrder.gateway] ?? u.lastOrder.gateway} · ${dt(u.lastOrder.createdAt, bn)}` : '—'}
                  </TableCell>
                </TableRow>
              ))}
              {users.length === 0 && <EmptyRow span={4} t={t} />}
            </TableBody>
          </Table>
        </ScrollTable>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Sessions (BTRC) + terminate
// ------------------------------------------------------------
function SessionsView({ t, lang, rev, canClose }: { t: TFn; lang: Lang; rev: number; canClose: boolean }) {
  const [data, setData] = useState<{ sessions: SessionRow[]; blocks: BlockRow[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [closeRow, setCloseRow] = useState<SessionRow | null>(null)
  const [tab, setTab] = useState<'sessions' | 'blocks'>('sessions')
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/sessions?take=80')
    if (r.ok && r.body?.sessions) { setData({ sessions: r.body.sessions, blocks: r.body.blocks }); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => {
    const tm = setTimeout(load, 0)
    const iv = setInterval(() => load(), 15000)
    return () => { clearTimeout(tm); clearInterval(iv) }
  }, [load, rev])

  async function close() {
    if (!closeRow) return
    const r = await api('/api/admin/sessions/close', 'POST', { id: closeRow.id })
    if (r.ok) { toast({ title: t('sessionClosed') }); setCloseRow(null); load() }
    else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  return (
    <div>
      <SectionHead title={t('sessions')} desc={t('secSessions')} right={<RefreshBtn onClick={load} t={t} />} />
      <div className="mb-3 flex gap-1.5">
        {(['sessions', 'blocks'] as const).map(k => (
          <button
            key={k}
            onClick={() => setTab(k)}
            aria-pressed={tab === k}
            className={`h-9 rounded-full px-3.5 text-sm font-bold border transition ${tab === k ? 'bg-stone-900 text-white border-stone-900' : 'bg-white text-stone-600 border-stone-300 hover:border-stone-500'}`}
          >
            {k === 'sessions' ? t('sessionLogs') : t('blocks')}
          </button>
        ))}
      </div>
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && !data ? <SkelRows /> : data && tab === 'sessions' ? (
        <ScrollTable>
          <Table>
            <TH cols={[t('guest'), t('guest') + ' #', t('location'), 'IP', t('natPort'), t('start'), t('end'), t('data'), '']} />
            <TableBody>
              {data.sessions.map(s => (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-nowrap font-mono text-xs">{s.user}</TableCell>
                  <TableCell className="font-mono text-xs font-bold">{s.guestRef}</TableCell>
                  <TableCell className="text-xs">{s.location}</TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">{s.ip}</TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">{s.natPortBlock}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{dt(s.startedAt, bn)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {s.open ? <Badge variant="outline" className={BD_OK}>{t('nowOnline')}</Badge> : dt(s.endedAt ?? '', bn)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{bytesHuman(s.bytesIn + s.bytesOut)}</TableCell>
                  <TableCell>
                    {s.open && canClose && (
                      <Button size="sm" variant="outline" className={BTN_NO} onClick={() => setCloseRow(s)}>
                        <CircleStop className="size-4" />{t('closeSession')}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {data.sessions.length === 0 && <EmptyRow span={9} t={t} />}
            </TableBody>
          </Table>
        </ScrollTable>
      ) : data ? (
        <div className="space-y-3">
          {data.blocks.map(x => (
            <div key={x.id} className="rounded-xl border border-stone-200 bg-white p-3 text-sm shadow-sm">
              <span className="font-mono font-bold">{x.guestRef}</span> · {x.location} · {x.reason} · {bnNum(x.hours)}h
              <span className="text-stone-400"> · {t('expires')} {dt(x.expiresAt, bn)}</span>
            </div>
          ))}
          {data.blocks.length === 0 && <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">{t('empty')}</div>}
        </div>
      ) : null}
      <div className="mt-3">
        <Note icon={<ScrollText className="mt-0.5 size-4 shrink-0" />} tone="stone">{t('privacyNote')}</Note>
      </div>

      <AlertDialog open={!!closeRow} onOpenChange={(v) => { if (!v) setCloseRow(null) }}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('closeSessionQ')}</AlertDialogTitle>
            <AlertDialogDescription>{closeRow?.guestRef} — {closeRow?.location}. {t('closeSessionWarn')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className={`flex-1 ${BTN_NO}`} onClick={(e) => { e.preventDefault(); close() }}>
              <CircleStop className="size-4" />{t('confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Gateways (MFS logos, enable/disable)
// ------------------------------------------------------------
function GatewaysView({ t, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [gws, setGws] = useState<GatewayRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/gateways')
    if (r.ok && r.body?.gateways) { setGws(r.body.gateways); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  async function toggle(g: GatewayRow, enabled: boolean) {
    setGws(cur => cur.map(x => x.id === g.id ? { ...x, enabled } : x))
    const r = await api('/api/admin/gateways', 'PATCH', { id: g.id, enabled })
    if (!r.ok) { toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' }); load() }
    else toast({ title: t('saved') })
  }

  return (
    <div>
      <SectionHead title={t('gateways')} desc={t('secGateways')} right={<RefreshBtn onClick={load} t={t} />} />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && gws.length === 0 ? <SkelRows /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {gws.map(g => (
            <div key={g.id} className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex min-w-0 items-center gap-3">
                <PayLogo logo={g.logo} label={g.label} color={g.color} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-stone-900">{g.label}</div>
                  <div className="text-xs text-stone-400">
                    {g.kind === 'mfs' ? 'MFS' : g.kind === 'card' ? 'Card / PGW' : 'Express'}
                  </div>
                </div>
              </div>
              <Switch checked={g.enabled} onCheckedChange={(v) => toggle(g, v)} aria-label={g.label} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// Staff & roles — master admin grants controls
// ------------------------------------------------------------
function StaffView({ t, lang, rev, me }: { t: TFn; lang: Lang; rev: number; me: Me }) {
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [editRow, setEditRow] = useState<StaffRow | null>(null)
  const [delRow, setDelRow] = useState<StaffRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', username: '', phone: '', password: '', role: 'staff' as 'staff' | 'master_admin' })
  const [formPerms, setFormPerms] = useState<string[]>([])
  const [editPerms, setEditPerms] = useState<string[]>([])
  const [editPass, setEditPass] = useState('')
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/staff')
    if (r.ok && r.body?.staff) { setStaff(r.body.staff); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  const permLabel = (p: { key: string; bn: string; en: string }) => (bn ? p.bn : p.en)

  async function create() {
    if (busy) return
    setBusy(true)
    const perms = form.role === 'master_admin' ? [] : formPerms
    const r = await api('/api/admin/staff', 'POST', {
      name: form.name, username: form.username, phone: form.phone,
      password: form.password, role: form.role, permissions: perms,
    })
    setBusy(false)
    if (r.ok) {
      toast({ title: t('staffCreated') })
      setAddOpen(false)
      setForm({ name: '', username: '', phone: '', password: '', role: 'staff' })
      setFormPerms([])
      load()
    } else {
      const m = String(r.body?.message ?? '')
      const msg = m === 'username_taken' ? t('errTaken') : m === 'invalid_username' ? t('errUsername')
        : m === 'invalid_name' ? t('errName') : m === 'invalid_password' ? t('errPassword') : t('errGeneric')
      toast({ title: msg, variant: 'destructive' })
    }
  }

  async function patch(id: string, data: Record<string, unknown>) {
    const r = await api(`/api/admin/staff/${id}`, 'PATCH', data)
    if (r.ok) { toast({ title: t('staffUpdated') }); load(); return true }
    toast({ title: r.body?.message === 'cannot_suspend_self' ? t('errGeneric') : t('errGeneric'), variant: 'destructive' })
    return false
  }

  async function del() {
    if (!delRow) return
    const r = await api(`/api/admin/staff/${delRow.id}`, 'DELETE')
    if (r.ok) { toast({ title: t('staffDeleted') }); setDelRow(null); load() }
    else toast({ title: t('errGeneric'), variant: 'destructive' })
  }

  return (
    <div>
      <SectionHead
        title={t('staffTitle')} desc={t('secStaff')}
        right={
          <>
            <RefreshBtn onClick={load} t={t} />
            <Button size="sm" className={BTN_DARK} onClick={() => setAddOpen(true)}><Plus className="size-4" />{t('addStaff')}</Button>
          </>
        }
      />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && staff.length === 0 ? <SkelRows /> : (
        <div className="space-y-3">
          {staff.map(u => (
            <div key={u.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-stone-900">{u.name}</span>
                    {u.role === 'master_admin'
                      ? <Badge variant="outline" className="border-teal-200 bg-teal-50 text-teal-800"><Crown className="mr-1 inline size-3" />{t('roleMaster')}</Badge>
                      : <Badge variant="outline" className={BD_MUT}>{t('roleStaff')}</Badge>}
                    {u.status === 'suspended' && <Badge variant="outline" className={BD_NO}>{t('suspend')}</Badge>}
                    {u.id === me.id && <Badge variant="outline" className={BD_OK}>{bn ? 'আপনি' : 'you'}</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">@{u.username}{u.phone ? ` · ${bnNum(u.phone)}` : ''} · {t('lastLogin')}: {u.lastLoginAt ? dt(u.lastLoginAt, bn) : '—'}</div>
                  {u.role === 'staff' && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {u.permissions.map(pk => {
                        const p = PERMISSIONS.find(x => x.key === pk)
                        return p ? <Badge key={pk} variant="outline" className="border-stone-200 bg-stone-50 text-[10px] text-stone-600">{permLabel(p)}</Badge> : null
                      })}
                      {u.permissions.length === 0 && <span className="text-xs text-stone-400">{t('empty')}</span>}
                    </div>
                  )}
                </div>
                {u.id !== me.id && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" className={B_OUT} onClick={() => { setEditRow(u); setEditPerms(u.permissions); setEditPass('') }}>
                      <Settings className="size-4" />{t('edit')}
                    </Button>
                    <Button
                      size="sm" variant="outline"
                      className={u.status === 'active' ? BTN_NO : BTN_OK}
                      onClick={() => patch(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })}
                    >
                      {u.status === 'active' ? <><Ban className="size-4" />{t('suspend')}</> : <><Play className="size-4" />{t('activate')}</>}
                    </Button>
                    <Button size="sm" variant="outline" className={BTN_NO} onClick={() => setDelRow(u)}><Trash2 className="size-4" /></Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* create staff */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t('addStaff')}</DialogTitle>
            <DialogDescription>{t('permsHint')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Fld label={t('name')}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INP} /></Fld>
            <div className="grid grid-cols-2 gap-3">
              <Fld label={t('usernameStaff')}><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className={INP} autoComplete="off" /></Fld>
              <Fld label={t('phone')}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={INP} inputMode="tel" /></Fld>
            </div>
            <Fld label={t('passwordSet')}><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={INP} autoComplete="new-password" /></Fld>
            <Fld label={t('role')}>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as 'staff' | 'master_admin' })}>
                <SelectTrigger className={`w-full ${INP}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="staff">{t('roleStaff')}</SelectItem>
                  <SelectItem value="master_admin">{t('roleMaster')}</SelectItem>
                </SelectContent>
              </Select>
            </Fld>
            {form.role === 'staff' && (
              <div className="rounded-xl border border-stone-200 p-3">
                <div className="mb-2 text-xs font-bold text-stone-500">{t('permissions')}</div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {PERMISSIONS.map(p => {
                    const on = formPerms.includes(p.key)
                    return (
                      <label key={p.key} className="flex min-h-9 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 text-sm text-stone-700 hover:bg-stone-50">
                        <span className="leading-tight">{permLabel(p)}</span>
                        <Switch
                          checked={on}
                          onCheckedChange={(v) => setFormPerms(cur => v ? [...cur, p.key] : cur.filter(x => x !== p.key))}
                          aria-label={permLabel(p)}
                        />
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" className={B_OUT} onClick={() => setAddOpen(false)}>{t('cancel')}</Button>
              <Button className={BTN_DARK} onClick={create} disabled={busy || !form.name || !form.username || form.password.length < 6}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{t('create')}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* edit staff */}
      <Dialog open={!!editRow} onOpenChange={(v) => { if (!v) setEditRow(null) }}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editRow?.name}</DialogTitle>
            <DialogDescription>@{editRow?.username} · {t('permsHint')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {editRow?.role === 'staff' && (
              <div className="rounded-xl border border-stone-200 p-3">
                <div className="mb-2 text-xs font-bold text-stone-500">{t('permissions')}</div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {PERMISSIONS.map(p => {
                    const on = editPerms.includes(p.key)
                    return (
                      <label key={p.key} className="flex min-h-9 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 text-sm text-stone-700 hover:bg-stone-50">
                        <span className="leading-tight">{permLabel(p)}</span>
                        <Switch
                          checked={on}
                          onCheckedChange={(v) => setEditPerms(cur => v ? [...cur, p.key] : cur.filter(x => x !== p.key))}
                          aria-label={permLabel(p)}
                        />
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            <Fld label={t('newPassword')}>
              <Input type="password" value={editPass} onChange={(e) => setEditPass(e.target.value)} className={INP} autoComplete="new-password" />
            </Fld>
            <DialogFooter>
              <Button variant="outline" className={B_OUT} onClick={() => setEditRow(null)}>{t('cancel')}</Button>
              <Button
                className={BTN_DARK}
                onClick={async () => {
                  if (!editRow) return
                  const data: Record<string, unknown> = {}
                  if (editRow.role === 'staff') data.permissions = editPerms
                  if (editPass.length >= 6) data.password = editPass
                  const okp = await patch(editRow.id, data)
                  if (okp) setEditRow(null)
                }}
              >
                {t('save')}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* delete confirm */}
      <AlertDialog open={!!delRow} onOpenChange={(v) => { if (!v) setDelRow(null) }}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteStaffQ')}</AlertDialogTitle>
            <AlertDialogDescription>{delRow?.name} (@{delRow?.username})</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className={`flex-1 ${BTN_NO}`} onClick={del}>{t('delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Media & Storage — GitHub repo API hosting (PROJECT_RULES.md §3)
// Setup (repo/branch/folder/PAT) loads from the database; uploads
// go through the Git Data API in ONE commit and are served by
// jsDelivr CDN.
// ------------------------------------------------------------
function MediaView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [cfg, setCfg] = useState<MediaCfg | null>(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ repoOwner: '', repoName: '', branch: 'main', basePath: 'uploads', token: '' })
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [picked, setPicked] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [files, setFiles] = useState<MediaFile[]>([])
  const [filesErr, setFilesErr] = useState(false)
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [delFile, setDelFile] = useState<MediaFile | null>(null)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true)
    const r = await api('/api/admin/media')
    if (r.ok && r.body?.media) {
      const m = r.body.media as MediaCfg
      setCfg(m)
      setForm({ repoOwner: m.repoOwner || '', repoName: m.repoName || '', branch: m.branch || 'main', basePath: m.basePath || 'uploads', token: '' })
    } else {
      setCfg(null)
    }
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  const loadFiles = useCallback(async (c: MediaCfg | null) => {
    if (!c) { setFiles([]); return }
    setLoadingFiles(true); setFilesErr(false)
    const r = await ghList(c)
    if (r.ok) setFiles(r.files)
    else setFilesErr(true)
    setLoadingFiles(false)
  }, [])
  useEffect(() => { const tm = setTimeout(() => { void loadFiles(cfg) }, 0); return () => clearTimeout(tm) }, [loadFiles, cfg])

  const cdnBase = form.repoOwner && form.repoName
    ? jsDelivrUrl({ repoOwner: form.repoOwner, repoName: form.repoName, branch: form.branch || 'main', basePath: form.basePath || 'uploads', token: '' }, form.basePath || 'uploads')
    : ''

  async function save() {
    if (busy) return
    setBusy(true)
    setTestMsg(null)
    const r = await api('/api/admin/media', 'POST', {
      repoOwner: form.repoOwner, repoName: form.repoName,
      branch: form.branch, basePath: form.basePath, token: form.token,
    })
    setBusy(false)
    if (r.ok && r.body?.media) {
      const m = r.body.media as MediaCfg
      setCfg(m)
      setForm(f => ({ ...f, repoOwner: m.repoOwner, repoName: m.repoName, branch: m.branch, basePath: m.basePath, token: '' }))
      toast({ title: t('saved') })
    } else {
      const m = String(r.body?.message ?? 'error')
      const msg = m === 'invalid_repo_owner' ? t('errRepoOwner') : m === 'invalid_repo_name' ? t('errRepoName')
        : m === 'invalid_branch' ? t('errBranch') : m === 'invalid_token' ? t('errToken') : t('errGeneric')
      toast({ title: msg, variant: 'destructive' })
    }
  }

  async function testConn() {
    if (testing || !cfg) return
    setTesting(true)
    const r = await ghTest({ ...cfg, token: form.token || cfg.token })
    setTesting(false)
    if (r.ok) setTestMsg({ ok: true, text: t('ghOk') })
    else {
      const m = r.message || ''
      const text = m.startsWith('branch_not_found') ? t('errBranch') : m === 'invalid_token' ? t('errToken') : m === 'repo_not_found' ? t('errRepoName') : m
      setTestMsg({ ok: false, text })
    }
  }

  async function upload() {
    if (uploading || !cfg || picked.length === 0) return
    setUploading(true)
    setUploadMsg(null)
    const r = await ghUploadFiles({ ...cfg, token: form.token || cfg.token }, picked)
    setUploading(false)
    if (r.ok) {
      setUploadMsg({ ok: true, text: `${t('uploadDone')} (${bnNum(r.uploaded.length)})` })
      setPicked([])
      void loadFiles(cfg)
    } else {
      setUploadMsg({ ok: false, text: `${t('uploadFail')}: ${r.message || ''}` })
    }
  }

  async function doDelete() {
    if (!delFile || !cfg) return
    const r = await ghDelete({ ...cfg, token: form.token || cfg.token }, delFile)
    if (r.ok) { toast({ title: t('fileDeleted') }); setDelFile(null); void loadFiles(cfg) }
    else toast({ title: r.message || t('errGeneric'), variant: 'destructive' })
  }

  function copyUrl(url: string) {
    try { navigator.clipboard?.writeText(url) } catch { /* ignore */ }
    toast({ title: t('copied') })
  }

  const effCfg = cfg
  return (
    <div>
      <SectionHead title={t('media')} desc={t('secMedia')} right={<RefreshBtn onClick={() => { void load(); void loadFiles(cfg) }} t={t} />} />
      {loading ? <SkelRows /> : (
        <div className="space-y-4">
          {/* GitHub setup card */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('ghTitle')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Note icon={<CloudUpload className="mt-0.5 size-4 shrink-0" />} tone="stone">{t('ghHint')}</Note>
              <div className="grid gap-3 sm:grid-cols-2">
                <Fld label={t('ghRepoOwner')}><Input value={form.repoOwner} onChange={(e) => setForm({ ...form, repoOwner: e.target.value })} className={INP} placeholder="my-username" autoComplete="off" /></Fld>
                <Fld label={t('ghRepoName')}><Input value={form.repoName} onChange={(e) => setForm({ ...form, repoName: e.target.value })} className={INP} placeholder="my-media-repo" autoComplete="off" /></Fld>
                <Fld label={t('ghBranch')}><Input value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className={INP} placeholder="main" autoComplete="off" /></Fld>
                <Fld label={t('ghBasePath')}><Input value={form.basePath} onChange={(e) => setForm({ ...form, basePath: e.target.value })} className={INP} placeholder="uploads" autoComplete="off" /></Fld>
              </div>
              <Fld label={t('ghToken')}>
                <Input type="password" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} className={INP} placeholder="ghp_… / github_pat_…" autoComplete="new-password" />
                <p className="text-xs text-stone-400">{t('ghTokenHint')}</p>
              </Fld>
              {cdnBase && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-stone-500">{t('cdnBase')}</div>
                    <div className="truncate text-xs text-stone-600">{cdnBase}/…</div>
                  </div>
                  <Button size="sm" variant="outline" className={B_OUT} onClick={() => copyUrl(cdnBase)}><Copy className="size-4" />{t('copy')}</Button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" className={BTN_DARK} onClick={save} disabled={busy || !form.repoOwner || !form.repoName || (form.token.length > 0 && form.token.length < 20)}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{t('ghSave')}
                </Button>
                {cfg && (
                  <Button size="sm" variant="outline" className={B_OUT} onClick={testConn} disabled={testing}>
                    {testing ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}{testing ? t('ghTesting') : t('ghTest')}
                  </Button>
                )}
                {testMsg && (
                  <Badge variant="outline" className={testMsg.ok ? BD_OK : BD_NO}>
                    {testMsg.ok ? <Check className="mr-1 inline size-3" /> : <AlertTriangle className="mr-1 inline size-3" />}{testMsg.text}
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>

          {/* upload card */}
          {effCfg ? (
            <Card className={CARD}>
              <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('uploadTitle')}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Note icon={<FileText className="mt-0.5 size-4 shrink-0" />} tone="amber">{t('uploadHint')}</Note>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 p-6 text-center transition hover:border-teal-600 hover:bg-teal-50/40">
                  <CloudUpload className="size-7 text-stone-400" />
                  <span className="text-sm font-semibold text-stone-600">{t('chooseFiles')}</span>
                  <input
                    type="file"
                    multiple
                    className="sr-only"
                    onChange={(e) => { setPicked(Array.from(e.target.files ?? [])); setUploadMsg(null) }}
                    aria-label={t('chooseFiles')}
                  />
                </label>
                {picked.length > 0 && (
                  <div className="hd-scroll max-h-40 space-y-1 overflow-y-auto rounded-xl border border-stone-200 p-2">
                    {picked.map((f, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs text-stone-600 hover:bg-stone-50">
                        <span className="truncate">{f.name}</span>
                        <span className="shrink-0 text-stone-400">{bytesHuman(f.size)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" className={BTN_DARK} onClick={upload} disabled={uploading || picked.length === 0}>
                    {uploading ? <Loader2 className="size-4 animate-spin" /> : <CloudUpload className="size-4" />}
                    {uploading ? t('uploading') : t('uploadBtn')}{picked.length > 0 && !uploading ? ` (${bnNum(picked.length)})` : ''}
                  </Button>
                  {uploadMsg && (
                    <Badge variant="outline" className={uploadMsg.ok ? BD_OK : BD_NO}>
                      {uploadMsg.ok ? <Check className="mr-1 inline size-3" /> : <AlertTriangle className="mr-1 inline size-3" />}{uploadMsg.text}
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Note icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" />} tone="stone">{t('noCfg')}</Note>
          )}

          {/* hosted files */}
          {effCfg && (
            <Card className={CARD}>
              <CardHeader className="pb-2">
                <CardTitle className={CARD_T}>{t('filesTitle')}</CardTitle>
                <CardDescription className="text-xs">{effCfg.basePath}/ · {effCfg.repoOwner}/{effCfg.repoName}@{effCfg.branch}</CardDescription>
              </CardHeader>
              <CardContent>
                {filesErr && <div className="mb-3"><ErrBox onRetry={() => void loadFiles(cfg)} t={t} /></div>}
                {loadingFiles ? <SkelRows n={3} /> : files.length === 0 ? (
                  <p className="py-6 text-center text-sm text-stone-400">{t('noFiles')}</p>
                ) : (
                  <ScrollTable maxH="max-h-80">
                    <Table>
                      <TH cols={['File', 'Size', t('actions')]} />
                      <TableBody>
                        {files.map(f => (
                          <TableRow key={f.path}>
                            <TableCell className="max-w-56 text-xs">
                              <span className="block truncate font-semibold text-stone-800">{f.name}</span>
                              <span className="block truncate text-[10px] text-stone-400">{f.path}</span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs">{bytesHuman(f.size)}</TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1.5">
                                <Button size="sm" variant="outline" className={`${B_OUT} h-8 px-2`} onClick={() => copyUrl(f.jsDelivrUrl)} aria-label={t('copy')}><Copy className="size-3.5" /></Button>
                                <a href={f.jsDelivrUrl} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border border-stone-300 bg-white px-2 text-xs font-semibold text-stone-600 hover:bg-stone-50">
                                  <ExternalLink className="size-3.5" />CDN
                                </a>
                                <Button size="sm" variant="outline" className={`${BTN_NO} h-8 px-2`} onClick={() => setDelFile(f)} aria-label={t('deleteFileQ')}><Trash2 className="size-3.5" /></Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollTable>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* delete confirm */}
      <AlertDialog open={!!delFile} onOpenChange={(v) => { if (!v) setDelFile(null) }}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteFileQ')}</AlertDialogTitle>
            <AlertDialogDescription className="break-all">{delFile?.path}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction className={`flex-1 ${BTN_NO}`} onClick={doDelete}>{t('delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Settings (+ reset with countdown + export)
// ------------------------------------------------------------
function SettingsView({ t, lang, rev, canReset }: { t: TFn; lang: Lang; rev: number; canReset: boolean }) {
  const [data, setData] = useState<SettingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const [shareBps, setShareBps] = useState('3000')
  const [busy, setBusy] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [countdown, setCountdown] = useState(5)
  const bn = lang === 'bn'

  // sys drafts (text/number inputs — switches save instantly)
  const [sys, setSys] = useState<SysCfg | null>(null)
  const [brand, setBrand] = useState({ brandName: '', supportPhone: '', supportEmail: '' })
  const [portal, setPortal] = useState({ portalDefaultLang: 'bn' as 'bn' | 'en', otpTtlSec: '300', otpMaxAttempts: '6' })
  const [minWd, setMinWd] = useState('10000')
  const [ann, setAnn] = useState({ portalNoticeBn: '', portalNoticeEn: '', maintenanceNoteBn: '', maintenanceNoteEn: '', landingAnnouncementBn: '', landingAnnouncementEn: '' })
  const [limits, setLimits] = useState({ maxLocationsPerOwner: '5', kycReviewMin: '1', sessionIdleMin: '60', maxOtpPerHour: '8' })
  const [bc, setBc] = useState({ textBn: '', textEn: '' })
  const [bcBusy, setBcBusy] = useState(false)

  function applySys(s: SysCfg) {
    setSys(s)
    setBrand({ brandName: s.brandName, supportPhone: s.supportPhone, supportEmail: s.supportEmail })
    setPortal({ portalDefaultLang: s.portalDefaultLang, otpTtlSec: String(s.otpTtlSec), otpMaxAttempts: String(s.otpMaxAttempts) })
    setMinWd(String(s.minWithdrawPoisha))
    setAnn({
      portalNoticeBn: s.portalNoticeBn ?? '', portalNoticeEn: s.portalNoticeEn ?? '',
      maintenanceNoteBn: s.maintenanceNoteBn ?? '', maintenanceNoteEn: s.maintenanceNoteEn ?? '',
      landingAnnouncementBn: s.landingAnnouncementBn ?? '', landingAnnouncementEn: s.landingAnnouncementEn ?? '',
    })
    setLimits({
      maxLocationsPerOwner: String(s.maxLocationsPerOwner ?? 5),
      kycReviewMin: String(s.kycReviewMin ?? 1),
      sessionIdleMin: String(s.sessionIdleMin ?? 60),
      maxOtpPerHour: String(s.maxOtpPerHour ?? 8),
    })
  }

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/settings')
    if (r.ok && r.body?.flags) {
      setData(r.body)
      setShareBps(String(r.body.flags.shareBps))
      applySys(r.body.sys)
      setErr(false)
    } else setErr(true)
    setLoading(false)
  }, [])
  // NOTE: this form must NOT refetch on every store tick — the engine saves
  // every few seconds, and a refetch here would wipe the admin's half-typed
  // inputs. Loads once on mount + on manual refresh instead.
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load])

  // 5-second safety countdown inside the reset dialog
  useEffect(() => {
    if (!resetOpen) return
    const iv = setInterval(() => setCountdown(c => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(iv)
  }, [resetOpen])

  async function saveFlag(patchData: Record<string, unknown>) {
    const r = await api('/api/admin/settings', 'POST', patchData)
    if (r.ok) { toast({ title: t('saved') }); load() }
    else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  async function saveShare() {
    if (busy) return
    setBusy(true)
    await saveFlag({ shareBps: Number(shareBps) })
    setBusy(false)
  }

  /** save a sys patch (validated server-side; applied live to every app) */
  async function saveSys(patch: Partial<SysCfg>) {
    const r = await api('/api/admin/settings', 'POST', { sys: patch })
    if (r.ok && r.body?.sys) { toast({ title: t('savedSys') }); applySys(r.body.sys) }
    else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  /** optimistic toggle for sys switches */
  async function toggleSys(key: keyof SysCfg, v: boolean) {
    setSys(s => (s ? { ...s, [key]: v } : s))
    const r = await api('/api/admin/settings', 'POST', { sys: { [key]: v } })
    if (r.ok && r.body?.sys) setSys(r.body.sys)
    else {
      toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
      setSys(s => (s ? { ...s, [key]: !v } : s))
    }
  }

  /** push an announcement to every host's alert feed */
  async function sendBroadcast() {
    if (bcBusy) return
    if (bc.textBn.trim().length < 3 && bc.textEn.trim().length < 3) {
      toast({ title: t('errBroadcast'), variant: 'destructive' })
      return
    }
    setBcBusy(true)
    const r = await api('/api/admin/broadcast', 'POST', { textBn: bc.textBn.trim(), textEn: bc.textEn.trim() })
    setBcBusy(false)
    if (r.ok) { toast({ title: t('broadcastSent') }); setBc({ textBn: '', textEn: '' }) }
    else toast({ title: r.body?.message || t('errorNet'), variant: 'destructive' })
  }

  function exportJson() {
    const db = hdLoad()
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `hotspot-lagbe-data-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function doReset() {
    const r = await api('/api/admin/reset', 'POST', {})
    if (r.ok) {
      toast({ title: t('resetDone') })
      setTimeout(() => goto('#/admin'), 600) // session cleared -> login view
    }
  }

  return (
    <div>
      <SectionHead title={t('settings')} desc={t('secSettings')} right={<RefreshBtn onClick={load} t={t} />} />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && !data ? <SkelRows /> : data && sys ? (
        <div className="space-y-4">
          {/* ---- brand & support ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setBrand')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-stone-400">{t('setBrandHint')}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Fld label={t('brandName')}><Input value={brand.brandName} onChange={e => setBrand({ ...brand, brandName: e.target.value })} className={INP} maxLength={40} /></Fld>
                <Fld label={t('supportPhone')}><Input value={brand.supportPhone} onChange={e => setBrand({ ...brand, supportPhone: e.target.value })} className={INP} inputMode="tel" maxLength={20} /></Fld>
                <Fld label={t('supportEmail')}><Input value={brand.supportEmail} onChange={e => setBrand({ ...brand, supportEmail: e.target.value })} className={INP} inputMode="email" maxLength={60} /></Fld>
              </div>
              <div className="flex justify-end">
                <Button size="sm" className={BTN_DARK} onClick={() => saveSys(brand)}>{t('save')}</Button>
              </div>
            </CardContent>
          </Card>

          {/* ---- portal & OTP ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setPortal')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Fld label={t('portalLang')}>
                  <Select value={portal.portalDefaultLang} onValueChange={v => setPortal({ ...portal, portalDefaultLang: v as 'bn' | 'en' })}>
                    <SelectTrigger className={INP}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bn">বাংলা (bn)</SelectItem>
                      <SelectItem value="en">English (en)</SelectItem>
                    </SelectContent>
                  </Select>
                </Fld>
                <Fld label={t('otpTtl')}><Input type="number" inputMode="numeric" value={portal.otpTtlSec} onChange={e => setPortal({ ...portal, otpTtlSec: e.target.value })} className={INP} /></Fld>
                <Fld label={t('otpMax')}><Input type="number" inputMode="numeric" value={portal.otpMaxAttempts} onChange={e => setPortal({ ...portal, otpMaxAttempts: e.target.value })} className={INP} /></Fld>
              </div>
              <div className="flex justify-end">
                <Button size="sm" className={BTN_DARK} onClick={() => saveSys({ portalDefaultLang: portal.portalDefaultLang, otpTtlSec: Number(portal.otpTtlSec), otpMaxAttempts: Number(portal.otpMaxAttempts) })}>{t('save')}</Button>
              </div>
              <RowSwitch on={sys.portalMaintenance} onToggle={v => toggleSys('portalMaintenance', v)} title={t('maintenance')} hint={t('maintenanceHint')} />
            </CardContent>
          </Card>

          {/* ---- registration ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setAccess')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-stone-400">{t('signupHint')}</p>
              <RowSwitch on={sys.ownerSignupOpen} onToggle={v => toggleSys('ownerSignupOpen', v)} title={t('ownerSignup')} />
              <RowSwitch on={sys.guestSignupOpen} onToggle={v => toggleSys('guestSignupOpen', v)} title={t('guestSignup')} />
            </CardContent>
          </Card>

          {/* ---- wallet & withdrawals ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setWallet')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-stone-200 p-3">
                <Fld label={t('minWithdraw')}>
                  <Input type="number" inputMode="numeric" value={minWd} onChange={e => setMinWd(e.target.value)} className={`${INP} w-40`} />
                </Fld>
                <div className="text-xs text-stone-400">৳ {bnNum(Math.round(Number(minWd) / 100))}</div>
                <Button size="sm" className={BTN_DARK} onClick={() => saveSys({ minWithdrawPoisha: Math.round(Number(minWd) || 0) })}>{t('save')}</Button>
              </div>
            </CardContent>
          </Card>

          {/* ---- revenue & automation ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setAuto')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-stone-200 p-3">
                <Fld label={`${t('shareBps')} — ${bnNum(Math.round(Number(shareBps) / 100))}%`}>
                  <Input type="number" inputMode="numeric" value={shareBps} onChange={(e) => setShareBps(e.target.value)} className={`${INP} w-36`} />
                </Fld>
                <Button size="sm" className={BTN_DARK} onClick={saveShare} disabled={busy}>{t('save')}</Button>
              </div>
              <RowSwitch on={data.flags.simOn} onToggle={v => saveFlag({ simOn: v })} title={t('simLive')} hint={t('simLiveHint')} />
              <RowSwitch on={sys.autoApproveKyc} onToggle={v => toggleSys('autoApproveKyc', v)} title={t('autoKyc')} hint={t('autoKycHint')} />
              <RowSwitch on={sys.autoPayout} onToggle={v => toggleSys('autoPayout', v)} title={t('autoPayoutSet')} hint={t('autoPayoutHint')} />
            </CardContent>
          </Card>

          {/* ---- announcements & notices ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setAnnounce')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-stone-400">{t('setAnnounceHint')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Fld label={t('portalNoticeBn')}><Input value={ann.portalNoticeBn} onChange={e => setAnn({ ...ann, portalNoticeBn: e.target.value })} className={INP} maxLength={200} /></Fld>
                <Fld label={t('portalNoticeEn')}><Input value={ann.portalNoticeEn} onChange={e => setAnn({ ...ann, portalNoticeEn: e.target.value })} className={INP} maxLength={200} /></Fld>
                <Fld label={t('maintNoteBn')}><Input value={ann.maintenanceNoteBn} onChange={e => setAnn({ ...ann, maintenanceNoteBn: e.target.value })} className={INP} maxLength={200} /></Fld>
                <Fld label={t('maintNoteEn')}><Input value={ann.maintenanceNoteEn} onChange={e => setAnn({ ...ann, maintenanceNoteEn: e.target.value })} className={INP} maxLength={200} /></Fld>
                <Fld label={t('landingBannerBn')}><Input value={ann.landingAnnouncementBn} onChange={e => setAnn({ ...ann, landingAnnouncementBn: e.target.value })} className={INP} maxLength={200} /></Fld>
                <Fld label={t('landingBannerEn')}><Input value={ann.landingAnnouncementEn} onChange={e => setAnn({ ...ann, landingAnnouncementEn: e.target.value })} className={INP} maxLength={200} /></Fld>
              </div>
              <div className="flex justify-end">
                <Button size="sm" className={BTN_DARK} onClick={() => saveSys(ann)}>{t('save')}</Button>
              </div>
              <Separator className="my-1" />
              <p className="text-xs font-semibold text-stone-600">{t('broadcast')}</p>
              <p className="text-xs text-stone-400">{t('broadcastHint')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Fld label={t('broadcastBn')}><Input value={bc.textBn} onChange={e => setBc({ ...bc, textBn: e.target.value })} className={INP} maxLength={200} /></Fld>
                <Fld label={t('broadcastEn')}><Input value={bc.textEn} onChange={e => setBc({ ...bc, textEn: e.target.value })} className={INP} maxLength={200} /></Fld>
              </div>
              <div className="flex justify-end">
                <Button size="sm" className={BTN_OK} disabled={bcBusy} onClick={() => void sendBroadcast()}>
                  {bcBusy && <Loader2 className="mr-1 size-3.5 animate-spin" />}
                  {t('sendBroadcast')}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* ---- limits & security ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('setLimits')}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <Fld label={t('maxLocPerOwner')}><Input type="number" inputMode="numeric" value={limits.maxLocationsPerOwner} onChange={e => setLimits({ ...limits, maxLocationsPerOwner: e.target.value })} className={INP} /></Fld>
                <Fld label={t('kycReviewMin')}><Input type="number" inputMode="numeric" value={limits.kycReviewMin} onChange={e => setLimits({ ...limits, kycReviewMin: e.target.value })} className={INP} /></Fld>
                <Fld label={t('sessionIdleMin')}><Input type="number" inputMode="numeric" value={limits.sessionIdleMin} onChange={e => setLimits({ ...limits, sessionIdleMin: e.target.value })} className={INP} /></Fld>
                <Fld label={t('maxOtpPerHour')}><Input type="number" inputMode="numeric" value={limits.maxOtpPerHour} onChange={e => setLimits({ ...limits, maxOtpPerHour: e.target.value })} className={INP} /></Fld>
              </div>
              <div className="flex justify-end">
                <Button size="sm" className={BTN_DARK} onClick={() => saveSys({
                  maxLocationsPerOwner: Math.round(Number(limits.maxLocationsPerOwner) || 5),
                  kycReviewMin: Math.round(Number(limits.kycReviewMin) || 1),
                  sessionIdleMin: Math.round(Number(limits.sessionIdleMin) || 60),
                  maxOtpPerHour: Math.round(Number(limits.maxOtpPerHour) || 8),
                })}>{t('save')}</Button>
              </div>
            </CardContent>
          </Card>

          {/* ---- early access ---- */}
          <Card className={CARD}>
            <CardHeader className="pb-2"><CardTitle className={CARD_T}>{t('earlyAccess')}</CardTitle></CardHeader>
            <CardContent>
              <ScrollTable maxH="max-h-48">
                <Table>
                  <TH cols={['Email', t('date')]} />
                  <TableBody>
                    {data.earlyAccess.map(x => (
                      <TableRow key={x.email}>
                        <TableCell className="text-xs">{x.email}</TableCell>
                        <TableCell className="text-xs">{dt(x.createdAt, bn)}</TableCell>
                      </TableRow>
                    ))}
                    {data.earlyAccess.length === 0 && <EmptyRow span={2} t={t} />}
                  </TableBody>
                </Table>
              </ScrollTable>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className={B_OUT} onClick={exportJson}><Download className="size-4" />{t('exportData')}</Button>
            {canReset && (
              <Button variant="outline" className={BTN_NO} onClick={() => { setCountdown(5); setResetOpen(true) }}><Trash2 className="size-4" />{t('resetDemo')}</Button>
            )}
          </div>
        </div>
      ) : null}

      <AlertDialog open={resetOpen} onOpenChange={(v) => { if (v) setCountdown(5); setResetOpen(v) }}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('resetDemoQ')}</AlertDialogTitle>
            <AlertDialogDescription>{t('resetDemoWarn')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row gap-2">
            <AlertDialogCancel className="flex-1">{t('cancel')}</AlertDialogCancel>
            <Button
              className={`flex-1 ${BTN_NO}`}
              disabled={countdown > 0}
              onClick={doReset}
              aria-disabled={countdown > 0}
            >
              {countdown > 0 ? `${bnNum(countdown)} ${t('resetIn')}` : t('confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ------------------------------------------------------------
// Audit log
// ------------------------------------------------------------
function AuditView({ t, lang, rev }: { t: TFn; lang: Lang; rev: number }) {
  const [rows, setRows] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState(false)
  const bn = lang === 'bn'

  const load = useCallback(async () => {
    setLoading(true); setErr(false)
    const r = await api('/api/admin/audit')
    if (r.ok && r.body?.audit) { setRows(r.body.audit); setErr(false) } else setErr(true)
    setLoading(false)
  }, [])
  useEffect(() => { const tm = setTimeout(load, 0); return () => clearTimeout(tm) }, [load, rev])

  return (
    <div>
      <SectionHead title={t('audit')} desc={t('secAudit')} right={<RefreshBtn onClick={load} t={t} />} />
      {err && <div className="mb-4"><ErrBox onRetry={load} t={t} /></div>}
      {loading && rows.length === 0 ? <SkelRows /> : (
        <ScrollTable>
          <Table>
            <TH cols={[t('date'), t('name'), t('actions'), 'Target']} />
            <TableBody>
              {rows.map(a => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-nowrap text-xs">{dt(a.createdAt, bn)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs font-semibold">{a.actorName}</TableCell>
                  <TableCell className="text-xs"><Badge variant="outline" className={BD_MUT}>{a.action}</Badge></TableCell>
                  <TableCell className="text-xs text-stone-500">{a.target}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <EmptyRow span={4} t={t} />}
            </TableBody>
          </Table>
        </ScrollTable>
      )}
    </div>
  )
}

// ------------------------------------------------------------
// app shell
// ------------------------------------------------------------
export default function AdminApp({ path }: { path: string }) {
  const [lang, setLangState] = useState<Lang>('bn')
  const [booting, setBooting] = useState(true)
  const [me, setMe] = useState<Me | null>(null)
  const [sec, setSec] = useState<SecKey>('overview')
  const [moreOpen, setMoreOpen] = useState(false)
  const [rev, setRev] = useState(0)

  // language (persisted)
  useEffect(() => {
    try {
      const v = localStorage.getItem('hl_lang')
      if (v === 'en' || v === 'bn') setTimeout(() => setLangState(v), 0)
    } catch { /* ignore */ }
  }, [])
  function setLang(l: Lang) {
    setLangState(l)
    try { localStorage.setItem('hl_lang', l) } catch { /* ignore */ }
  }

  const t = useCallback((k: string) => T[k] ? T[k][lang] : k, [lang])
  const can = useCallback((p: string) => (me ? (me.role === 'master_admin' || me.permissions.includes(p)) : false), [me])

  // boot: who am I?
  useEffect(() => {
    let dead = false
    ;(async () => {
      const r = await api('/api/admin/me')
      if (dead) return
      if (r.ok && r.body?.user) setMe(r.body.user as Me)
      else setMe(null)
      setBooting(false)
    })()
    return () => { dead = true }
  }, [])

  // live store sync -> refetch current views
  useEffect(() => {
    const off = onStoreChange(() => setRev(v => v + 1))
    return off
  }, [])

  const allowedNav = useMemo(() => NAV.filter(n => can(n.perm)), [can])
  const primaryNav = allowedNav.slice(0, 4)
  const currentOk = allowedNav.some(n => n.key === sec)
  useEffect(() => {
    if (me && allowedNav.length > 0 && !currentOk) {
      const tm = setTimeout(() => setSec(allowedNav[0].key), 0)
      return () => clearTimeout(tm)
    }
  }, [me, allowedNav, currentOk])

  // ---- render ----
  if (booting) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-stone-100">
        <Loader2 className="size-6 animate-spin text-stone-400" />
      </div>
    )
  }
  if (!me) {
    return <LoginView t={t} lang={lang} onLang={setLang} onDone={(u) => setMe(u)} />
  }

  const secViews: Record<SecKey, React.ReactNode> = {
    overview: can('overview') ? <OverviewView t={t} lang={lang} rev={rev} canSim={can('simulator.use')} /> : <Denied t={t} />,
    owners: can('owners.view') ? <OwnersView t={t} lang={lang} rev={rev} canKyc={can('owners.kyc')} /> : <Denied t={t} />,
    devices: can('devices.manage') ? <DevicesView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    plans: can('plans.manage') ? <PlansView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    orders: can('orders.view') ? <OrdersView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    payouts: can('payouts.manage') ? <PayoutsView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    withdrawals: can('payouts.manage') ? <WithdrawalsView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    guests: can('users.view') ? <GuestsView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    sessions: can('sessions.view') ? <SessionsView t={t} lang={lang} rev={rev} canClose={can('sessions.terminate')} /> : <Denied t={t} />,
    gateways: can('gateways.manage') ? <GatewaysView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    media: can('media.manage') ? <MediaView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
    staff: can('staff.manage') ? <StaffView t={t} lang={lang} rev={rev} me={me} /> : <Denied t={t} />,
    settings: can('settings.manage') ? <SettingsView t={t} lang={lang} rev={rev} canReset={can('data.reset')} /> : <Denied t={t} />,
    audit: can('audit.view') ? <AuditView t={t} lang={lang} rev={rev} /> : <Denied t={t} />,
  }

  function NavBtn({ n, onClick, active }: { n: (typeof NAV)[number]; onClick?: () => void; active?: boolean }) {
    const Icon = n.icon
    return (
      <button
        onClick={onClick}
        aria-current={active}
        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${
          active ? 'bg-teal-700 text-white shadow-sm' : 'text-stone-300 hover:bg-stone-800 hover:text-white'
        }`}
      >
        <Icon className="size-4.5 shrink-0" />
        <span className="truncate">{t(n.label)}</span>
      </button>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-stone-100">
      {/* header */}
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="text-sm font-extrabold tracking-tight text-stone-900">
              <span className="text-rose-500">{'///'}</span>HOTSPOT&nbsp;LAGBE
            </div>
            <Badge variant="outline" className="hidden border-teal-200 bg-teal-50 text-teal-800 sm:inline-flex">
              {me.role === 'master_admin' ? <><Crown className="mr-1 inline size-3" />{t('masterAdmin')}</> : t('roleStaff')}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="hidden max-w-40 truncate text-xs text-stone-500 md:inline">{me.name}</span>
            <button
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              aria-label="language"
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-stone-300 px-2.5 text-xs font-semibold text-stone-600 hover:border-teal-600 hover:text-teal-700"
            >
              <Languages className="size-3.5" />{lang === 'bn' ? 'EN' : 'বাং'}
            </button>
            <button
              onClick={async () => {
                await api('/api/admin/logout', 'POST')
                setMe(null)
              }}
              aria-label={t('logout')}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-stone-300 px-2.5 text-xs font-semibold text-stone-600 hover:border-red-400 hover:text-red-600"
            >
              <LogOut className="size-3.5" /><span className="hidden sm:inline">{t('logout')}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-4 px-0 lg:px-4">
        {/* desktop sidebar */}
        <aside className="sticky top-[57px] hidden h-[calc(100dvh-57px)] w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-stone-200 bg-stone-950 p-3 lg:flex">
          <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-widest text-stone-500">{t('panel')}</div>
          {allowedNav.map(n => <NavBtn key={n.key} n={n} active={sec === n.key} onClick={() => setSec(n.key)} />)}
        </aside>

        {/* content */}
        <main className="min-w-0 flex-1 px-4 pb-28 pt-4 lg:pb-8">
          {secViews[sec]}
        </main>
      </div>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur lg:hidden hd-safe-b" aria-label="admin">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {primaryNav.map(n => {
            const Icon = n.icon
            const active = sec === n.key
            return (
              <button
                key={n.key}
                onClick={() => setSec(n.key)}
                aria-current={active}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-bold ${active ? 'text-teal-700' : 'text-stone-500'}`}
              >
                <Icon className="size-5" />
                <span className="max-w-full truncate px-1">{t(n.label)}</span>
              </button>
            )
          })}
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger asChild>
              <button className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-stone-500">
                <MoreHorizontal className="size-5" />
                <span>{t('more')}</span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[80dvh] overflow-y-auto rounded-t-3xl">
              <SheetHeader className="pb-1">
                <SheetTitle className="text-sm">{t('panel')} — {me.name}</SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-3 gap-2 p-4 pt-0">
                {allowedNav.map(n => {
                  const Icon = n.icon
                  const active = sec === n.key
                  return (
                    <button
                      key={n.key}
                      onClick={() => { setSec(n.key); setMoreOpen(false) }}
                      className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center text-[11px] font-bold transition ${active ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-stone-200 bg-white text-stone-600'}`}
                    >
                      <Icon className="size-5" />
                      <span className="leading-tight">{t(n.label)}</span>
                    </button>
                  )
                })}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </div>
  )
}

function Denied({ t }: { t: TFn }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-stone-200 bg-white p-12 text-center shadow-sm">
      <ShieldX className="size-8 text-stone-300" />
      <p className="text-sm font-semibold text-stone-500">{t('permDenied')}</p>
    </div>
  )
}
