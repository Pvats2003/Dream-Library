"use client";

import { GalleryButton } from "@/components/patterns/gallery-button";
import { Camera, Check, CircleCheck, IdCard, Loader2, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { squareImage, uploadJoinFile } from "@/lib/client/photo";
import { setLocale } from "@/actions/preferences";
import { submitJoin, type JoinResult } from "@/actions/join";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/cn";
import { formatMinutesShort, type AppLocale } from "@/lib/dates";

const EXAMS = [
  "BPSC",
  "SSC",
  "Railway",
  "Bank",
  "NEET",
  "JEE",
  "UPSC",
  "Police",
  "College",
];

export function JoinForm({
  code,
  libraryName,
  city,
  shifts,
  today,
}: {
  code: string;
  libraryName: string;
  city: string | null;
  shifts: { id: string; name: string; startMin: number; endMin: number; isFullDay?: boolean }[];
  today: string;
}) {
  const t = useTranslations("join");
  const ta = useTranslations("admit");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const [name, setName] = useState("");
  const [digits, setDigits] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other" | null>(
    null,
  );
  // More than one shift is fine (e.g. Morning + Evening); Full Day stands alone.
  const [shiftIds, setShiftIds] = useState<string[]>([]);
  const toggleShift = (id: string) =>
    setShiftIds((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      const full = shifts.find((s) => s.id === id)?.isFullDay;
      return full ? [id] : [...cur.filter((x) => !shifts.find((s) => s.id === x)?.isFullDay), id];
    });
  const [seat, setSeat] = useState("");
  const [lastPaid, setLastPaid] = useState("");
  const [exam, setExam] = useState<string | null>(null);
  // Papers: a parent's number, their photo, a photo of their Aadhaar card.
  const [guardian, setGuardian] = useState("");
  const [photo, setPhoto] = useState<{ path: string | null; preview: string } | null>(null);
  const [aadhaar, setAadhaar] = useState<{ path: string | null } | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const idRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<
    Exclude<JoinResult, { ok: true }>["error"] | "shiftRequired" | "guardianRequired" | "photoRequired" | "aadhaarRequired" | "uploadFailed" | null
  >(null);

  async function pick(kind: "photo" | "id", file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = kind === "photo" ? await squareImage(file, 512, true) : await squareImage(file, 1400, false);
      if (kind === "photo") setPhoto({ path: null, preview: URL.createObjectURL(blob) });
      else setAadhaar({ path: null });
      const path = await uploadJoinFile(code, blob, kind);
      if (kind === "photo") setPhoto((p) => (p ? { ...p, path } : p));
      else setAadhaar({ path });
    } catch {
      if (kind === "photo") setPhoto(null);
      else setAadhaar(null);
      setError("uploadFailed");
    }
  }
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [, startLocale] = useTransition();

  function send() {
    setError(null);
    if (!name.trim()) return setError("nameRequired");
    if (digits.length !== 10) return setError("invalidPhone");
    if (shifts.length > 0 && shiftIds.length === 0) return setError("shiftRequired");
    if (guardian.length !== 10) return setError("guardianRequired");
    if (!photo?.path) return setError("photoRequired");
    if (!aadhaar?.path) return setError("aadhaarRequired");
    start(async () => {
      const res = await submitJoin({
        code,
        name,
        phone: digits,
        gender,
        shiftIds,
        seatLabel: seat,
        lastPaidOn: lastPaid,
        examTarget: exam ?? "",
        guardianPhone: guardian,
        photoPath: photo.path,
        idProofPath: aadhaar.path,
      });
      if (!res.ok) return setError(res.error);
      setDone(name.trim().split(" ")[0]);
      window.scrollTo({ top: 0 });
    });
  }

  function reset() {
    setName("");
    setDigits("");
    setGender(null);
    setShiftIds([]);
    setSeat("");
    setLastPaid("");
    setExam(null);
    setGuardian("");
    setPhoto(null);
    setAadhaar(null);
    setDone(null);
  }

  return (
    <div className="flex min-h-dvh justify-center bg-bg">
      <main className="pt-safe w-full max-w-md px-5 pb-10">
        <div className="flex items-center justify-between pt-5">
          <div className="flex items-center gap-3">
            <LogoMark className="size-10 rounded-[12px]" />
            <div>
              <p className="text-base font-semibold">{libraryName}</p>
              {city ? <p className="text-[15px] text-text-2">{city}</p> : null}
            </div>
          </div>
          <Segmented
            className="w-36"
            label="Language"
            value={locale}
            onChange={(v) =>
              startLocale(async () => {
                await setLocale(v);
                router.refresh();
              })
            }
            options={[
              { value: "hi", label: "हिंदी" },
              { value: "en", label: "EN" },
            ]}
          />
        </div>

        {done ? (
          <section className="flex flex-col items-center pt-16 text-center">
            <div className="grid size-20 place-items-center rounded-full bg-success-soft text-success">
              <CircleCheck className="size-11" aria-hidden />
            </div>
            <h1 className="mt-5 font-display text-[30px] leading-[1.2] font-medium">
              {t("doneTitle", { name: done })}
            </h1>
            <p className="mt-2 text-base text-text-2">
              {t("doneBody", { library: libraryName })}
            </p>
            <Button
              variant="secondary"
              size="lg"
              className="mt-8"
              onClick={reset}
            >
              {t("another")}
            </Button>
          </section>
        ) : (
          <form
            className="space-y-6 pt-8"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <div>
              <h1 className="font-display text-[30px] leading-[1.2] font-medium tracking-tight">
                {t("title")}
              </h1>
              <p className="mt-1 text-base text-text-2">
                {t("subtitle", { library: libraryName })}
              </p>
            </div>

            <Labelled label={t("name")} htmlFor="j-name">
              <Input
                id="j-name"
                autoComplete="name"
                autoCapitalize="words"
                placeholder={t("namePlaceholder")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={error === "nameRequired"}
              />
            </Labelled>

            <Labelled label={t("phone")} htmlFor="j-phone">
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg font-medium text-text-2 tabular">
                  +91
                </span>
                <Input
                  id="j-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="98765 43210"
                  className="pl-14 tabular tracking-wide"
                  value={
                    digits.length > 5
                      ? `${digits.slice(0, 5)} ${digits.slice(5)}`
                      : digits
                  }
                  aria-invalid={error === "invalidPhone"}
                  onChange={(e) => {
                    let d = e.target.value.replace(/\D/g, "");
                    if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
                    if (d.length > 10 && d.startsWith("0")) d = d.slice(1);
                    setDigits(d.slice(0, 10));
                  }}
                />
              </div>
            </Labelled>

            <Labelled label={t("guardian")} htmlFor="j-guardian">
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg font-medium text-text-2 tabular">+91</span>
                <Input
                  id="j-guardian"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={t("guardianHint")}
                  className="pl-14 tabular tracking-wide"
                  value={guardian}
                  aria-invalid={error === "guardianRequired"}
                  onChange={(e) => setGuardian(e.target.value.replace(/\D/g, "").slice(-10))}
                />
              </div>
            </Labelled>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="mb-2 text-base font-semibold">{t("photo")}</p>
                <button
                  type="button"
                  onClick={() => photoRef.current?.click()}
                  className={cn(
                    "flex h-32 w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[16px] border border-dashed bg-surface text-[15px] font-semibold text-text-2",
                    error === "photoRequired" ? "border-danger" : "border-border-strong",
                  )}
                >
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview
                    <img src={photo.preview} alt="" className={cn("size-20 rounded-[30%] object-cover", !photo.path && "opacity-50")} />
                  ) : (
                    <Camera className="size-7" aria-hidden />
                  )}
                  {photo && !photo.path ? t("uploading") : photo ? t("change") : t("takePhoto")}
                </button>
                <input ref={photoRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => pick("photo", e.target.files?.[0])} />
                <GalleryButton label={t("photo")} onFile={(f) => pick("photo", f)} disabled={Boolean(photo && !photo.path)} />
              </div>
              <div>
                <p className="mb-2 text-base font-semibold">{t("aadhaar")}</p>
                <button
                  type="button"
                  onClick={() => idRef.current?.click()}
                  className={cn(
                    "flex h-32 w-full flex-col items-center justify-center gap-1.5 rounded-[16px] border border-dashed bg-surface text-[15px] font-semibold text-text-2",
                    error === "aadhaarRequired" ? "border-danger" : "border-border-strong",
                  )}
                >
                  {aadhaar?.path ? <CircleCheck className="size-7 text-success" aria-hidden /> : <IdCard className="size-7" aria-hidden />}
                  {aadhaar && !aadhaar.path ? t("uploading") : aadhaar ? t("aadhaarDone") : t("takeAadhaar")}
                </button>
                <input ref={idRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => pick("id", e.target.files?.[0])} />
                <GalleryButton label={t("aadhaar")} onFile={(f) => pick("id", f)} disabled={Boolean(aadhaar && !aadhaar.path)} />
              </div>
            </div>
            <p className="-mt-2 flex items-center gap-1.5 text-[15px] text-text-2">
              <Lock className="size-4 shrink-0" aria-hidden />
              {t("papersPrivate")}
            </p>

            <Labelled label={t("gender")}>
              <ChoiceGroup
                label={t("gender")}
                columns={3}
                value={gender}
                onChange={setGender}
                options={[
                  { value: "male", label: ta("male") },
                  { value: "female", label: ta("female") },
                  { value: "other", label: ta("other") },
                ]}
              />
            </Labelled>

            {shifts.length > 0 ? (
              <Labelled label={t("shift")}>
                <p className="-mt-1 mb-2 text-[15px] text-text-2">{t("shiftMany")}</p>
                <div className="grid gap-2" role="group" aria-label={t("shift")}>
                  {shifts.map((s) => {
                    const on = shiftIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggleShift(s.id)}
                        className={cn(
                          "flex min-h-14 items-center gap-3 rounded-[14px] border px-4 py-2.5 text-left transition-colors",
                          on ? "border-brand bg-brand-soft" : "border-border-input bg-surface hover:bg-surface-2",
                        )}
                      >
                        <span
                          className={cn("grid size-6 shrink-0 place-items-center rounded-[7px] border-2", on ? "border-brand bg-brand text-brand-fg" : "border-border-input")}
                          aria-hidden
                        >
                          {on ? <Check className="size-4" strokeWidth={3} /> : null}
                        </span>
                        <span className="min-w-0">
                          <span className={cn("block text-base font-semibold", on && "text-brand-soft-fg")}>{s.name}</span>
                          <span className="block text-sm text-text-2 tabular">
                            {formatMinutesShort(s.startMin, locale)} – {formatMinutesShort(s.endMin, locale)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Labelled>
            ) : null}

            <Labelled label={t("seat")} htmlFor="j-seat">
              <Input
                id="j-seat"
                autoCapitalize="characters"
                placeholder={t("seatHint")}
                className="w-full max-w-56 uppercase"
                maxLength={12}
                value={seat}
                onChange={(e) => setSeat(e.target.value.toUpperCase())}
              />
            </Labelled>

            <Labelled
              label={t("lastPaid")}
              optional={t("optional")}
              htmlFor="j-paid"
              hint={t("lastPaidHint")}
            >
              <Input
                id="j-paid"
                type="date"
                className="w-56"
                max={today}
                value={lastPaid}
                onChange={(e) => setLastPaid(e.target.value)}
              />
            </Labelled>

            <Labelled label={t("exam")} optional={t("optional")}>
              <div className="flex flex-wrap gap-2">
                {EXAMS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    aria-pressed={exam === e}
                    onClick={() => setExam(exam === e ? null : e)}
                    className={cn(
                      "h-11 rounded-full border px-4 text-sm font-semibold",
                      exam === e
                        ? "border-brand bg-brand-soft text-brand-soft-fg"
                        : "border-border-strong bg-surface text-text-2",
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </Labelled>

            {error ? (
              <p
                role="alert"
                className="rounded-[12px] bg-danger-soft px-4 py-3 text-base font-medium text-danger"
              >
                {t(error)}
              </p>
            ) : null}

            <Button type="submit" size="lg" block disabled={pending}>
              {pending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : null}
              {pending ? t("sending") : t("send")}
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-sm text-text-3">
              <Lock className="size-4" aria-hidden />
              {t("privacy")}
            </p>
          </form>
        )}
      </main>
    </div>
  );
}

function Labelled({
  label,
  optional,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  optional?: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-base font-semibold">
        {label}{" "}
        {optional ? (
          <span className="font-normal text-text-3">{optional}</span>
        ) : null}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-sm text-text-3">{hint}</p> : null}
    </div>
  );
}
