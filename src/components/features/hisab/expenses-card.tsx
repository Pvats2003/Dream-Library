"use client";

import { Plus, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { deleteExpense } from "@/actions/expenses";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ExpenseCategory, ExpenseRow } from "@/lib/data/money";
import { formatDay, type AppLocale } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { EXPENSE_ICONS } from "./expense-icon";

const AddExpenseSheet = dynamic(() => import("./add-expense-sheet").then((m) => m.AddExpenseSheet), { ssr: false });
const ORDER: ExpenseCategory[] = ["rent", "electricity", "salary", "internet", "maintenance", "other"];

/** The month's spending by kind, each entry, and "खर्च जोड़ें". */
export function ExpensesCard({
  byCategory,
  total,
  entries,
  today,
  canAdd,
}: {
  byCategory: Partial<Record<ExpenseCategory, number>>;
  total: number;
  entries: ExpenseRow[];
  today: string;
  canAdd: boolean;
}) {
  const t = useTranslations("hisab");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [opened, setOpened] = useState(false);
  const [pending, start] = useTransition();
  const kinds = ORDER.filter((c) => (byCategory[c] ?? 0) > 0);

  return (
    <section aria-labelledby="spent" className="rounded-[22px] border border-border/70 bg-surface p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="spent" className="font-display text-[22px] font-medium">
            {t("spentTitle")}
          </h2>
          <p className="text-[15px] text-text-2 tabular">{t("spentTotal", { amount: formatINR(total) })}</p>
        </div>
        {canAdd ? (
          <Button
            variant="soft"
            onClick={() => {
              setOpened(true);
              setAdding(true);
            }}
          >
            <Plus aria-hidden />
            {t("add")}
          </Button>
        ) : null}
      </div>

      {kinds.length ? (
        <ul className="mt-4 divide-y divide-border">
          {kinds.map((c) => {
            const Icon = EXPENSE_ICONS[c];
            const v = byCategory[c] ?? 0;
            return (
              <li key={c} className="flex items-center gap-3 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent-soft text-accent-fg" aria-hidden>
                  <Icon className="size-5" />
                </span>
                <span className="flex-1 text-base font-medium">{t(`cat.${c}`)}</span>
                <span className="w-24 text-right text-[15px] text-text-2 tabular">{total ? `${Math.round((v / total) * 100)}%` : ""}</span>
                <span className="w-28 text-right text-base font-semibold tabular">{formatINR(v)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 rounded-[14px] bg-surface-2 px-4 py-5 text-center text-base text-text-2">{t("noSpend")}</p>
      )}

      {entries.length ? (
        <details className="group mt-3">
          <summary className="flex min-h-12 cursor-pointer list-none items-center text-[15px] font-semibold text-brand">
            {t("entries", { count: entries.length })}
          </summary>
          <ul className="mt-1 space-y-1">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-[12px] px-2 py-1.5 hover:bg-surface-2">
                <span className="flex-1">
                  <span className="block text-base">
                    {t(`cat.${e.category}`)}
                    {e.note ? <span className="text-text-2"> · {e.note}</span> : null}
                  </span>
                  <span className="block text-[15px] text-text-2">{formatDay(e.spentOn, locale)}</span>
                </span>
                <span className="text-base font-semibold tabular">{formatINR(e.amountPaise)}</span>
                {canAdd ? (
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={t("remove", { what: t(`cat.${e.category}`), amount: formatINR(e.amountPaise) })}
                    className="grid size-12 shrink-0 place-items-center rounded-[10px] text-text-2 hover:bg-danger-soft hover:text-danger"
                    onClick={() => {
                      if (!confirm(t("removeConfirm"))) return;
                      start(async () => {
                        const res = await deleteExpense(e.id);
                        if (!res.ok) return void toast(t("errFailed"), { tone: "error" });
                        toast(t("removed"));
                        router.refresh();
                      });
                    }}
                  >
                    <Trash2 className="size-5" aria-hidden />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {opened ? <AddExpenseSheet open={adding} onClose={() => setAdding(false)} today={today} /> : null}
    </section>
  );
}
