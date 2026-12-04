import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  adminUserFindFirst: vi.fn(),
  permissionFindUnique: vi.fn(),
  keyFindUnique: vi.fn(),
  keyUpdate: vi.fn(),
  transaction: vi.fn(),
  audit: vi.fn(),
  couponGetByCode: vi.fn(),
  couponRedeem: vi.fn(),
  recordRedeem: vi.fn(),
  readAdminCookie: vi.fn(),
  validateAdminSession: vi.fn(),
  readMemberCookie: vi.fn(),
  validateMemberSession: vi.fn(),
}));

vi.mock("../db.js", () => ({
  prisma: {
    adminUser: { findFirst: mocks.adminUserFindFirst },
    adminRolePermission: { findUnique: mocks.permissionFindUnique },
    apiKey: { findUnique: mocks.keyFindUnique, update: mocks.keyUpdate },
    $transaction: mocks.transaction,
  },
}));
vi.mock("../lib/audit.js", () => ({ audit: mocks.audit }));
vi.mock("../lib/business-metrics.js", () => ({
  adaptCouponsMetrics: () => ({ recordRedeem: mocks.recordRedeem }),
  getBusinessMetrics: () => ({}),
}));
vi.mock("@loyaltyos/coupons", () => ({
  CouponsService: class {
    getByCode = mocks.couponGetByCode;
    redeem = mocks.couponRedeem;
  },
}));
vi.mock("../lib/auth/admin-lucia.js", () => ({
  adminLucia: {
    readSessionCookie: mocks.readAdminCookie,
    validateSession: mocks.validateAdminSession,
  },
}));
vi.mock("../lib/auth/lucia.js", () => ({
  lucia: {
    readSessionCookie: mocks.readMemberCookie,
    validateSession: mocks.validateMemberSession,
  },
}));

import { authPlugin } from "../plugins/auth.js";
import { LoyaltyError } from "../lib/errors.js";
import { couponsRoutes } from "../routes/coupons.js";

describe("Auditor coupon mutation scope", () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.adminUserFindFirst.mockResolvedValue({ role: "ANALYST" });
    mocks.permissionFindUnique.mockResolvedValue(null);
    mocks.keyFindUnique.mockResolvedValue(null);
    mocks.readAdminCookie.mockImplementation((cookie: string) =>
      cookie.includes("loyaltyos_admin_session=auditor-session") ? "auditor-session" : null,
    );
    mocks.validateAdminSession.mockResolvedValue({
      user: { id: "auditor-admin", programId: "program-a", role: "ANALYST" },
    });
    mocks.readMemberCookie.mockReturnValue(null);
    mocks.validateMemberSession.mockResolvedValue({ user: null, session: null });
    mocks.transaction.mockImplementation(async (operation: (tx: object) => Promise<unknown>) => operation({}));
    mocks.audit.mockResolvedValue(undefined);
    mocks.couponGetByCode.mockResolvedValue({
      id: "shared-coupon",
      programId: "program-a",
      isActive: true,
    });
    mocks.couponRedeem.mockResolvedValue({
      redemptionId: "redemption-1",
      couponId: "shared-coupon",
      memberId: "victim-member",
    });
    mocks.recordRedeem.mockReset();

    app = Fastify({ logger: false });
    app.setErrorHandler((error, _request, reply) => {
      const status = error instanceof LoyaltyError ? error.httpStatus : error.statusCode ?? 500;
      return reply.status(status).send({ error: { code: error instanceof LoyaltyError ? error.code : "INTERNAL_ERROR" } });
    });
    await app.register(authPlugin);
    await app.register(couponsRoutes, { prefix: "/api/v1" });

    // The global auth hook maps this as coupon.manage. The real Auditor role
    // resolver must deny the same actor on the normal admin mutation path.
    app.post("/api/v1/admin/coupons", async () => ({ data: { created: true } }));
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it("denies both admin management and member coupon redemption to an Auditor", async () => {
    const headers = { cookie: "loyaltyos_admin_session=auditor-session" };

    const adminMutation = await app.inject({
      method: "POST",
      url: "/api/v1/admin/coupons",
      headers,
      payload: {},
    });
    expect(adminMutation.statusCode).toBe(403);
    expect(mocks.couponGetByCode).not.toHaveBeenCalled();

    const publicMutation = await app.inject({
      method: "POST",
      url: "/api/v1/coupons/redeem",
      headers,
      payload: { code: "SHARED-CODE", memberId: "victim-member" },
    });

    expect(publicMutation.statusCode).toBe(403);
    expect(mocks.adminUserFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "auditor-admin", programId: "program-a", isActive: true }),
    }));
    expect(mocks.couponRedeem).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();

  });
  it("permits HR with coupon.manage and prevents members from using another employee's code", async () => {
    mocks.adminUserFindFirst.mockResolvedValue({ role: "OPERATOR" });
    const allowed = await app.inject({ method: "POST", url: "/api/v1/coupons/redeem", headers: { cookie: "loyaltyos_admin_session=auditor-session" }, payload: { code: "SHARED-CODE", memberId: "victim-member" } });
    expect(allowed.statusCode, allowed.body).toBe(200);
    expect(mocks.couponRedeem).toHaveBeenCalledTimes(1);

    mocks.validateMemberSession.mockResolvedValue({ user: { id: "member-one", programId: "program-a", status: "ACTIVE" } });
    const denied = await app.inject({ method: "POST", url: "/api/v1/coupons/redeem", headers: { authorization: "Bearer member-session" }, payload: { code: "SHARED-CODE", memberId: "victim-member" } });
    expect(denied.statusCode).toBe(403);
    expect(mocks.couponRedeem).toHaveBeenCalledTimes(1);
    const own = await app.inject({ method: "POST", url: "/api/v1/coupons/redeem", headers: { authorization: "Bearer member-session" }, payload: { code: "OWN-CODE", memberId: "member-one" } });
    expect(own.statusCode, own.body).toBe(200);
    expect(mocks.couponRedeem).toHaveBeenCalledWith("OWN-CODE", expect.objectContaining({ memberId: "member-one" }));
  });

});
