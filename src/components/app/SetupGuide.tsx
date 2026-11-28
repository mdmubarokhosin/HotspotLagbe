'use client'

// ============================================================================
// Hotspot Lagbe — FULL router setup guide page (#/setup).
// All content is taken from the original public guide
// (https://hotspotde.com/setup.html + setup.js: intro, three paths,
// router compatibility table, installer downloads, OpenWrt prerequisite,
// what-you-need, safety, help & WhatsApp) — rebranded to Hotspot Lagbe.
// Mobile-first; fully desktop responsive; bilingual (bn/en).
// ============================================================================

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, Clock, Download, FileText,
  HelpCircle, Laptop, MessageCircle, Package, Power, Router as RouterIcon,
  ShieldCheck, Terminal, Zap,
} from 'lucide-react'
import { bnNum, goto } from '@/lib/client'

type Lang = 'bn' | 'en'

// ---- full guide copy (from hotspotde.com/setup.html, rebranded) ----
const S: Record<Lang, Record<string, string>> = {
  bn: {
    title: 'রাউটার সেটআপ',
    gK: 'রাউটার সেটআপ',
    gTitle: 'হাতে-কলমে রাউটার সেটআপ',
    gLead: 'Hotspot Lagbe চালু করতে পারে এমন রাউটার অনেক আছে। কোন পথটি আপনার জন্য ঠিক, কী কী লাগবে, আর আপনার নেটওয়ার্কে আসলে কী বদলাবে — সব এক পাতায় সোজা ভাষায়।',
    gHonest: 'যন্ত্রটি বসিয়ে দেওয়ার কাজটি Hotspot Lagbe-এর অপারেটর/টিম করে। শুধু বক্স পথ বেছে নিলে আপনাকে নিজে কিছু ফ্ল্যাশ করতে হবে না — রাউটার শুধু আগের মতোই কাজ করবে।',
    pkK: 'তিনটি পথ',
    pkTitle: 'আপনার অবস্থা বেছে নিন',
    pkLead: 'নিচের তিনটি বাটনের একটি চাপুন। প্রতিটিতে বলা আছে কত পরিশ্রম লাগবে, আপনার নেটওয়ার্কে কী বদলাবে, আর কাজটি কে করবে।',
    pTabA: 'আমার রাউটার আছে',
    pTabB: 'নতুন রাউটার কিনবো',
    pTabC: 'শুধু একটি বক্স',
    kEffort: 'আপনার পরিশ্রম',
    kChanges: 'নেটওয়ার্কে কী বদলাবে',
    kWho: 'কাজটি কে করবে',
    paT: 'আমার রাউটার আছে', paTag: 'আগে যাচাই হবে',
    paLead: 'আপনার নিজের রাউটারটি হয়তো এখনই চলবে। আমরা মডেল ও হার্ডওয়্যার ভার্সন দেখে বলব এটি সমর্থিত কি না। সমর্থিত হলে ওই রাউটারেই আমাদের সফটওয়্যার বসিয়ে দেওয়া হয়।',
    paEffort: 'দোকান বা বাসায় সেটআপের সময় একজন থাকতে হবে, মোটামুটি ২ ঘণ্টা। বাড়তি কিছু কেনার দরকার নেই।',
    paChanges: 'ওয়াই-ফাইয়ের নাম ও পাসওয়ার্ড আগের মতোই থাকে। শুধু অতিথিদের জন্য আলাদা একটি "Hotspot Lagbe" নেটওয়ার্ক যুক্ত হয়।',
    paWho: 'সব কাজ আমাদের অপারেটর/টিম করে। আপনাকে নিজে কোনো ফাইল বা কমান্ড ছুঁতে হবে না।',
    paWarn: 'সৎভাবে বলছি: রাউটারটিতে OpenWrt চলতেই হবে, আর কিছু মডেলে তা চলে না — বিশেষ করে যেগুলোতে মেমরি খুব কম বা আইএসপির লক করা ফার্মওয়্যার আছে। সেটআপের সময় আপনার বাসার ওয়াই-ফাই প্রায় ১৫ মিনিট বন্ধ থাকবে (রাউটার নতুন করে চালু হয়)। এখানে কেউ ইন্টারনেট ব্যবহার করলে আগে জানিয়ে রাখুন।',
    paTip: 'আপনার রাউটারটি নিচের তালিকায় আছে কি না দেখে নিন। তালিকায় না থাকলেও চিন্তা নেই — "শুধু একটি বক্স" পথটি সব রাউটারেই চলে।',
    pbT: 'নতুন রাউটার কিনবো', pbTag: 'সবচেয়ে সহজ পথ',
    pbLead: 'নিচের সমর্থিত তালিকাটিই আপনার কেনাকাটার তালিকা। যেকোনো স্থানীয় দোকান থেকে কিনতে পারেন — আমরা কোনো দাম বলে দিই না, দোকানে জিজ্ঞেস করে নিন।',
    pbEffort: 'একটি রাউটার কিনতে হবে, আর সেটআপের দিন প্রায় ২ ঘণ্টা কেউ থাকতে হবে।',
    pbChanges: 'নতুন রাউটারটিই আপনার মূল রাউটার হবে: আপনার নিজের ওয়াই-ফাই (আপনার দেওয়া নাম-পাসওয়ার্ডে) আর অতিথিদের জন্য আলাদা "Hotspot Lagbe" — দুটোই একসাথে চলবে।',
    pbWho: 'রাউটার কেনা আপনার কাজ, বাকি সব আমাদের অপারেটর/টিম করে দেয়।',
    pbTip: 'আমাদের এক নম্বর সুপারিশ: Cudy WR3000 v1 — ২৫৬ MB মেমরি, ওয়েব পেজ থেকেই সহজে ইনস্টল হয়, আর নষ্ট হলে রিকভারি ব্যবস্থাও সহজ। বদলে অনেক জনপ্রিয় Xiaomi AX3000T-ও ভালো কাজ করে।',
    pbWarn: 'সাবধান! বাজারে এখন "WR3000 2.0" নামের আরেকটি সংস্করণ পাওয়া যায় — এতে ভিন্ন প্রসেসর বসানো, আর এটি সমর্থিত নয়। কেনার আগে রাউটারের নিচের স্টিকারে ঠিক কোন সংস্করণ লেখা আছে দেখে নিন; দাম যতই ভালো হোক, ভুল সংস্করণ কিনবেন না।',
    pcT: 'শুধু একটি বক্স', pcTag: 'রাউটার ছোঁয়া হবে না',
    pcLead: 'আপনি একটি ছোট বক্স কিনবেন। এক টুকরো ক্যাবল দিয়ে বক্সটি আপনার বর্তমান রাউটারের সাথে লাগানো হয় — আপনার রাউটার আর ওয়াই-ফাই একদমই ছোঁয়া হয় না।',
    pcEffort: 'সবচেয়ে কম পরিশ্রম: একটি ছোট বক্স, একটি খালি ল্যান পোর্ট, একটি পাওয়ার সকেট, আর একটি ক্যাবল। বাকি কাজ আমাদের অপারেটর/টিম করে।',
    pcChanges: 'আপনার নেটওয়ার্কে কিছুই বদলায় না — একই নাম, একই পাসওয়ার্ড, একই রাউটার। শুধু অতিথিদের জন্য আলাদা একটি "Hotspot Lagbe" ওয়াই-ফাই যুক্ত হয়।',
    pcWho: 'পুরো কাজ আমাদের অপারেটর/টিম করে। এমনকি ইনস্টলার বা কনফিগ ফাইলও আপনার ছুঁতে হবে না — আপনি কিছুই ফ্ল্যাশ করছেন না।',
    pcTip: 'কিছুই বদলাতে না চাইলে বা নিজের রাউটার ঝুঁকিতে ফেলতে না চাইলে এটিই সবচেয়ে ভালো পথ। আইএসপির দেওয়া ONU/রাউটার হলেও সমস্যা নেই — ওটাও ফ্ল্যাশ করা লাগে না।',
    pcWarn: 'একটাই অসুবিধা: বিদ্যুৎ খরচের জন্য একটি বাড়তি ডিভাইস থাকবে। লোডশেডিং এখানে সাধারণ ব্যাপার, তাই ছোট একটি UPS (মিনি DC রাউটার UPS) লাগিয়ে দিলে হটস্পট বন্ধ হয়ে যাবে না আর হঠাৎ বিদ্যুৎ গেলে বক্সের ক্ষতিও কম হবে।',
    rtK: 'রাউটার সামঞ্জস্য', rtTitle: 'কোন রাউটারে চলবে',
    rtLead: 'বাংলাদেশে সাধারণত যে রাউটারগুলো দেখা যায়, সেগুলোর তালিকা ও রায়। রায় সবসময় আপনার রাউটারের স্টিকারে লেখা হুবহু হার্ডওয়্যার ভার্সনের উপর নির্ভর করে।',
    cModel: 'মডেল', cOpenwrt: 'OpenWrt?', cRam: 'মেমরি যথেষ্ট?', cPath: 'সুপারিশকৃত পথ', cNote: 'মন্তব্য',
    rtCaveat: 'সামঞ্জস্য শুধু মডেলের নামের উপর নয়, ঠিক কোন হার্ডওয়্যার ভার্সনের উপর নির্ভর করে — একই নামের রাউটারে ভিন্ন চিপ থাকতে পারে। তাই ফ্ল্যাশ করার আগে স্টিকারের ভার্সনটি openwrt.org-এর Table of Hardware পাতায় মিলিয়ে নেওয়া হয়। অনিশ্চিত হলে আমাদের টিম সবসময় অ্যাড-অন বক্স পথটি বেছে নেয়।',
    tohLink: 'openwrt.org তালিকায় দেখুন',
    owYes: 'OpenWrt 24.10', owPartial: 'আংশিক / পরীক্ষামূলক', owNo: 'চলে না',
    ramYes: 'হ্যাঁ (১২৮ MB+)', ramNo: 'খুব কম',
    pathOwn: 'নিজের রাউটার', pathAddon: 'অ্যাড-অন বক্স',
    dlK: 'ইনস্টলার ডাউনলোড', dlTitle: 'আপনার রাউটারের ইনস্টলার নামান',
    dlLead: 'নিচের তালিকা থেকে আপনার রাউটার খুঁজে নিন, তারপর যে দুটি পথের একটি আপনি চান সেটির বাটনে চাপুন — ফাইলটি সাথে সাথেই নামতে শুরু করবে। কিছু লিখতে হবে না, কোনো কোড নেই, কোনো নিবন্ধন নেই।',
    dlChoiceLead: 'প্রতিটি রাউটারের জন্য দুটি আলাদা ইনস্টলার আছে — কোনটি আপনার দরকার আগে ঠিক করে নিন:',
    dlOwnT: 'নিজের ওয়াই-ফাই + Hotspot Lagbe',
    dlOwnP: 'রাউটারটিই আপনার মূল রাউটার হয়ে যাবে: আপনার নিজের ওয়াই-ফাই (নাম-পাসওয়ার্ড আপনার হাতে) আর গেস্টদের জন্য আলাদা "Hotspot Lagbe" — দুটোই একসাথে।',
    dlBoxT: 'শুধু সেটআপ বক্স',
    dlBoxP: 'আপনার বর্তমান রাউটার ও ওয়াই-ফাই একদমই ছোঁয়া হবে না। এই রাউটারটি শুধু অতিথিদের "Hotspot Lagbe" ছড়াবে।',
    dlOwnBtn: 'নিজের ওয়াই-ফাই + Hotspot Lagbe',
    dlBoxBtn: 'শুধু সেটআপ বক্স',
    dlZip: 'ZIP ফাইল', dlRec: 'প্রথম পছন্দ',
    dlUnsupported: 'OpenWrt চলবে না — এই রাউটারের জন্য ইনস্টলার নেই। "শুধু একটি বক্স" পথটি ব্যবহার করুন।',
    dlBundle: 'সব ইনস্টলার এক ZIP-এ',
    dlStepsT: 'ইনস্টলার চালানোর নিয়ম',
    dl2s1: 'ZIP ফাইলটি একটি ফোল্ডারে আনজিপ করুন (সব ফাইল একসাথে থাকতে হবে)।',
    dl2s2: 'ল্যাপটপের ক্যাবল রাউটারের একটি ল্যান পোর্টে লাগান, ল্যাপটপের ওয়াই-ফাই বন্ধ রাখুন।',
    dl2s3: 'install-box.cmd ফাইলে ডাবল-ক্লিক করুন, তারপর অপেক্ষা করুন — বাকিটা নিজে নিজেই হয়ে যাবে।',
    dlNote: 'ইনস্টলারটি নিজে নিজেই কাজ শেষ করে: বক্সটি প্রথমবার চালু হওয়ার সময় আমাদের সার্ভারে নিজেকে নিবন্ধন করে এবং আমরাই সেটি অনুমোদন করি — তাই আপনাকে কোনো কোড হাতে লিখতে বা কোথাও থেকে নিতে হবে না। ডাবল-ক্লিক করার আগে ফোল্ডারের সব ফাইল একসাথে রাখুন।',
    preT: 'ডাবল-ক্লিক করার আগে: রাউটারে OpenWrt থাকতেই হবে',
    preP: 'এই ZIP ফাইলে রাউটারের ফার্মওয়্যার নেই — এটি কোনো রাউটার ফ্ল্যাশ করে না। এটি শুধু Hotspot Lagbe সফটওয়্যার যোগ করে, আর সেটি কাজ করে শুধু তখনই যখন রাউটারটি আগে থেকেই OpenWrt চালাচ্ছে। ফলে ক্রমটি এই রকম:',
    pre1: 'প্রথমে রাউটারে OpenWrt 24.10 বসাতে হবে (আপনার নিজের রাউটারে — অথবা আমরা করে দেব)।',
    pre2: 'তারপর এই ফোল্ডারের install-box.cmd ফাইলে ডাবল-ক্লিক করুন।',
    pre3: 'বক্সটি নিজেকে নিবন্ধন করবে, আমরা অনুমোদন দেব, তারপর শেয়ারিং চালু হবে।',
    preWarn: 'OpenWrt ছাড়া ডাবল-ক্লিক করলে ইনস্টলার থেমে যাবে এবং একটি বার্তা দেখাবে (রাউটারের কোনো ক্ষতি হবে না) — শুধু "OpenWrt version" পরীক্ষাটি ব্যর্থ হবে। Xiaomi 4A/4C/AX3000T-এ OpenWrt বসানো কঠিন এবং কিছু ইউনিটে সম্ভবই নয়; Cudy WR3000-এ এটি সহজ (রাউটারের নিজের পাতায় একটি ফাইল আপলোড)।',
    preHelpBtn: 'সাহায্য দরকার? সময় ঠিক করুন',
    hpK: 'সাহায্য', hpTitle: 'নিজে না পারলে, আমরা করে দেব',
    hpLead: 'অনেকের কাছে OpenWrt বসানো কঠিন — এটা স্বাভাবিক। আপনি একা করতে না চাইলে আমরা দূর থেকে যোগাযোগ করে সাহায্য করি, অথবা লিখিত নির্দেশনা দিই।',
    hp1t: 'ফোনে বা অনলাইনে সাহায্য',
    hp1p: 'ফোন কল বা স্ক্রিন শেয়ারে আমরা ধাপে ধাপে বলে দিই — সাধারণত ১৫–৩০ মিনিট। আপনার রাউটার আপনার কাছেই থাকে, কোথাও পাঠাতে হয় না।',
    hp2t: 'ধাপে ধাপে লিখিত নির্দেশনা',
    hp2p: 'আপনার রাউটারের মডেল অনুযায়ী ছবিসহ নির্দেশনা — কোন ফাইল নামাবেন, কোথায় আপলোড করবেন, কোন ঘরে কী লিখবেন। চাইলে নিজে নিজেই করে ফেলতে পারবেন।',
    hp3t: 'প্রস্তুত রাউটার নিন',
    hp3p: 'আগেই প্রস্তুত করা রাউটার নিলে আপনাকে কিছুই করতে হয় না — প্লাগ ইন করলেই কাজ শুরু, কোনো ফ্ল্যাশিং নেই।',
    hpStep1: 'অ্যাপে লগইন করে "সাহায্য দরকার" জানান, অথবা অপারেটরের সঙ্গে যোগাযোগ করুন।',
    hpStep2: 'আপনার রাউটারের মডেল ও স্টিকারের হার্ডওয়্যার ভার্সন জানান।',
    hpStep3: 'একটি সময় ঠিক করুন — তারপর আমরা একসাথে সেটআপ শেষ করি।',
    hpNote: 'মনে রাখবেন: আপনার রাউটারে যদি OpenWrt চলতে না পারে (খুব কম মেমরি বা আইএসপির লক করা ফার্মওয়্যার), তাহলে ফ্ল্যাশ করার চেষ্টা করবেন না — অ্যাড-অন বক্স পথটি নিন, সেখানে কোনো ফ্ল্যাশিং নেই।',
    hcLead: 'সরাসরি কথা বলতে চান? WhatsApp-এ লিখুন — আমরা সাধারণত একই দিনে উত্তর দিই।',
    hcBtn: 'WhatsApp-এ মেসেজ দিন',
    hcNote: 'এটি শুধু WhatsApp — ফোন করে কল করার নম্বর নয়। মেসেজে আপনার রাউটারের মডেল আর স্টিকারের হার্ডওয়্যার ভার্সন লিখে দিন, তাহলে দ্রুত সাহায্য করতে পারব।',
    hcMsg: 'আসসালামু আলাইকুম। আমার Hotspot Lagbe সেটআপে সাহায্য দরকার। আমার রাউটার: (মডেল লিখুন)',
    hpCta: 'অ্যাপ খুলুন',
    ndK: 'হাতে রাখুন', ndTitle: 'আমাদের যা লাগবে',
    ndLead: 'সেটআপের দিনের জন্য এতটুকুই দরকার। বাকি সব আমাদের টিম নিয়ে আসে।',
    nd1: 'একটি রাউটার, কিংবা ছোট বক্সটি — কোন পথ বেছে নিলেন তার উপর নির্ভর করে।',
    nd2: 'রাউটারের কাছে একটি খালি পাওয়ার সকেট, আর বক্সের জন্য একটি ছোট টেবিল-জায়গা।',
    nd3: 'একটি ছোট UPS রাখাই ভালো — লোডশেডিংয়ে হটস্পট চালু থাকে আর হঠাৎ বিদ্যুৎ গেলে বক্সের ক্ষতি হয় না।',
    nd4: 'রাউটারের WAN পোর্টে ইন্টারনেট থাকতে হবে — অর্থাৎ আপনার আইএসপির লাইন আগে থেকেই চালু থাকবে।',
    sfK: 'নিরাপত্তা', sfTitle: 'আপনার নেটওয়ার্ক আপনারই থাকে',
    sf1t: 'আলাদা গেস্ট নেটওয়ার্ক',
    sf1p: 'অতিথিরা আপনার ব্যক্তিগত ওয়াই-ফাই, ফোন বা কম্পিউটার কখনো দেখতে পান না।',
    sf2t: 'আপনার আইপি নয়',
    sf2p: 'অতিথির সব ট্রাফিক এনক্রিপ্টেড টানেলে আমাদের গেটওয়ে দিয়ে বের হয়, আপনার সংযোগ দিয়ে নয়।',
    sf3t: 'সময়সূচি',
    sf3p: 'শুধু দোকান খোলার সময় শেয়ার করুন। বাকি সময় নিজে থেকেই বন্ধ।',
    sfSafe: 'গেস্ট আইসোলেশন শুধু কাগজে নয় — রাউটারের ফায়ারওয়াল নিয়মে যাচাই করা।',
    gCtaTitle: 'সেটআপের জন্য প্রস্তুত?',
    gCtaLead: 'অ্যাপ খুলুন, ফোন নম্বর দিয়ে লগইন করুন। রাউটার নিয়ে বাকি কাজ আমাদের টিম করে দেবে।',
    gHome: 'হোমপেজে ফিরে যান',
    backHome: 'হোম',
  },
  en: {
    title: 'Router setup',
    gK: 'Router setup',
    gTitle: 'Router setup, step by step',
    gLead: 'Plenty of routers can run Hotspot Lagbe. Which path fits you, what you need, and what actually changes on your network — all on this page, in plain language.',
    gHonest: 'The Hotspot Lagbe operator/team does the installation. If you pick the box path you never flash anything yourself — your router just keeps working as it does today.',
    pkK: 'Three paths',
    pkTitle: 'Pick where you are',
    pkLead: 'Tap one of the three buttons. Each one says how much effort it costs you, what changes on your network, and who does the work.',
    pTabA: 'I have a router',
    pTabB: "I'll buy a router",
    pTabC: 'Just a box',
    kEffort: 'Your effort',
    kChanges: 'What changes on your network',
    kWho: 'Who does the work',
    paT: 'I already have a router', paTag: 'we check it first',
    paLead: 'Your existing router may already work. We check the model and the hardware version and tell you whether it is supported. If it is, we install our software on that router.',
    paEffort: 'Someone has to be at the shop or home for about 2 hours. You do not have to buy anything extra.',
    paChanges: 'Your Wi-Fi keeps the same name and password. A separate "Hotspot Lagbe" network opens alongside it for guests.',
    paWho: 'Our operator/team does all of it. You never touch a file or a command.',
    paWarn: 'Honestly: the router must run OpenWrt, and some models cannot — especially ones with very little memory or with locked ISP firmware. During setup your home Wi-Fi goes down for about 15 minutes while the router restarts. Tell anyone who is using the internet at that time.',
    paTip: 'Check whether your router is in the table below. If it is not, nothing is lost — the "just a box" path works with any router.',
    pbT: "I'll buy a new router", pbTag: 'easiest path',
    pbLead: 'The supported list below is your shopping list. Buy from any local shop — we do not quote prices, so ask at the shop.',
    pbEffort: 'Buy one router, and have someone around for about 2 hours on setup day.',
    pbChanges: 'The new router becomes your main router: your own Wi-Fi (with the name and password you set) plus a separate "Hotspot Lagbe" network for guests.',
    pbWho: 'Buying the router is your part; our operator/team does everything else.',
    pbTip: 'Our number-one pick: Cudy WR3000 v1 — 256 MB RAM, easy install from its own web page, and recovery built in. The popular Xiaomi AX3000T is a good common alternative.',
    pbWarn: 'Careful! A second version called "WR3000 2.0" is now on the market — it has a different processor and is NOT supported. Before paying, check which exact version is printed on the sticker under the router. However good the price looks, do not buy the wrong version.',
    pcT: 'Just a box', pcTag: 'your router is never touched',
    pcLead: 'You buy a small box. A short cable connects it to your current router — your router and Wi-Fi are never touched.',
    pcEffort: 'Least effort of all: one small box, one free LAN port, one power socket and one cable. Our operator/team does the rest.',
    pcChanges: 'Nothing changes on your network — same name, same password, same router. Only a separate "Hotspot Lagbe" Wi-Fi opens for guests.',
    pcWho: 'The whole job is done by our operator/team. You never even touch an installer or a config file — you flash nothing.',
    pcTip: 'If you do not want to change anything, or risk your own router, this is the best path. An ISP-issued ONU/router is fine too — it is never flashed.',
    pcWarn: 'One downside: an extra device uses power. Load-shedding is common here, so a small UPS (mini DC router UPS) keeps the hotspot up and protects the box from sudden power cuts.',
    rtK: 'Router compatibility', rtTitle: 'Which routers can run it',
    rtLead: 'The routers usually seen in Bangladesh, with a verdict for each. The verdict always depends on the EXACT hardware version printed on the sticker.',
    cModel: 'Model', cOpenwrt: 'OpenWrt?', cRam: 'Enough RAM?', cPath: 'Recommended path', cNote: 'Note',
    rtCaveat: 'Support depends on the exact hardware version, not just the model name — the same model can ship with a different chip. So before flashing, the sticker version is checked against the Table of Hardware on openwrt.org. When in doubt our team always uses the add-on box path.',
    tohLink: 'See it on openwrt.org',
    owYes: 'OpenWrt 24.10', owPartial: 'Partial / experimental', owNo: 'Not supported',
    ramYes: 'Yes (128 MB+)', ramNo: 'Too little',
    pathOwn: 'Own router', pathAddon: 'Add-on box',
    dlK: 'Installer downloads', dlTitle: 'Download your installer',
    dlLead: 'Find your router in the list below, then click the button for the path you want — the file starts downloading straight away. Nothing to type, no code, no sign-up.',
    dlChoiceLead: 'Every router has two separate installers. Decide which one you need first:',
    dlOwnT: 'Your own Wi-Fi + Hotspot Lagbe',
    dlOwnP: 'This router becomes your main router: your own Wi-Fi (name and password you set) plus a separate "Hotspot Lagbe" network for guests.',
    dlBoxT: 'Setup box only',
    dlBoxP: 'Your current router and Wi-Fi are never touched. This router only broadcasts the guest "Hotspot Lagbe" network.',
    dlOwnBtn: 'Own Wi-Fi + Hotspot Lagbe',
    dlBoxBtn: 'Setup box only',
    dlZip: 'ZIP file', dlRec: 'top pick',
    dlUnsupported: 'Cannot run OpenWrt — there is no installer for this router. Use the "just a box" path instead.',
    dlBundle: 'All installers (one bundle ZIP)',
    dlStepsT: 'How the installer runs',
    dl2s1: 'Unzip the file into a folder (the files must stay together).',
    dl2s2: 'Plug the laptop cable into a LAN port of the router and switch the laptop Wi-Fi off.',
    dl2s3: 'Double-click install-box.cmd and wait — it finishes on its own.',
    dlNote: 'The installer does the rest by itself: on its first start the box asks to join the Hotspot Lagbe network and we approve it, so there is no one-time setup code to write down or collect. Keep every file from the ZIP in one folder before you double-click.',
    preT: 'Before you double-click: the router must already run OpenWrt',
    preP: 'This ZIP contains no router firmware — it does not flash anything. It only adds the Hotspot Lagbe software, and that only works once the router is already running OpenWrt. So the order is:',
    pre1: 'First install OpenWrt 24.10 on the router — on your own router, or we do it for you.',
    pre2: 'Then double-click install-box.cmd from this folder.',
    pre3: 'The box registers itself, we approve it, and sharing starts.',
    preWarn: 'If you double-click without OpenWrt the installer simply stops with a clear message (nothing is damaged) — its "OpenWrt version" check fails. On a Xiaomi 4A/4C/AX3000T installing OpenWrt is fiddly and impossible on some units; on a Cudy WR3000 it is easy (one file uploaded in the router\'s own page).',
    preHelpBtn: 'Need help? Book a time',
    hpK: 'Help', hpTitle: 'If you cannot do it yourself, we will do it',
    hpLead: 'Installing OpenWrt is hard for many people — that is normal. If you would rather not do it alone, we help remotely, or give you written instructions.',
    hp1t: 'Help over the phone or online',
    hp1p: 'We talk you through it by phone or shared screen — usually 15–30 minutes. Your router stays with you; nothing is posted anywhere.',
    hp2t: 'Step-by-step written instructions',
    hp2p: 'Illustrated instructions for your exact router model — which file to download, where to upload it, what to put in each box. You can follow them on your own.',
    hp3t: 'Take a ready router',
    hp3p: 'Take one of ours, already prepared. You plug it in and it works — nothing to install, nothing to flash.',
    hpStep1: 'Log in to the app and say you need help, or contact the operator directly.',
    hpStep2: 'Tell us the router model and the exact hardware version from the sticker.',
    hpStep3: 'We agree a time and finish the setup together.',
    hpNote: 'Please do not try to flash a router that cannot run OpenWrt (too little memory, or ISP-locked firmware). Take the add-on box path instead — that involves no flashing at all.',
    hcLead: 'Would you rather talk to someone? Message us on WhatsApp — we usually reply the same day.',
    hcBtn: 'Message us on WhatsApp',
    hcNote: 'WhatsApp only — this is not a number to phone. Include your router model and the hardware version from the sticker and we can help faster.',
    hcMsg: 'Hello Hotspot Lagbe, I need help setting up my router. My router is: (model)',
    hpCta: 'Open the app',
    ndK: 'Have ready', ndTitle: 'What we need',
    ndLead: 'This is all you need on setup day. Our team brings everything else.',
    nd1: 'A router, or the small box — depending on the path you chose.',
    nd2: 'One free power socket near the router, and a little table space for the box.',
    nd3: 'A small UPS is recommended — the hotspot stays up through load-shedding and a hard power cut is less likely to harm the box.',
    nd4: "Internet on the router's WAN port — your ISP line must already be working.",
    sfK: 'Safety', sfTitle: 'Your network stays yours',
    sf1t: 'Separate guest network',
    sf1p: 'Guests never see your private Wi-Fi, phones or computers.',
    sf2t: 'Not your IP',
    sf2p: 'All guest traffic leaves through an encrypted tunnel to our gateway — not through your connection.',
    sf3t: 'Schedules',
    sf3p: 'Share only while the shop is open. It switches off by itself.',
    sfSafe: 'Guest isolation is not just on paper — it is verified in the router\'s firewall rules.',
    gCtaTitle: 'Ready to get set up?',
    gCtaLead: 'Open the app and log in with your phone number. Our team handles the router.',
    gHome: 'Back to the homepage',
    backHome: 'Home',
  },
}

// ---- router compatibility table (mirrors the original guide's ROUTER_MODELS) ----
type RtModel = {
  id: string; brand: string; model: string
  hwBn: string; hwEn: string
  openwrt: 'yes' | 'partial' | 'no'; ramOk: boolean; path: 'own_router' | 'addon_box'
  tohUrl: string | null
  noteBn: string; noteEn: string
  /** ZIP base under /downloads — null = no direct installer (bundle / box path) */
  zipBase: string | null
  rec?: boolean
}
const ROUTERS: RtModel[] = [
  { id: 'cudy_wr3000', brand: 'Cudy', model: 'WR3000 (v1)',
    hwBn: 'শুধু v1। "WR3000 2.0"-এ (কিছু দোকানে WR3000S/2.0 নামে) TRIDuctor প্রসেসর থাকে, সেটিতে OpenWrt চলে না — টাকা দেওয়ার আগে স্টিকার দেখে নিন।',
    hwEn: 'v1 ONLY. The "WR3000 2.0" (also sold as WR3000S/2.0) uses a TRIDuctor CPU and is NOT supported by OpenWrt — check the sticker before you pay.',
    openwrt: 'yes', ramOk: true, path: 'addon_box', tohUrl: 'https://openwrt.org/toh/cudy/wr3000_v1', zipBase: 'cudy_wr3000', rec: true,
    noteBn: 'আমাদের প্রথম পছন্দ (২৫৬ MB RAM, ডুয়াল ব্যান্ড, গিগাবিট)। Cudy-র নিজের ওয়েব পেজ থেকেই OpenWrt আপলোড করা যায়, আর রিকভারি ইমেজও পাওয়া যায়, তাই ফ্ল্যাশ ব্যর্থ হলেও ফেরানো সহজ। অবশ্যই v1 কিনুন।',
    noteEn: 'OUR FIRST CHOICE (256 MB RAM, dual band, gigabit). Easiest install: OpenWrt can be uploaded from Cudy\'s own web interface, and a recovery image exists, so a failed flash is easy to undo. Buy the v1.' },
  { id: 'xiaomi_4a_gigabit', brand: 'Xiaomi', model: 'Mi Router 4A Gigabit Edition',
    hwBn: 'v1 ও v2 আলাদা (v2-এর জন্য ভিন্ন ইমেজ লাগে); কিছু ইউনিটে Eon EN25QX128 ফ্ল্যাশ চিপ থাকে, যাতে OpenWrt চলে না',
    hwEn: 'v1 and v2 differ (v2 needs a different image); some units ship an Eon EN25QX128 flash chip that OpenWrt cannot use',
    openwrt: 'yes', ramOk: true, path: 'own_router', tohUrl: 'https://openwrt.org/toh/xiaomi/xiaomi_mi_router_4a_gigabit_edition', zipBase: 'xiaomi_4a_gigabit',
    noteBn: 'চলে, কিন্তু ঝামেলার: OpenWRTInvasion বা সিরিয়াল দিয়ে বসাতে হয়; v1/v2 সঠিক ইমেজ বাছুন। Eon EN25QX128 ফ্ল্যাশ চিপ থাকলে OpenWrt চলবে না। না হলে অ্যাড-অন বক্স ব্যবহার করুন।',
    noteEn: 'Supported but fiddly: install needs an exploit (OpenWRTInvasion) or serial; pick the correct v1/v2 image. Units with the Eon EN25QX128 flash chip cannot run OpenWrt. If install fails, use the add-on box.' },
  { id: 'xiaomi_4a_100m', brand: 'Xiaomi', model: 'Mi Router 4A (100M edition)',
    hwBn: 'ইন্টারন্যাশনাল ও CN সংস্করণ আলাদা; ToH দেখুন',
    hwEn: 'International and CN versions differ; check ToH',
    openwrt: 'partial', ramOk: false, path: 'addon_box', tohUrl: 'https://openwrt.org/toh/xiaomi/xiaomi_mi_router_4a_100m', zipBase: null,
    noteBn: 'কিছু ভার্সনে OpenWrt চলে, কিন্তু ৬৪ MB RAM হটস্পটের জন্য খুব কম। অ্যাড-অন বক্স ব্যবহার করুন (ক্যাবল দিয়ে এই রাউটারের সাথে লাগান)।',
    noteEn: 'Some versions run OpenWrt, but 64 MB RAM is too little for the hotspot software in practice. Use the add-on box (plug it into this router by cable).' },
  { id: 'xiaomi_4c', brand: 'Xiaomi', model: 'Mi Router 4C',
    hwBn: 'Eon EN25QX128 ফ্ল্যাশ চিপযুক্ত ইউনিটে (২০২২-এর দিক থেকে বিক্রি) OpenWrt চলে না',
    hwEn: 'Units with an Eon EN25QX128 flash chip (sold since ~2022) cannot run OpenWrt',
    openwrt: 'partial', ramOk: false, path: 'own_router', tohUrl: 'https://openwrt.org/toh/xiaomi/xiaomi_mi_router_4c', zipBase: null,
    noteBn: 'পরীক্ষামূলক। OpenWrt চলে, কিন্তু RAM মাত্র ৬৪ MB (অল্প কয়েকজন গেস্ট), শুধু ২.৪ GHz। OpenWRTInvasion দিয়ে বসাতে হয়। Eon EN25QX128 ফ্ল্যাশ চিপ থাকলে চলবে না। ব্যর্থ হলে অ্যাড-অন বক্স।',
    noteEn: 'EXPERIMENTAL. Runs OpenWrt but only 64 MB RAM (a few guests only), 2.4 GHz only, 100 Mbit ports. Install needs the OpenWRTInvasion exploit. Units with the Eon EN25QX128 chip cannot run OpenWrt. If install fails, use the add-on box.' },
  { id: 'xiaomi_ax3000t', brand: 'Xiaomi', model: 'Router AX3000T',
    hwBn: 'সব বিক্রীত ইউনিট; নতুন ব্যাচে ভিন্ন ওয়াই-ফাই/ফ্ল্যাশ চিপ থাকতে পারে, তখন পদ্ধতিও আলাদা (ToH দেখুন)',
    hwEn: 'All sold units; newer batches may ship a different Wi-Fi/flash chip and need a different procedure (see ToH)',
    openwrt: 'yes', ramOk: true, path: 'addon_box', tohUrl: 'https://openwrt.org/toh/xiaomi/ax3000t', zipBase: 'xiaomi_ax3000t',
    noteBn: 'আমাদের প্রস্তাবিত অ্যাড-অন বক্স (২৫৬ MB RAM, ২.৪ + ৫ GHz)। একটি ফ্ল্যাশ লেআউট (stock বা ubootmod) বেছে নিন এবং সবসময় সেটাই ব্যবহার করুন।',
    noteEn: 'Our recommended add-on box (256 MB RAM, 2.4 + 5 GHz, gigabit). Choose ONE flash layout (stock or ubootmod) and keep using images of that layout.' },
  { id: 'glinet_mt3000', brand: 'GL.iNet', model: 'GL-MT3000 (Beryl AX)',
    hwBn: 'সব', hwEn: 'All',
    openwrt: 'yes', ramOk: true, path: 'addon_box', tohUrl: 'https://openwrt.org/toh/gl.inet/gl-mt3000', zipBase: 'glinet_mt3000',
    noteBn: 'অ্যাড-অন বক্স (৫১২ MB RAM, USB-C পাওয়ার)। U-Boot রিকভারি দিয়ে সাধারণ OpenWrt 24.10 বসান।',
    noteEn: 'Add-on box (512 MB RAM, USB-C power, works from a power bank/UPS). Replace GL stock firmware with vanilla OpenWrt 24.10 via U-Boot recovery.' },
  { id: 'tplink_archer_c6_v3', brand: 'TP-Link', model: 'Archer C6',
    hwBn: 'v3.x (যেমন v3.2, v3.20) সমর্থিত; v2 ও v4 আলাদা হার্ডওয়্যার — ToH দেখুন',
    hwEn: 'v3.x (e.g. v3.2, v3.20) supported; v2 and v4 are different hardware — check ToH',
    openwrt: 'yes', ramOk: true, path: 'own_router', tohUrl: 'https://openwrt.org/toh/tp-link/archer_c6_v3', zipBase: 'tplink_archer_c6',
    noteBn: 'v3.x হলে নিজের রাউটার হিসেবে ভালো (১২৮ MB RAM)। অন্য ভার্সন হলে আগে ToH দেখুন বা অ্যাড-অন বক্স নিন।',
    noteEn: 'Good own-router choice for v3.x (128 MB RAM, dual band). Other hardware versions: check the ToH page first or use the add-on box.' },
  { id: 'tplink_archer_a6', brand: 'TP-Link', model: 'Archer A6',
    hwBn: 'হার্ডওয়্যার ভার্সনের উপর নির্ভর করে (কিছু Archer C6 v3-এর মতো, কিছু নয়)',
    hwEn: 'Depends on hardware version (some are the same as Archer C6 v3, others not)',
    openwrt: 'partial', ramOk: true, path: 'own_router', tohUrl: 'https://openwrt.org/toh/tp-link/archer_a6', zipBase: null,
    noteBn: 'স্টিকারের হার্ডওয়্যার ভার্সন ToH পাতায় মিলিয়ে দেখুন। তালিকায় না থাকলে অ্যাড-অন বক্স।',
    noteEn: 'Check the exact hardware version on the sticker against the ToH page. If it is not listed as supported, use the add-on box.' },
  { id: 'tplink_wr840n_841n', brand: 'TP-Link', model: 'TL-WR840N / TL-WR841N',
    hwBn: 'বর্তমান সব ভার্সন (৪ MB ফ্ল্যাশ / ৩২ MB RAM শ্রেণি)',
    hwEn: 'All current versions (4 MB flash / 32 MB RAM class)',
    openwrt: 'no', ramOk: false, path: 'addon_box', tohUrl: 'https://openwrt.org/toh/tp-link/tl-wr841nd', zipBase: null,
    noteBn: 'ফ্ল্যাশ/RAM খুব কম, বর্তমান OpenWrt চলে না। অ্যাড-অন বক্স ব্যবহার করুন (ক্যাবল দিয়ে এই রাউটারের সাথে লাগান)।',
    noteEn: 'Too little flash/RAM for current OpenWrt (4/32 devices are unsupported). Use the add-on box (plug it into this router by cable).' },
  { id: 'tenda_n301_f3_ac10_ac6', brand: 'Tenda', model: 'N301 / F3 / AC10 / AC6',
    hwBn: 'বাংলাদেশে বিক্রি হওয়া সব সাধারণ ভার্সন',
    hwEn: 'All common versions sold in Bangladesh',
    openwrt: 'no', ramOk: false, path: 'addon_box', tohUrl: null, zipBase: null,
    noteBn: 'OpenWrt চলে না। অ্যাড-অন বক্স ব্যবহার করুন (ক্যাবল দিয়ে এই রাউটারের সাথে লাগান)।',
    noteEn: 'Not supported by OpenWrt. Use the add-on box (plug it into this router by cable).' },
  { id: 'isp_onu', brand: 'Huawei / ZTE / BDCOM / others', model: 'ISP ONU / GPON-EPON router (given by the ISP)',
    hwBn: 'সব', hwEn: 'All',
    openwrt: 'no', ramOk: false, path: 'addon_box', tohUrl: null, zipBase: null,
    noteBn: 'আইএসপির দেওয়া, লক করা ফার্মওয়্যার — কখনো ফ্ল্যাশ করবেন না। অ্যাড-অন বক্স ব্যবহার করুন।',
    noteEn: 'ISP-owned, locked firmware; never flash it. Use the add-on box (plug it into this router by cable).' },
  { id: 'mikrotik_hap', brand: 'MikroTik', model: 'hAP / hAP lite / hAP ac',
    hwBn: 'সব (RouterOS)', hwEn: 'All (RouterOS)',
    openwrt: 'no', ramOk: true, path: 'addon_box', tohUrl: null, zipBase: null,
    noteBn: 'RouterOS চলে; এতে OpenWrt বসাই না। ভবিষ্যতে MikroTik হটস্পট সরাসরি যুক্ত হবে (এখনো নয়)। এখন: অ্যাড-অন বক্স ব্যবহার করুন।',
    noteEn: 'Runs RouterOS; we do not install OpenWrt on it. Future: native MikroTik hotspot integration (not implemented yet). For now: use the add-on box.' },
  { id: 'openwrt_generic', brand: 'Other', model: 'Any router supported by OpenWrt 24.10',
    hwBn: 'আপনার হুবহু হার্ডওয়্যার ভার্সনের জন্য openwrt.org/toh-এ থাকতেই হবে',
    hwEn: 'Must be listed on openwrt.org/toh for your exact hardware version',
    openwrt: 'partial', ramOk: true, path: 'own_router', tohUrl: 'https://openwrt.org/toh/start', zipBase: null,
    noteBn: 'শুধু যদি OpenWrt 24.10, ≥১২৮ MB RAM এবং ২.৪ GHz রেডিও থাকে। না হলে অ্যাড-অন বক্স।',
    noteEn: 'Only if it runs OpenWrt 24.10 with ≥128 MB RAM and a 2.4 GHz radio. Otherwise use the add-on box.' },
]

function initialLang(): Lang {
  if (typeof window === 'undefined') return 'bn'
  try { return localStorage.getItem('hl_lang') === 'en' ? 'en' : 'bn' } catch { return 'bn' }
}

// ============================================================================
export default function SetupGuide() {
  const [lang, setLang] = useState<Lang>(initialLang)
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a')
  const t = (k: string) => S[lang][k] ?? S.bn[k] ?? k
  const bn = lang === 'bn'
  const n = (v: number | string) => (bn ? bnNum(v) : String(v))

  useEffect(() => {
    try { localStorage.setItem('hl_lang', lang) } catch { /* ignore */ }
  }, [lang])
  useEffect(() => { document.title = `Hotspot Lagbe — ${t("title")}` }, [lang])

  const paths = useMemo(() => ({
    a: { tt: t('paT'), tag: t('paTag'), lead: t('paLead'), effort: t('paEffort'), changes: t('paChanges'), who: t('paWho'), warn: t('paWarn'), tip: t('paTip') },
    b: { tt: t('pbT'), tag: t('pbTag'), lead: t('pbLead'), effort: t('pbEffort'), changes: t('pbChanges'), who: t('pbWho'), warn: t('pbWarn'), tip: t('pbTip') },
    c: { tt: t('pcT'), tag: t('pcTag'), lead: t('pcLead'), effort: t('pcEffort'), changes: t('pcChanges'), who: t('pcWho'), warn: t('pcWarn'), tip: t('pcTip') },
  }), [t])
  const p = paths[tab]

  const owBadge = (v: RtModel['openwrt']) =>
    v === 'yes'
      ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"><Check className="h-3 w-3" />{t('owYes')}</span>
      : v === 'partial'
        ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{t('owPartial')}</span>
        : <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">{t('owNo')}</span>

  return (
    <div className="flex min-h-dvh flex-col bg-[#fafaf9] text-stone-900">
      {/* header */}
      <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-[#fafaf9]/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
          <button onClick={() => goto('#/')} className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-stone-900">
            <span className="text-rose-500">{'///'}</span>HOTSPOT&nbsp;LAGBE
          </button>
          <nav className="ml-4 hidden items-center gap-4 md:flex" aria-label="Guide">
            <a href="#paths" className="text-[13px] font-semibold text-stone-600 hover:text-teal-800">{t('pkK')}</a>
            <a href="#routers" className="text-[13px] font-semibold text-stone-600 hover:text-teal-800">{t('rtK')}</a>
            <a href="#downloads" className="text-[13px] font-semibold text-stone-600 hover:text-teal-800">{t('dlK')}</a>
            <a href="#help" className="text-[13px] font-semibold text-stone-600 hover:text-teal-800">{t('hpK')}</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setLang(l => (l === 'bn' ? 'en' : 'bn'))}
              className="flex h-8 items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-xs font-bold text-stone-600 shadow-sm"
            >
              {lang === 'bn' ? 'EN' : 'বাং'}
            </button>
            <button onClick={() => goto('#/owner')} className="rounded-full bg-teal-700 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-sm transition hover:bg-teal-800">
              {t('hpCta')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* intro */}
        <section className="border-b border-stone-200/70 bg-gradient-to-b from-white to-[#eef4f1] py-12">
          <div className="mx-auto max-w-6xl px-4">
            <button onClick={() => goto('#/')} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-stone-500 hover:text-teal-800">
              <ArrowLeft className="h-3.5 w-3.5" /> {t('backHome')}
            </button>
            <p className="mt-5 text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('gK')}</p>
            <h1 className="mt-2 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{t('gTitle')}</h1>
            <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-stone-600">{t('gLead')}</p>
            <p className="mt-3 max-w-3xl rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5 text-[13px] leading-relaxed text-teal-900">{t('gHonest')}</p>
          </div>
        </section>

        {/* three paths */}
        <section id="paths" className="scroll-mt-16 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('pkK')}</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('pkTitle')}</h2>
            <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-stone-600">{t('pkLead')}</p>

            <div className="mt-6 grid gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-sm sm:grid-cols-3">
              {(['a', 'b', 'c'] as const).map(k => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`rounded-xl px-4 py-2.5 text-[13px] font-bold transition ${tab === k ? 'bg-teal-700 text-white shadow-sm' : 'text-stone-600 hover:bg-stone-50'}`}
                >
                  {t('pTab' + k.toUpperCase())}
                </button>
              ))}
            </div>

            <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold text-stone-900">{p.tt}</h3>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">{p.tag}</span>
              </div>
              <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-stone-600">{p.lead}</p>
              <div className="mt-5 grid gap-3 md:grid-cols-3">
                {[
                  { icon: Clock, k: t('kEffort'), v: p.effort, c: 'bg-teal-50 text-teal-800' },
                  { icon: Zap, k: t('kChanges'), v: p.changes, c: 'bg-emerald-50 text-emerald-800' },
                  { icon: HelpCircle, k: t('kWho'), v: p.who, c: 'bg-amber-50 text-amber-800' },
                ].map((it, i) => (
                  <div key={i} className="rounded-2xl border border-stone-200 bg-[#fafaf9] p-4">
                    <span className={`grid size-9 place-items-center rounded-xl ${it.c}`}><it.icon className="h-4.5 w-4.5" /></span>
                    <p className="mt-2.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">{it.k}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-stone-700">{it.v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-[13px] leading-relaxed text-amber-900">{p.warn}</div>
                <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 text-[13px] leading-relaxed text-teal-900">{p.tip}</div>
              </div>
            </div>
          </div>
        </section>

        {/* router compatibility */}
        <section id="routers" className="scroll-mt-16 border-y border-stone-200/70 bg-white py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('rtK')}</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('rtTitle')}</h2>
            <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-stone-600">{t('rtLead')}</p>

            <div className="mt-6 overflow-hidden rounded-2xl border border-stone-200 shadow-sm">
              <div className="hd-scroll overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] uppercase tracking-wide text-stone-500">
                      <th className="px-4 py-3 font-bold">{t('cModel')}</th>
                      <th className="px-4 py-3 font-bold">{t('cOpenwrt')}</th>
                      <th className="px-4 py-3 font-bold">{t('cRam')}</th>
                      <th className="px-4 py-3 font-bold">{t('cPath')}</th>
                      <th className="px-4 py-3 font-bold">{t('cNote')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ROUTERS.map(r => (
                      <tr key={r.id} className="border-b border-stone-100 align-top last:border-0 hover:bg-stone-50/50">
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-2 font-bold text-stone-800">
                            <RouterIcon className="h-4 w-4 shrink-0 text-stone-400" />
                            <span>
                              {r.brand} {r.model}
                              {r.rec && <span className="ml-1.5 rounded-full bg-teal-700 px-2 py-0.5 text-[9px] font-bold text-white">{t('dlRec')}</span>}
                              <span className="mt-1 block max-w-xs text-[11px] font-normal leading-snug text-stone-400">{bn ? r.hwBn : r.hwEn}</span>
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3">{owBadge(r.openwrt)}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${r.ramOk ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>
                            {r.ramOk ? t('ramYes') : t('ramNo')}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${r.path === 'own_router' ? 'bg-teal-50 text-teal-800' : 'bg-amber-50 text-amber-800'}`}>
                            {r.path === 'own_router' ? t('pathOwn') : t('pathAddon')}
                          </span>
                          {r.tohUrl && (
                            <a href={r.tohUrl} target="_blank" rel="noreferrer" className="mt-1.5 block text-[11px] font-semibold text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900">
                              {t('tohLink')}
                            </a>
                          )}
                        </td>
                        <td className="max-w-sm px-4 py-3 text-[12px] leading-relaxed text-stone-500">{bn ? r.noteBn : r.noteEn}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-stone-400">{t('rtCaveat')}</p>
          </div>
        </section>

        {/* downloads */}
        <section id="downloads" className="scroll-mt-16 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('dlK')}</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('dlTitle')}</h2>
            <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-stone-600">{t('dlLead')}</p>

            <div className="mt-6 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5">
                <div className="flex items-center gap-2">
                  <span className="grid size-10 place-items-center rounded-xl bg-teal-700 text-white"><Laptop className="h-5 w-5" /></span>
                  <h3 className="text-[15px] font-bold text-stone-900">{t('dlOwnT')}</h3>
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed text-stone-600">{t('dlOwnP')}</p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
                <div className="flex items-center gap-2">
                  <span className="grid size-10 place-items-center rounded-xl bg-amber-600 text-white"><Package className="h-5 w-5" /></span>
                  <h3 className="text-[15px] font-bold text-stone-900">{t('dlBoxT')}</h3>
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed text-stone-600">{t('dlBoxP')}</p>
              </div>
            </div>
            <p className="mt-3 text-[12px] font-semibold text-stone-500">{t('dlChoiceLead')}</p>

            <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              <div className="hd-scroll overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/70 text-[11px] uppercase tracking-wide text-stone-500">
                      <th className="px-4 py-3 font-bold">{t('cModel')}</th>
                      <th className="px-4 py-3 font-bold">{t('dlZip')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ROUTERS.map(r => (
                      <tr key={r.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50/50">
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-2 font-bold text-stone-800">
                            <RouterIcon className="h-4 w-4 shrink-0 text-stone-400" /> {r.brand} {r.model}
                            {r.rec && <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[9px] font-bold text-white">{t('dlRec')}</span>}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {r.zipBase ? (
                            <div className="flex flex-wrap gap-1.5">
                              <a href={`/downloads/${r.zipBase}-own-router.zip`} download className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-bold text-teal-800 transition hover:bg-teal-100">
                                <Download className="h-3 w-3" /> {t('dlOwnBtn')}
                              </a>
                              <a href={`/downloads/${r.zipBase}-setup-box.zip`} download className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100">
                                <Download className="h-3 w-3" /> {t('dlBoxBtn')}
                              </a>
                            </div>
                          ) : r.openwrt === 'no' ? (
                            <span className="text-[11px] font-semibold text-rose-500">{t('dlUnsupported')}</span>
                          ) : (
                            <a href="/downloads/hotspot-lagbe-installer-bundle.zip" download className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2 py-1 text-[11px] font-bold text-stone-700 transition hover:border-stone-400">
                              <Download className="h-3 w-3" /> {t('dlBundle')}
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-5 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-stone-900"><Terminal className="h-4.5 w-4.5 text-teal-700" /> {t('dlStepsT')}</h3>
                <ol className="mt-3 space-y-2.5">
                  {[t('dl2s1'), t('dl2s2'), t('dl2s3')].map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-[13px] text-stone-600">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-teal-700 text-[10px] font-bold text-white">{n(i + 1)}</span>{s}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 rounded-xl bg-stone-50 p-3 text-[12px] leading-relaxed text-stone-500">{t('dlNote')}</p>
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
                  <a href="/downloads/hotspot-lagbe-installer-bundle.zip" download className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-[12px] font-bold text-teal-800 transition hover:bg-teal-100">
                    <Download className="h-3.5 w-3.5" /> {t('dlBundle')}
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-5">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-stone-900"><Power className="h-4.5 w-4.5 text-amber-700" /> {t('preT')}</h3>
                <p className="mt-2.5 text-[13px] leading-relaxed text-stone-600">{t('preP')}</p>
                <ol className="mt-3 space-y-2.5">
                  {[t('pre1'), t('pre2'), t('pre3')].map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-[13px] text-stone-600">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-amber-600 text-[10px] font-bold text-white">{n(i + 1)}</span>{s}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 rounded-xl border border-amber-200 bg-white p-3 text-[12px] leading-relaxed text-amber-900">{t('preWarn')}</p>
                <a href="#help" className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-bold text-amber-800 hover:text-amber-950">
                  <HelpCircle className="h-3.5 w-3.5" /> {t('preHelpBtn')} <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* what you need + safety */}
        <section className="border-y border-stone-200/70 bg-white py-14">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-2">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('ndK')}</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight">{t('ndTitle')}</h2>
              <p className="mt-3 text-[13px] leading-relaxed text-stone-600">{t('ndLead')}</p>
              <ul className="mt-4 space-y-2.5">
                {[t('nd1'), t('nd2'), t('nd3'), t('nd4')].map((s, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-xl border border-stone-200 bg-[#fafaf9] p-3 text-[13px] leading-relaxed text-stone-600">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{s}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('sfK')}</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight">{t('sfTitle')}</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  { icon: ShieldCheck, tt: t('sf1t'), bb: t('sf1p') },
                  { icon: ShieldCheck, tt: t('sf2t'), bb: t('sf2p') },
                  { icon: Clock, tt: t('sf3t'), bb: t('sf3p') },
                ].map((c, i) => (
                  <div key={i} className="rounded-2xl border border-stone-200 bg-[#fafaf9] p-4">
                    <span className="grid size-9 place-items-center rounded-xl bg-teal-50 text-teal-800"><c.icon className="h-4.5 w-4.5" /></span>
                    <h3 className="mt-2.5 text-[13px] font-bold text-stone-900">{c.tt}</h3>
                    <p className="mt-1 text-[12px] leading-relaxed text-stone-500">{c.bb}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[12px] leading-relaxed text-emerald-900">{t('sfSafe')}</p>
            </div>
          </div>
        </section>

        {/* help */}
        <section id="help" className="scroll-mt-16 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <p className="text-[12px] font-bold uppercase tracking-widest text-teal-700">{t('hpK')}</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{t('hpTitle')}</h2>
            <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-stone-600">{t('hpLead')}</p>

            <div className="mt-6 grid gap-3 md:grid-cols-3">
              {[
                { icon: MessageCircle, tt: t('hp1t'), bb: t('hp1p') },
                { icon: FileText, tt: t('hp2t'), bb: t('hp2p') },
                { icon: Package, tt: t('hp3t'), bb: t('hp3p') },
              ].map((c, i) => (
                <div key={i} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="grid size-10 place-items-center rounded-xl bg-teal-700 text-white"><c.icon className="h-5 w-5" /></span>
                  <h3 className="mt-3 text-[14px] font-bold text-stone-900">{c.tt}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-stone-500">{c.bb}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <ol className="space-y-2.5">
                  {[t('hpStep1'), t('hpStep2'), t('hpStep3')].map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-[13px] text-stone-600">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-teal-700 text-[10px] font-bold text-white">{n(i + 1)}</span>{s}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 rounded-xl bg-stone-50 p-3 text-[12px] leading-relaxed text-stone-500">{t('hpNote')}</p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
                <p className="text-[13px] leading-relaxed text-stone-700">{t('hcLead')}</p>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(t('hcMsg'))}`}
                  target="_blank" rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-[13px] font-bold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <MessageCircle className="h-4 w-4" /> {t('hcBtn')}
                </a>
                <p className="mt-3 text-[12px] leading-relaxed text-stone-500">{t('hcNote')}</p>
              </div>
            </div>
          </div>
        </section>

        {/* final CTA */}
        <section className="pb-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-stone-900 p-8 text-center text-white shadow-xl sm:p-12">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('gCtaTitle')}</h2>
              <p className="mx-auto mt-2 max-w-md text-[14px] text-teal-100/85">{t('gCtaLead')}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button onClick={() => goto('#/owner')} className="rounded-full bg-white px-6 py-3 text-sm font-bold text-teal-900 transition hover:bg-teal-50">
                  {t('hpCta')} <ArrowRight className="ml-1 inline h-4 w-4" />
                </button>
                <button onClick={() => goto('#/')} className="rounded-full border border-teal-300/60 px-6 py-3 text-sm font-bold text-white transition hover:bg-teal-800/40">
                  {t('gHome')}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-stone-400">
          <span>© {n(new Date().getFullYear())} Hotspot Lagbe — {t('title')}</span>
          <button onClick={() => goto('#/terms')} className="font-semibold text-stone-500 hover:text-teal-800">{t('backHome') === 'হোম' ? 'শর্তাবলী ও নীতি' : 'Terms & policies'}</button>
        </div>
      </footer>
    </div>
  )
}
