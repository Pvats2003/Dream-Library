import "server-only";
import { parseBlocks } from "@/lib/blocks";
import { createClient } from "@/lib/supabase/server";

export type StudentProfile = {
  id: string;
  name: string;
  phone: string;
  altPhone: string | null;
  guardianPhone: string | null;
  gender: "male" | "female" | "other" | null;
  examTarget: string | null;
  address: string | null;
  notes: string | null;
  source: string | null;
  joinedOn: string;
  status: "active" | "paused" | "left";
  photoUrl: string | null;
  idProofUrl: string | null;
  /** Saved, even if its link couldn't be made just now. */
  hasPhoto: boolean;
  hasIdProof: boolean;
  plans: {
    id: string;
    planName: string;
    /** "Morning + Evening"; empty when the owner set their own hours. */
    shiftName: string;
    /** Exact hours each day. */
    blocks: [number, number][];
    /** Terms set by hand (price / length / hours), not a ready-made plan. */
    isCustom: boolean;
    seatLabel: string | null;
    startDate: string;
    endDate: string;
    status: "upcoming" | "active" | "paused" | "expired" | "cancelled";
    pricePaise: number;
    discountPaise: number;
    discountReason: string | null;
    /** Locker for this period, if they took one ("" when no number was given). */
    locker: { label: string; feePaise: number } | null;
  }[];
  pauseUntil: string | null;
  invoices: {
    id: string;
    dueDate: string;
    periodStart: string | null;
    periodEnd: string | null;
    amountDuePaise: number;
    amountPaidPaise: number;
    status: "due" | "partial" | "paid" | "waived";
    payments: {
      id: string;
      amountPaise: number;
      method: string;
      receivedAt: string;
      receiptNumber: string | null;
      receiptToken: string;
      reversesId: string | null;
      reversalReason: string | null;
    }[];
  }[];
  deposits: { amountPaise: number; status: "held" | "refunded" | "adjusted"; receivedAt: string }[];
  attendance: { checkInAt: string; checkOutAt: string | null }[];
  activity: { id: number; action: string; entity: string; createdAt: string; before: unknown; after: unknown }[] | null;
};


const PERIOD_COLS =
  "id, start_date, end_date, status, price_paise, discount_paise, discount_reason, time_blocks, shift_ids, is_custom, subscription_pauses(to_date), plan:plans(name), seat:seats(label)";

/** Plan periods, with the locker when the database has it (older databases: no locker). */
async function loadPeriods(supabase: Awaited<ReturnType<typeof createClient>>, libraryId: string, id: string) {
  const q = (cols: string) =>
    supabase.from("subscriptions").select(cols).eq("library_id", libraryId).eq("student_id", id).order("start_date", { ascending: false });
  const withLocker = await q(`${PERIOD_COLS}, has_locker, locker_label, locker_fee_paise`);
  const res = withLocker.error?.code === "42703" ? await q(PERIOD_COLS) : withLocker;
  return res as unknown as { data: PeriodRow[] | null; error: typeof res.error };
}

type PeriodRow = {
  id: string;
  start_date: string;
  end_date: string;
  status: StudentProfile["plans"][number]["status"];
  price_paise: number;
  discount_paise: number;
  discount_reason: string | null;
  time_blocks: unknown;
  shift_ids: string[];
  is_custom: boolean;
  has_locker?: boolean;
  locker_label?: string | null;
  locker_fee_paise?: number;
  subscription_pauses: { to_date: string }[];
  plan: { name: string } | null;
  seat: { label: string } | null;
};

export async function getStudentProfile(libraryId: string, id: string, canSeeHistory: boolean): Promise<StudentProfile | null> {
  const supabase = await createClient();
  const [student, subs, invoices, deposits, attendance, activity, shifts] = await Promise.all([
    supabase.from("students").select("*").eq("library_id", libraryId).eq("id", id).is("deleted_at", null).maybeSingle(),
    loadPeriods(supabase, libraryId, id),
    supabase
      .from("invoices")
      .select("id, due_date, period_start, period_end, amount_due_paise, amount_paid_paise, status, payments(id, amount_paise, method, received_at, receipt_number, receipt_token, reverses_payment_id, reversal_reason)")
      .eq("library_id", libraryId)
      .eq("student_id", id)
      .order("due_date", { ascending: false }),
    supabase.from("deposits").select("amount_paise, status, received_at").eq("library_id", libraryId).eq("student_id", id).order("received_at", { ascending: false }),
    supabase.from("attendance").select("check_in_at, check_out_at").eq("library_id", libraryId).eq("student_id", id).order("check_in_at", { ascending: false }).limit(60),
    canSeeHistory
      ? supabase
          .from("activity_log")
          .select("id, action, entity, created_at, before, after")
          .eq("library_id", libraryId)
          .or(`entity_id.eq.${id},after->>student_id.eq.${id},before->>student_id.eq.${id}`)
          .order("created_at", { ascending: false })
          .limit(40)
      : Promise.resolve({ data: null, error: null }),
    supabase.from("shifts").select("id, name, start_min").eq("library_id", libraryId),
  ]);
  for (const r of [student, subs, invoices, deposits, attendance, activity]) if (r.error) throw r.error;
  const s = student.data;
  if (!s) return null;

  // Photo links need the file paths, so they come after (and only if there are photos).
  // Each file is signed on its own, so one missing or unreadable file never
  // hides the other.
  const sign = async (path: string | null) => {
    if (!path) return null;
    const { data } = await supabase.storage.from("student-files").createSignedUrl(path, 3600);
    return data?.signedUrl ?? null;
  };
  const [photoUrl, idProofUrl] = await Promise.all([sign(s.photo_path), sign(s.id_proof_path)]);
  const paused = subs.data!.find((p) => p.status === "paused");
  const pauseUntil = paused
    ? ((paused.subscription_pauses ?? []).map((p) => p.to_date).sort().at(-1) ?? null)
    : null;

  return {
    id: s.id,
    name: s.name,
    phone: s.phone,
    altPhone: s.alt_phone,
    guardianPhone: s.guardian_phone,
    gender: s.gender,
    examTarget: s.exam_target,
    address: s.address,
    notes: s.notes,
    source: s.source,
    joinedOn: s.joined_on,
    status: s.status,
    photoUrl,
    idProofUrl,
    hasPhoto: Boolean(s.photo_path),
    hasIdProof: Boolean(s.id_proof_path),
    plans: subs.data!.map((p) => {
      return {
        id: p.id,
        planName: p.plan?.name ?? "",
        shiftName: (shifts.data ?? [])
          .filter((s) => p.shift_ids.includes(s.id))
          .sort((a, b) => a.start_min - b.start_min)
          .map((s) => s.name)
          .join(" + "),
        blocks: parseBlocks(p.time_blocks),
        isCustom: p.is_custom,
        seatLabel: p.seat?.label ?? null,
        startDate: p.start_date,
        endDate: p.end_date,
        status: p.status,
        pricePaise: p.price_paise,
        discountPaise: p.discount_paise,
        discountReason: p.discount_reason,
        locker: p.has_locker ? { label: p.locker_label ?? "", feePaise: p.locker_fee_paise ?? 0 } : null,
      };
    }),
    pauseUntil,
    invoices: invoices.data!.map((i) => ({
      id: i.id,
      dueDate: i.due_date,
      periodStart: i.period_start,
      periodEnd: i.period_end,
      amountDuePaise: i.amount_due_paise,
      amountPaidPaise: i.amount_paid_paise,
      status: i.status,
      payments: (i.payments ?? [])
        .map((p) => ({
          id: p.id,
          amountPaise: p.amount_paise,
          method: p.method,
          receivedAt: p.received_at,
          receiptNumber: p.receipt_number,
          receiptToken: p.receipt_token,
          reversesId: p.reverses_payment_id,
          reversalReason: p.reversal_reason,
        }))
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    })),
    deposits: deposits.data!.map((d) => ({ amountPaise: d.amount_paise, status: d.status, receivedAt: d.received_at })),
    attendance: attendance.data!.map((a) => ({ checkInAt: a.check_in_at, checkOutAt: a.check_out_at })),
    activity: activity.data
      ? activity.data.map((a) => ({ id: a.id, action: a.action, entity: a.entity, createdAt: a.created_at, before: a.before, after: a.after }))
      : null,
  };
}
