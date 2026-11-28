import type { NextConfig } from "next";

// Hotspot Lagbe — fully client-side app backed by Firebase Realtime
// Database. `output: "export"` produces a static `out/` folder that
// runs anywhere: Termux (`npm run dev` for live dev, `npm run build &&
// npm start` for the static preview) and Cloudflare Pages (build:
// `npm run build`, output: `out`).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
