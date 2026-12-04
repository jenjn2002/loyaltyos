import { z } from "zod";

const couponCreateFields = z.object({
  programId: z.string().min(1),
  rewardId: z.string().min(1).optional(),
  code: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/, "Code must be uppercase alphanumeric with dashes/underscores"),
  mode: z.enum(["SHARED", "INDIVIDUAL", "LIMITED"]),
  discountType: z.enum([
    "PERCENTAGE",
    "FIXED",
    "FREE_PRODUCT",
    "FREE_SHIPPING",
    "EXTRA_POINTS",
    "EXPERIENCE",
  ]),
  discountValue: z.number().min(0).optional(),
  minPurchase: z.number().int().min(0).optional(),
  maxUses: z.number().int().min(1).optional(),
  maxUsesPerMember: z.number().int().min(1).optional(),
  isStackable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  channels: z.array(z.string().min(1)).optional(),
  startsAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
});

export const couponValiditySchema = z.object({
  startsAt: z.date().nullish(),
  expiresAt: z.date().nullish(),
}).refine(({ startsAt, expiresAt }) => !startsAt || !expiresAt || expiresAt > startsAt, {
  path: ["expiresAt"],
  message: "Expiry date must be after the start date.",
});

const validDates = (value: { startsAt?: Date | null; expiresAt?: Date | null }) =>
  !value.startsAt || !value.expiresAt || value.expiresAt > value.startsAt;
const dateIssue = { path: ["expiresAt"], message: "Expiry date must be after the start date." };
export const couponCreateSchema = couponCreateFields.refine(validDates, dateIssue);

export const couponUpdateSchema = couponCreateFields
  .omit({ programId: true, rewardId: true, code: true, mode: true })
  .partial()
  .extend({
    maxUses: z.number().int().min(1).nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
  }).refine(validDates, dateIssue);

export const couponValidateSchema = z.object({
  code: z.string().min(1),
  memberId: z.string().min(1),
  purchaseAmount: z.number().min(0).optional(),
  channel: z.string().optional(),
});

export const generateCodesSchema = z.object({
  programId: z.string().min(1),
  rewardId: z.string().min(1).optional(),
  prefix: z
    .string()
    .max(10)
    .regex(/^[A-Z0-9]*$/, "Prefix must be uppercase alphanumeric")
    .optional(),
  count: z.number().int().min(1).max(10000),
  length: z.number().int().min(6).max(20).optional().default(8),
  discountType: z.enum([
    "PERCENTAGE",
    "FIXED",
    "FREE_PRODUCT",
    "FREE_SHIPPING",
    "EXTRA_POINTS",
    "EXPERIENCE",
  ]),
  discountValue: z.number().min(0).optional(),
  minPurchase: z.number().int().min(0).optional(),
  maxUses: z.number().int().min(1).optional(),
  maxUsesPerMember: z.number().int().min(1).optional(),
  isStackable: z.boolean().optional(),
  channels: z.array(z.string().min(1)).optional(),
  startsAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
}).refine(validDates, dateIssue);

export type CouponCreateInput = z.infer<typeof couponCreateSchema>;
export type CouponUpdateInput = z.infer<typeof couponUpdateSchema>;
export type GenerateCodesInput = z.infer<typeof generateCodesSchema>;
