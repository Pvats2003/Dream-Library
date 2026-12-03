"use client";

import { AlertTriangle, Armchair, ArrowRightLeft, Wand2, Flame, MessageCircle, Minus, Phone, Plus, UserRound, Venus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { moveSeat, vacateSeat } from "@/actions/seats";
import { useAdmit } from "@/components/features/admit/admit-provider";
import { SeatTile, STATE_ICON, TILE, type SeatState } from "@/components/features/seats/seat-tile";
import { MiniRing } from "@/components/patterns/shift-ring";
import { Avatar, initials } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status-pill";
import { toast } from "@/components/ui/toast";
import { blocksLabel, blocksOverlap, type Block } from "@/lib/blocks";
import { cn } from "@/lib/cn";
import { addDays, formatDay, formatMinutesShort, type AppLocale } from "@/lib/dates";
import { phoneDigits } from "@/lib/phone";

export { TILE };

export type MapShift = { id: string; name: string; startMin: number; endMin: number; isFullDay: boolean };
export type MapOccupant = {
  subscriptionId: string;
  studentId: string;
  studentName: string;
  phone: string;
  shiftId: string | null;
  shiftIds: string[];
  /** Exact hours each day (Morning + Evening = two blocks). */
  blocks: Block[];
  startMin: number;
  endMin: number;
  endDate: string;
  hasDues: boolean;
};
export type MapSeat = { id: string; label: string; x: number; y: number; isActive: boolean; tags: string[]; occupants: MapOccupant[] };
export type MapZone = { id: string | null; name: string; girlsOnly: boolean; seats: MapSeat[] };

const EXPIRING_DAYS = 7;
const ALL = "all";
/** Smallest tile width at each zoom step (px). Step 0 fits the screen. */
const ZOOM = [30, 52, 68] as const;

function overlaps(o: { blocks: Block[] }, want: Block[]) {
  return blocksOverlap(o.blocks, want);
}

function stateFor(seat: MapSeat, range: Block[] | null, today: string): { state: SeatState; who: MapOccupant[] } {
  if (!seat.isActive) return { state: "inactive", who: [] };
  const who = range ? seat.occupants.filter((o) => overlaps(o, range)) : seat.occupants;
  if (who.length === 0) return { state: "free", who };
  if (who.some((o) => o.hasDues)) return { state: "overdue", who };
  const soon = addDays(today, EXPIRING_DAYS);
  if (who.some((o) => o.endDate <= soon)) return { state: "expiring", who };
  return { state: "taken", who };
}

function heatClass(pct: number) {
  if (pct >= 80) return "bg-brand text-brand-fg border-transparent";
  if (pct >= 55) return "bg-brand/70 text-brand-fg border-transparent";
  if (pct >= 30) return "bg-brand/40 text-text border-transparent";
  if (pct > 0) return "bg-brand/15 text-text border-transparent";
  return "bg-surface text-text-3 border-dashed border-border-strong";
}

/** Live updates: when anyone changes a plan or seat, refresh the map. */
function useLiveSeats(libraryId: string) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let channel: { unsubscribe: () => unknown } | undefined;
    let cancelled = false;
    (async () => {
      // Loaded after the map is on screen: the live connection is heavy
      // and the seats don't need it to appear.
      const { getBrowserClient } = await import("@/lib/supabase/client");
      const supabase = getBrowserClient();
      // Realtime checks the same security rules as everything else, so it
      // must connect as the logged-in person, not anonymously.
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`seats-${libraryId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "subscriptions", filter: `library_id=eq.${libraryId}` }, () => {
          clearTimeout(timer);
          timer = setTimeout(() => router.refresh(), 400);
        })
        .subscribe((status) => setLive(status === "SUBSCRIBED"));
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      void channel?.unsubscribe();
    };
  }, [libraryId, router]);
  return live;
}

export function SeatMap({
  zones,
  seatless,
  assignId,
  shifts,
  today,
  usage,
  libraryId,
}: {
  zones: MapZone[];
  /** Students with a plan but no seat. */
  seatless: MapOccupant[];
  /** Opened from a profile's "सीट दें": start placing this plan straight away. */
  assignId?: string;
  shifts: MapShift[];
  today: string;
  usage: Record<string, number>;
  libraryId: string;
}) {
  const t = useTranslations("seats");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const openAdmit = useAdmit();
  const timeLabel = (o: MapOccupant) => blocksLabel(o.shiftIds, o.blocks, shifts, (m) => formatMinutesShort(m, locale));
  const live = useLiveSeats(libraryId);
  const [shiftId, setShiftId] = useState<string>(ALL);
  const [heat, setHeat] = useState(false);
  // Start big enough to tap (48px+); "−" shows the whole hall at once.
  const [zoom, setZoom] = useState(1);
  const [openSeat, setOpenSeat] = useState<string | null>(null);
  // fromSeat is null when giving a seat to someone who has none.
  const [moving, setMoving] = useState<{ occupant: MapOccupant; fromSeat: MapSeat | null } | null>(() => {
    const o = assignId ? seatless.find((x) => x.subscriptionId === assignId) : undefined;
    return o ? { occupant: o, fromSeat: null } : null;
  });
  const [showAllSeatless, setShowAllSeatless] = useState(false);
  const [flash, setFlash] = useState<Set<string>>(() => new Set());
  const [showAllStranded, setShowAllStranded] = useState(false);
  const [autoBusy, setAutoBusy] = useState(false);
  const [, start] = useTransition();
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const range = useMemo<Block[] | null>(() => {
    if (moving) return moving.occupant.blocks;
    const s = shifts.find((x) => x.id === shiftId);
    return s ? [[s.startMin, s.endMin]] : null;
  }, [shiftId, shifts, moving]);
  const rangeKey = range ? range.map((b) => b.join("-")).join("_") : ALL;

  // Seats removed in setup stay in the records (for history) but leave the map.
  // Anyone still booked on one is listed above the map to be given a new seat.
  const visibleZones = useMemo(
    () => zones.map((z) => ({ ...z, seats: z.seats.filter((s) => s.isActive) })).filter((z) => z.seats.length > 0),
    [zones],
  );
  const stranded = useMemo(
    () =>
      zones.flatMap((z) =>
        z.seats.filter((s) => !s.isActive).flatMap((s) => s.occupants.map((o) => ({ occupant: o, seat: s }))),
      ),
    [zones],
  );

  const computed = useMemo(
    () =>
      visibleZones.map((z) => {
        const seats = z.seats.map((s) => ({ seat: s, ...stateFor(s, range, today) }));
        const open = seats.filter((s) => s.state !== "inactive");
        return { zone: z, seats, free: open.filter((s) => s.state === "free").length, total: open.length };
      }),
    [visibleZones, range, today],
  );

  function pulse(ids: string[]) {
    if (ids.length === 0) return;
    setFlash(new Set(ids));
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(new Set()), 900);
  }

  // When a seat frees up or fills because of someone else's change, that
  // tile pulses once. Switching shift doesn't count as a change.
  const prev = useRef<{ key: string; states: Map<string, SeatState> } | null>(null);
  useEffect(() => {
    const states = new Map(computed.flatMap((z) => z.seats.map((s) => [s.seat.id, s.state] as const)));
    const before = prev.current;
    prev.current = { key: rangeKey, states };
    if (!before || before.key !== rangeKey) return;
    const changed = [...states].filter(([id, st]) => before.states.has(id) && before.states.get(id) !== st).map(([id]) => id);
    if (changed.length > 0 && changed.length <= 6) pulse(changed);
  }, [computed, rangeKey]);

  const allSeats = useMemo(() => zones.flatMap((z) => z.seats.map((s) => ({ ...s, zone: z }))), [zones]);
  const selected = allSeats.find((s) => s.id === openSeat) ?? null;

  /** Leave the "?assign=" link once it has been used, so a reload doesn't restart it. */
  function settle() {
    if (assignId) router.replace("/seats", { scroll: false });
    else router.refresh();
  }

  function doMove(occupant: MapOccupant, to: MapSeat, from: MapSeat | null, isUndo = false) {
    start(async () => {
      const res = await moveSeat(occupant.subscriptionId, to.id);
      if (!res.ok) {
        navigator.vibrate?.(80);
        toast(res.error === "seatTaken" ? t("errTaken") : t("errFailed"), { tone: "error" });
        return;
      }
      pulse([to.id]);
      setMoving(null);
      setOpenSeat(null);
      settle();
      if (isUndo) return;
      if (!from) {
        // Undo = back to no seat.
        toast(t("assigned", { name: occupant.studentName, label: to.label }), {
          action: {
            label: t("undo"),
            onClick: () =>
              start(async () => {
                const r = await vacateSeat(occupant.subscriptionId);
                if (!r.ok) return void toast(t("errFailed"), { tone: "error" });
                router.refresh();
              }),
          },
        });
        return;
      }
      // No "undo" back to a seat that has been removed from the hall.
      toast(
        t("moved", { name: occupant.studentName, label: to.label }),
        from.isActive ? { action: { label: t("undo"), onClick: () => doMove(occupant, from, to, true) } } : {},
      );
    });
  }

  /**
   * Give every student whose seat was removed a free seat in their own
   * shift, one by one, in seat order. Girls-only halls are skipped (we
   * don't know who is a girl here); those can be placed by hand.
   */
  async function autoAssign() {
    setAutoBusy(true);
    const taken = new Map<string, [number, number][]>();
    const open = visibleZones
      .filter((z) => !z.girlsOnly)
      .flatMap((z) => z.seats)
      .map((s) => {
        taken.set(s.id, s.occupants.flatMap((o) => o.blocks));
        return s;
      });
    let placed = 0;
    for (const { occupant } of stranded) {
      const want = occupant.blocks;
      const seat = open.find((s) => !blocksOverlap(taken.get(s.id) ?? [], want));
      if (!seat) continue;
      const res = await moveSeat(occupant.subscriptionId, seat.id);
      if (!res.ok) continue;
      taken.get(seat.id)!.push(...want);
      placed += 1;
    }
    setAutoBusy(false);
    router.refresh();
    const left = stranded.length - placed;
    toast(left > 0 ? t("autoAssignSome", { placed, left }) : t("autoAssignDone", { placed }), left > 0 ? { tone: "error" } : {});
  }

  function onTile(seat: MapSeat, state: SeatState) {
    if (moving) {
      if (state === "free") doMove(moving.occupant, seat, moving.fromSeat);
      return;
    }
    setOpenSeat(seat.id);
  }

  const minTile = ZOOM[zoom];

  return (
    <div>
      <Segmented
        label={t("shiftPicker")}
        value={moving ? (moving.occupant.shiftIds.length === 1 ? moving.occupant.shiftIds[0] : ALL) : shiftId}
        onChange={(v) => !moving && setShiftId(v)}
        options={[{ value: ALL, label: t("allShifts") }, ...shifts.map((s) => ({ value: s.id, label: s.name }))]}
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Button
          variant={heat ? "soft" : "secondary"}
          size="sm"
          aria-pressed={heat}
          onClick={() => setHeat(!heat)}
          disabled={Boolean(moving)}
          className="h-12"
        >
          <Flame aria-hidden />
          {t("heatmap")}
        </Button>
        <div className="flex items-center gap-2">
          {live ? (
            <span className="mr-1 flex items-center gap-1.5 text-sm font-medium text-success">
              <span className="size-2 rounded-full bg-success" aria-hidden />
              {t("live")}
            </span>
          ) : null}
          <span className="text-[15px] text-text-2" aria-hidden>
            {t("sizeWord")}
          </span>
          <div className="flex items-center rounded-[12px] border border-border-strong bg-surface" role="group" aria-label={t("zoom")}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0, z - 1))}
              disabled={zoom === 0}
              className="grid size-11 place-items-center rounded-l-[11px] text-text-2 hover:bg-surface-hover disabled:opacity-35"
              aria-label={t("zoomOut")}
            >
              <Minus className="size-5" aria-hidden />
            </button>
            <span className="w-px self-stretch bg-border" aria-hidden />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(ZOOM.length - 1, z + 1))}
              disabled={zoom === ZOOM.length - 1}
              className="grid size-11 place-items-center rounded-r-[11px] text-text-2 hover:bg-surface-hover disabled:opacity-35"
              aria-label={t("zoomIn")}
            >
              <Plus className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      </div>
      {heat ? <p className="mt-2 text-[15px] text-text-2">{t("heatmapHint")}</p> : <p className="mt-2 text-[15px] text-text-3">{t("tapHint")}</p>}

      {moving ? (
        <div className="sticky top-2 z-30 mt-3 flex items-center gap-3 rounded-[14px] bg-text px-4 py-3 text-bg shadow-[var(--shadow-pop)]" role="status">
          <ArrowRightLeft className="size-5 shrink-0" aria-hidden />
          <p className="flex-1 text-base font-medium">
            {t(moving.fromSeat ? "moveBanner" : "assignBanner", { name: moving.occupant.studentName })}
          </p>
          <button
            type="button"
            onClick={() => {
              setMoving(null);
              if (assignId) router.replace("/seats", { scroll: false });
            }} className="flex h-12 items-center gap-1 rounded-[10px] px-2 font-semibold">
            <X className="size-5" aria-hidden />
            {t("cancelMove")}
          </button>
        </div>
      ) : null}

      {stranded.length > 0 && !moving ? (
        <section className="mt-4 rounded-[20px] border border-warning/40 bg-warning-soft p-4" aria-labelledby="stranded">
          <h2 id="stranded" className="flex items-center gap-2 text-lg font-semibold text-warning">
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
            {t("strandedTitle", { count: stranded.length })}
          </h2>
          <p className="mt-1 text-[15px] text-text-2">{t("strandedBody")}</p>
          <Button className="mt-3" block loading={autoBusy} onClick={autoAssign}>
            <Wand2 aria-hidden />
            {t("autoAssign")}
          </Button>
          <p className="mt-1.5 text-sm text-text-2">{t("autoAssignHint")}</p>
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[18px] border border-border/70 bg-surface shadow-sm">
            {(showAllStranded ? stranded : stranded.slice(0, 3)).map(({ occupant, seat }) => (
              <li key={occupant.subscriptionId} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar name={occupant.studentName} className="size-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold">{occupant.studentName}</p>
                  <p className="truncate text-[15px] text-text-2">
                    {t("strandedWas", { label: seat.label })} · {timeLabel(occupant)}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="h-12 shrink-0 text-[15px]"
                  onClick={() => {
                    setHeat(false);
                    setMoving({ occupant, fromSeat: seat });
                  }}
                >
                  <ArrowRightLeft aria-hidden />
                  {t("giveSeat")}
                </Button>
              </li>
            ))}
          </ul>
          {stranded.length > 3 && !showAllStranded ? (
            <Button variant="ghost" block className="mt-1" onClick={() => setShowAllStranded(true)}>
              {t("showAllStranded", { count: stranded.length })}
            </Button>
          ) : null}
        </section>
      ) : null}

      {seatless.length > 0 && !moving ? (
        <section className="mt-4 rounded-[20px] border border-info/40 bg-info-soft p-4" aria-labelledby="seatless">
          <h2 id="seatless" className="flex items-center gap-2 text-lg font-semibold">
            <Armchair className="size-5 shrink-0 text-info" aria-hidden />
            {t("seatlessTitle", { count: seatless.length })}
          </h2>
          <p className="mt-1 text-[15px] text-text-2">{t("seatlessBody")}</p>
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[18px] border border-border/70 bg-surface shadow-sm">
            {(showAllSeatless ? seatless : seatless.slice(0, 3)).map((occupant) => (
              <li key={occupant.subscriptionId} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar name={occupant.studentName} className="size-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold">{occupant.studentName}</p>
                  <p className="truncate text-[15px] text-text-2">{timeLabel(occupant)}</p>
                </div>
                <Button
                  size="sm"
                  className="h-12 shrink-0 text-[15px]"
                  onClick={() => {
                    setHeat(false);
                    setMoving({ occupant, fromSeat: null });
                  }}
                >
                  <Armchair aria-hidden />
                  {t("pickSeat")}
                </Button>
              </li>
            ))}
          </ul>
          {seatless.length > 3 && !showAllSeatless ? (
            <Button variant="ghost" block className="mt-1" onClick={() => setShowAllSeatless(true)}>
              {t("showAllStranded", { count: seatless.length })}
            </Button>
          ) : null}
        </section>
      ) : null}

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        {computed.map(({ zone, seats, free, total }) => {
          const xs = seats.map((s) => s.seat.x);
          const cols = Math.max(...xs) + 1;
          const used = new Set(xs);
          // A hall that is one long line (one column or one row) is shown as
          // neat wrapping rows instead of a very tall or very wide strip.
          const line = used.size === 1 || new Set(seats.map((s) => s.seat.y)).size === 1;
          const template = line
            ? `repeat(auto-fill, minmax(${Math.max(minTile, 48)}px, 1fr))`
            : Array.from({ length: cols }, (_, i) => (used.has(i) ? `minmax(${minTile}px, 1fr)` : "10px")).join(" ");
          const maxTile = Math.max(56, minTile);
          return (
            <section
              key={zone.id ?? "none"}
              className="-mx-2 min-w-0 rounded-[22px] border border-border/70 bg-surface p-3 shadow-sm sm:mx-0 sm:p-5"
              aria-label={zone.name || t("title")}
            >
              <header className="mb-4 flex items-center gap-3 px-1">
                {!heat ? (
                  <span className="relative grid place-items-center">
                    <MiniRing taken={total - free} total={total} />
                  </span>
                ) : null}
                <div className="min-w-0 flex-1">
                  <h2 className="flex items-center gap-1.5 text-lg leading-tight font-semibold">
                    {zone.name || t("title")}
                    {zone.girlsOnly ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-surface-2 px-2 py-0.5 text-sm font-medium text-text-2">
                        <Venus className="size-4" aria-hidden />
                        {t("girlsOnly")}
                      </span>
                    ) : null}
                  </h2>
                  {!heat ? (
                    <p className="text-[15px] text-text-2 tabular">
                      {t("freeCount", { count: free })} · {t("ofTotal", { total })}
                    </p>
                  ) : null}
                </div>
              </header>
              <HScroll>
                <ul
                  key={rangeKey}
                  className="grid gap-1.5 sm:gap-2"
                  style={{
                    gridTemplateColumns: template,
                    maxWidth: zoom === 0 && !line ? used.size * maxTile + (cols - used.size) * 10 : undefined,
                  }}
                >
                  {seats.map(({ seat, state, who }, index) => {
                    const pct = usage[seat.id] ?? 0;
                    const disabled = Boolean(moving) && (state !== "free" || seat.id === moving?.fromSeat?.id);
                    const delay = Math.min((line ? index : seat.x + seat.y) * 14, 280);
                    return (
                      <li
                        key={seat.id}
                        className="seat-in [container-type:inline-size]"
                        style={line ? { animationDelay: `${delay}ms` } : { gridColumnStart: seat.x + 1, gridRowStart: seat.y + 1, animationDelay: `${delay}ms` }}
                      >
                        {heat && seat.isActive ? (
                          <button
                            type="button"
                            onClick={() => onTile(seat, state)}
                            aria-label={`${t("seatLabel", { label: seat.label })}: ${pct}%`}
                            className={cn(
                              "flex aspect-square w-full flex-col items-center justify-center rounded-t-[8px] rounded-b-[14px] border-2 font-bold tabular leading-none",
                              heatClass(pct),
                            )}
                          >
                            <span className="text-[clamp(12px,28cqw,16px)]">{seat.label}</span>
                            <span className="mt-0.5 text-[clamp(10px,22cqw,13px)] font-semibold">{pct}%</span>
                          </button>
                        ) : (
                          <SeatTile
                            state={state}
                            label={seat.label}
                            initials={zoom > 0 && who[0] ? initials(who[0].studentName) : undefined}
                            more={range === null ? who.length - 1 : 0}
                            disabled={disabled}
                            onClick={() => onTile(seat, state)}
                            aria-label={
                              state === "free"
                                ? t("seatFreeA11y", { label: seat.label })
                                : who.length
                                  ? `${t("seatTakenBy", { label: seat.label, name: who.map((w) => w.studentName).join(", ") })}, ${t(state)}`
                                  : `${t("seatLabel", { label: seat.label })}, ${t(state)}`
                            }
                            className={cn(
                              moving && !disabled && "ring-2 ring-success ring-offset-2 ring-offset-surface",
                              disabled && "opacity-35",
                              flash.has(seat.id) && "seat-flash",
                            )}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </HScroll>
            </section>
          );
        })}
      </div>

      {!heat ? (
        <section className="mt-5" aria-label={t("legend")}>
          <h2 className="mb-2 text-[15px] font-semibold text-text-2">{t("legend")}</h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-3">
            {(["free", "taken", "expiring", "overdue"] as const).map((s) => (
              <li key={s} className="flex items-center gap-2 text-[15px] text-text-2">
                <span className={cn("relative size-7 rounded-t-[5px] rounded-b-[9px]", TILE[s])} aria-hidden />
                {t(s)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <SeatSheet
        seat={selected}
        state={selected ? stateFor(selected, null, today).state : "free"}
        shifts={shifts}
        today={today}
        seatless={seatless}
        timeLabel={timeLabel}
        onSeatHere={(occupant) => doMove(occupant, selected!, null)}
        onClose={() => setOpenSeat(null)}
        onAdmit={(shift) => {
          setOpenSeat(null);
          openAdmit({ seatId: selected!.id, shiftId: shift?.id });
        }}
        onMove={(occupant) => {
          setOpenSeat(null);
          setHeat(false);
          setMoving({ occupant, fromSeat: selected! });
        }}
        onVacate={(occupant) => {
          const from = selected!;
          setOpenSeat(null);
          start(async () => {
            const res = await vacateSeat(occupant.subscriptionId);
            if (!res.ok) return void toast(t("errFailed"), { tone: "error" });
            router.refresh();
            toast(t("vacated", { label: from.label }), {
              action: { label: t("undo"), onClick: () => doMove(occupant, from, from, true) },
            });
          });
        }}
      />
    </div>
  );
}

function SeatSheet({
  seat,
  state,
  shifts,
  today,
  seatless,
  timeLabel,
  onSeatHere,
  onClose,
  onAdmit,
  onMove,
  onVacate,
}: {
  seat: (MapSeat & { zone: MapZone }) | null;
  state: SeatState;
  shifts: MapShift[];
  today: string;
  seatless: MapOccupant[];
  timeLabel: (o: MapOccupant) => string;
  onSeatHere: (o: MapOccupant) => void;
  onClose: () => void;
  onAdmit: (shift?: MapShift) => void;
  onMove: (o: MapOccupant) => void;
  onVacate: (o: MapOccupant) => void;
}) {
  const t = useTranslations("seats");
  const tc = useTranslations("admit");
  const locale = useLocale() as AppLocale;
  const soon = addDays(today, EXPIRING_DAYS);

  // Part-day shifts with nobody in them on this seat.
  const freeShifts = seat?.isActive
    ? shifts.filter((s) => !s.isFullDay && !seat.occupants.some((o) => overlaps(o, [[s.startMin, s.endMin]])))
    : [];
  const fullDayFree = seat?.isActive && seat.occupants.length === 0;
  // Students without a seat whose hours fit on this one.
  const fits = seat?.isActive ? seatless.filter((w) => !seat.occupants.some((o) => blocksOverlap(o.blocks, w.blocks))) : [];
  const shiftName = (o: MapOccupant) => blocksLabel(o.shiftIds, o.blocks, shifts, (m) => formatMinutesShort(m, locale));

  return (
    <Sheet
      open={seat !== null}
      onOpenChange={(o) => !o && onClose()}
      title={seat ? t("seatLabel", { label: seat.label }) : ""}
      description={seat?.zone.name || undefined}
      closeLabel={tc("close")}
    >
      {seat ? (
        <div className="space-y-4 pb-2">
          <SeatStateRow state={state} label={seat.label} />
          {!seat.isActive ? <p className="rounded-[12px] bg-surface-2 px-4 py-3 text-base text-text-2">{t("closed")}</p> : null}

          {seat.occupants.map((o) => (
            <div key={o.subscriptionId} className="rounded-[14px] border border-border p-4">
              <div className="flex items-center gap-3">
                <Avatar name={o.studentName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-semibold">{o.studentName}</p>
                  <p className="text-sm text-text-2 tabular">
                    {shiftName(o)}
                    {o.shiftIds.length > 0 ? ` · ${o.blocks.map(([a, b]) => `${formatMinutesShort(a, locale)} – ${formatMinutesShort(b, locale)}`).join(", ")}` : ""}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {o.hasDues ? <StatusPill status="overdue" label={t("owes")} /> : null}
                <StatusPill
                  status={o.endDate <= soon ? "expiring" : "paid"}
                  label={t("planTill", { date: formatDay(o.endDate, locale) })}
                />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <a href={`tel:${o.phone}`} className={buttonVariants({ variant: "secondary", className: "flex-col gap-0.5 h-16 text-sm" })}>
                  <Phone aria-hidden />
                  {t("call")}
                </a>
                <a
                  href={`https://wa.me/${phoneDigits(o.phone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "secondary", className: "flex-col gap-0.5 h-16 text-sm" })}
                >
                  <MessageCircle aria-hidden />
                  {t("whatsapp")}
                </a>
                <Link href={`/students/${o.studentId}`} className={buttonVariants({ variant: "secondary", className: "flex-col gap-0.5 h-16 text-sm" })}>
                  <UserRound aria-hidden />
                  {t("profile")}
                </Link>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button variant="soft" onClick={() => onMove(o)}>
                  <ArrowRightLeft aria-hidden />
                  {t("move")}
                </Button>
                <Button variant="ghost" className="text-danger" onClick={() => onVacate(o)}>
                  {t("vacate")}
                </Button>
              </div>
            </div>
          ))}

          {fullDayFree ? (
            <Button size="lg" block onClick={() => onAdmit()}>
              <Plus aria-hidden />
              {t("admitHere")}
            </Button>
          ) : freeShifts.length > 0 ? (
            <div className="space-y-2">
              {freeShifts.map((s) => (
                <Button key={s.id} variant="soft" size="lg" block onClick={() => onAdmit(s)} className="justify-between">
                  <span>{t("freeIn", { shift: s.name })}</span>
                  <span className="flex items-center gap-1 text-base">
                    <Plus aria-hidden />
                    {t("admitHere")}
                  </span>
                </Button>
              ))}
            </div>
          ) : null}

          {fits.length > 0 ? (
            <section aria-labelledby="seat-here" className="rounded-[14px] border border-border p-3">
              <h3 id="seat-here" className="px-1 text-base font-semibold">{t("seatHereTitle")}</h3>
              <p className="px-1 text-[15px] text-text-2">{t("seatHereBody")}</p>
              <ul className="mt-2 space-y-2">
                {fits.slice(0, 6).map((w) => (
                  <li key={w.subscriptionId}>
                    <Button variant="secondary" size="lg" block className="h-auto min-h-14 justify-between py-2" onClick={() => onSeatHere(w)}>
                      <span className="min-w-0 text-left">
                        <span className="block truncate">{w.studentName}</span>
                        <span className="block truncate text-[15px] font-normal text-text-2">{timeLabel(w)}</span>
                      </span>
                      <span className="shrink-0 text-base text-brand-soft-fg">{t("seatHereAction")}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

function SeatStateRow({ state, label }: { state: SeatState; label: string }) {
  const t = useTranslations("seats");
  const Icon = STATE_ICON[state];
  return (
    <div className="flex items-center gap-3 rounded-[14px] bg-surface-2 p-3">
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-t-[7px] rounded-b-[12px] text-sm font-bold tabular", TILE[state])} aria-hidden>
        {label}
      </span>
      <p className="flex items-center gap-2 text-base font-semibold">
        <Icon className="size-5" aria-hidden />
        {t(state)}
      </p>
    </div>
  );
}

/**
 * Sideways scroller for halls wider than the phone. A soft fade on the side
 * that has more seats shows there is more to swipe to.
 */
function HScroll({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);
  const mask =
    edge.left || edge.right
      ? `linear-gradient(to right, ${edge.left ? "transparent, #000 36px" : "#000"}, ${edge.right ? "#000 calc(100% - 36px), transparent" : "#000"})`
      : undefined;
  return (
    <div
      ref={ref}
      className="-mx-1 overflow-x-auto overscroll-x-contain px-1 pt-2 pb-1"
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
    >
      {children}
    </div>
  );
}
