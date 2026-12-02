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

const nextConfig: NextConfig = {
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
