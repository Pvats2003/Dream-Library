"use client";

import { Info, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { saveLibraryDetails } from "@/actions/setup";
import { BackLink } from "@/components/patterns/back-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

type Details = { name: string; address: string; city: string; yourName: string };

/** Owner edits the library's name, address and city (and their own name). */
export function LibraryDetailsForm({ initial, canRenameSelf }: { initial: Details; canRenameSelf: boolean }) {
  const t = useTranslations("more");
  const ts = useTranslations("setup");
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof Details) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setV((x) => ({ ...x, [k]: e.target.value }));
  };
  const changed = (Object.keys(v) as (keyof Details)[]).some((k) => v[k].trim() !== saved[k].trim());
  const nameMissing = v.name.trim().length === 0;

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (nameMissing) return setError(t("nameRequired"));
    start(async () => {
      const res = await saveLibraryDetails(v);
      if (!res.ok) return setError(t("failed"));
      const clean = { name: v.name.trim(), address: v.address.trim(), city: v.city.trim(), yourName: v.yourName.trim() };
      setV(clean);
      setSaved(clean);
      toast(t("saved"));
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="max-w-2xl pb-6" noValidate>
      <div className="pt-4 lg:pt-8">
        <BackLink href="/more">{t("title")}</BackLink>
        <h1 className="mt-2 font-display text-[30px] leading-[1.2] font-medium tracking-tight">{t("editLibrary")}</h1>
      </div>

      <Card className="mt-5 space-y-5 p-4 sm:p-5">
        <div>
          <label htmlFor="lib-name" className="mb-1.5 block text-[15px] font-semibold text-text-2">
            {ts("libraryName")}
          </label>
          <Input
            id="lib-name"
            value={v.name}
            onChange={set("name")}
            maxLength={120}
            placeholder={ts("libraryNamePlaceholder")}
            autoComplete="organization"
            aria-invalid={nameMissing && error ? true : undefined}
            aria-describedby={error ? "lib-error" : undefined}
          />
        </div>
        <div>
          <label htmlFor="lib-address" className="mb-1.5 block text-[15px] font-semibold text-text-2">
            {t("address")}
          </label>
          <Input id="lib-address" value={v.address} onChange={set("address")} maxLength={200} placeholder={t("addressPlaceholder")} autoComplete="street-address" aria-describedby="lib-address-hint" />
          <p id="lib-address-hint" className="mt-1 text-[15px] text-text-2">
            {t("addressHint")}
          </p>
        </div>
        <div>
          <label htmlFor="lib-city" className="mb-1.5 block text-[15px] font-semibold text-text-2">
            {ts("city")}
          </label>
          <Input id="lib-city" value={v.city} onChange={set("city")} maxLength={120} placeholder={ts("cityPlaceholder")} autoComplete="address-level2" />
        </div>
        {canRenameSelf ? (
          <div>
            <label htmlFor="lib-you" className="mb-1.5 block text-[15px] font-semibold text-text-2">
              {ts("yourName")}
            </label>
            <Input id="lib-you" value={v.yourName} onChange={set("yourName")} maxLength={120} placeholder={ts("yourNamePlaceholder")} autoComplete="name" aria-describedby="lib-you-hint" />
            <p id="lib-you-hint" className="mt-1 text-[15px] text-text-2">
              {t("yourNameHint")}
            </p>
          </div>
        ) : null}
      </Card>

      <p className="mt-4 flex gap-2.5 rounded-[14px] bg-info-soft px-4 py-3 text-[15px] text-text-2">
        <Info className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
        {t("whereShown")}
      </p>

      {error ? (
        <p id="lib-error" role="alert" className="mt-4 rounded-[12px] bg-danger-soft px-4 py-3 text-base font-medium text-danger">
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" block className="mt-5" disabled={pending || !changed}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {changed || pending ? t("save") : t("noChanges")}
      </Button>
    </form>
  );
}
