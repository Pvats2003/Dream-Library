import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type StudentListItem = {
  id: string;
  name: string;
  phone: string;
  status: "active" | "paused" | "left";
  examTarget: string | null;
  seatLabel: string | null;
  shiftName: string | null;
  endDate: string | null;
  owes: boolean;
  photoUrl: string | null;
  /** Missing parent's number, photo or Aadhaar. */
  papersPending: boolean;
};

/** Cached per request: the desktop list pane and the page can both ask. */
export const getStudentList = cache(async (libraryId: string, today: string): Promise<StudentListItem[]> => {
  const supabase = await createClient();
  const [students, subs, dues, shifts] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, phone, status, exam_target, photo_path, id_proof_path, guardian_phone")
      .eq("library_id", libraryId)
      .is("deleted_at", null)
      .order("name"),
    supabase
      .from("subscriptions")
      .select("student_id, end_date, status, shift_ids, is_custom, seat:seats(label)")
      .eq("library_id", libraryId)
      .in("status", ["active", "paused", "upcoming", "expired"])
      .order("end_date", { ascending: false }),
    supabase
      .from("invoices")
      .select("student_id")
      .eq("library_id", libraryId)
      .in("status", ["due", "partial"])
      .lte("due_date", today),
    supabase.from("shifts").select("id, name, start_min").eq("library_id", libraryId),
  ]);
  for (const r of [students, subs, dues, shifts]) if (r.error) throw r.error;
  // "Morning + Evening" for a plan with two shifts.
  const shiftLabel = (ids: string[]) =>
    shifts.data!
      .filter((x) => ids.includes(x.id))
      .sort((a, b) => a.start_min - b.start_min)
      .map((x) => x.name)
      .join(" + ") || null;

  // Latest plan per student (list is ordered by end date, newest first).
  const latest = new Map<string, NonNullable<typeof subs.data>[number]>();
  for (const s of subs.data!) if (!latest.has(s.student_id)) latest.set(s.student_id, s);
  const owing = new Set(dues.data!.map((d) => d.student_id));
  const paths = students.data!.map((s) => s.photo_path).filter((p): p is string => Boolean(p));
  const signed = paths.length ? (await supabase.storage.from("student-files").createSignedUrls(paths, 3600)).data ?? [] : [];
  const urlFor = (p: string | null) => (p ? (signed.find((x) => x.path === p)?.signedUrl ?? null) : null);

  return students.data!.map((s) => {
    const sub = latest.get(s.id);
    return {
      id: s.id,
      name: s.name,
      phone: s.phone,
      status: s.status,
      examTarget: s.exam_target,
      seatLabel: sub?.seat?.label ?? null,
      shiftName: sub ? shiftLabel(sub.shift_ids) : null,
      endDate: sub?.end_date ?? null,
      owes: owing.has(s.id),
      photoUrl: urlFor(s.photo_path),
      papersPending: s.status !== "left" && (!s.photo_path || !s.id_proof_path || !s.guardian_phone),
    };
  });
});
