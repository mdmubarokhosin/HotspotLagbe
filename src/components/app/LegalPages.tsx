'use client'

// ============================================================================
// Hotspot Lagbe — legal pages mounted by HashRouter:
//   #/terms    -> TermsView   (শর্তাবলী / Terms & Conditions)
//   #/privacy  -> PrivacyView (গোপনীয়তা নীতি / Privacy Policy)
// Mobile-first, fully desktop responsive, bilingual (bn/en).
// ============================================================================

import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { bnNum, goto } from '@/lib/client'

type Lang = 'bn' | 'en'
type Section = { h: string; ps: string[] }

function initialLang(): Lang {
  if (typeof window === 'undefined') return 'bn'
  try { return localStorage.getItem('hl_lang') === 'en' ? 'en' : 'bn' } catch { return 'bn' }
}

// ---------------------------------------------------------------------------
// Terms & Conditions content
// ---------------------------------------------------------------------------
const TERMS: Record<Lang, { title: string; updated: string; intro: string; secs: Section[] }> = {
  bn: {
    title: 'শর্তাবলী ও নীতি',
    updated: 'সর্বশেষ হালনাগাদ',
    intro: 'Hotspot Lagbe ব্যবহারের আগে এই শর্তাবলী মনোযোগ দিয়ে পড়ুন। পরিষেবা ব্যবহার করলেই আপনি এই শর্তগুলো মেনে নিচ্ছেন।',
    secs: [
      {
        h: '১. পরিষেবার বিবরণ',
        ps: [
          'Hotspot Lagbe একটি কমিউনিটি ওয়াই-ফাই প্ল্যাটফর্ম — দোকান বা বাসার মালিক (হোস্ট) তাদের ইন্টারনেটের একটি অংশ অতিথিদের সাথে ভাগ করে নিতে পারেন, আর অতিথিরা সাশ্রয়ী মূল্যে ইন্টারনেট প্যাক কিনে ব্যবহার করতে পারেন।',
          'প্ল্যাটফর্মটি ফোন নম্বর-ভিত্তিক OTP যাচাই দিয়ে চলে। হোস্ট ও গেস্ট — দুই ধরনের অ্যাকাউন্টই বিনামূল্যে খোলা যায়।',
        ],
      },
      {
        h: '২. হোস্ট (মালিক) শর্ত',
        ps: [
          'হোস্ট হিসেবে যোগ দিতে হলে আপনার বয়স ১৮+ হতে হবে এবং বৈধ NID দিয়ে KYC যাচাই সম্পন্ন করতে হবে। KYC যাচাই না হওয়া পর্যন্ত পেআউট স্থগিত থাকে।',
          'আয়ের ভাগ: প্রতিটি পেইড অর্ডারের নির্ধারিত শতাংশ (ডিফল্ট ৩০%) হোস্টের, বাকিটা প্ল্যাটফর্মের। মাস শেষে হিসাব করে অনুমোদিত হোস্টের ব্যালেন্সে যোগ হয়।',
          'উইথড্র: হোস্ট যেকোনো সময় ব্যালেন্স থেকে টাকা তোলার আবেদন করতে পারেন। আবেদনের সাথে সাথেই ওই অ্যামাউন্ট ব্যালেন্স থেকে কেটে যায়। অ্যাডমিন অনুমোদন করলে পেমেন্ট পাঠানো হয়; বাতিল করলে টাকা অটোমেটিক ব্যালেন্সে ফিরে আসে। সর্বনিম্ন উইথড্র ৳১০০।',
          'হোস্ট নিজের নেটওয়ার্কে যেকোনো সময় শেয়ারিং বন্ধ, গতি সীমা বদলানো, গেস্ট সংখ্যা সীমিত করা বা নির্দিষ্ট গেস্ট ব্লক করার পূর্ণ কর্তৃত্ব রাখেন।',
        ],
      },
      {
        h: '৩. গেস্ট (ব্যবহারকারী) শর্ত',
        ps: [
          'ইন্টারনেট ব্যবহারের জন্য সঠিক ফোন নম্বর দিয়ে OTP যাচাই করে প্যাক কিনতে হয়। প্যাকের মেয়াদ, গতি ও ডেটা সীমা কেনার আগেই দেখানো হয়।',
          'প্যাক সক্রিয় হওয়ার পর সেটির মেয়াদ শেষ বা ডেটা শেষ হলে রিফান্ড প্রযোজ্য নয়। পেমেন্ট সফল হয়ে গ্রান্ট সক্রিয় না হলে সাপোর্টে যোগাযোগ করুন।',
          'অপরিচিত বা অবৈধ কাজে (নেটওয়ার্ক আক্রমণ, অবৈধ কনটেন্ট, অতিরিক্ত ব্যান্ডউইথ অপব্যবহার) ব্যবহার পাওয়া গেলে হোস্ট বা প্ল্যাটফর্ম সেশন বন্ধ করে ব্যবহারকারীকে ব্লক করতে পারে — এক্ষেত্রে কোনো রিফান্ড প্রযোজ্য নয়।',
        ],
      },
      {
        h: '৪. পেমেন্ট',
        ps: [
          'সব পেমেন্ট bKash, Nagad, Rocket-সহ অনুমোদিত মোবাইল ফাইন্যান্সিয়াল সার্ভিস (MFS) ও কার্ড গেটওয়ের মাধ্যমে নেওয়া হয়। পেমেন্ট প্রসেসিং তৃতীয় পক্ষের গেটওয়েতে হয় — আমরা আপনার MFS PIN বা কার্ডের গোপন তথ্য দেখি বা সংরক্ষণ করি না।',
          'টাকার সব হিসাব পইশা-নির্ভুলভাবে সংরক্ষিত হয় এবং বাংলা/ইংরেজি উভয় মোডে স্পষ্টভাবে দেখানো হয়।',
        ],
      },
      {
        h: '৫. নেটওয়ার্ক ও BTRC নিয়ম',
        ps: [
          'আইনের প্রয়োজনে (BTRC-সহ) শুধুমাত্র কানেকশন মেটাডেটা — সময়, MAC, IP, ডেটা পরিমাণ — সর্বোচ্চ ১ (এক) বছর সংরক্ষণ করা হয়। কোনো URL, কনটেন্ট বা ব্রাউজিং তথ্য লগ করা হয় না।',
          'গেস্ট ট্রাফিক এনক্রিপ্টেড টানেলে প্ল্যাটফর্মের গেটওয়ে দিয়ে বের হয় — হোস্টের ব্যক্তিগত নেটওয়ার্ক ও IP গেস্টদের জন্য ব্যবহৃত হয় না।',
        ],
      },
      {
        h: '৬. অ্যাকাউন্ট বন্ধ ও শর্ত ভঙ্গ',
        ps: [
          'ভুয়া তথ্য, পেমেন্ট প্রতারণা বা এই শর্তের যেকোনো লঙ্ঘনে অ্যাকাউন্ট সাসপেন্ড/বন্ধ করা হতে পারে। বন্ধ হওয়া হোস্টের অবশিষ্ট বৈধ ব্যালেন্স যাচাই শেষে ফেরত দেওয়া হয়।',
          'পরিষেবা "যেমন আছে তেমন" ভিত্তিতে দেওয়া। নেটওয়ার্ক বিঘ্ন, বিদ্যুৎ বা আইএসপি সমস্যায় প্ল্যাটফর্ম দায়ী নয়।',
        ],
      },
      {
        h: '৭. শর্ত পরিবর্তন',
        ps: [
          'প্রয়োজনে এই শর্তাবলী হালনাগাদ করা হতে পারে। গুরুত্বপূর্ণ পরিবর্তনের খবর অ্যাপের নোটিফিকেশনে জানানো হবে। পরিবর্তনের পর পরিষেবা চালিয়ে গেলে নতুন শর্ত মেনে নেওয়া হবে ধরে নেওয়া হয়।',
        ],
      },
    ],
  },
  en: {
    title: 'Terms & Conditions',
    updated: 'Last updated',
    intro: 'Please read these terms carefully before using Hotspot Lagbe. By using the service you agree to them.',
    secs: [
      {
        h: '1. What the service is',
        ps: [
          'Hotspot Lagbe is a community Wi-Fi platform — shop or home owners (hosts) share part of their internet with guests, and guests buy affordable internet packs to use it.',
          'The platform runs on phone-number based OTP verification. Both host and guest accounts are free to open.',
        ],
      },
      {
        h: '2. Host terms',
        ps: [
          'Hosts must be 18+ and complete KYC with a valid NID. Payouts stay paused until KYC is verified.',
          'Revenue share: a fixed percentage of every paid order (default 30%) belongs to the host; the rest belongs to the platform. It is settled monthly into the verified host\'s balance.',
          'Withdrawals: hosts can apply to withdraw their balance at any time. The amount is deducted from the balance immediately at apply time. Admin approval sends the money; rejection returns it to the balance automatically. Minimum withdrawal ৳100.',
          'The host keeps full control: pause sharing, change speed limits, cap guest counts and block specific guests at any time.',
        ],
      },
      {
        h: '3. Guest terms',
        ps: [
          'Buying a pack requires OTP verification with a correct phone number. Duration, speed and data limits are shown before purchase.',
          'No refunds once a pack is activated and its time/data is used or expired. If a payment succeeds but the grant does not activate, contact support.',
          'Abusive or illegal use (network attacks, unlawful content, bandwidth abuse) lets the host or the platform terminate the session and block the user — no refund applies in that case.',
        ],
      },
      {
        h: '4. Payments',
        ps: [
          'All payments are taken through approved mobile financial services (bKash, Nagad, Rocket and others) and card gateways. Payment processing happens at the third-party gateway — we never see or store your MFS PIN or card secrets.',
          'All money is tracked exactly in poisha and displayed clearly in both Bangla and English modes.',
        ],
      },
      {
        h: '5. Network & BTRC rules',
        ps: [
          'Where the law requires it (including BTRC), only connection metadata — time, MAC, IP, data volume — is retained for up to 1 (one) year. No URLs, content or browsing data are ever logged.',
          'Guest traffic leaves through an encrypted tunnel via the platform gateway — the host\'s private network and IP are never used for guest traffic.',
        ],
      },
      {
        h: '6. Suspension and breaches',
        ps: [
          'Accounts may be suspended or closed for false information, payment fraud or any breach of these terms. A closed host\'s remaining legitimate balance is returned after review.',
          'The service is provided "as is". The platform is not liable for network interruptions, power cuts or ISP problems.',
        ],
      },
      {
        h: '7. Changes to these terms',
        ps: [
          'These terms may be updated when needed. Important changes will be announced in the app notifications. Continuing to use the service after a change means you accept the new terms.',
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Privacy Policy content
// ---------------------------------------------------------------------------
const PRIVACY: Record<Lang, { title: string; updated: string; intro: string; secs: Section[] }> = {
  bn: {
    title: 'গোপনীয়তা নীতি',
    updated: 'সর্বশেষ হালনাগাদ',
    intro: 'আপনার তথ্যের গোপনীয়তা আমাদের কাছে গুরুত্বপূর্ণ। এই নীতিতে বলা আছে কী তথ্য নেওয়া হয়, কেন নেওয়া হয়, আর কীভাবে সুরক্ষিত থাকে।',
    secs: [
      {
        h: '১. যেসব তথ্য নেওয়া হয়',
        ps: [
          'ফোন নম্বর — OTP যাচাই ও অ্যাকাউন্ট চিহ্নিত করার জন্য। গেস্ট তালিকায় নম্বরের কিছু অংশ লুকানো থাকে (যেমন 01700***001)।',
          'KYC তথ্য (হোস্ট) — পুরো নাম, NID নম্বর, পেমেন্ট মাধ্যম ও নম্বর; শুধু পেআউট যাচাইয়ের জন্য।',
          'কানেকশন মেটাডেটা — সেশনের সময়, ডিভাইস MAC, IP, ডেটা পরিমাণ; আইনি প্রয়োজনে সর্বোচ্চ ১ বছর রাখা হয়।',
          'অর্ডার ও পেমেন্ট রেফারেন্স — প্যাক, অ্যামাউন্ট, গেটওয়ে, ট্রানজেকশন আইডি।',
        ],
      },
      {
        h: '২. যা কখনো সংগ্রহ করা হয় না',
        ps: [
          'আপনি কোন ওয়েবসাইট দেখছেন, কী কনটেন্ট ডাউনলোড করছেন — এমন ব্রাউজিং/কনটেন্ট তথ্য আমরা কখনো লগ করি না।',
          'MFS PIN, কার্ড নম্বর বা ব্যাংকিং গোপন তথ্য — পেমেন্ট সম্পূর্ণ গেটওয়েতেই হয়।',
          'কন্টাক্ট তালিকা, ফাইল, ফটো বা ডিভাইসের ব্যক্তিগত ডেটা।',
        ],
      },
      {
        h: '৩. তথ্য কোথায় থাকে',
        ps: [
          'সব সিস্টেম ডেটা একটি সুরক্ষিত Firebase Realtime Database-এ থাকে (Firestore ব্যবহার করা হয় না)। ছবি/ফাইল হোস্টিং হয় মালিকের নিজের GitHub রিপোতে, দেখানো হয় jsDelivr CDN দিয়ে।',
          'হোস্ট ও গেস্ট অ্যাপের মধ্যে তথ্য ন্যূনতম রাখা হয়: হোস্ট কখনো গেস্টের পূর্ণ ফোন নম্বর বা ডিভাইস তথ্য দেখেন না — শুধু ছোট রেফারেন্স কোড।',
        ],
      },
      {
        h: '৪. তথ্য কোথায় ব্যবহৃত হয়',
        ps: [
          'শুধু পরিষেবা চালাতে: OTP পাঠানো, প্যাক সক্রিয়করণ, আয়ের হিসাব, পেআউট ও উইথড্র প্রসেসিং, সাপোর্ট।',
          'আমরা আপনার তথ্য বিজ্ঞাপনদাতাকে বিক্রি করি না বা মার্কেটিংয়ে ব্যবহার করি না। আইনি আদেশে (BTRC/আইন-শৃঙ্খলা) শুধু প্রয়োজনীয় মেটাডেটা সরকারি সংস্থাকে দেওয়া হতে পারে।',
        ],
      },
      {
        h: '৫. আপনার নিয়ন্ত্রণ',
        ps: [
          'যেকোনো সময় প্রোফাইলের নাম, পেমেন্ট মাধ্যম ও নম্বর বদলাতে পারবেন; ভাষা বদলাতে পারবেন; লগআউট করতে পারবেন।',
          'অ্যাকাউন্ট বা তথ্য মুছে ফেলার অনুরোধে সাপোর্টে যোগাযোগ করুন — আইনগত সংরক্ষণ-শর্ত (মেটাডেটা ১ বছর) ছাড়া বাকি তথ্য মুছে ফেলা হয়।',
        ],
      },
      {
        h: '৬. নীতি হালনাগাদ',
        ps: [
          'এই নীতি প্রয়োজনে হালনাগাদ হতে পারে; গুরুত্বপূর্ণ পরিবর্তন অ্যাপে জানানো হবে। প্রশ্ন থাকলে অ্যাপের সাপোর্টে যোগাযোগ করুন।',
        ],
      },
    ],
  },
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated',
    intro: 'Your privacy matters to us. This policy explains what data we collect, why, and how it stays protected.',
    secs: [
      {
        h: '1. What we collect',
        ps: [
          'Phone number — for OTP verification and identifying your account. Numbers are partially masked in host/guest lists (e.g. 01700***001).',
          'KYC data (hosts) — full name, NID number, payout method and number; only for payout verification.',
          'Connection metadata — session times, device MAC, IP, data volume; retained for at most 1 year where the law requires.',
          'Order and payment references — pack, amount, gateway, transaction id.',
        ],
      },
      {
        h: '2. What is never collected',
        ps: [
          'We never log which websites you visit or what content you download — no browsing or content data.',
          'MFS PINs, card numbers or banking secrets — payments happen entirely at the gateway.',
          'Contact lists, files, photos or personal data on your device.',
        ],
      },
      {
        h: '3. Where data lives',
        ps: [
          'All system data lives in one secure Firebase Realtime Database (Firestore is never used). Image/file hosting lives in the owner\'s own GitHub repo and is served via jsDelivr CDN.',
          'Data is kept minimal between apps: a host never sees a guest\'s full phone number or device details — only a short reference code.',
        ],
      },
      {
        h: '4. How data is used',
        ps: [
          'Only to run the service: sending OTPs, activating packs, earnings accounting, payout and withdrawal processing, support.',
          'We never sell your data to advertisers or use it for marketing. On lawful orders (BTRC/law enforcement) only the required metadata may be shared with authorities.',
        ],
      },
      {
        h: '5. Your control',
        ps: [
          'Change your profile name, payout method and number anytime; change the language; log out.',
          'To delete your account or data, contact support — everything is removed except legally required retention (metadata for 1 year).',
        ],
      },
      {
        h: '6. Updates to this policy',
        ps: [
          'This policy may be updated when needed; important changes are announced in the app. For questions, contact support in the app.',
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// shared legal page shell
// ---------------------------------------------------------------------------
function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const [lang, setLang] = useState<Lang>(initialLang)
  const bn = lang === 'bn'
  const data = kind === 'terms' ? TERMS[lang] : PRIVACY[lang]

  useEffect(() => {
    try { localStorage.setItem('hl_lang', lang) } catch { /* ignore */ }
  }, [lang])
  useEffect(() => { document.title = `Hotspot Lagbe — ${data.title}` }, [data.title])

  return (
    <div className="flex min-h-dvh flex-col bg-[#fafaf9] text-stone-900">
      {/* header */}
      <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-[#fafaf9]/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center gap-3 px-4">
          <button onClick={() => goto('#/')} className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-stone-900">
            <span className="text-rose-500">{'///'}</span>HOTSPOT&nbsp;LAGBE
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => goto(kind === 'terms' ? '#/privacy' : '#/terms')}
              className="hidden rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-bold text-stone-600 shadow-sm hover:border-teal-300 hover:text-teal-800 sm:block"
            >
              {kind === 'terms' ? (bn ? 'গোপনীয়তা নীতি' : 'Privacy Policy') : (bn ? 'শর্তাবলী' : 'Terms & Conditions')}
            </button>
            <button
              onClick={() => setLang(l => (l === 'bn' ? 'en' : 'bn'))}
              className="flex h-8 items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-xs font-bold text-stone-600 shadow-sm"
            >
              {lang === 'bn' ? 'EN' : 'বাং'}
            </button>
            <button onClick={() => goto('#/owner')} className="rounded-full bg-teal-700 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition hover:bg-teal-800">
              {bn ? 'অ্যাপ খুলুন' : 'Open app'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="border-b border-stone-200/70 bg-gradient-to-b from-white to-[#eef4f1] py-12">
          <div className="mx-auto max-w-4xl px-4">
            <button onClick={() => goto('#/')} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-stone-500 hover:text-teal-800">
              <ArrowLeft className="h-3.5 w-3.5" /> {bn ? 'হোমপেজে ফিরে যান' : 'Back to the homepage'}
            </button>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">{data.title}</h1>
            <p className="mt-2 text-[12px] font-semibold text-stone-400">
              {data.updated}: {bn ? bnNum('০৯/১২/২০২৫') : '09/12/2025'} · Hotspot Lagbe
            </p>
            <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-stone-600">{data.intro}</p>
          </div>
        </section>

        <section className="py-10">
          <div className="mx-auto max-w-4xl px-4">
            <div className="grid gap-4 md:grid-cols-2">
              {data.secs.map((s, i) => (
                <article key={i} className={`rounded-2xl border border-stone-200 bg-white p-5 shadow-sm ${i === 0 ? 'md:col-span-2' : ''}`}>
                  <h2 className="text-[15px] font-extrabold text-stone-900">{s.h}</h2>
                  <div className="mt-2.5 flex flex-col gap-2">
                    {s.ps.map((p, j) => (
                      <p key={j} className="text-[13px] leading-relaxed text-stone-600">{p}</p>
                    ))}
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
              <p className="text-[12px] font-semibold text-teal-900">
                {bn ? 'পরের পাতা: ' : 'Next page: '}
                {kind === 'terms' ? (bn ? 'গোপনীয়তা নীতি' : 'Privacy Policy') : (bn ? 'শর্তাবলী ও নীতি' : 'Terms & Conditions')}
              </p>
              <button
                onClick={() => goto(kind === 'terms' ? '#/privacy' : '#/terms')}
                className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-4 py-2 text-[12px] font-bold text-white transition hover:bg-teal-800"
              >
                {bn ? 'খুলুন' : 'Open'} <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-stone-400">
          <span>© {bn ? bnNum(new Date().getFullYear()) : new Date().getFullYear()} Hotspot Lagbe — {data.title}</span>
          <button onClick={() => goto('#/setup')} className="font-semibold text-stone-500 hover:text-teal-800">
            {bn ? 'রাউটার সেটআপ গাইড' : 'Router setup guide'}
          </button>
        </div>
      </footer>
    </div>
  )
}

export function TermsView(): ReactNode { return <LegalPage kind="terms" /> }
export function PrivacyView(): ReactNode { return <LegalPage kind="privacy" /> }
