import type { Metadata } from "next";
import { StaffStep } from "@/components/features/setup/staff-step";
import { requireSetupAccess } from "@/lib/data/setup";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage() {
  const { membership } = await requireSetupAccess();
  const supabase = await createClient();
  const query = (cols: string) =>
    supabase.from("memberships").select(cols).eq("library_id", membership.libraryId).eq("is_active", true).order("created_at");
  let res = await query("id, display_name, phone, email, role, user_id");
  // Until the Gmail column reaches a database, list staff without it.
  if (res.error) res = await query("id, display_name, phone, role, user_id");
  const data = res.data as unknown as { id: string; display_name: string; phone: string | null; email?: string | null; role: "owner" | "manager" | "desk"; user_id: string | null }[] | null;
  return (
    <StaffStep
      staff={(data ?? []).map((m) => ({
        id: m.id,
        name: m.display_name,
        phone: m.phone,
        email: m.email ?? null,
        role: m.role,
        linked: m.user_id !== null,
        isMe: m.id === membership.membershipId,
      }))}
    />
  );
}
