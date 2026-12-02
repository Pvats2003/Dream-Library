"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { addExpense } from "@/actions/expenses";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { useBigKeypad } from "@/components/ui/keypad";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { ExpenseCategory } from "@/lib/data/money";
import { formatINR } from "@/lib/money";
import { EXPENSE_ICONS } from "./expense-icon";

const CATEGORIES: ExpenseCategory[] = ["rent", "electricity", "salary", "internet", "maintenance", "other"];

/** "खर्च जोड़ें": amount, what it was for, the date. */
export function AddExpenseSheet({ open, onClose, today }: { open: boolean; onClose: () => void; today: string }) {
  const t = useTranslations("hisab");
  const router = useRouter();
  const bigKeys = useBigKeypad();
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [spentOn, setSpentOn] = useState(today);
  const [note, setNote] = useState("");
  const [opId, setOpId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    if (!amount || !category) return setError(t("needAmountAndKind"));
    setError(null);
    start(async () => {
      const res = await addExpense({ category, amountPaise: amount, spentOn, note, clientOpId: opId });
      if (!res.ok) return setError(t("errFailed"));
      toast(t("added", { amount: formatINR(amount), what: t(`cat.${category}`) }));
      setAmount(null);
      setCategory(null);
      setNote("");
      setSpentOn(today);
      setOpId(crypto.randomUUID());
      onClose();
      router.refresh();
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("addTitle")}
      closeLabel={t("close")}
      footer={
        <Button size="lg" block loading={pending} onClick={save}>
          {t("save")}
        </Button>
      }
    >
      <div className="space-y-5 pb-2">
        <div>
          <label htmlFor="expense-amount" className="mb-2 block text-base font-semibold">
            {t("amount")}
          </label>
          <MoneyInput id="expense-amount" valuePaise={amount} onChange={setAmount} keypad={bigKeys} deleteLabel={t("deleteDigit")} />
        </div>
        <fieldset>
          <legend className="mb-2 text-base font-semibold">{t("forWhat")}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CATEGORIES.map((c) => {
              const Icon = EXPENSE_ICONS[c];
              const on = category === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c)}
                  className={cn(
                    "flex min-h-12 items-center gap-2 rounded-[12px] border px-3 text-left text-base font-medium",
                    on ? "border-brand bg-brand-soft text-brand-soft-fg" : "border-border-strong bg-surface",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  {t(`cat.${c}`)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-base font-semibold">{t("date")}</span>
            <Input type="date" value={spentOn} max={today} onChange={(e) => e.target.value && setSpentOn(e.target.value)} className="h-12 text-base" />
          </label>
          <label className="block">
            <span className="mb-2 block text-base font-semibold">{t("note")}</span>
            <Input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder={t("noteHint")} className="h-12 text-base" />
          </label>
        </div>
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
