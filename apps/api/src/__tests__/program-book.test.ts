import {describe,expect,it,vi} from "vitest";
vi.mock("../db.js",()=>({prisma:{}}));
import {businessDayStart,redemptionSchedule} from "../lib/program-book.js";
describe("company business dates",()=>{
  it.each([
    ["2026-01-01","Asia/Ho_Chi_Minh","2025-12-31T17:00:00.000Z"],
    ["2026-03-29","Europe/Berlin","2026-03-28T23:00:00.000Z"],
    ["2026-10-25","Europe/Berlin","2026-10-24T22:00:00.000Z"],
  ])("starts %s in %s at the correct UTC instant",(day,timezone,expected)=>{expect(businessDayStart(day,timezone).toISOString()).toBe(expected);});
  const policy={timezone:"UTC",redemptionCycleMonths:1,redemptionAnchorDate:"2026-01-01",receiptDayOfCycle:25};
  it("keeps redemption open throughout the period, scheduling late requests to the next receipt day",()=>{
    expect(redemptionSchedule(policy,new Date("2026-01-10T12:00Z")).receiptDate).toBe("2026-01-25");
    expect(redemptionSchedule(policy,new Date("2026-01-26T12:00Z")).receiptDate).toBe("2026-02-25");
  });
  it("clamps receipt dates in short periods and does not drift a month-end anchor",()=>{
    expect(redemptionSchedule({...policy,receiptDayOfCycle:31},new Date("2026-02-01T12:00Z")).receiptDate).toBe("2026-02-28");
    expect(redemptionSchedule({...policy,redemptionAnchorDate:"2026-01-31",receiptDayOfCycle:1},new Date("2026-03-15T12:00Z")).receiptDate).toBe("2026-03-31");
  });
  it("blocks redemption before a configured cycle starts",()=>{expect(redemptionSchedule({...policy,redemptionAnchorDate:"2027-01-01"},new Date("2026-12-01T12:00Z")).started).toBe(false);});
});
