"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("common");
  const router = useRouter();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="mb-5 grid size-14 place-items-center rounded-full bg-danger-soft text-danger">
        <TriangleAlert className="size-7" aria-hidden />
      </div>
      <h1 className="font-display text-[26px] leading-[1.2] font-medium">{t("somethingWrong")}</h1>
      <p className="mt-2 text-base text-text-2">{t("somethingWrongBody")}</p>
      <Button
        className="mt-8"
        onClick={() =>
          // Fetch the page again from the server too, not just re-draw it.
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        <RotateCcw aria-hidden />
        {t("tryAgain")}
      </Button>
    </section>
  );
}
