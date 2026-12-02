import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LogoMark } from "@/components/brand/logo";
import { NightDesk } from "@/components/brand/night-desk";
import { LanguageChoice } from "./language-choice";

export const metadata: Metadata = { title: "Namaste" };

export default async function WelcomePage() {
  const t = await getTranslations("welcome");
  return (
    <>
      {/* A library at night: green walls, a brass lamp on an open book. */}
      <div className="on-panel ledger-cover relative -mx-6 flex flex-1 flex-col overflow-hidden bg-panel px-6 pt-[calc(env(safe-area-inset-top)+24px)] pb-14 text-panel-fg sm:mx-0 sm:mt-8 sm:rounded-[32px] sm:px-8">
        <div className="relative flex items-center gap-2.5">
          <LogoMark className="size-10 rounded-[12px] bg-panel-2" />
          <span className="font-display text-lg">LibraryOS</span>
        </div>
        <NightDesk className="relative mx-auto mt-6 w-full max-w-[340px]" />
        <h1 className="relative mt-6 font-display text-[44px] leading-[1.1] font-medium tracking-tight">{t("title")}</h1>
        <p className="relative mt-2 text-lg text-panel-fg-2">{t("subtitle")}</p>
      </div>
      {/* The page the owner writes on. */}
      <div className="pb-safe relative z-10 -mx-6 -mt-7 rounded-t-[28px] bg-bg px-6 pt-7 sm:mx-0 sm:mt-6 sm:rounded-none sm:px-0 sm:pt-0">
        {/* Shown in both scripts: they haven't chosen yet. */}
        <h2 className="mb-4 text-base font-semibold text-text-2">अपनी भाषा चुनें · Choose your language</h2>
        <LanguageChoice />
        <p className="mt-4 mb-8 text-center text-[15px] text-text-3">{t("changeLater")}</p>
      </div>
    </>
  );
}
