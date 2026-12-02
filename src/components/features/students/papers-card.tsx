"use client";

import { Camera, CircleCheck, FileWarning, IdCard, Loader2, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { setStudentPapers } from "@/actions/students";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { squareImage, uploadStudentFile } from "@/lib/client/photo";

/**
 * "कागज़ बाकी": what's missing from admission (parent's number, photo,
 * Aadhaar), with a one-tap way to add each.
 */
export function PapersCard({
  studentId,
  libraryId,
  hasPhoto,
  hasAadhaar,
  hasGuardian,
  onAddGuardian,
}: {
  studentId: string;
  libraryId: string;
  hasPhoto: boolean;
  hasAadhaar: boolean;
  hasGuardian: boolean;
  onAddGuardian: () => void;
}) {
  const t = useTranslations("profile");
  const router = useRouter();
  const photoRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"photo" | "id" | null>(null);
  if (hasPhoto && hasAadhaar && hasGuardian) return null;

  async function upload(kind: "photo" | "id", file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    try {
      const blob = kind === "photo" ? await squareImage(file, 512, true) : await squareImage(file, 1400, false);
      const path = await uploadStudentFile(libraryId, blob, kind);
      const res = await setStudentPapers(studentId, kind === "photo" ? { photoPath: path } : { idProofPath: path });
      if (!res.ok) throw new Error(res.error);
      toast(kind === "photo" ? t("photoAdded") : t("aadhaarAdded"));
      router.refresh();
    } catch {
      toast(t("uploadFailed"), { tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  const items = [
    { key: "guardian" as const, done: hasGuardian, label: t("needGuardian"), Icon: Phone },
    { key: "photo" as const, done: hasPhoto, label: t("needPhoto"), Icon: Camera },
    { key: "id" as const, done: hasAadhaar, label: t("needAadhaar"), Icon: IdCard },
  ];
  function add(key: (typeof items)[number]["key"]) {
    if (key === "guardian") onAddGuardian();
    else (key === "photo" ? photoRef : idRef).current?.click();
  }

  return (
    <section aria-labelledby="papers" className="mt-4 rounded-[18px] border border-warning/40 bg-warning-soft p-4">
      <h2 id="papers" className="flex items-center gap-2 text-base font-semibold">
        <FileWarning className="size-5 text-warning" aria-hidden />
        {t("papersTitle")}
      </h2>
      <ul className="mt-3 space-y-2">
        {items.map(({ key, done, label, Icon }) => (
          <li key={key} className="flex items-center gap-3 rounded-[14px] bg-surface px-3 py-2">
            {done ? <CircleCheck className="size-5 shrink-0 text-success" aria-hidden /> : <Icon className="size-5 shrink-0 text-text-2" aria-hidden />}
            <span className="flex-1 text-base">{label}</span>
            {done ? (
              <span className="text-[15px] font-medium text-success">{t("paperDone")}</span>
            ) : (
              <Button size="sm" variant="secondary" className="h-11" disabled={busy !== null} onClick={() => add(key)}>
                {busy === key ? <Loader2 data-spin="" className="animate-spin" aria-hidden /> : null}
                {t("paperAdd")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <input ref={photoRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => upload("photo", e.target.files?.[0])} />
      <input ref={idRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload("id", e.target.files?.[0])} />
    </section>
  );
}
