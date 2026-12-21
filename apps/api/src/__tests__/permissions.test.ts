import { describe, expect, it, vi } from "vitest";

vi.mock("../db.js", () => ({ prisma: {} }));

import { ADMIN_CAPABILITIES, capabilityForAdminRequest, defaultCapability } from "../lib/permissions.js";

describe("account layer defaults", () => {
  it("reserves company policy for Owner and Super Admin", () => {
    for (const capability of ["bank.manage", "point_type.manage", "exchange.manage", "permission.manage"] as const) {
      expect(defaultCapability("OWNER", capability)).toBe(true);
      expect(defaultCapability("SUPER_ADMIN", capability)).toBe(true);
      expect(defaultCapability("OPERATOR", capability)).toBe(false);
      expect(defaultCapability("ANALYST", capability)).toBe(false);
    }
    expect(defaultCapability("OPERATOR", "wallet.adjust")).toBe(true);
    expect(defaultCapability("ANALYST", "wallet.view")).toBe(true);
    expect(defaultCapability("ANALYST", "wallet.adjust")).toBe(false);
  });
  it("disables retired modules for every account layer", () => {
    for (const role of ["OWNER", "SUPER_ADMIN", "OPERATOR", "ANALYST", "CUSTOM_FINANCE"]) {
      for (const capability of ["project.view", "workflow.manage", "approval.decide", "customization.manage", "issuance.manage"] as const) expect(defaultCapability(role, capability)).toBe(false);
    }
  });
});

describe("admin request capability mapping", () => {
  it.each([
    ["GET", "/api/v1/admin/credit-policy", "point_type.view"],
    ["PUT", "/api/v1/admin/credit-policy", "point_type.manage"],
    ["GET", "/api/v1/admin/program-book", "point_type.view"],
    ["PUT", "/api/v1/admin/program-book", "point_type.manage"],
    ["POST", "/api/v1/admin/credit-values", "point_type.manage"],
    ["GET", "/api/v1/admin/year-end-awards", "badge.view"],
    ["GET", "/api/v1/admin/year-end-awards/award/recipients", "badge.view"],
    ["GET", "/api/v1/admin/year-end-awards/member-search?search=Alex", "badge.manage"],
    ["POST", "/api/v1/admin/year-end-awards/award/assign", "badge.manage"],
    ["GET", "/api/v1/admin/point-types", "point_type.view"],
    ["PATCH", "/api/v1/admin/point-types/example", "point_type.manage"],
    ["POST", "/api/v1/admin/point-types/example/adjust", "wallet.adjust"],
    ["GET", "/api/v1/admin/credits/transactions", "wallet.view"],
    ["POST", "/api/v1/admin/credits/adjust", "wallet.adjust"],
    ["GET", "/api/v1/admin/credits/config", "point_type.view"],
    ["GET", "/api/v1/admin/members/example/credentials", "member.credentials.manage"],
    ["PUT", "/api/v1/admin/members/example/credentials", "member.credentials.manage"],
    ["DELETE", "/api/v1/admin/members/example/microsoft-identities/identity", "member.credentials.manage"],
    ["GET", "/api/v1/admin/dashboard-layout", "dashboard.view"],
    ["PATCH", "/api/v1/admin/dashboard-layout", "dashboard.view"],
    ["GET", "/api/v1/admin/settings/api-access", "settings.view"],
    ["GET", "/api/v1/admin/settings/api-keys?limit=20", "api_key.view"],
    ["HEAD", "/api/v1/admin/settings/api-keys", "api_key.view"],
    ["POST", "/api/v1/admin/settings/api-keys", "api_key.manage"],
    ["DELETE", "/api/v1/admin/settings/api-keys/example", "api_key.manage"],
  ])("maps %s %s to %s", (method, url, capability) => {
    expect(capabilityForAdminRequest(method, url)).toBe(capability);
  });
});

describe("API credential permission defaults", () => {
  it.each(["api_key.view", "api_key.manage"] as const)("requires explicit delegation of %s", (capability) => {
    expect(ADMIN_CAPABILITIES).toContain(capability);
    expect(defaultCapability("OWNER", capability)).toBe(true);
    expect(defaultCapability("SUPER_ADMIN", capability)).toBe(false);
    for (const role of ["OPERATOR", "ANALYST", "CUSTOM_ROLE"]) {
      expect(defaultCapability(role, capability)).toBe(false);
    }
  });
});
