import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MicrosoftIdentityClaims } from "../lib/microsoft-auth.js";
const db = vi.hoisted(() => ({
  $transaction: vi.fn(), $queryRaw: vi.fn(),
  member: { findMany: vi.fn(), create: vi.fn() },
  memberExternalIdentity: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
}));
vi.mock("../db.js", () => ({ prisma: db }));
vi.mock("../lib/microsoft-auth.js", () => ({ MICROSOFT_PROVIDER: "MICROSOFT", normalizeMicrosoftEmail: (email: string | null) => email?.trim().toLowerCase() ?? null }));
import { resolveMicrosoftMember } from "../lib/microsoft-member-provisioning.js";
const identity: MicrosoftIdentityClaims = { subject: "microsoft-user", tenantId: "company-tenant", email: "Employee@example.test", displayName: "Employee", givenName: "Employee", familyName: null };

describe("HR-managed member provisioning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.$transaction.mockImplementation((callback) => callback(db));
    db.$queryRaw.mockResolvedValue([]);
    db.memberExternalIdentity.findUnique.mockResolvedValue(null);
    db.member.findMany.mockResolvedValue([]);
  });
  it("does not create an unknown member even when automatic linking is enabled", async () => {
    await expect(resolveMicrosoftMember("program-1", identity, true)).rejects.toMatchObject({ code: "MICROSOFT_MEMBER_UNAVAILABLE" });
    expect(db.member.create).not.toHaveBeenCalled();
    expect(db.memberExternalIdentity.create).not.toHaveBeenCalled();
  });
  it("does not replace an offboarded member with a fresh account", async () => {
    db.memberExternalIdentity.findUnique.mockResolvedValue({ id: "identity-1", member: { id: "offboarded", status: "INACTIVE", deletedAt: new Date() } });
    await expect(resolveMicrosoftMember("program-1", identity, true)).rejects.toMatchObject({ code: "MICROSOFT_MEMBER_UNAVAILABLE" });
    expect(db.member.create).not.toHaveBeenCalled();
    expect(db.memberExternalIdentity.update).not.toHaveBeenCalled();
  });
  it("links the verified email to a member already created by HR", async () => {
    const member = { id: "existing-member", status: "ACTIVE", deletedAt: null };
    db.member.findMany.mockResolvedValue([member]);
    db.memberExternalIdentity.create.mockResolvedValue({ member });
    expect(await resolveMicrosoftMember("program-1", identity, true)).toEqual({ member, outcome: "linked_existing_member" });
    expect(db.member.create).not.toHaveBeenCalled();
  });
});
