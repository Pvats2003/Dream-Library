import { z } from "zod";
import { phoneSchema } from "./auth";

/**
 * The owner's own terms for a plan period: any shifts (or own hours), any
 * length, any price. Exactly one of months / days.
 */
export const termsSchema = z
  .object({
    planId: z.uuid().nullable(),
    shiftIds: z.array(z.uuid()).max(8),
    blocks: z.array(z.tuple([z.number().int().min(0).max(1439), z.number().int().min(1).max(1440)])).max(6),
    months: z.number().int().min(1).max(24).nullable(),
    days: z.number().int().min(1).max(366).nullable(),
    pricePaise: z.number().int().min(0).max(100_000_00),
  })
  .refine((t) => (t.months === null) !== (t.days === null), { message: "duration" })
  .refine((t) => t.shiftIds.length > 0 || (t.blocks.length > 0 && t.blocks.every(([a, b]) => a < b)), { message: "timing" });
export type Terms = z.infer<typeof termsSchema>;

/** Shared by the admit sheet (client) and the server action. */
export const admitSchema = z
  .object({
    clientOpId: z.uuid(),
    mode: z.enum(["new", "renew"]),
    studentId: z.uuid().optional(),
    phone: phoneSchema,
    name: z.string().trim().min(1, "nameRequired").max(120),
    gender: z.enum(["male", "female", "other"]).nullable(),
    examTarget: z.string().trim().max(60).nullable(),
    photoPath: z.string().max(200).nullable(),
    idProofPath: z.string().max(200).nullable(),
    guardianPhone: z.string().regex(/^\+91[6-9]\d{9}$/).nullable().default(null),
    planId: z.uuid().nullable(),
    terms: termsSchema.nullable().default(null),
    startDate: z.iso.date(),
    seatId: z.uuid().nullable(),
    /** Optional locker for this period (number is optional too). */
    locker: z.object({ wanted: z.boolean(), label: z.string().trim().max(20).nullable() }).default({ wanted: false, label: null }),
    discountPaise: z.number().int().min(0).default(0),
    discountReason: z.string().trim().max(200).nullable(),
    payment: z
      .object({
        amountPaise: z.number().int().positive(),
        method: z.enum(["cash", "upi", "card", "bank"]),
        reference: z.string().trim().max(60).nullable(),
      })
      .nullable(),
    depositPaise: z.number().int().min(0).default(0),
    depositMethod: z.enum(["cash", "upi", "card", "bank"]).default("cash"),
  })
  .refine((v) => v.discountPaise === 0 || (v.discountReason ?? "").length > 0, {
    message: "discountReasonRequired",
    path: ["discountReason"],
  })
  .refine((v) => v.mode === "new" || v.studentId, { message: "studentRequired", path: ["studentId"] })
  .refine((v) => v.mode === "renew" || v.planId !== null || v.terms !== null, { message: "planRequired", path: ["planId"] });

export type AdmitInput = z.input<typeof admitSchema>;
