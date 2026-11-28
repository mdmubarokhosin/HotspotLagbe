# PROJECT RULES — Hotspot Lagbe

> এই ফাইলের নিয়মগুলো **বাধ্যতামূলক**। প্রজেক্টের যে-কোনো ডেভেলপমেন্ট সেশন (AI, ডেভেলপার, অটোমেশন — সবার জন্য) শুরুর আগে এই নিয়মগুলো পড়ে নিতে হবে এবং অক্ষরে অক্ষরে মানতে হবে।
>
> These rules are **MANDATORY** for every development session on this project (AI agents, developers, automation — everyone, always).

---

## ১. ZERO UNAUTHORIZED CHANGE POLICY (শূন্য অননুমোদিত পরিবর্তন নীতি)

1. **আপনি অনুমতি না দিলে কোনো ফাইল পরিবর্তন করা যাবে না।**
   No file may be changed without explicit permission from the owner.

2. **কোনো Design, Layout, Color, Font, Spacing পরিবর্তন করা যাবে না।**
   No design, layout, color, font or spacing changes — ever, without permission.

3. **কোনো Component Delete, Replace, Rename বা Redesign করা যাবে না।**
   No component may be deleted, replaced, renamed or redesigned.

4. **বিদ্যমান Functionality, Features, Data এবং Configuration অপরিবর্তিত রাখতে হবে।**
   Existing functionality, features, data and configuration must stay untouched.

5. **নিজের পছন্দে নতুন Library বা Dependency যুক্ত করা যাবে না।**
   Never add new libraries or dependencies on your own initiative.
   (মালিক-অনুমোদিত একমাত্র ব্যতিক্রম: `chart.js`, `firebase`, এবং Bd-MFS-Logo অ্যাসেট সেট।)

6. **Refactoring, Optimization বা Code Cleanup-এর অজুহাতে অন্য কোড পরিবর্তন করা যাবে না।**
   Never touch other code under the excuse of refactoring, optimization or cleanup.

7. **একটি নির্দিষ্ট Feature আপডেট করার অনুমতি মানে পুরো Feature বা তার আশপাশের Design পরিবর্তনের অনুমতি নয়।**
   Permission to update one specific feature is NOT permission to change the whole feature or its surrounding design.

8. **কোনো কাজের জন্য অন্য ফাইল পরিবর্তন অপরিহার্য হলে আগে অনুমতি নিতে হবে।**
   If another file must be modified to complete a task, ask permission FIRST.

---

## ২. ডেটাবেইজ নিয়ম (Database Rules)

- **Firestore কোনোভাবেই ব্যবহার করা যাবে না।** সিস্টেমের সব ডেটা (ফ্ল্যাগ, গেটওয়ে, হোস্ট, লোকেশন, ডিভাইস, গেস্ট, OTP, সেশন, প্ল্যান, অর্ডার, গ্রান্ট, সেশন-লগ, মাসিক আয়, অ্যালার্ট, ব্লক, অডিট — সবকিছু) **শুধুমাত্র Firebase Realtime Database** থেকে লোড ও সেভ হবে।
  - **Firestore is FORBIDDEN.** Everything loads from and saves to **Firebase Realtime Database (RTDB)** only.
  - DB root node: `hotspot_lagbe/db` — সম্পূর্ণ সিস্টেম এই এক JSON ট্রি-তে থাকে।
  - Firebase config: `src/lib/hd/rtdb.ts` — মালিকের দেওয়া `servicebd` প্রজেক্ট config।
  - **ডেমো অ্যাকাউন্ট অটো-ইনপুট**: RTDB খালি থাকলে প্রথম লোডে অটোমেটিক সিড হবে —
    - হোস্ট: `01700000001` (OTP অটো-ফিল)
    - গেস্ট: `01700000002` (OTP অটো-ফিল)
    - অ্যাডমিন: `admin` / `admin123`
    - স্টাফ: `staff1` / `staff123`
  - সিডের পর মালিক নিজের মতো Firebase Console বা অ্যাডমিন প্যানেল থেকে সব পরিবর্তন করতে পারবেন। কোনো অনুমতি ছাড়া সিড ডেটার গঠন (schema) বদলানো যাবে না।

---

## ৩. মিডিয়া/ফাইল হোস্টিং নিয়ম (Media Hosting Rules)

- **Image ও অন্যান্য file upload-এর hosting** হিসেবে **GitHub Repository API** ব্যবহার হবে (Git Data API: blob → tree → commit → ref)।
- GitHub repo, branch, ফোল্ডার পাথ ও API key (PAT) **Master Admin Panel → Media & Storage** থেকে সেটআপ হবে এবং **Realtime Database থেকে লোড** হবে (`hotspot_lagbe/db/mediaCfg`)।
- আপলোড করা ইমেজ **jsDelivr CDN** দিয়ে লোড হবে: `https://cdn.jsdelivr.net/gh/{owner}/{repo}@{branch}/{path}`।
- ফাইল লিস্ট/ডিলিটও GitHub Contents API দিয়ে হবে। কোনো তৃতীয়-পক্ষ স্টোরেজ (Supabase Storage, S3, Firebase Storage) এই প্রজেক্টে যোগ করা যাবে না।

---

## ৪. প্ল্যাটফর্ম নিয়ম (Platform Rules)

- **চার্ট**: সব গ্রাফ/চার্ট শুধু **Chart.js** (`chart.js.org`) দিয়ে — `src/components/hd/HDChart.tsx`।
- **ফন্ট**: সাইট-wide Noto Serif Bangla।
- **সংখ্যা লোকালাইজেশন**: বাংলা মোডে বাংলা ডিজিট (০–৯), ইংরেজি মোডে ইংরেজি (0–9) — `bnNum()`।
- **ডিজাইন প্যালেট**: stone / teal / rose / amber / emerald — কোনো blue/indigo নয়।
- **মোবাইল-ফার্স্ট**: ৯৭% ইউজার মোবাইলে — সব স্ক্রিন মোবাইলে আগে ডিজাইন।
- **কোনো TEST MODE / ডেমো নোটিশ ব্যানার দৃশ্যমান UI-তে থাকবে না** — OTP devCode অটো-ফিল মেকানিজম অবশ্য থাকবে।
- **ডিপ্লয়**: স্ট্যাটিক এক্সপোর্ট (`output: "export"`) → Termux `npm run dev` / `npm run build` → GitHub → Cloudflare Pages।
- **রাউট**: একটিই রুট `/` — সব অ্যাপ hash-route এ (#/portal, #/guest, #/owner, #/admin, #/pay/:orderId)।

---

*Last updated: 2026-11-27 · Owner: Hotspot Lagbe*
