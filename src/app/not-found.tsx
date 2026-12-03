import { Compass } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";

// A section, not a main area: inside the app this already sits in the
// app's main area, and two main areas confuse screen readers.
export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <section className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="mb-5 grid size-14 place-items-center rounded-full bg-surface-2 text-text-3">
        <Compass className="size-7" aria-hidden />
      </div>
      <h1 className="font-display text-[26px] leading-[1.2] font-medium">{t("notFoundTitle")}</h1>
      <p className="mt-2 text-base text-text-2">{t("notFoundBody")}</p>
      <Link href="/today" className={buttonVariants({ className: "mt-8" })}>
        {t("goHome")}
      </Link>
    </section>
  );
}
