"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/actions/preferences";
import { cn } from "@/lib/cn";

const OPTIONS = [
  { locale: "hi", label: "हिंदी", hint: "Hindi" },
  { locale: "en", label: "English", hint: "अंग्रेज़ी" },
] as const;

export function LanguageChoice() {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      {OPTIONS.map((o) => (
        <button
          key={o.locale}
          type="button"
          lang={o.locale}
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setLocale(o.locale);
              router.push("/login");
            })
          }
          className={cn(
            "group flex h-[76px] items-center justify-between rounded-[20px] border border-border/70 bg-surface px-5 text-left shadow-sm",
            "transition-[transform,border-color,box-shadow] duration-150 active:scale-[0.98] hover:border-brand hover:shadow-[var(--shadow-pop)]",
            "disabled:opacity-60",
          )}
        >
          <span>
            <span className="block font-display text-[24px] leading-tight font-medium">{o.label}</span>
            <span className="block text-[15px] text-text-2">{o.hint}</span>
          </span>
          <span className="grid size-10 place-items-center rounded-full bg-brand-soft text-brand-soft-fg transition-transform group-hover:translate-x-0.5"><ChevronRight className="size-5" aria-hidden /></span>
        </button>
      ))}
    </div>
  );
}
