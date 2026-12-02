import type { Metadata, Viewport } from "next";
import { Fraunces, Mukta, Tiro_Devanagari_Hindi } from "next/font/google";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { THEME_COOKIE, isThemePref } from "@/lib/theme";
import "./globals.css";

// Mukta (Ek Type, Mumbai): one family drawn for Hindi and English together,
// so both scripts share the same weight and rhythm on every phone.
const mukta = Mukta({ variable: "--font-mukta", subsets: ["latin", "devanagari"], weight: ["400", "500", "600", "700"], display: "swap" });
// Display serif, only for big greetings and the receipt title. Not preloaded:
// screens that don't use it never download it.
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], display: "swap", preload: false });
const tiro = Tiro_Devanagari_Hindi({ variable: "--font-tiro", subsets: ["devanagari"], weight: "400", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "LibraryOS", template: "%s · LibraryOS" },
  description: "Seats, students and fees for your library — on your phone.",
  applicationName: "LibraryOS",
  appleWebApp: { capable: true, title: "LibraryOS", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1d1a" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const theme = (await cookies()).get(THEME_COOKIE)?.value;
  const explicitTheme = isThemePref(theme) && theme !== "system" ? theme : undefined;

  return (
    <html lang={locale} data-theme={explicitTheme} className={`${mukta.variable} ${fraunces.variable} ${tiro.variable}`}>
      <body className="min-h-dvh">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
