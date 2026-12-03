"use client";

import { Camera, ExternalLink, FileWarning, IdCard, ImageOff, Loader2, Phone, Plus, RefreshCw, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { setStudentPapers } from "@/actions/students";
import { GalleryButton } from "@/components/patterns/gallery-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatMobile } from "@/lib/phone";
import { squareImage, uploadStudentFile } from "@/lib/client/photo";

type Kind = "photo" | "id";

/**
 * The student's papers, near the top of the profile: their photo and Aadhaar
 * card as pictures you can tap to see full size, and the family number.
 * Anything missing shows as "जोड़ें" so it can be added in one tap.
 */
export function PapersCard({
  studentId,
  libraryId,
  photoUrl,
  idProofUrl,
  hasPhoto,
  hasAadhaar,
  guardianPhone,
  onAddGuardian,
}: {
  studentId: string;
  libraryId: string;
  photoUrl: string | null;
  idProofUrl: string | null;
  hasPhoto: boolean;
  hasAadhaar: boolean;
  guardianPhone: string | null;
  onAddGuardian: () => void;
}) {
  const t = useTranslations("profile");
  const router = useRouter();
  const photoRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<Kind | null>(null);
  const [viewing, setViewing] = useState<Kind | null>(null);
  const missing = !hasPhoto || !hasAadhaar || !guardianPhone;

  async function upload(kind: Kind, file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    try {
      const blob = kind === "photo" ? await squareImage(file, 512, true) : await squareImage(file, 1400, false);
      const path = await uploadStudentFile(libraryId, blob, kind);
      const res = await setStudentPapers(studentId, kind === "photo" ? { photoPath: path } : { idProofPath: path });
      if (!res.ok) throw new Error(res.error);
      toast(kind === "photo" ? t("photoAdded") : t("aadhaarAdded"));
      setViewing(null);
      router.refresh();
    } catch {
      toast(t("uploadFailed"), { tone: "error" });
    } finally {
      setBusy(null);
    }
  }
  const pick = (kind: Kind) => (kind === "photo" ? photoRef : idRef).current?.click();

  const tiles: { kind: Kind; label: string; has: boolean; url: string | null; Icon: typeof Camera }[] = [
    { kind: "photo", label: t("paperPhoto"), has: hasPhoto, url: photoUrl, Icon: UserRound },
    { kind: "id", label: t("paperAadhaar"), has: hasAadhaar, url: idProofUrl, Icon: IdCard },
  ];
  const open = tiles.find((x) => x.kind === viewing);

  return (
    <section
      aria-labelledby="papers"
      className={cn("mt-4 rounded-[18px] border p-4", missing ? "border-warning/40 bg-warning-soft" : "border-border/70 bg-surface shadow-sm")}
    >
      <h2 id="papers" className="flex items-center gap-2 text-base font-semibold">
        {missing ? <FileWarning className="size-5 text-warning" aria-hidden /> : <IdCard className="size-5 text-brand" aria-hidden />}
        {missing ? t("papersTitle") : t("papersDone")}
      </h2>

      <ul className="mt-3 grid grid-cols-2 gap-3">
        {tiles.map(({ kind, label, has, url, Icon }) => (
          <li key={kind}>
            {has ? (
              <button
                type="button"
                onClick={() => setViewing(kind)}
                className="group block w-full overflow-hidden rounded-[14px] border border-border bg-surface text-left"
              >
                <span className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-surface-2">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
                    <img src={url} alt="" className="size-full object-cover transition-transform group-active:scale-95" />
                  ) : (
                    <ImageOff className="size-7 text-text-3" aria-hidden />
                  )}
                </span>
                <span className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span className="text-[15px] font-semibold">{label}</span>
                  <span className="text-[15px] font-semibold text-brand-soft-fg">{t("paperView")}</span>
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => pick(kind)}
                disabled={busy !== null}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed border-warning/60 bg-surface px-3 py-5 text-center disabled:opacity-60"
              >
                {busy === kind ? <Loader2 className="size-7 animate-spin text-text-2" aria-hidden /> : <Icon className="size-7 text-text-2" aria-hidden />}
                <span className="text-[15px] font-semibold">{label}</span>
                <span className="inline-flex items-center gap-1 text-[15px] font-semibold text-brand-soft-fg">
                  <Plus className="size-4" aria-hidden />
                  {t("paperAdd")}
                </span>
              </button>
            )}
            {!has ? <GalleryButton label={label} onFile={(f) => upload(kind, f)} disabled={busy !== null} className="bg-surface/60" /> : null}
          </li>
        ))}
      </ul>

      <div className="mt-3 flex min-h-12 items-center gap-3 rounded-[14px] bg-surface px-3 py-2">
        <Phone className="size-5 shrink-0 text-text-2" aria-hidden />
        <span className="flex-1 text-[15px]">
          <span className="block text-text-2">{t("needGuardian")}</span>
          {guardianPhone ? <span className="block font-semibold tabular">{formatMobile(guardianPhone)}</span> : null}
        </span>
        {guardianPhone ? (
          <a href={`tel:${guardianPhone}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
            {t("call")}
          </a>
        ) : (
          <Button size="sm" variant="secondary" onClick={onAddGuardian}>
            {t("paperAdd")}
          </Button>
        )}
      </div>

      <Sheet open={open !== undefined} onOpenChange={(o) => !o && setViewing(null)} title={open?.label ?? ""} closeLabel={t("close")}>
        {open ? (
          <div className="pb-2">
            {open.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
              <img src={open.url} alt={open.label} className="mx-auto max-h-[60dvh] w-full rounded-[14px] bg-surface-2 object-contain" />
            ) : (
              <div className="grid place-items-center gap-3 rounded-[14px] bg-surface-2 px-4 py-10 text-center">
                <ImageOff className="size-8 text-text-3" aria-hidden />
                <p className="text-base text-text-2">{t("paperNotLoading")}</p>
                <Button variant="secondary" onClick={() => router.refresh()}>
                  <RefreshCw aria-hidden />
                  {t("paperReload")}
                </Button>
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" disabled={busy !== null} onClick={() => pick(open.kind)}>
                {busy === open.kind ? <Loader2 className="animate-spin" aria-hidden /> : <Camera aria-hidden />}
                {t("paperReplace")}
              </Button>
              {open.url ? (
                <a href={open.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary", size: "lg" })}>
                  <ExternalLink aria-hidden />
                  {t("paperOpenFull")}
                </a>
              ) : null}
            </div>
            <GalleryButton label={open.label} onFile={(f) => upload(open.kind, f)} disabled={busy !== null} className="mt-2 h-12" />
          </div>
        ) : null}
      </Sheet>

      <input ref={photoRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => upload("photo", e.target.files?.[0])} />
      <input ref={idRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload("id", e.target.files?.[0])} />
    </section>
  );
}
