import type { CreditProgramPolicy, Prisma, PrismaClient } from "@prisma/client";
import { localDate } from "./occasion-schedule.js";

export const COMPANY_TIMEZONE = "Asia/Ho_Chi_Minh";

/** A business date for calendar fields stored as PostgreSQL DATE, not an instant. */
export function companyCalendarDate(now = new Date()): string {
  return localDate(now, COMPANY_TIMEZONE);
}

export const DEFAULT_PROGRAM_BOOK = {
  timezone: COMPANY_TIMEZONE, yearlyGiveCap: null, yearlyGiveCapP: null, yearlyGiveCapR: null, minimumCashCredits: null,
  defaultPExpiryDays: 365, redemptionCycleMonths: 0, redemptionAnchorDate: null,
  receiptDayOfCycle: null, announcement: null,
};

export async function programBook(db: Prisma.TransactionClient | PrismaClient, programId: string) {
  const policy = await db.creditProgramPolicy.findUnique({ where: { programId } });
  return { ...(policy ?? { ...DEFAULT_PROGRAM_BOOK, programId, updatedAt: null }), timezone: COMPANY_TIMEZONE };
}

/** Convert a business date's midnight in the company timezone to an instant. */
export function businessDayStart(day: string, timezone: string): Date {
  const target = Date.parse(`${day}T00:00:00Z`);
  let instant = target;
  for (let i = 0; i < 3; i += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(instant));
    const field = (type: string) => parts.find((part) => part.type === type)!.value;
    const wallTime = Date.parse(`${field("year")}-${field("month")}-${field("day")}T${field("hour")}:${field("minute")}:${field("second")}Z`);
    instant += target - wallTime;
  }
  return new Date(instant);
}

function addMonths(day: string, months: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
  target.setUTCDate(Math.min(date.getUTCDate(), target.getUTCDate()));
  return target.toISOString().slice(0, 10);
}

type ReceiptPolicy = Pick<CreditProgramPolicy, "timezone" | "redemptionCycleMonths" | "redemptionAnchorDate" | "receiptDayOfCycle">;
export function redemptionSchedule(policy: ReceiptPolicy, now = new Date()) {
  const today = localDate(now, policy.timezone);
  if (!policy.redemptionCycleMonths || !policy.redemptionAnchorDate || !policy.receiptDayOfCycle) return { configured: false, started: false, receiptAt: null, receiptDate: null, cycleStartsOn: null, cycleEndsBefore: null };
  const anchor = policy.redemptionAnchorDate;
  const diff = (Number(today.slice(0, 4)) - Number(anchor.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(anchor.slice(5, 7));
  let cycle = Math.max(0, Math.floor(diff / policy.redemptionCycleMonths));
  if (addMonths(anchor, cycle * policy.redemptionCycleMonths) > today) cycle = Math.max(0, cycle - 1);
  const receipt = (index: number) => {
    const start = addMonths(anchor, index * policy.redemptionCycleMonths);
    const end = addMonths(anchor, (index + 1) * policy.redemptionCycleMonths);
    const day = new Date(`${start}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + policy.receiptDayOfCycle! - 1);
    const last = new Date(`${end}T00:00:00Z`); last.setUTCDate(last.getUTCDate() - 1);
    return new Date(Math.min(day.getTime(), last.getTime())).toISOString().slice(0, 10);
  };
  const receiptDate = receipt(cycle) < today ? receipt(cycle + 1) : receipt(cycle);
  return { configured: true, started: today >= anchor, receiptDate, receiptAt: businessDayStart(receiptDate, policy.timezone), cycleStartsOn: addMonths(anchor, cycle * policy.redemptionCycleMonths), cycleEndsBefore: addMonths(anchor, (cycle + 1) * policy.redemptionCycleMonths) };
}

export async function currentCreditValue(db: Prisma.TransactionClient | PrismaClient, programId: string, now = new Date()) {
  return db.creditValueVersion.findFirst({ where: { programId, effectiveAt: { lte: now } }, orderBy: { effectiveAt: "desc" } });
}
