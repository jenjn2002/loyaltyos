/** Pure calendar-date helpers shared by Admin previews and API receipt scheduling. */
export interface ReceiptCycleConfig {
  startsOn: string;
  endsOn?: string | null;
  repeatIntervalMonths: number;
  receiptMonth?: number | null;
  receiptDay?: number | null;
}
export interface ReceiptCyclePeriod {
  startsOn: string;
  endsOn: string;
  receiptDate: string;
}
export function validReceiptDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function shiftReceiptDate(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function addReceiptMonths(day: string, months: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
  last.setUTCDate(Math.min(date.getUTCDate(), last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}
export function receiptCyclePeriod(
  config: ReceiptCycleConfig,
  cycle = 0,
): ReceiptCyclePeriod | null {
  if (!validReceiptDate(config.startsOn)) return null;
  const interval = config.repeatIntervalMonths;
  if (!interval)
    return config.endsOn && validReceiptDate(config.endsOn) && config.endsOn >= config.startsOn
      ? { startsOn: config.startsOn, endsOn: config.endsOn, receiptDate: config.endsOn }
      : null;
  const month = config.receiptMonth ?? 1,
    day = config.receiptDay ?? 0;
  if (
    ![1, 3, 6, 12].includes(interval) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > interval ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 31
  )
    return null;
  const startsOn = addReceiptMonths(config.startsOn, cycle * interval),
    endsOn = shiftReceiptDate(addReceiptMonths(config.startsOn, (cycle + 1) * interval), -1);
  const anchor = new Date(`${config.startsOn}T00:00:00Z`);
  const receipt = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + cycle * interval + month, 0),
  );
  receipt.setUTCDate(Math.min(day, receipt.getUTCDate()));
  const receiptDate = receipt.toISOString().slice(0, 10);
  if (receiptDate < startsOn || receiptDate > endsOn) return null;
  return { startsOn, endsOn, receiptDate };
}
export function upcomingReceiptCycles(
  config: ReceiptCycleConfig,
  today: string,
  count = 4,
): ReceiptCyclePeriod[] {
  if (!receiptCyclePeriod(config)) return [];
  const interval = config.repeatIntervalMonths;
  if (!interval) {
    const period = receiptCyclePeriod(config)!;
    return today <= period.endsOn ? [period] : [];
  }
  const diff =
    (Number(today.slice(0, 4)) - Number(config.startsOn.slice(0, 4))) * 12 +
    Number(today.slice(5, 7)) -
    Number(config.startsOn.slice(5, 7));
  let cycle = Math.max(0, Math.floor(diff / interval));
  if (addReceiptMonths(config.startsOn, cycle * interval) > today) cycle = Math.max(0, cycle - 1);
  const first = receiptCyclePeriod(config, cycle);
  if (!first) return [];
  if (first.receiptDate < today) cycle++;
  return Array.from({ length: count }, (_, i) => receiptCyclePeriod(config, cycle + i)).filter(
    (period): period is ReceiptCyclePeriod => period !== null,
  );
}
