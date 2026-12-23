import { describe, expect, it } from "vitest";
import { receiptCyclePeriod, upcomingReceiptCycles } from "../receipt-calendar.js";
describe("receipt cycle calendar", () => {
  const quarterly = {
    startsOn: "2027-01-01",
    repeatIntervalMonths: 3,
    receiptMonth: 3,
    receiptDay: 25,
  };
  it("has exactly one payout per quarter and uses ordinal months from the start", () => {
    expect(upcomingReceiptCycles(quarterly, "2027-01-01", 3)).toEqual([
      { startsOn: "2027-01-01", endsOn: "2027-03-31", receiptDate: "2027-03-25" },
      { startsOn: "2027-04-01", endsOn: "2027-06-30", receiptDate: "2027-06-25" },
      { startsOn: "2027-07-01", endsOn: "2027-09-30", receiptDate: "2027-09-25" },
    ]);
    expect(upcomingReceiptCycles(quarterly, "2027-03-26", 1)[0]?.receiptDate).toBe("2027-06-25");
    expect(receiptCyclePeriod({ ...quarterly, startsOn: "2027-02-01" })).toEqual({
      startsOn: "2027-02-01",
      endsOn: "2027-04-30",
      receiptDate: "2027-04-25",
    });
  });
  it("pays one-time schedules only on the inclusive end date", () => {
    const once = { startsOn: "2027-12-01", endsOn: "2027-12-31", repeatIntervalMonths: 0 };
    expect(upcomingReceiptCycles(once, "2027-12-31")).toEqual([
      { startsOn: "2027-12-01", endsOn: "2027-12-31", receiptDate: "2027-12-31" },
    ]);
    expect(upcomingReceiptCycles(once, "2028-01-01")).toEqual([]);
    expect(receiptCyclePeriod({ ...once, endsOn: "2027-11-30" })).toBeNull();
  });
  it("clamps short months without drifting the receipt day or cycle boundary", () => {
    const monthly = {
      startsOn: "2027-01-31",
      repeatIntervalMonths: 1,
      receiptMonth: 1,
      receiptDay: 31,
    };
    expect(upcomingReceiptCycles(monthly, "2027-01-01", 4).map((p) => p.receiptDate)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
    expect(upcomingReceiptCycles(monthly, "2027-02-28", 2)).toEqual([
      { startsOn: "2027-02-28", endsOn: "2027-03-30", receiptDate: "2027-02-28" },
      { startsOn: "2027-03-31", endsOn: "2027-04-29", receiptDate: "2027-03-31" },
    ]);
    expect(
      upcomingReceiptCycles(
        { startsOn: "2024-02-29", repeatIntervalMonths: 12, receiptMonth: 1, receiptDay: 29 },
        "2027-03-01",
        1,
      )[0]?.receiptDate,
    ).toBe("2028-02-29");
  });
  it("rejects months outside the cycle and payout dates before a mid-month start", () => {
    expect(receiptCyclePeriod({ ...quarterly, receiptMonth: 4 })).toBeNull();
    expect(receiptCyclePeriod({ ...quarterly, receiptDay: 0 })).toBeNull();
    expect(
      receiptCyclePeriod({ ...quarterly, startsOn: "2027-01-15", receiptMonth: 1, receiptDay: 10 }),
    ).toBeNull();
    expect(receiptCyclePeriod({ ...quarterly, startsOn: "2027-01-15", receiptMonth: 3 })).toEqual({
      startsOn: "2027-01-15",
      endsOn: "2027-04-14",
      receiptDate: "2027-03-25",
    });
    expect(receiptCyclePeriod({ ...quarterly, startsOn: "2027-02-30" })).toBeNull();
  });
  it.each([1, 3, 6, 12])("keeps every %s-month payout within its own period", (interval) => {
    for (const start of ["2027-01-01", "2027-01-15", "2027-01-31", "2028-02-29"]) {
      for (let month = 1; month <= interval; month++)
        for (const day of [1, 15, 25, 31]) {
          const config = {
            startsOn: start,
            repeatIntervalMonths: interval,
            receiptMonth: month,
            receiptDay: day,
          };
          if (!receiptCyclePeriod(config)) continue;
          const periods = upcomingReceiptCycles(config, start, 12);
          expect(periods).toHaveLength(12);
          for (const p of periods) {
            expect(p.receiptDate >= p.startsOn && p.receiptDate <= p.endsOn).toBe(true);
          }
        }
    }
  });
});
