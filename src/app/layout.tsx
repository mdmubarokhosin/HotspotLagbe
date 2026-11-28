import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "Hotspot Lagbe — দোকানের ওয়াই-ফাই, এখন বাড়তি আয়",
  description:
    "বাংলাদেশের জন্য তৈরি কমিউনিটি ওয়াই-ফাই প্ল্যাটফর্ম — ক্যাপটিভ পোর্টাল, হোস্ট অ্যাপ ও মাস্টার অ্যাডমিন প্যানেল। গেস্টরা bKash/Nagad দিয়ে প্যাক কিনে ইন্টারনেট নেন, হোস্ট মাসিক শেয়ার পান।",
  keywords: ["Hotspot Lagbe", "community wifi", "hotspot", "bangladesh", "bKash", "Nagad", "captive portal"],
  authors: [{ name: "Hotspot Lagbe" }],
  icons: {
    icon: "/assets/img/icon.svg",
    apple: "/assets/img/icon.svg",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "Hotspot Lagbe — Community WiFi Platform",
    description:
      "Share your router's unused bandwidth and earn monthly. Guests buy cheap packs via bKash/Nagad.",
    siteName: "Hotspot Lagbe",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
