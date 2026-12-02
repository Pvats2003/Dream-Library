"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireLibrary } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type ExpenseResult = { ok: true } | { ok: false; error: "invalid" | "noPermission" | "failed" };

const expenseSchema = z.object({
  category: z.enum(["rent", "electricity", "salary", "internet", "maintenance", "other"]),
  amountPaise: z.number().int().positive().max(100_000_000),
  spentOn: z.iso.date(),
  note: z.string().trim().max(120),
  clientOpId: z.uuid(),
});

/** Log money spent (rent, electricity, salary…). */
export async function addExpense(input: z.input<typeof expenseSchema>): Promise<ExpenseResult> {
  const v = expenseSchema.safeParse(input);
  if (!v.success) return { ok: false, error: "invalid" };
  const { membership } = await requireLibrary();
  if (!membership.permissions.can_see_earnings) return { ok: false, error: "noPermission" };
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").insert({
    library_id: membership.libraryId,
    category: v.data.category,
    amount_paise: v.data.amountPaise,
    spent_on: v.data.spentOn,
    note: v.data.note || null,
    client_op_id: v.data.clientOpId,
  });
  // Sent twice on weak internet: the first one was saved.
  if (error && error.code !== "23505") return { ok: false, error: "failed" };
  revalidatePath("/hisab");
  return { ok: true };
}

/** Remove a wrong entry (kept in the database, hidden from totals). */
export async function deleteExpense(id: string): Promise<ExpenseResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "invalid" };
  const { membership } = await requireLibrary();
  if (!membership.permissions.can_see_earnings) return { ok: false, error: "noPermission" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("expenses")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("library_id", membership.libraryId);
  if (error) return { ok: false, error: "failed" };
  revalidatePath("/hisab");
  return { ok: true };
}
