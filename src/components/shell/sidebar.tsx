"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { NAV_ITEMS } from "./nav-items";

/** Left sidebar on desktop. */
export function Sidebar({ libraryName, city, action }: { libraryName: string; city: string | null; action?: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  return (
    <aside className="on-panel sticky top-0 hidden h-dvh w-64 print:!hidden shrink-0 flex-col bg-panel px-3 py-6 text-panel-fg lg:flex">
      <div className="mb-7 flex items-center gap-3 px-2">
        <LogoMark className="size-11 rounded-[13px] bg-panel-2" />
        <div className="min-w-0">
          <p className="truncate font-display text-lg leading-tight">{libraryName}</p>
          {city ? <p className="truncate text-sm text-panel-fg-2">{city}</p> : null}
        </div>
      </div>
      {action ? <div className="mb-4 px-1">{action}</div> : null}
      <nav aria-label="Main">
        <ul className="flex flex-col gap-1">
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
                    "relative flex h-12 items-center gap-3 rounded-[12px] px-3 text-[17px] font-medium transition-colors duration-150",
                    active ? "bg-panel-2 font-semibold text-panel-fg" : "text-panel-fg-2 hover:bg-panel-2/60 hover:text-panel-fg",
                  )}
                >
                  {/* Brass bookmark on the open page. */}
                  {active ? <span aria-hidden className="absolute top-2.5 bottom-2.5 -left-3 w-1 rounded-r-full bg-panel-accent" /> : null}
                  <Icon className={cn("size-5", active && "text-panel-accent")} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
                  {t(key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <p className="mt-auto px-3 font-display text-sm text-panel-fg-2 italic">LibraryOS</p>
    </aside>
  );
}
