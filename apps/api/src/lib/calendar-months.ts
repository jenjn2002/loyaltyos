export function zonedClock(instant: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(instant);
  const field = (name: string) => Number(parts.find((part) => part.type === name)!.value);
  return new Date(Date.UTC(field("year"), field("month") - 1, field("day"), field("hour"), field("minute"), field("second"), instant.getUTCMilliseconds()));
}

/** Calendar arithmetic in company time. DST folds choose the first occurrence;
 * nonexistent times move forward by the gap, as with local Date arithmetic. */
export function addCalendarMonths(anchor: Date, months: number, timezone: string): Date {
  const wall = zonedClock(anchor, timezone), day = wall.getUTCDate();
  wall.setUTCDate(1);
  wall.setUTCMonth(wall.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + 1, 0)).getUTCDate();
  wall.setUTCDate(Math.min(day, lastDay));
  const target = wall.getTime();
  const offsets = new Set([-2, 0, 2].map((days) => {
    const sample = new Date(target + days * 86400000);
    return zonedClock(sample, timezone).getTime() - sample.getTime();
  }));
  const candidates = [...offsets].map((offset) => new Date(target - offset));
  const exact = candidates.filter((candidate) => zonedClock(candidate, timezone).getTime() === target);
  if (exact.length) return new Date(Math.min(...exact.map((candidate) => candidate.getTime())));
  return candidates.filter((candidate) => zonedClock(candidate, timezone).getTime() > target)
    .sort((a, b) => zonedClock(a, timezone).getTime() - zonedClock(b, timezone).getTime())[0]!;
}
