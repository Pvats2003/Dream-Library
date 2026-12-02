"use client";

import { CircleCheck, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { OpenInvoice } from "@/lib/data/fees";
import { formatINR } from "@/lib/money";
import { RecordPaymentSheet, type PayTarget } from "./record-payment-sheet";

/**
 * The Fees screen's pop-ups (record payment, remind later, remind many).
 * Kept in their own file so the screen itself loads without them; they
 * download in the background once the list is showing.
 */
export function FeesSheets({
  pay,
  onPayClose,
  upiId,
  libraryName,
  receiptTemplate,
  snoozeFor,
  onSnoozeClose,
  onSnooze,
  batch,
  onBatchClose,
  onRemind,
}: {
  pay: PayTarget | null;
  onPayClose: () => void;
  upiId: string | null;
  libraryName: string;
  receiptTemplate: string;
  snoozeFor: OpenInvoice | null;
  onSnoozeClose: () => void;
  onSnooze: (days: number) => void;
  batch: OpenInvoice[] | null;
  onBatchClose: () => void;
  onRemind: (i: OpenInvoice) => void;
}) {
  return (
    <>
      <RecordPaymentSheet target={pay} onClose={onPayClose} upiId={upiId} libraryName={libraryName} receiptTemplate={receiptTemplate} />
      <SnoozeSheet inv={snoozeFor} onClose={onSnoozeClose} onSnooze={onSnooze} />
      <BatchRemind items={batch} onClose={onBatchClose} onRemind={onRemind} />
    </>
  );
}

function SnoozeSheet({ inv, onClose, onSnooze }: { inv: OpenInvoice | null; onClose: () => void; onSnooze: (days: number) => void }) {
  const t = useTranslations("fees");
  const ta = useTranslations("admit");
  return (
    <Sheet open={inv !== null} onOpenChange={(o) => !o && onClose()} title={inv ? t("snoozeTitle", { name: inv.studentName }) : ""} closeLabel={ta("close")}>
      <div className="grid gap-2 pb-2">
        {[1, 3, 7].map((d) => (
          <Button key={d} variant="secondary" size="lg" block onClick={() => onSnooze(d)}>
            {t("snoozeDays", { days: d })}
          </Button>
        ))}
      </div>
    </Sheet>
  );
}

/** Browsers block opening many WhatsApp chats at once, so: one tap per person. */
function BatchRemind({ items, onClose, onRemind }: { items: OpenInvoice[] | null; onClose: () => void; onRemind: (i: OpenInvoice) => void }) {
  const t = useTranslations("fees");
  const ta = useTranslations("admit");
  const [step, setStep] = useState(0);
  const [key, setKey] = useState<OpenInvoice[] | null>(null);
  if (items !== key) {
    setKey(items);
    setStep(0);
  }
  if (!items) return null;
  const current = items[step];
  const finished = step >= items.length;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("batchTitle")}
      description={finished ? undefined : t("batchStep", { step: step + 1, total: items.length })}
      closeLabel={ta("close")}
    >
      {finished ? (
        <div className="flex flex-col items-center py-6 text-center">
          <CircleCheck className="size-12 text-success" aria-hidden />
          <p className="mt-3 text-lg font-semibold">{t("batchDone")}</p>
          <Button className="mt-5" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
      ) : (
        <div className="space-y-4 pb-2">
          <div className="flex items-center gap-3 rounded-[14px] border border-border p-4">
            <Avatar name={current.studentName} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{current.studentName}</p>
              <p className="text-base text-text-2 tabular">{formatINR(current.owed)}</p>
            </div>
          </div>
          <Button
            variant="success"
            size="lg"
            block
            onClick={() => {
              onRemind(current);
              setStep(step + 1);
            }}
          >
            <MessageCircle aria-hidden />
            {t("sendTo", { name: current.studentName.split(" ")[0] })}
          </Button>
          <Button variant="ghost" block onClick={() => setStep(step + 1)}>
            {t("nextOne")}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
