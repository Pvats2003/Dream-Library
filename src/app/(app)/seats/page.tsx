import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SeatMap } from "@/components/features/seats/seat-map";
import { EmptyState } from "@/components/patterns/empty-state";
import { PageHeader } from "@/components/patterns/page-header";
import { getShifts } from "@/lib/data/library";
import { todayInTz } from "@/lib/dates";
import { getSeatBoard, getSeatless, getSeatUsage } from "@/lib/data/seats";
import { requireLibrary } from "@/lib/session";

export const metadata: Metadata = { title: "Seats" };

export default async function SeatsPage({ searchParams }: { searchParams: Promise<{ assign?: string }> }) {
  const [{ membership }, { assign }] = await Promise.all([requireLibrary(), searchParams]);
  const today = todayInTz(membership.timezone);
  const [zones, seatless, usage, shifts, t] = await Promise.all([
    getSeatBoard(membership.libraryId, today),
    getSeatless(membership.libraryId, today),
    getSeatUsage(membership.libraryId, today),
    getShifts(membership.libraryId),
    getTranslations("seats"),
  ]);
  const free = zones.flatMap((z) => z.seats).filter((s) => s.isActive && s.occupants.length === 0).length;

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("freeCount", { count: free })} />
      {zones.length === 0 ? (
        <EmptyState art="desk" title={t("noSeats")} body={t("noSeatsBody")} action={<Link href="/setup/seats" className={buttonVariants({ block: true })}>{t("noSeatsAction")}</Link>} />
      ) : (
        <SeatMap zones={zones} seatless={seatless} assignId={assign} shifts={shifts} today={today} usage={usage} libraryId={membership.libraryId} />
      )}
    </div>
  );
}
