"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { NAV_ITEMS } from "./nav-items";

/** Bottom tabs on phones: icon + word, like the apps the owner already uses. */
export function TabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  return (
    <nav
      aria-label="Main"
      className="on-panel pb-safe fixed inset-x-0 bottom-0 z-40 print:hidden bg-panel text-panel-fg shadow-[0_-6px_24px_oklch(0.2_0.03_170/0.18)] lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5">
        {NAV_ITEMS.map(({ href, key, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                prefetch
                onPointerDown={() => router.prefetch(href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-0.5 text-[15px] leading-tight",
                  active ? "font-semibold text-panel-fg" : "font-medium text-panel-fg-2",
                )}
              >
                {/* Brass marker above the open tab. */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-0 h-[3px] w-10 rounded-b-full bg-panel-accent transition-[opacity,transform] duration-200 ease-out",
                    active ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0",
                  )}
                />
                <Icon className={cn("size-[23px]", active && "text-panel-accent")} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
