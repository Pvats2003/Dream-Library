"use client";

import { Download, Share, SquarePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";

import { getInstallPrompt, subscribeInstall, takeInstallPrompt } from "./install-listener";

/** Already opened from the home screen? */
const installed = () => typeof window !== "undefined" && (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
const isIos = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

/**
 * "ऐप इंस्टॉल करें": puts LibraryOS on the home screen like any app. One tap
 * where the phone allows it (Android Chrome); on iPhone, the two steps.
 */
export function InstallApp({ variant = "card" }: { variant?: "card" | "banner" }) {
  const t = useTranslations("install");
  const prompt = useSyncExternalStore(subscribeInstall, getInstallPrompt, () => null);
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [iosSteps, setIosSteps] = useState(false);

  useEffect(() => {
    // Client-only facts (installed? iPhone? dismissed before?) after first paint.
    const id = requestAnimationFrame(() => {
      setMounted(true);
      try {
        setDismissed(variant === "banner" && localStorage.getItem("install-dismissed") === "1");
      } catch {}
    });
    return () => cancelAnimationFrame(id);
  }, [variant]);

  if (!mounted || installed() || dismissed) return null;
  const ios = isIos();
  if (!prompt && !ios && variant === "banner") return null;

  async function install() {
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice;
      takeInstallPrompt();
    } else {
      setIosSteps(true);
    }
  }

  return (
    <section
      aria-label={t("title")}
      className={cn(
        "relative rounded-[20px] border border-brand/30 bg-brand-soft/60 p-4",
        variant === "banner" && "mb-5",
      )}
    >
      {variant === "banner" ? (
        <button
          type="button"
          aria-label={t("notNow")}
          onClick={() => {
            setDismissed(true);
            try {
              localStorage.setItem("install-dismissed", "1");
            } catch {}
          }}
          className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-text-2 hover:bg-surface-hover"
        >
          <X className="size-5" aria-hidden />
        </button>
      ) : null}
      <div className="flex items-center gap-3 pr-8">
        <LogoMark className="size-12 shrink-0 rounded-[14px]" />
        <div>
          <p className="text-base font-semibold">{t("title")}</p>
          <p className="text-[15px] text-text-2">{t("body")}</p>
        </div>
      </div>
      {iosSteps ? (
        <ol className="mt-3 space-y-2 rounded-[14px] bg-surface p-3 text-base">
          <li className="flex items-center gap-2">
            <span className="font-semibold">1.</span> {t("ios1")} <Share className="size-5 text-brand" aria-label={t("shareIcon")} />
          </li>
          <li className="flex items-center gap-2">
            <span className="font-semibold">2.</span> {t("ios2")} <SquarePlus className="size-5 text-brand" aria-hidden />
          </li>
        </ol>
      ) : (
        <Button className="mt-3" block onClick={install}>
          <Download aria-hidden />
          {t("button")}
        </Button>
      )}
      {!prompt && !ios && variant === "card" ? <p className="mt-2 text-[15px] text-text-2">{t("otherBrowsers")}</p> : null}
    </section>
  );
}
