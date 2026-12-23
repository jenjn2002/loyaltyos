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

describe("calendar receipt schedules",()=>{
 const base={timezone:"Asia/Ho_Chi_Minh",redemptionCycleMonths:0,redemptionAnchorDate:null,receiptDayOfCycle:null};
 const schedule={id:"receipt",firstReceiptDate:"2027-01-31",repeatIntervalMonths:1,status:"ACTIVE"};
 it("opens redemption before first receipt and preserves the month-day without short-month drift",()=>{
  expect(redemptionSchedule({...base,receiptSchedule:schedule},new Date("2027-01-01T00:00Z"))).toMatchObject({configured:true,started:true,receiptDate:"2027-01-31"});
  expect(redemptionSchedule({...base,receiptSchedule:schedule},new Date("2027-02-01T00:00Z")).receiptDate).toBe("2027-02-28");
  expect(redemptionSchedule({...base,receiptSchedule:schedule},new Date("2027-03-01T00:00Z")).receiptDate).toBe("2027-03-31");
 });
 it("repeats quarterly from the chosen date, handles a one-time receipt and stops",()=>{
  expect(redemptionSchedule({...base,receiptSchedule:{...schedule,firstReceiptDate:"2027-03-25",repeatIntervalMonths:3}},new Date("2027-03-26T00:00Z")).receiptDate).toBe("2027-06-25");
  expect(redemptionSchedule({...base,receiptSchedule:{...schedule,repeatIntervalMonths:0}},new Date("2027-02-01T00:00Z"))).toMatchObject({configured:true,started:false,receiptDate:null,exhausted:true});
  expect(redemptionSchedule({...base,receiptSchedule:{...schedule,status:"STOPPED"}},new Date("2027-01-01T00:00Z"))).toMatchObject({configured:false,stopped:true,receiptDate:null});
 });
});

describe("explicit redemption cycle boundaries",()=>{
 const base={timezone:"Asia/Ho_Chi_Minh",redemptionCycleMonths:0,redemptionAnchorDate:null,receiptDayOfCycle:null};
 const schedule={id:"cycle",firstReceiptDate:"2027-03-25",startsOn:"2027-01-01",endsOn:null,repeatIntervalMonths:3,receiptMonth:3,receiptDay:25,status:"ACTIVE"};
 it("blocks redemption before the Vietnam start date and rolls late requests into the next quarter",()=>{
  expect(redemptionSchedule({...base,receiptSchedule:schedule},new Date("2026-12-31T16:59:59.999Z"))).toMatchObject({configured:true,started:false,exhausted:false,receiptDate:"2027-03-25"});
  expect(redemptionSchedule({...base,receiptSchedule:schedule},new Date("2026-12-31T17:00:00Z"))).toMatchObject({started:true,receiptAt:new Date("2027-03-24T17:00:00Z")});
  expect(redemptionSchedule({...base,receiptSchedule:schedule},new Date("2027-03-25T17:00:00Z"))).toMatchObject({receiptDate:"2027-06-25",cycleStartsOn:"2027-04-01",cycleEndsBefore:"2027-07-01"});
 });
 it("keeps a one-time schedule open through its end date and pays on that date",()=>{
  const once={...schedule,repeatIntervalMonths:0,startsOn:"2027-12-01",endsOn:"2027-12-31",receiptMonth:null,receiptDay:null,firstReceiptDate:"2027-12-31"};
  expect(redemptionSchedule({...base,receiptSchedule:once},new Date("2027-12-31T16:59:59.999Z"))).toMatchObject({started:true,receiptDate:"2027-12-31"});
  expect(redemptionSchedule({...base,receiptSchedule:once},new Date("2027-12-31T17:00:00Z"))).toMatchObject({started:false,exhausted:true,receiptDate:null});
 });
});
