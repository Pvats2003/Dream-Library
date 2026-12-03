"use client";

import { AlertCircle, BellRing, Clock, IndianRupee, Loader2, MessageCircle, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { logReminder, quickRenew, snoozeInvoice } from "@/actions/fees";
import { EmptyState } from "@/components/patterns/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { EndingPlan, OpenInvoice } from "@/lib/data/fees";
import { daysBetween, formatDay, type AppLocale } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { buildReminder } from "@/lib/reminders";
import type { TemplateKey } from "@/lib/templates";
import { waLink } from "@/lib/whatsapp";
import dynamic from "next/dynamic";
import type { PayTarget } from "./record-payment-sheet";
import { SwipeRow } from "./swipe-row";

// The pop-ups download after the list is on screen (see below), not before.
const loadSheets = () => import("./fees-sheets").then((m) => m.FeesSheets);
const FeesSheets = dynamic(loadSheets, { ssr: false });

const HINT_KEY = "libraryos:swipe-hint-seen";

export function FeesInbox({
  invoices,
  ending,
  snoozed,
  today,
  templates,
  libraryName,
  upiId,
  showTotal,
}: {
  invoices: OpenInvoice[];
  ending: EndingPlan[];
  snoozed: number;
  today: string;
  templates: Record<TemplateKey, string>;
  libraryName: string;
  upiId: string | null;
  showTotal: boolean;
}) {
  const t = useTranslations("fees");
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [snoozeFor, setSnoozeFor] = useState<OpenInvoice | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [batch, setBatch] = useState<OpenInvoice[] | null>(null);
  // Once the screen is idle, fetch the pop-ups so the first tap opens them instantly.
  const [sheetsWanted, setSheetsWanted] = useState(false);
  useEffect(() => {
    const go = () => void loadSheets().then(() => setSheetsWanted(true));
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(go, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(go, 1500);
    return () => clearTimeout(id);
  }, []);
  // Desktop: which fee is open in the right-hand panel.
  const [focusId, setFocusId] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [tab, setTab] = useState<"now" | "week" | "ending" | null>(null);
  // One-time tip about the swipe shortcuts. Shown as a floating note so the
  // list never jumps under someone's finger.
  useEffect(() => {
    if (invoices.length === 0) return;
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      return;
    }
    const id = setTimeout(() => toast(t("swipeHint")), 600);
    return () => clearTimeout(id);
  }, [invoices.length, t]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const ctx = { today, locale, libraryName, origin, templates };

  function remind(inv: OpenInvoice) {
    const { key, text } = buildReminder(
      { studentName: inv.studentName, seatLabel: inv.seatLabel, owedPaise: inv.owed, dueDate: inv.dueDate, payToken: inv.payToken },
      ctx,
    );
    window.open(waLink(inv.phone, text), "_blank", "noopener");
    void logReminder({ studentId: inv.studentId, invoiceId: inv.id, templateKey: key, body: text });
  }

  function remindEnding(p: EndingPlan) {
    const { key, text } = buildReminder({ studentName: p.studentName, seatLabel: p.seatLabel, owedPaise: p.pricePaise, endDate: p.endDate }, ctx);
    window.open(waLink(p.phone, text), "_blank", "noopener");
    void logReminder({ studentId: p.studentId, invoiceId: null, templateKey: key, body: text });
  }

  function renew(p: EndingPlan) {
    start(async () => {
      const res = await quickRenew(p.studentId, crypto.randomUUID());
      if (!res.ok) return void toast(t("errFailed"), { tone: "error" });
      toast(res.seatLost ? t("seatLost") : t("renewed", { name: p.studentName, date: formatDay(res.endDate, locale) }));
      router.refresh();
      // Ask for the money straight away (they can close it if paying later).
      setPay({ invoiceId: res.invoiceId, studentId: p.studentId, studentName: p.studentName, phone: p.phone, owedPaise: res.amountDuePaise });
    });
  }

  const groups = [
    { key: "overdue", title: t("overdue"), items: invoices.filter((i) => i.dueDate < today), tone: "text-danger" },
    { key: "today", title: t("dueToday"), items: invoices.filter((i) => i.dueDate === today), tone: "text-warning" },
    { key: "week", title: t("thisWeek"), items: invoices.filter((i) => i.dueDate > today), tone: "text-text-2" },
  ].filter((g) => g.items.length > 0);
  const total = invoices.reduce((n, i) => n + i.owed, 0);
  // Three tabs that double as the summary: pending now, due this week, plans ending.
  const nowItems = invoices.filter((i) => i.dueDate <= today);
  const weekItems = invoices.filter((i) => i.dueDate > today);
  const tabs = [
    { key: "now" as const, label: t("tabNow"), count: nowItems.length, amount: nowItems.reduce((n, i) => n + i.owed, 0), tone: "text-danger" },
    { key: "week" as const, label: t("tabWeek"), count: weekItems.length, amount: weekItems.reduce((n, i) => n + i.owed, 0), tone: "text-warning" },
    { key: "ending" as const, label: t("tabEnding"), count: ending.length, amount: ending.reduce((n, p) => n + p.pricePaise, 0), tone: "text-info" },
  ];
  const firstNonEmpty = tabs.find((x) => x.count > 0)?.key ?? "now";
  const activeTab = tab ?? firstNonEmpty;
  const shownGroups = groups.filter((g) => (activeTab === "now" ? g.key !== "week" : activeTab === "week" ? g.key === "week" : false));
  const visible = activeTab === "week" ? weekItems : activeTab === "now" ? nowItems : [];
  const focus = visible.find((i) => i.id === focusId) ?? visible[0] ?? null;
  const payFor = (inv: OpenInvoice) => setPay({ invoiceId: inv.id, studentId: inv.studentId, studentName: inv.studentName, phone: inv.phone, owedPaise: inv.owed });
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div>
      <header className="flex items-end justify-between gap-4 pt-6 pb-4 lg:pt-10">
        <div>
          <h1 className="font-display text-[30px] leading-[1.2] font-medium tracking-tight lg:text-[38px]">{t("title")}</h1>
          {showTotal && total > 0 ? (
            <p className="mt-1 text-base text-text-2">
              {t("totalOwed")}: <span className="font-semibold text-text tabular">{formatINR(total)}</span>
            </p>
          ) : null}
        </div>
        {invoices.length > 1 ? (
          <Button
            variant={selecting ? "soft" : "secondary"}
            size="sm"
            className="h-12"
            onClick={() => {
              setSelecting(!selecting);
              setSelected([]);
            }}
          >
            {selecting ? <X aria-hidden /> : <BellRing aria-hidden />}
            {selecting ? t("selectCancel") : t("selectMany")}
          </Button>
        ) : null}
      </header>

      {groups.length === 0 && ending.length === 0 ? (
        <EmptyState art="owl" title={t("empty")} body={t("emptyBody")} action={<Link href="/students" className={buttonVariants({ variant: "secondary", block: true })}>{t("emptyAction")}</Link>} />
      ) : null}

      {groups.length > 0 || ending.length > 0 ? (
        <div role="tablist" aria-label={t("title")} className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
          {tabs.map((x) => {
            const on = activeTab === x.key;
            return (
              <button
                key={x.key}
                type="button"
                role="tab"
                id={`tab-${x.key}`}
                aria-selected={on}
                aria-controls="fees-panel"
                onClick={() => setTab(x.key)}
                className={cn(
                  "flex min-h-[76px] flex-col items-start justify-center rounded-[18px] border px-3 py-2.5 text-left transition-[background-color,border-color,box-shadow] sm:px-4",
                  on ? "border-brand bg-brand-soft shadow-sm" : "border-border/70 bg-surface hover:bg-surface-hover",
                )}
              >
                <span className={cn("text-[15px] leading-tight font-semibold", on ? "text-brand-soft-fg" : "text-text-2")}>{x.label}</span>
                <span className="mt-1 font-display text-[22px] leading-none tabular sm:text-[26px]">{x.count}</span>
                {showTotal && x.amount > 0 ? <span className={cn("mt-1 text-[15px] font-medium tabular", x.tone)}>{formatINR(x.amount)}</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <div id="fees-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
      {focus && !selecting ? (
        <FeeDetail
          inv={focus}
          today={today}
          onPaid={() => payFor(focus)}
          onRemind={() => remind(focus)}
          onSnooze={() => setSnoozeFor(focus)}
        />
      ) : null}
      <div className="flex flex-col gap-6">
        {activeTab !== "ending" && shownGroups.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-border-strong px-4 py-8 text-center text-base text-text-2">{t("tabEmpty")}</p>
        ) : null}
        {shownGroups.map((g) => (
          <section key={g.key} aria-labelledby={`fees-${g.key}`}>
            <h2 id={`fees-${g.key}`} className={cn("mb-2 flex items-center gap-2 text-base font-semibold", g.tone)}>
              {g.title}
              <span className="rounded-full bg-surface-2 px-2 text-sm text-text-2 tabular">{g.items.length}</span>
            </h2>
            <ul className="divide-y divide-border overflow-hidden rounded-[18px] border border-border/70 bg-surface shadow-sm">
              {g.items.map((inv) => {
                const late = daysBetween(inv.dueDate, today);
                const isSel = selected.includes(inv.id);
                return (
                  <li key={inv.id}>
                    <SwipeRow
                      disabled={selecting}
                      rightLabel={t("recordPaid")}
                      leftLabel={t("remind")}
                      onSwipeRight={() => setPay({ invoiceId: inv.id, studentId: inv.studentId, studentName: inv.studentName, phone: inv.phone, owedPaise: inv.owed })}
                      onSwipeLeft={() => remind(inv)}
                      onLongPress={() => setSnoozeFor(inv)}
                    >
                      <div
                        className={cn(
                          "relative flex gap-3 px-4 py-3",
                          isSel && "bg-brand-soft",
                          !selecting && focus?.id === inv.id && "lg:bg-brand-soft lg:shadow-[inset_3px_0_0_var(--brand)]",
                        )}
                        onClick={selecting ? (e) => !(e.target as HTMLElement).closest("input, a") && toggle(inv.id) : undefined}
                      >
                        {selecting ? (
                          <input
                            type="checkbox"
                            className="mt-3 size-6 shrink-0 accent-[var(--brand)]"
                            checked={isSel}
                            onChange={() => toggle(inv.id)}
                            aria-label={inv.studentName}
                          />
                        ) : (
                          <Avatar name={inv.studentName} />
                        )}
                        {!selecting ? (
                          <button
                            type="button"
                            className="absolute inset-0 hidden lg:block"
                            aria-label={t("openDetails", { name: inv.studentName })}
                            aria-pressed={focus?.id === inv.id}
                            onClick={() => setFocusId(inv.id)}
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <Link href={`/students/${inv.studentId}`} className="relative -my-2.5 min-w-0 truncate py-2.5 text-base font-semibold hover:underline">
                              {inv.studentName}
                            </Link>
                            <span className="shrink-0 text-lg font-bold tabular">{formatINR(inv.owed)}</span>
                          </div>
                          <p className={cn("text-sm font-medium", late > 0 ? "text-danger" : "text-warning")}>
                            {late > 0 ? t("pendingSince", { days: late }) : t("dueIn", { days: -late })}
                          </p>
                          <p className="truncate text-sm text-text-2">
                            {[inv.seatLabel, formatDay(inv.dueDate, locale), inv.amountPaid > 0 ? t("partPaid", { paid: formatINR(inv.amountPaid) }) : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {!selecting ? (
                            <div className="mt-2.5 flex gap-2 sm:max-w-md lg:hidden">
                              <Button
                                size="sm"
                                variant="success"
                                className="h-12 flex-1 text-[15px]"
                                onClick={() => setPay({ invoiceId: inv.id, studentId: inv.studentId, studentName: inv.studentName, phone: inv.phone, owedPaise: inv.owed })}
                              >
                                <IndianRupee aria-hidden />
                                {t("recordPaid")}
                              </Button>
                              <Button size="sm" variant="secondary" className="h-12 flex-1 text-[15px]" onClick={() => remind(inv)}>
                                <MessageCircle aria-hidden />
                                {t("remind")}
                              </Button>
                              <Button size="sm" variant="ghost" className="h-12 px-3 text-[15px]" onClick={() => setSnoozeFor(inv)}>
                                {t("laterShort")}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </SwipeRow>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {activeTab === "ending" && ending.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-border-strong px-4 py-8 text-center text-base text-text-2">{t("tabEmpty")}</p>
        ) : null}
        {activeTab === "ending" && ending.length > 0 ? (
          <section aria-labelledby="fees-ending">
            <h2 id="fees-ending" className="mb-2 flex items-center gap-2 text-base font-semibold text-info">
              {t("endingSoon")}
              <span className="rounded-full bg-surface-2 px-2 text-sm text-text-2 tabular">{ending.length}</span>
            </h2>
            <ul className="divide-y divide-border overflow-hidden rounded-[18px] border border-border/70 bg-surface shadow-sm">
              {ending.map((p) => (
                <li key={p.subscriptionId} className="flex gap-3 px-4 py-3">
                  <Avatar name={p.studentName} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/students/${p.studentId}`} className="-my-2.5 min-w-0 truncate py-2.5 text-base font-semibold hover:underline">
                        {p.studentName}
                      </Link>
                      <span className="shrink-0 text-base font-semibold text-text-2 tabular">{formatINR(p.pricePaise)}</span>
                    </div>
                    <p className="text-sm font-medium text-info">{t("endsIn", { days: Math.max(0, daysBetween(today, p.endDate)) })}</p>
                    <p className="truncate text-sm text-text-2">{[p.planName, p.seatLabel, formatDay(p.endDate, locale)].filter(Boolean).join(" · ")}</p>
                    <div className="mt-2.5 flex gap-2 sm:max-w-md">
                      <Button size="sm" variant="soft" className="h-12 flex-1 text-[15px]" disabled={busy} onClick={() => renew(p)}>
                        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                        {t("renew")}
                      </Button>
                      <Button size="sm" variant="secondary" className="h-12 flex-1 text-[15px]" onClick={() => remindEnding(p)}>
                        <MessageCircle aria-hidden />
                        {t("remind")}
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {snoozed > 0 ? <p className="text-center text-[15px] text-text-3">{t("snoozedCount", { count: snoozed })}</p> : null}
      </div>
      </div>

      {selecting ? (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface px-4 py-3 shadow-[var(--shadow-sheet)] lg:left-64">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <span className="flex-1 text-base font-semibold">{t("selectedCount", { count: selected.length })}</span>
            <Button
              size="lg"
              disabled={selected.length === 0}
              onClick={() => {
                setBatch(invoices.filter((i) => selected.includes(i.id)));
                setSelecting(false);
                setSelected([]);
              }}
            >
              <BellRing aria-hidden />
              {t("startReminders")}
            </Button>
          </div>
        </div>
      ) : null}

      {sheetsWanted || pay || snoozeFor || batch ? (
        <FeesSheets
          pay={pay}
          onPayClose={() => setPay(null)}
          upiId={upiId}
          libraryName={libraryName}
          receiptTemplate={templates.receipt}
          snoozeFor={snoozeFor}
          onSnoozeClose={() => setSnoozeFor(null)}
          onSnooze={(days) => {
            const inv = snoozeFor!;
            setSnoozeFor(null);
            start(async () => {
              const res = await snoozeInvoice(inv.id, days);
              if (!res.ok) return void toast(t("errFailed"), { tone: "error" });
              toast(t("snoozed", { name: inv.studentName, days }));
              router.refresh();
            });
          }}
          batch={batch}
          onBatchClose={() => setBatch(null)}
          onRemind={remind}
        />
      ) : null}
    </div>
  );
}

/** Desktop right-hand panel: everything about one fee, with the actions. */
function FeeDetail({ inv, today, onPaid, onRemind, onSnooze }: { inv: OpenInvoice; today: string; onPaid: () => void; onRemind: () => void; onSnooze: () => void }) {
  const t = useTranslations("fees");
  const locale = useLocale() as AppLocale;
  const late = daysBetween(inv.dueDate, today);
  return (
    <aside className="sticky top-6 hidden rounded-[20px] lg:order-last lg:col-start-2 lg:row-start-1 border border-border bg-surface p-6 shadow-sm lg:block" aria-label={inv.studentName}>
      <div className="flex items-center gap-3">
        <Avatar name={inv.studentName} className="size-14 text-lg" />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold">{inv.studentName}</p>
          <p className="text-[15px] text-text-2 tabular">{[inv.seatLabel, inv.planName].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <p className="mt-6 text-[15px] font-medium text-text-2">{t("owes")}</p>
      <p className="text-[44px] leading-tight font-bold tracking-tight tabular">{formatINR(inv.owed)}</p>
      <p className={cn("mt-1 inline-flex items-center gap-1.5 text-[15px] font-semibold", late > 0 ? "text-danger" : "text-warning")}>
        {late > 0 ? <AlertCircle className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
        {late > 0 ? t("pendingSince", { days: late }) : t("dueIn", { days: -late })}
      </p>
      <dl className="mt-5 divide-y divide-border rounded-[14px] border border-border text-[15px]">
        <div className="flex justify-between gap-3 px-4 py-3">
          <dt className="text-text-2">{t("dueOn")}</dt>
          <dd className="font-semibold">{formatDay(inv.dueDate, locale)}</dd>
        </div>
        {inv.periodEnd ? (
          <div className="flex justify-between gap-3 px-4 py-3">
            <dt className="text-text-2">{t("coversTill")}</dt>
            <dd className="font-semibold">{formatDay(inv.periodEnd, locale)}</dd>
          </div>
        ) : null}
        {inv.amountPaid > 0 ? (
          <div className="flex justify-between gap-3 px-4 py-3">
            <dt className="text-text-2">{t("alreadyPaid")}</dt>
            <dd className="font-semibold tabular">{formatINR(inv.amountPaid)}</dd>
          </div>
        ) : null}
      </dl>
      <div className="mt-6 flex flex-col gap-2">
        <Button variant="success" size="lg" block onClick={onPaid}>
          <IndianRupee aria-hidden />
          {t("recordPaid")}
        </Button>
        <Button variant="secondary" block onClick={onRemind}>
          <MessageCircle aria-hidden />
          {t("remind")}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="ghost" onClick={onSnooze}>
            {t("later")}
          </Button>
          <Link href={`/students/${inv.studentId}`} className={buttonVariants({ variant: "ghost" })}>
            {t("profile")}
          </Link>
        </div>
      </div>
    </aside>
  );
}
