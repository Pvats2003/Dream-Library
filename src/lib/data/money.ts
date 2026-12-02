import "server-only";
import { createClient } from "@/lib/supabase/server";

export const EXPENSE_CATEGORIES = ["rent", "electricity", "salary", "internet", "maintenance", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type MonthMoney = {
  /** First day of the month, YYYY-MM-DD. */
  month: string;
  collectedPaise: number;
  expensesPaise: number;
  byCategory: Partial<Record<ExpenseCategory, number>>;
  students: number;
};

/** Money in and out for the last `months` months, oldest first. Owner-only (the database checks). */
export async function getMoneyReport(libraryId: string, months = 6): Promise<{ today: string; months: MonthMoney[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("money_report", { lib: libraryId, months });
  if (error) throw error;
  const r = data as unknown as {
    today: string;
    months: { month: string; collected_paise: number; expenses_paise: number; by_category: Record<string, number>; students: number }[];
  };
  return {
    today: r.today,
    months: r.months.map((m) => ({
      month: m.month,
      collectedPaise: Number(m.collected_paise),
      expensesPaise: Number(m.expenses_paise),
      byCategory: m.by_category as MonthMoney["byCategory"],
      students: Number(m.students),
    })),
  };
}

export type ExpenseRow = { id: string; category: ExpenseCategory; amountPaise: number; spentOn: string; note: string | null };

/** The month's expense entries, newest first. */
export async function getMonthExpenses(libraryId: string, monthStart: string): Promise<ExpenseRow[]> {
  const supabase = await createClient();
  const [y, m] = monthStart.split("-").map(Number);
  const next = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`;
  const { data, error } = await supabase
    .from("expenses")
    .select("id, category, amount_paise, spent_on, note")
    .eq("library_id", libraryId)
    .is("deleted_at", null)
    .gte("spent_on", monthStart)
    .lt("spent_on", next)
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((e) => ({ id: e.id, category: e.category, amountPaise: e.amount_paise, spentOn: e.spent_on, note: e.note }));
}
