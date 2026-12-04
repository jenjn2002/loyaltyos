import { describe, expect, it } from "vitest";
import { automationSchema, occasionKey } from "../lib/occasion-schedule.js";

describe("automatic occasion date handling", () => {
  it.each(["ONLY_LEAP_YEAR", "MAR_01", "FEB_28"])("normalizes stored leap policy %s to February 28", (leapDayPolicy) => {
    const config = automationSchema.parse({ mode: "ANNUAL_DATE", monthDay: "02-29", timezone: "UTC", leapDayPolicy });
    const member = { joinedAt: new Date("2020-01-01"), metadata: {} };
    expect(occasionKey(config, member, new Date("2027-02-28T12:00:00Z"), new Date("2020-01-01"))).toBe("2027-02-28");
    expect(occasionKey(config, member, new Date("2027-03-01T12:00:00Z"), new Date("2020-01-01"))).toBeNull();
    expect(occasionKey(config, member, new Date("2028-02-29T12:00:00Z"), new Date("2020-01-01"))).toBe("2028-02-29");
  });
  it("uses the selected joined-date field plus the onboarding delay", () => {
    const config = automationSchema.parse({ mode: "ONBOARDING", timezone: "UTC", dateField: "metadata.joined_date", offsetDays: 7 });
    const member = { joinedAt: new Date("2026-11-01"), metadata: { joined_date: "2026-11-10" } };
    expect(occasionKey(config, member, new Date("2026-11-16T12:00:00Z"), new Date("2026-10-01"))).toBeNull();
    expect(occasionKey(config, member, new Date("2026-11-17T12:00:00Z"), new Date("2026-10-01"))).toBe("onboarding");
  });
});
