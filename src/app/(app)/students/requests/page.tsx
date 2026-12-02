import type { Metadata } from "next";
import { getAdmitData } from "@/actions/admit";
import { RequestsInbox } from "@/components/features/join/requests-inbox";
import type { JoinRequest } from "@/lib/requests";
import { requireLibrary } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Requests" };

const BASE = "id, name, phone, gender, shift_ids, seat_label, last_paid_on, exam_target, created_at";
type Row = {
  id: string; name: string; phone: string; gender: "male" | "female" | "other" | null; shift_ids: string[];
  seat_label: string | null; last_paid_on: string | null; exam_target: string | null; created_at: string;
  guardian_phone?: string | null; photo_path?: string | null; id_proof_path?: string | null;
};

/** Waiting requests, with their papers when the database has them. */
async function loadRequests(supabase: Awaited<ReturnType<typeof createClient>>, libraryId: string) {
  const q = (cols: string) => supabase.from("join_requests").select(cols).eq("library_id", libraryId).eq("status", "pending").order("created_at").limit(300);
  const full = await q(`${BASE}, guardian_phone, photo_path, id_proof_path`);
  const res = full.error?.code === "42703" ? await q(BASE) : full;
  return res as unknown as { data: Row[] | null; error: typeof res.error };
}

export default async function RequestsPage() {
  const { membership } = await requireLibrary();
  const supabase = await createClient();
  const [{ data: rows, error }, admit] = await Promise.all([
    loadRequests(supabase, membership.libraryId),
    getAdmitData(),
  ]);
  if (error) throw error;
  // Short-lived links to the photo and Aadhaar each student sent.
  const paths = (rows ?? []).flatMap((r) => [r.photo_path, r.id_proof_path]).filter((p): p is string => Boolean(p));
  const { data: signed } = paths.length ? await supabase.storage.from("student-files").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed ?? []).map((x) => [x.path, x.signedUrl]));
  const requests: JoinRequest[] = (rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    gender: r.gender,
    shiftIds: r.shift_ids,
    seatLabel: r.seat_label,
    lastPaidOn: r.last_paid_on,
    examTarget: r.exam_target,
    createdAt: r.created_at,
    guardianPhone: r.guardian_phone ?? null,
    photoUrl: r.photo_path ? (url.get(r.photo_path) ?? null) : null,
    aadhaarUrl: r.id_proof_path ? (url.get(r.id_proof_path) ?? null) : null,
  }));
  const phones = [...new Set(requests.map((r) => r.phone))];
  const { data: existing } = phones.length
    ? await supabase.from("students").select("phone").eq("library_id", membership.libraryId).is("deleted_at", null).in("phone", phones)
    : { data: [] as { phone: string }[] };
  return <RequestsInbox requests={requests} data={admit} existingPhones={(existing ?? []).map((s) => s.phone)} />;
}
