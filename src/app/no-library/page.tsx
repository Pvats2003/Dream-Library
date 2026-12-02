import { Plus, Store } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { signOut } from "@/actions/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatMobile } from "@/lib/phone";
import { requireViewer } from "@/lib/session";

export default async function NoLibraryPage() {
  const viewer = await requireViewer();
  if (viewer.memberships.length > 0) redirect("/today");
  const t = await getTranslations("noLibrary");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 text-center">
      <div className="mx-auto mb-6 grid size-16 place-items-center rounded-full bg-surface-2 text-text-3">
        <Store className="size-8" aria-hidden />
      </div>
      <h1 className="font-display text-[26px] leading-[1.2] font-medium">{t("title")}</h1>
      {viewer.email || viewer.phone ? (
        <p className="mt-2 text-base break-all text-text-2">{t("loggedInAs", { who: viewer.email ?? formatMobile(viewer.phone!, true) })}</p>
      ) : null}
      <div className="mt-6 rounded-[18px] border border-border/70 bg-surface shadow-sm p-5 text-left">
        <h2 className="text-base font-semibold">{t("ownerTitle")}</h2>
        <Link href="/setup" className={buttonVariants({ size: "lg", block: true, className: "mt-3" })}>
          <Plus aria-hidden />
          {t("create")}
        </Link>
      </div>
      <div className="mt-3 rounded-[18px] border border-border/70 bg-surface shadow-sm p-5 text-left">
        <h2 className="text-base font-semibold">{t("staffTitle")}</h2>
        <p className="mt-1 text-base text-text-2">{t("body")}</p>
      </div>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="ghost" block>
          {t("logout")}
        </Button>
      </form>
    </main>
  );
}
