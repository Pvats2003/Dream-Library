"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { savePlans } from "@/actions/setup";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MoneyInput } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { Field, StepShell } from "./step-shell";

/** A ready-made plan: one or more shifts (e.g. Morning + Evening), a length in months or days, a price. */
export type PlanDraft = { id: string | null; key: string; name: string; shiftIds: string[]; unit: "months" | "days"; count: number; pricePaise: number | null };

export function PlansStep({ initial, shifts }: { initial: PlanDraft[]; shifts: { id: string; name: string }[] }) {
  const t = useTranslations("setup");
  const router = useRouter();
  const [plans, setPlans] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const update = (key: string, patch: Partial<PlanDraft>) => setPlans((p) => p.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const shiftNames = (ids: string[]) =>
    shifts
      .filter((s) => ids.includes(s.id))
      .map((s) => s.name)
      .join(" + ");
  const autoName = (p: PlanDraft) =>
    p.unit === "months" ? t("planNameAuto", { shift: shiftNames(p.shiftIds), months: p.count }) : t("planNameAutoDays", { shift: shiftNames(p.shiftIds), days: p.count });

  function save() {
    setError(null);
    if (plans.some((p) => p.shiftIds.length === 0)) return setError(t("planNeedsShift"));
    start(async () => {
      const res = await savePlans(
        plans.map((p) => ({
          id: p.id,
          name: p.name.trim() || autoName(p),
          shiftIds: p.shiftIds,
          months: p.unit === "months" ? p.count : null,
          days: p.unit === "days" ? p.count : null,
          pricePaise: p.pricePaise ?? 0,
        })),
      );
      if (!res.ok) return setError(t("errFailed"));
      if (res.warning) toast(t("errInUse"));
      router.push("/setup/payments");
    });
  }

  return (
    <StepShell step={4} title={t("plansTitle")} hint={t("plansHint")} pending={pending} error={error} onSave={save} canSave={plans.length > 0 && shifts.length > 0}>
      <div className="space-y-3">
        {plans.map((p) => (
          <Card key={p.key} className="space-y-3 p-4">
            <Field label={t("planName")} htmlFor={`pn-${p.key}`}>
              <Input
                id={`pn-${p.key}`}
                className="h-12 text-base"
                placeholder={autoName(p)}
                value={p.name}
                onChange={(e) => update(p.key, { name: e.target.value })}
              />
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-text-2">{t("planShifts")}</legend>
              <div className="flex flex-wrap gap-2">
                {shifts.map((s) => {
                  const on = p.shiftIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update(p.key, { shiftIds: on ? p.shiftIds.filter((x) => x !== s.id) : [...p.shiftIds, s.id] })}
                      className={cn(
                        "flex h-12 items-center gap-2 rounded-[12px] border px-3 text-[15px] font-semibold",
                        on ? "border-brand bg-brand-soft text-brand-soft-fg" : "border-border-strong bg-surface text-text-2",
                      )}
                    >
                      <span className={cn("grid size-5 place-items-center rounded-[6px] border-2", on ? "border-brand bg-brand text-brand-fg" : "border-border-input")} aria-hidden>
                        {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                      </span>
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("planLength")} htmlFor={`pm-${p.key}`}>
                <input
                  id={`pm-${p.key}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={p.unit === "months" ? 24 : 366}
                  value={p.count}
                  onChange={(e) => update(p.key, { count: Math.max(1, Math.min(p.unit === "months" ? 24 : 366, Number(e.target.value) || 1)) })}
                  className="h-12 w-full rounded-[12px] border border-border-input bg-surface px-3 text-base tabular"
                />
              </Field>
              <Field label={t("planUnit")} htmlFor={`pu-${p.key}`}>
                <select
                  id={`pu-${p.key}`}
                  value={p.unit}
                  onChange={(e) => update(p.key, { unit: e.target.value as PlanDraft["unit"] })}
                  className="h-12 w-full rounded-[12px] border border-border-input bg-surface px-3 text-base"
                >
                  <option value="months">{t("unitMonths")}</option>
                  <option value="days">{t("unitDays")}</option>
                </select>
              </Field>
            </div>
            <Field label={t("price")} htmlFor={`pp-${p.key}`}>
              <MoneyInput id={`pp-${p.key}`} valuePaise={p.pricePaise} onChange={(v) => update(p.key, { pricePaise: v })} />
            </Field>
            {plans.length > 1 ? (
              <Button variant="ghost" size="sm" className="text-danger" onClick={() => setPlans((x) => x.filter((y) => y.key !== p.key))}>
                <Trash2 aria-hidden />
                {t("removePlan")}
              </Button>
            ) : null}
          </Card>
        ))}
        {shifts.length > 0 ? (
          <Button
            variant="secondary"
            block
            onClick={() => setPlans((x) => [...x, { id: null, key: crypto.randomUUID(), name: "", shiftIds: [shifts[0].id], unit: "months", count: 1, pricePaise: null }])}
          >
            <Plus aria-hidden />
            {t("addPlan")}
          </Button>
        ) : null}
      </div>
    </StepShell>
  );
}
