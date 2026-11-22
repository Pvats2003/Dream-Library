"use client";

import { Check, Clock, Minus, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { MoneyInput } from "@/components/ui/choice";
import { Segmented } from "@/components/ui/segmented";
import { useBigKeypad } from "@/components/ui/keypad";
import type { Block } from "@/lib/blocks";
import { cn } from "@/lib/cn";
import { formatMinutesShort, hhmmToMinutes, minutesToHHMM, type AppLocale } from "@/lib/dates";

export type CustomDraft = {
  /** Chosen shifts (any number, e.g. Morning + Evening). Empty = own hours. */
  shiftIds: string[];
  /** Own hours, used when no shift is chosen. */
  own: Block[];
  unit: "months" | "days";
  count: number;
  pricePaise: number | null;
};

type Shift = { id: string; name: string; startMin: number; endMin: number; isFullDay: boolean };

/**
 * The owner sets the deal by hand: which shifts (any mix) or their own
 * hours, how long, and the price. Shown only to people allowed to change prices.
 */
export function CustomTerms({ value, onChange, shifts }: { value: CustomDraft; onChange: (v: CustomDraft) => void; shifts: Shift[] }) {
  const t = useTranslations("admit");
  const locale = useLocale() as AppLocale;
  const bigKeys = useBigKeypad();
  const set = (p: Partial<CustomDraft>) => onChange({ ...value, ...p });
  const ownMode = value.shiftIds.length === 0;

  function toggleShift(id: string) {
    const s = shifts.find((x) => x.id === id)!;
    let ids = value.shiftIds.includes(id) ? value.shiftIds.filter((x) => x !== id) : [...value.shiftIds, id];
    // Full Day already covers everything: choosing it alone keeps things clear.
    if (!value.shiftIds.includes(id)) ids = s.isFullDay ? [id] : ids.filter((x) => !shifts.find((y) => y.id === x)?.isFullDay);
    set({ shiftIds: ids, own: ids.length === 0 && value.own.length === 0 ? [[s.startMin, s.endMin]] : value.own });
  }

  return (
    <div className="space-y-5 rounded-[14px] border border-brand/40 bg-surface p-4">
      <fieldset>
        <legend className="mb-1 text-base font-semibold">{t("customWhen")}</legend>
        <p className="mb-2 text-[15px] text-text-2">{t("customWhenHint")}</p>
        <div className="flex flex-wrap gap-2">
          {shifts.map((s) => {
            const on = value.shiftIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleShift(s.id)}
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-[12px] border px-3 py-1.5 text-left",
                  on ? "border-brand bg-brand-soft text-brand-soft-fg" : "border-border-strong bg-surface",
                )}
              >
                <span
                  className={cn("grid size-5 shrink-0 place-items-center rounded-[6px] border-2", on ? "border-brand bg-brand text-brand-fg" : "border-border-input")}
                  aria-hidden
                >
                  {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </span>
                <span>
                  <span className="block text-[15px] leading-tight font-semibold">{s.name}</span>
                  <span className="block text-sm text-text-2 tabular">
                    {formatMinutesShort(s.startMin, locale)} – {formatMinutesShort(s.endMin, locale)}
                  </span>
                </span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={ownMode}
            onClick={() => set({ shiftIds: [], own: value.own.length ? value.own : [[480, 720]] })}
            className={cn(
              "flex min-h-12 items-center gap-2 rounded-[12px] border px-3 text-[15px] font-semibold",
              ownMode ? "border-brand bg-brand-soft text-brand-soft-fg" : "border-border-strong bg-surface",
            )}
          >
            <Clock className="size-5" aria-hidden />
            {t("customOwnTime")}
          </button>
        </div>

        {ownMode ? (
          <div className="mt-3 space-y-2">
            {value.own.map(([a, b], i) => (
              <div key={i} className="flex items-center gap-2">
                <label className="flex-1">
                  <span className="sr-only">{t("customFrom")}</span>
                  <input
                    type="time"
                    value={minutesToHHMM(a)}
                    onChange={(e) => e.target.value && set({ own: value.own.map((x, j) => (j === i ? [hhmmToMinutes(e.target.value), x[1]] : x)) })}
                    className="h-12 w-full rounded-[10px] border border-border-input bg-surface px-3 text-base tabular"
                    aria-label={t("customFrom")}
                  />
                </label>
                <span className="text-text-2">–</span>
                <label className="flex-1">
                  <span className="sr-only">{t("customTo")}</span>
                  <input
                    type="time"
                    value={minutesToHHMM(b % 1440)}
                    onChange={(e) =>
                      e.target.value && set({ own: value.own.map((x, j) => (j === i ? [x[0], hhmmToMinutes(e.target.value) || 1440] : x)) })
                    }
                    className="h-12 w-full rounded-[10px] border border-border-input bg-surface px-3 text-base tabular"
                    aria-label={t("customTo")}
                  />
                </label>
                {value.own.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => set({ own: value.own.filter((_, j) => j !== i) })}
                    className="grid size-12 shrink-0 place-items-center rounded-[10px] text-text-2 hover:bg-surface-hover"
                    aria-label={t("customRemoveTime")}
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                ) : null}
              </div>
            ))}
            {value.own.some(([a, b]) => a >= b) ? <p className="text-[15px] font-medium text-danger">{t("customBadTime")}</p> : null}
            {value.own.length < 3 ? (
              <button
                type="button"
                onClick={() => set({ own: [...value.own, [1080, 1260]] })}
                className="flex h-12 items-center gap-2 text-[15px] font-semibold text-brand"
              >
                <Plus className="size-5" aria-hidden />
                {t("customAddTime")}
              </button>
            ) : null}
          </div>
        ) : null}
      </fieldset>

      <div>
        <p className="mb-2 text-base font-semibold">{t("customHowLong")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-[12px] border border-border-strong bg-surface">
            <button
              type="button"
              onClick={() => set({ count: Math.max(1, value.count - 1) })}
              className="grid size-12 place-items-center text-text-2"
              aria-label={t("customLess")}
            >
              <Minus className="size-5" aria-hidden />
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={value.unit === "months" ? 24 : 366}
              value={value.count}
              onChange={(e) => set({ count: Math.max(1, Math.min(value.unit === "months" ? 24 : 366, Number(e.target.value) || 1)) })}
              className="h-12 w-16 border-x border-border bg-transparent text-center text-lg font-semibold tabular"
              aria-label={t("customHowLong")}
            />
            <button
              type="button"
              onClick={() => set({ count: Math.min(value.unit === "months" ? 24 : 366, value.count + 1) })}
              className="grid size-12 place-items-center text-text-2"
              aria-label={t("customMore")}
            >
              <Plus className="size-5" aria-hidden />
            </button>
          </div>
          <Segmented
            className="min-w-[180px] flex-1"
            label={t("customHowLong")}
            value={value.unit}
            onChange={(u) => set({ unit: u, count: u === "months" ? Math.min(value.count, 24) : value.unit === "months" ? value.count * 30 : value.count })}
            options={[
              { value: "months", label: t("customMonths") },
              { value: "days", label: t("customDays") },
            ]}
          />
        </div>
      </div>

      <div>
        <label htmlFor="custom-price" className="mb-2 block text-base font-semibold">
          {t("customPrice")}
        </label>
        <MoneyInput id="custom-price" valuePaise={value.pricePaise} onChange={(p) => set({ pricePaise: p })} keypad={bigKeys} deleteLabel={t("deleteDigit")} />
      </div>
    </div>
  );
}
