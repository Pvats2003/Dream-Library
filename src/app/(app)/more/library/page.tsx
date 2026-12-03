import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LibraryDetailsForm } from "@/components/features/setup/library-details-form";
import { requireLibrary } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryDetailsPage() {
  const { membership } = await requireLibrary();
  if (!membership.permissions.can_edit_settings) redirect("/more");
  const supabase = await createClient();
  const { data } = await supabase.from("libraries").select("name, address, city").eq("id", membership.libraryId).single();
  return (
    <LibraryDetailsForm
      initial={{
        name: data?.name ?? membership.libraryName,
        address: data?.address ?? "",
        city: data?.city ?? "",
        yourName: membership.displayName,
      }}
      canRenameSelf={membership.permissions.can_manage_staff}
    />
  );
}
