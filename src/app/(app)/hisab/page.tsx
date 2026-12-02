import { ArrowDownRight, ArrowUpRight, Lock, Minus, Users } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ExpensesCard } from "@/components/features/hisab/expenses-card";
import { MoneyChart } from "@/components/features/hisab/money-chart";
import { cn } from "@/lib/cn";
import type { AppLocale } from "@/lib/dates";
import { getMoneyReport, getMonthExpenses } from "@/lib/data/money";
import { formatINR } from "@/lib/money";
import { requireLibrary } from "@/lib/session";

export const metadata: Metadata = { title: "Hisab" };

/** हिसाब: this month's money in, money out and profit, with six months to compare. */
export default async function HisabPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { membership } = await requireLibrary();
  const t = await getTranslations("hisab");
  if (!membership.permissions.can_see_earnings) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <Lock className="mx-auto size-10 text-text-3" aria-hidden />
        <h1 className="mt-4 font-display text-[26px] font-medium">{t("title")}</h1>
        <p className="mt-2 text-base text-text-2">{t("ownerOnly")}</p>
      </div>
    );
  }
  const locale = (await getLocale()) as AppLocale;
  const report = await getMoneyReport(membership.libraryId, 6).catch(() => null);
  if (!report) {
    // The database update for this page hasn't been run yet.
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="font-display text-[26px] font-medium">{t("title")}</h1>
        <p className="mt-2 text-base text-text-2">{t("notReady")}</p>
      </div>
    );
  }
  const { m } = await searchParams;
  const months = report.months;
  const current = months.at(-1)!;
  const selected = months.find((x) => x.month.slice(0, 7) === m) ?? current;
  const i = months.indexOf(selected);
  const prev = i > 0 ? months[i - 1] : null;
  const entries = await getMonthExpenses(membership.libraryId, selected.month);

  const fmtMonth = (iso: string, style: "long" | "short") =>
    new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { month: style, ...(style === "long" ? { year: "numeric" } : {}), timeZone: "UTC" }).format(
      new Date(`${iso}T00:00:00Z`),
    );
  const profit = selected.collectedPaise - selected.expensesPaise;
  const prevProfit = prev ? prev.collectedPaise - prev.expensesPaise : null;
  const change = prevProfit === null ? null : profit - prevProfit;
  const isNow = selected === current;

  return (
    <div className="pb-6">
      <header className="on-panel ledger-cover relative -mx-4 mb-5 overflow-hidden bg-panel px-5 pt-[calc(env(safe-area-inset-top)+28px)] pb-7 text-panel-fg sm:mx-0 sm:mt-6 sm:rounded-[28px] sm:px-8 sm:pt-8 lg:mt-10 lg:px-10 lg:pt-10">
        <p className="relative text-[15px] font-medium text-panel-fg-2">{t("title")}</p>
        <h1 className="relative mt-1 font-display text-[34px] leading-[1.15] font-medium tracking-tight lg:text-[42px]">
          {fmtMonth(selected.month, "long")}
          {isNow ? <span className="ml-2 align-middle text-base font-normal text-panel-fg-2">{t("soFar")}</span> : null}
        </h1>
        <div className="relative mt-6 border-t border-panel-fg/15 pt-5">
          <p className="text-[15px] font-medium text-panel-fg-2">{profit >= 0 ? t("profit") : t("loss")}</p>
          <p className="mt-1 font-display text-[52px] leading-none font-medium tracking-tight tabular lg:text-[64px]">{formatINR(Math.abs(profit))}</p>
          {change !== null ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-panel-2 px-3 py-1 text-[15px] text-panel-fg">
              {change > 0 ? (
                <ArrowUpRight className="size-4 text-panel-accent" aria-hidden />
              ) : change < 0 ? (
                <ArrowDownRight className="size-4 text-panel-accent" aria-hidden />
              ) : (
                <Minus className="size-4 text-panel-accent" aria-hidden />
              )}
              {change > 0
                ? t("moreThanLast", { amount: formatINR(change) })
                : change < 0
                  ? t("lessThanLast", { amount: formatINR(-change) })
                  : t("sameAsLast")}
            </p>
          ) : null}
          <dl className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-[16px] bg-panel-2 px-4 py-3">
              <dt className="text-[15px] text-panel-fg-2">{t("in")}</dt>
              <dd className="font-display text-[26px] leading-tight tabular">{formatINR(selected.collectedPaise)}</dd>
            </div>
            <div className="rounded-[16px] bg-panel-2 px-4 py-3">
              <dt className="text-[15px] text-panel-fg-2">{t("out")}</dt>
              <dd className="font-display text-[26px] leading-tight tabular">{formatINR(selected.expensesPaise)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <ExpensesCard byCategory={selected.byCategory} total={selected.expensesPaise} entries={entries} today={report.today} canAdd />

        <section aria-labelledby="trend" className="rounded-[22px] border border-border/70 bg-surface p-5 shadow-sm">
          <h2 id="trend" className="font-display text-[22px] font-medium">
            {t("trendTitle")}
          </h2>
          <p className="mb-4 text-[15px] text-text-2">{t("trendHint")}</p>
          <MoneyChart months={months} selected={selected.month} monthLabel={(x) => fmtMonth(x, "short")} inLabel={t("in")} outLabel={t("out")} />
          <p className={cn("mt-4 flex items-center gap-2 border-t border-border pt-4 text-base text-text-2")}>
            <Users className="size-5 text-brand" aria-hidden />
            {t("students", { count: selected.students })}
            {prev ? <span className="text-text-3">· {t("studentsLast", { count: prev.students })}</span> : null}
          </p>
        </section>
      </div>
    </div>
  );
}
