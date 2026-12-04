import { beforeEach, describe, expect, it, vi } from "vitest";

const mockNotifyCreditAdjustment = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("../lib/member-notifications.js", () => ({ notifyCreditAdjustment: mockNotifyCreditAdjustment }));
vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: { sendTrigger: vi.fn() } }));

import { normalizeRow, notifyChangedImportBalances, parseCsv, validateImportEmail } from "../routes/admin/credit-users.js";

beforeEach(() => vi.clearAllMocks());

describe("profile-only member import", () => {
  it("accepts ordinary profile data without wallet targets", () => {
    const row=normalizeRow({email:"An@Example.test",firstName:"An"});
    expect(row.email).toBe("an@example.test");
    expect(row.validationErrors).toEqual([]);
    expect(row).not.toHaveProperty("targetBalances");
  });
  it.each(["point_P", "points_R", "wallet_R", "credit_P", "pCredit", "rCredit", "balance_P", "target_balance_R", "expiry_days_P", "expiry_P"])("rejects credit column %s even when not selected", column=>{
    const [row]=parseCsv(`email,${column}\na@example.test,20`,["R"],["email"]);
    expect(normalizeRow(row).validationErrors.join(" ")).toContain("Use Bulk Seed import");
  });
  it("does not apply old blank credit columns",()=>{
    expect(normalizeRow({email:"a@example.test",balance_P:"",expiry_days_P:""}).validationErrors).toEqual([]);
  });
});

describe("member CSV parser", () => {
  it("recognizes the single-email template header",()=>{expect(parseCsv("email\nan@example.test",[],["email"])).toEqual([{email:"an@example.test"}]);});
  it("keeps newlines inside quoted values within one row", () => {
    const rows = parseCsv('email,firstName,department\na@example.com,"Hưng\nTiến",Sales', [], ["email", "firstName", "department"]);
    expect(rows).toEqual([{ email: "a@example.com", firstName: "Hưng\nTiến", department: "Sales" }]);
  });

  it("recognizes a quoted CSV header and retains the optional fields", () => {
    const rows = parseCsv('"email","externalId","firstName","balance_R"\na@example.com,ext-1,An,25', ["R"]);
    expect(rows[0]).toEqual({ email: "a@example.com", externalId: "ext-1", firstName: "An", balance_R: "25" });
  });

  it("requires email for new members but permits memberId-based updates", () => {
    expect(() => validateImportEmail(undefined, undefined)).toThrowError("BULK_EMAIL_REQUIRED");
    expect(() => validateImportEmail(undefined, null)).toThrowError("BULK_EMAIL_REQUIRED");
    expect(() => validateImportEmail(undefined, "member@example.test")).not.toThrow();
    expect(() => validateImportEmail("member-1", undefined)).not.toThrow();
  });

  it("notifies only imported rows whose point balance actually changed", async () => {
    await notifyChangedImportBalances("program-1", "member-1", [
      { pointTypeId: "point-1", amount: 25, reason: "Import", balanceBefore: 10, balanceAfter: 35 },
      { pointTypeId: "point-2", amount: 0, reason: "Import", balanceBefore: 20, balanceAfter: 20 },
      { pointTypeId: "point-3", amount: -4, reason: "Import", balanceBefore: null, balanceAfter: 6 },
    ]);

    expect(mockNotifyCreditAdjustment).toHaveBeenCalledTimes(1);
    expect(mockNotifyCreditAdjustment).toHaveBeenCalledWith("program-1", "member-1", "point-1", 25, "Import");
  });
});
