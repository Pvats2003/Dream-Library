import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Messages are turned into ready-made functions at build time, so phones
// don't download the ~12 KB message parser.
const withNextIntl = createNextIntlPlugin({
  requestConfig: "./src/i18n/request.ts",
  experimental: {
    messages: { path: "./messages", format: "json", locales: "infer", sourceLocale: "hi", precompile: true },
  },
});

// Links sent to students always use the main live address (set by Vercel at
// build time); empty locally, where the browser's own address is used.
const productionHost = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SITE_ORIGIN: productionHost ? `https://${productionHost}` : "" },
  // Cache Components is off on purpose: every screen shows live, per-person
  // data, and keeping the language out of the URL needs a cookie read in the
  // root layout. Pages still stream with skeletons via loading.tsx/Suspense.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
  // Basic protections on every page: no framing by other sites (stops
  // click-tricks on the payment buttons), no MIME sniffing, no full URLs
  // (with receipt/pay tokens) sent to other sites, and only the phone
  // features the app actually uses (camera for photos).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
    ];
  },
  productionBrowserSourceMaps: process.env.SOURCE_MAPS === "1",
  experimental: {
    optimizePackageImports: ["lucide-react"],
    // Keep pages in the browser briefly so switching tabs and coming back is
    // instant. Fully prefetched tabs stay fresh for 60 s, visited pages 30 s.
    // Anything that changes data (admit, payment, seat move, live updates)
    // clears this cache straight away.
    staleTimes: { dynamic: 30, static: 60 },
    // Merge fewer small bundles: merging copied the same shared files into
    // several bundles, so phones downloaded them twice on one screen.
    turbopackChunking: { minChunkSize: 10000, requestCost: 20000 },
  },
};

export default withNextIntl(nextConfig);
