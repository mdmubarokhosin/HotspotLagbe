Hotspot Lagbe - রাউটার ইনস্টলার (OpenWrt 24.10+)
================================================

সমর্থিত মডেল (এই ZIP-এর কনফিগ যে মডেলের জন্য):
  দেখুন README-তে কম্প্যাটিবিলিটি ম্যাট্রিক্স (index.html)

মোড দুইটি:
  own-router : আপনার OpenWrt রাউটারই হটস্পট। প্রাইভেট WiFi আলাদা থাকে,
               হোস্ট সবসময় প্রায়োরিটি পায়। গেস্টরা আলাদা "Hotspot Lagbe" SSID
               ও আইসোলেটেড নেটওয়ার্ক (10.66.0.0/16) পায়।
  setup-box  : বক্সটি আপনার বর্তমান WiFi-এ ক্লায়েন্ট হিসেবে যুক্ত হয়
               (আপনার রাউটার/IP কিছুই বদলায় না)। গেস্ট ট্রাফিক এনক্রিপ্টেড
               টানেলে প্ল্যাটফর্মের egress গেটওয়ে দিয়ে বের হয়।

ইনস্টল (রাউটারে SSH করে):
  1) ফাইলগুলো রাউটারে কপি করুন:
       scp setup.sh model.env root@192.168.1.1:/root/
  2) রাউটারে:
       cd /root
       source ./model.env
       sh setup.sh --model <MODEL_SLUG> --mode <own-router|setup-box> --check
       sh setup.sh --model <MODEL_SLUG> --mode <own-router|setup-box>

চেক শুধু হার্ডওয়্যার যাচাই করে (OpenWrt ভার্সন, RAM >= 128MB)।

ভারিয়েবল (model.env / এনভায়রনমেন্ট):
  HD_NAS_ID        ডিভাইস আইডি (Owner App থেকে claim করার সময় দেখাবে)
  HD_CLAIM_CODE    ক্লেইম কোড (Owner App -> ডিভাইস যোগ)
  HD_GATEWAY_HOST  প্রোডাকশন পোর্টাল হোস্ট (ডেমো: portal.example.com)
  HD_API_BASE      ব্যাকএন্ড URL (ডেমো মোডে দরকার নেই)
  HD_UPSTREAM_SSID / HD_UPSTREAM_PSK  (শুধু setup-box মোডে)

নিরাপত্তা:
  - গেস্ট LAN থেকে ফায়ারওয়াল-আইসোলেটেড
  - হোস্ট প্রায়োরিটি ডিফল্ট চালু
  - সেশন লগ প্ল্যাটফর্মে ১২ মাস সংরক্ষিত (BTRC প্রজ্ঞাপন অনুসারে,
    URL/কনটেন্ট কখনো সংরক্ষণ করা হয় না)
