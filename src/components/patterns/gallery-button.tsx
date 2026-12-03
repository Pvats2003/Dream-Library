"use client";

import { Images } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { cn } from "@/lib/cn";

/**
 * "गैलरी से चुनें": pick a photo already on the phone (e.g. an Aadhaar photo
 * someone sent on WhatsApp). Sits under a camera tile, which opens the camera
 * straight away.
 */
export function GalleryButton({
  onFile,
  disabled,
  label,
  className,
}: {
  onFile: (file: File | undefined) => void;
  disabled?: boolean;
  /** Read out with the button so the two pickers are told apart. */
  label: string;
  className?: string;
}) {
  const t = useTranslations("common");
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => ref.current?.click()}
        aria-label={`${label}: ${t("fromGallery")}`}
        className={cn(
          "mt-1.5 flex h-11 w-full items-center justify-center gap-1.5 rounded-[12px] text-[15px] font-semibold text-brand-soft-fg hover:bg-surface-hover active:bg-surface-press disabled:opacity-50",
          className,
        )}
      >
        <Images className="size-4 shrink-0" aria-hidden />
        <span aria-hidden>{t("fromGallery")}</span>
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        data-gallery=""
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}
