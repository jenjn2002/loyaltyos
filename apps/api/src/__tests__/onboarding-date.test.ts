import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  member: { findFirst: vi.fn() },
  eventDefinition: { findMany: vi.fn() },
  campaign: { findMany: vi.fn(), findUnique: vi.fn() },
}));
vi.mock("../db.js", () => ({ prisma: db }));
vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: { sendTrigger: vi.fn() } }));
import { issueOnboardingForMember } from "../lib/occasion-issuance.js";

describe("onboarding issuance entry point", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T12:00:00Z"));
    db.eventDefinition.findMany.mockResolvedValue([{ key: "event.joined", automation: { mode: "ONBOARDING", timezone: "UTC", dateField: "metadata.joined_date", offsetDays: 7 } }]);
    db.campaign.findMany.mockResolvedValue([{ id: "campaign-1", createdAt: new Date("2026-11-01"), startsAt: null }]);
    db.campaign.findUnique.mockResolvedValue(null);
  });
  afterEach(() => { vi.useRealTimers(); });
  it("does not dispatch a grant immediately when the selected date plus delay is still in the future", async () => {
    db.member.findFirst.mockResolvedValue({ joinedAt: new Date("2026-11-30"), metadata: { joined_date: "2026-12-01" } });
    await issueOnboardingForMember("program-1", "member-1");
    expect(db.campaign.findUnique).not.toHaveBeenCalled();
  });
  it("dispatches the due occasion using the selected date rather than account creation", async () => {
    db.member.findFirst.mockResolvedValue({ joinedAt: new Date("2026-11-30"), metadata: { joined_date: "2026-11-20" } });
    await issueOnboardingForMember("program-1", "member-1");
    expect(db.campaign.findUnique).toHaveBeenCalledWith({ where: { id: "campaign-1" }, include: { variants: true } });
  });
});
