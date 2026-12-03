import Link from "next/link";
import { cn } from "@/lib/cn";
import type { MonthMoney } from "@/lib/data/money";
import { formatINR } from "@/lib/money";

/**
 * Six months side by side: money in (green) and money out (brass), each
 * month a link that opens that month. Plain SVG, drawn on the server.
 */
export function MoneyChart({
  months,
  selected,
  monthLabel,
  inLabel,
  outLabel,
}: {
  months: MonthMoney[];
  selected: string;
  monthLabel: (m: string) => string;
  inLabel: string;
  outLabel: string;
}) {
  const max = Math.max(
    1,
    ...months.flatMap((m) => [m.collectedPaise, m.expensesPaise]),
  );
  const H = 140;
  const h = (v: number) => Math.max(v > 0 ? 3 : 0, Math.round((v / max) * H));
  return (
    <div>
      <ul className="flex items-end gap-1 sm:gap-3">
        {months.map((m) => {
          const on = m.month === selected;
          return (
            <li key={m.month} className="flex min-w-0 flex-1">
              <Link
                href={`/hisab?m=${m.month.slice(0, 7)}`}
                scroll={false}
                aria-current={on ? "page" : undefined}
                aria-label={`${monthLabel(m.month)}: ${inLabel} ${formatINR(m.collectedPaise)}, ${outLabel} ${formatINR(m.expensesPaise)}`}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center rounded-[14px] px-1 pt-2 pb-1.5 transition-colors",
                  on ? "bg-brand-soft" : "hover:bg-surface-hover",
                )}
              >
                <span className="flex h-[140px] items-end gap-1" aria-hidden>
                  <span
                    className="w-3 rounded-t-[4px] bg-brand sm:w-5"
                    style={{ height: h(m.collectedPaise) }}
                  />
                  <span
                    className="w-3 rounded-t-[4px] bg-accent sm:w-5"
                    style={{ height: h(m.expensesPaise) }}
                  />
                </span>
                <span
                  className={cn(
                    "mt-1.5 text-[15px]",
                    on ? "font-semibold text-brand-soft-fg" : "text-text-2",
                  )}
                >
                  {monthLabel(m.month)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-text-2">
        <span className="inline-flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-brand" aria-hidden />
          {inLabel}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-accent" aria-hidden />
          {outLabel}
        </span>
      </p>
    </div>
  );
}
