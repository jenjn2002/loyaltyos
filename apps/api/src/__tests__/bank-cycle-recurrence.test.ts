import { describe, expect, it, vi } from "vitest";
vi.mock("../db.js", () => ({ prisma: {} }));
import { createNextBankCycle } from "../lib/wallets.js";
import { addCalendarMonths } from "../lib/calendar-months.js";

describe("bank cycle recurrence keeps the original boundary", () => {
  it.each([
    ["2027-01-30T17:00:00.789Z", 1, "Asia/Ho_Chi_Minh", "2027-02-27T17:00:00.789Z"],
    ["2027-01-30T17:00:00.789Z", 2, "Asia/Ho_Chi_Minh", "2027-03-30T17:00:00.789Z"],
    ["2026-01-31T23:00:00.000Z", 1, "Europe/Berlin", "2026-02-28T23:00:00.000Z"],
    ["2026-02-28T23:00:00.000Z", 1, "Europe/Berlin", "2026-03-31T22:00:00.000Z"],
    ["2026-02-28T01:30:00.000Z", 1, "Europe/Berlin", "2026-03-28T01:30:00.000Z"],
    // Local 02:30 does not exist on March 29: move forward to 03:30.
    ["2026-01-29T01:30:00.000Z", 2, "Europe/Berlin", "2026-03-29T01:30:00.000Z"],
    // Local 02:30 occurs twice on October 25: choose the earlier instant.
    ["2026-08-25T00:30:00.000Z", 2, "Europe/Berlin", "2026-10-25T00:30:00.000Z"],
  ])("adds company calendar months to %s", (anchor, months, timezone, expected) => {
    expect(addCalendarMonths(new Date(anchor), Number(months), String(timezone)).toISOString()).toBe(expected);
  });
  it("keeps the cycle's timezone when generating successive Vietnamese month-end periods", async () => {
    let cycle = { id: "cycle", programId: "program", pointTypeId: "p", startsAt: new Date("2026-12-30T17:00:00Z"), endsAt: new Date("2027-01-30T17:00:00Z"), repeatIntervalMonths: 1, repeatAnchorAt: new Date("2027-01-30T17:00:00Z"), repeatTimezone: "Asia/Ho_Chi_Minh", automaticFund: 500, clearBankOnClose: true, note: null };
    const tx = { pointBankCycle: { create: async ({ data }: { data: typeof cycle }) => { cycle = { ...cycle, ...data }; return cycle; } } };
    for (const expected of ["2027-02-27T17:00:00.000Z", "2027-03-30T17:00:00.000Z"]) {
      await createNextBankCycle(tx as never, cycle, 0);
      expect(cycle.endsAt.toISOString()).toBe(expected);
      expect(cycle.repeatTimezone).toBe("Asia/Ho_Chi_Minh");
    }
  });
  it.each([
    ["2026-01-31T12:34:56.789Z", 1, ["2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31"]],
    ["2026-01-30T12:34:56.789Z", 1, ["2026-02-28", "2026-03-30"]],
    ["2026-01-31T12:34:56.789Z", 3, ["2026-04-30", "2026-07-31", "2026-10-31"]],
    ["2026-08-31T12:34:56.789Z", 6, ["2027-02-28", "2027-08-31"]],
    ["2024-02-29T12:34:56.789Z", 12, ["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]],
  ] as const)("keeps %s through short months with an interval of %s", async (anchor, interval, expected) => {
    const create = vi.fn(async ({ data }) => ({ id: "next-cycle", ...data }));
    const tx = { pointBankCycle: { create } };
    let cycle = { id: "first-cycle", programId: "program", pointTypeId: "p", startsAt: new Date("2023-01-01"), endsAt: new Date(anchor), repeatIntervalMonths: interval, repeatTimezone: "UTC", repeatAnchorAt: null as Date | null, automaticFund: 500, clearBankOnClose: true, note: null };
    for (const day of expected) {
      const previousEnd = cycle.endsAt;
      await createNextBankCycle(tx as never, cycle, 0);
      cycle = await create.mock.results.at(-1)!.value;
      expect(cycle.startsAt).toEqual(previousEnd);
      expect(cycle.endsAt.toISOString()).toBe(`${day}T12:34:56.789Z`);
      expect(cycle.repeatAnchorAt).toEqual(new Date(anchor));
      expect(cycle).toMatchObject({ automaticFund: 500, clearBankOnClose: true, opening: 0 });
    }
  });
  it("does not create a successor after recurrence is stopped", async () => {
    const create = vi.fn();
    await createNextBankCycle({ pointBankCycle: { create } } as never, { id: "cycle", programId: "program", pointTypeId: "p", startsAt: new Date(), endsAt: new Date(), repeatIntervalMonths: 0, automaticFund: 0, clearBankOnClose: true, note: null }, 0);
    expect(create).not.toHaveBeenCalled();
  });
});
