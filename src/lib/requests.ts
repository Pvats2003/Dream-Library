/**
 * Checking a student's self-filled request before the owner approves it.
 * Pure logic so it can be unit-tested; the database re-checks everything.
 */
import { planPeriod } from "@/lib/dates";
import { isSeatFree, type SeatInfo } from "@/lib/seats";

export type JoinRequest = {
  id: string;
  name: string;
  phone: string;
  gender: "male" | "female" | "other" | null;
  /** Shifts they ticked on the QR form (e.g. Morning + Evening). */
  shiftIds: string[];
  seatLabel: string | null;
  lastPaidOn: string | null;
  examTarget: string | null;
  createdAt: string;
  /** Papers sent on the QR form (links valid for an hour). */
  guardianPhone?: string | null;
  photoUrl?: string | null;
  aadhaarUrl?: string | null;
};

export type Problem = "phoneExists" | "noShift" | "noPlan" | "noSeat" | "seatUnknown" | "seatTaken" | "noDate" | "planEnded";

export type PlanLite = { id: string; shiftIds: string[]; blocks: [number, number][]; months: number | null; days: number | null; pricePaise: number };
export type ShiftLite = { id: string; startMin: number; endMin: number };

export type Proposal = {
  planId: string | null;
  seatId: string | null;
  startDate: string;
  endDate: string | null;
  problems: Problem[];
};

/**
 * The plan to suggest for the shifts they ticked: a ready-made plan covering
 * exactly those shifts (1-month one first). Morning + Evening only matches a
 * "Morning + Evening" plan; otherwise the owner sets the terms when approving.
 */
export function defaultPlanFor(shiftIds: string[] | string | null, plans: PlanLite[]): PlanLite | null {
  const want = [...new Set(typeof shiftIds === "string" ? [shiftIds] : (shiftIds ?? []))].sort();
  if (want.length === 0) return null;
  const forShift = plans.filter((p) => {
    const have = [...new Set(p.shiftIds)].sort();
    return have.length === want.length && have.every((x, i) => x === want[i]);
  });
  return forShift.find((p) => p.months === 1) ?? forShift[0] ?? null;
}

export function periodFor(plan: { months: number | null; days: number | null }, startDate: string) {
  return planPeriod(startDate, plan.months ? { months: plan.months } : { days: plan.days ?? 30 });
}

export function analyzeRequest(
  r: JoinRequest,
  ctx: { plans: PlanLite[]; shifts: ShiftLite[]; seats: SeatInfo[]; existingPhones: Set<string>; today: string },
): Proposal {
  const problems: Problem[] = [];
  if (ctx.existingPhones.has(r.phone)) problems.push("phoneExists");

  const plan = defaultPlanFor(r.shiftIds, ctx.plans);
  if (r.shiftIds.length === 0) problems.push("noShift");
  else if (!plan) problems.push("noPlan");

  if (!r.lastPaidOn) problems.push("noDate");
  const startDate = r.lastPaidOn ?? ctx.today;
  const period = plan ? periodFor(plan, startDate) : null;
  if (period && period.end < ctx.today) problems.push("planEnded");

  let seatId: string | null = null;
  if (!r.seatLabel) {
    problems.push("noSeat");
  } else {
    const label = r.seatLabel.trim().toUpperCase().replace(/[\s-]/g, "");
    const seat = ctx.seats.find((s) => s.label.toUpperCase().replace(/[\s-]/g, "") === label);
    if (!seat || !seat.isActive) problems.push("seatUnknown");
    else if (plan && period && !isSeatFree(seat, { blocks: plan.blocks, startDate: period.start, endDate: period.end })) {
      problems.push("seatTaken");
    } else seatId = seat.id;
  }

  return { planId: plan?.id ?? null, seatId, startDate, endDate: period?.end ?? null, problems };
}

/**
 * Two requests in the same batch can't both take one seat: only the first
 * (oldest) keeps it clean; later ones get "seatTaken".
 */
export function resolveBatch(items: { request: JoinRequest; proposal: Proposal }[]) {
  const claimed = new Set<string>();
  return [...items]
    .sort((a, b) => a.request.createdAt.localeCompare(b.request.createdAt))
    .map(({ request, proposal }) => {
      if (proposal.seatId && claimed.has(proposal.seatId)) {
        return { request, proposal: { ...proposal, seatId: null, problems: [...proposal.problems, "seatTaken" as const] } };
      }
      if (proposal.seatId) claimed.add(proposal.seatId);
      return { request, proposal };
    });
}
