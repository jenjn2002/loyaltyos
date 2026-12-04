import { expect, it } from "vitest";
import {
  companyDateString,
  companyDayBounds,
  COMPANY_TIMEZONE,
  formatCompanyDateTime,
  shiftCompanyDate,
} from "../company-time";

it("uses Vietnam calendar dates and UTC bounds regardless of browser timezone", () => {
  expect(COMPANY_TIMEZONE).toBe("Asia/Ho_Chi_Minh");
  expect(companyDateString(new Date("2026-11-01T17:00:00.000Z"))).toBe("2026-11-02");
  expect(shiftCompanyDate("2026-11-02", -1)).toBe("2026-11-01");
  expect(companyDayBounds("2026-11-02", "2026-11-02")).toEqual({
    from: "2026-11-01T17:00:00.000Z",
    to: "2026-11-02T16:59:59.999Z",
  });
});

it("formats redemption timestamps on the company calendar", () => {
  expect(formatCompanyDateTime("2026-11-01T17:00:00.000Z")).toBe("Nov 2, 2026, 12:00 AM");
});

import { companyDateTimeInput, companyDateTimeToIso } from "../company-time";
it("round-trips Vietnam validity times including seconds independently of the browser timezone",()=>{
  expect(companyDateTimeToIso("2027-06-30T23:59:59")).toBe("2027-06-30T16:59:59.000Z");
  expect(companyDateTimeInput("2027-06-30T16:59:59.000Z")).toBe("2027-06-30T23:59:59");
  expect(companyDateTimeToIso("2027-01-01T00:00")).toBe("2026-12-31T17:00:00.000Z");
  expect(companyDateTimeToIso("2027-06-30T23:59:59.000")).toBe("2027-06-30T16:59:59.000Z");
  expect(()=>companyDateTimeToIso("2027-02-30T12:00")).toThrow();
});
it("shows Vietnam time to the second for credit-value and expiry history",()=>{
  expect(formatCompanyDateTime("2027-01-02T02:03:04.000Z","en-US",true)).toBe("Jan 2, 2027, 09:03:04 AM");
});
