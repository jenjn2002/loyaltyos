export const COMPANY_TIMEZONE = "Asia/Ho_Chi_Minh";

export function companyDateString(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: COMPANY_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function shiftCompanyDate(value: string, days: number): string {
  const date = parseCompanyDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function companyDayBounds(from: string, to: string): { from: string; to: string } {
  const start = parseCompanyDate(from);
  const end = parseCompanyDate(to);
  return {
    from: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()) - 7 * 60 * 60 * 1000).toISOString(),
    to: new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() + 1) - 7 * 60 * 60 * 1000 - 1).toISOString(),
  };
}

export function formatCompanyDateTime(value: string | Date, locale = "en-US", includeSeconds = false): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: COMPANY_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" as const } : {}),
  }).format(value instanceof Date ? value : new Date(value));
}

export function formatCompanyDate(value: string | Date, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: COMPANY_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(value instanceof Date ? value : new Date(value));
}

function parseCompanyDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid company date: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`Invalid company date: ${value}`);
  }
  return date;
}

/** Company policy uses fixed UTC+7; datetime-local fields must not use browser/server timezone. */
export function companyDateTimeInput(value: string | null | undefined): string {
  if (!value) return "";
  return new Date(new Date(value).getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 19);
}

export function companyDateTimeToIso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value)) throw new Error("Invalid Vietnam date/time");
  const date = new Date(`${value}+07:00`);
  const wholeSeconds = value.split(".")[0]!;
  const expected = wholeSeconds.length === 16 ? `${wholeSeconds}:00` : wholeSeconds;
  if (!Number.isFinite(date.getTime()) || companyDateTimeInput(date.toISOString()) !== expected) throw new Error("Invalid Vietnam date/time");
  return date.toISOString();
}
