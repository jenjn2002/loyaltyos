import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => {
  const updateMany = vi.fn();
  const findMany = vi.fn();
  const count = vi.fn();
  return { updateMany, findMany, count, tx: { coupon: { findFirst: vi.fn().mockResolvedValue(null) }, rewardRedemption: { updateMany, findMany, count }, $queryRaw: vi.fn() } };
});
const updateMany = mocks.updateMany;
const findMany = mocks.findMany;
const count = mocks.count;
vi.mock("../db.js", () => ({ prisma: { ...mocks.tx, $transaction: vi.fn((callback) => callback(mocks.tx)) } }));
vi.mock("../lib/audit.js", () => ({ audit: vi.fn() }));
vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: {} }));
vi.mock("../lib/wallets.js", () => ({ walletService: {}, lockLedger: vi.fn().mockResolvedValue(undefined) }));
import { rewardsRoutes } from "../routes/rewards.js";
import { LoyaltyError } from "../lib/errors.js";

describe("member reward use", () => {
  let app: ReturnType<typeof Fastify>;
  beforeEach(async () => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    app = Fastify();
    app.decorateRequest("programId", "program-A");
    app.decorateRequest("memberId", "member-A");
    app.setErrorHandler((error, _request, reply) => reply.status(error instanceof LoyaltyError ? error.httpStatus : 500).send({ code: error instanceof LoyaltyError ? error.code : "INTERNAL_ERROR" }));
    await app.register(rewardsRoutes);
  });
  afterEach(async () => { await app.close(); });
  it("uses only an unused reward belonging to the signed-in member and program", async () => {
    updateMany.mockResolvedValue({ count: 1 });
    const response = await app.inject({ method: "POST", url: "/members/me/reward-redemptions/reward-1/use" });
    expect(response.statusCode).toBe(200);
    expect(updateMany).toHaveBeenCalledWith({ where: { id: "reward-1", memberId: "member-A", reward: { programId: "program-A" }, fulfillmentStatus: "PENDING", OR: [{ receiptAt: null }, { receiptAt: { lte: expect.any(Date) } }] }, data: { fulfillmentStatus: "FULFILLED", fulfilledAt: expect.any(Date) } });
  });
  it("rejects reused rewards or rewards owned by another employee", async () => {
    updateMany.mockResolvedValue({ count: 0 });
    const response = await app.inject({ method: "POST", url: "/members/me/reward-redemptions/other-reward/use" });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe("REWARD_NOT_AVAILABLE_TO_USE");
  });

  it("keeps the default list active-only and scopes explicit history to the signed-in member", async () => {
    const active = await app.inject({ method: "GET", url: "/members/me/reward-redemptions" });
    expect(active.statusCode).toBe(200);
    expect(findMany.mock.calls[0]?.[0].where).toEqual({
      memberId: "member-A",
      fulfillmentStatus: "PENDING",
      reward: { programId: "program-A" },
    });

    const history = await app.inject({ method: "GET", url: "/members/me/reward-redemptions?view=history&memberId=member-B" });
    expect(history.statusCode).toBe(200);
    expect(findMany.mock.calls[1]?.[0].where).toEqual({
      memberId: "member-A",
      fulfillmentStatus: { in: ["FULFILLED", "CANCELLED"] },
      reward: { programId: "program-A" },
    });

    const usedOnly = await app.inject({ method: "GET", url: "/members/me/reward-redemptions?view=history&status=FULFILLED" });
    expect(usedOnly.statusCode).toBe(200);
    expect(findMany.mock.calls[2]?.[0].where).toEqual({
      memberId: "member-A",
      fulfillmentStatus: "FULFILLED",
      reward: { programId: "program-A" },
    });
    expect(history.json().data.items).toEqual([]);
  });

  it("returns immutable redemption snapshots before current reward names", async () => {
    findMany.mockResolvedValueOnce([{
      id: "redemption-1",
      rewardId: "reward-1",
      pointTypeId: "p-type",
      pointsSpent: 10,
      fulfillmentStatus: "FULFILLED",
      redeemedAt: new Date("2026-12-01T00:00:00.000Z"),
      fulfilledAt: new Date("2026-12-02T00:00:00.000Z"),
      cancelledAt: null,
      payments: [],
      documentNumber: "RDM-1",
      cashValueMinor: 1000n,
      currency: "VND",
      receiptAt: new Date("2026-12-02T00:00:00.000Z"),
      metadata: { rewardName: "Original reward name", rewardType: "VOUCHER", faceValueMinor: 500, deliveryInstructions: "Original instructions" },
      pointType: { code: "P", name: "P-credit", unitLabel: "P" },
      reward: { name: "Renamed reward", description: "Current description" },
    }]);
    count.mockResolvedValueOnce(1);

    const response = await app.inject({ method: "GET", url: "/members/me/reward-redemptions?view=history" });
    expect(response.statusCode).toBe(200);
    expect(response.json().data.items[0].reward).toEqual({
      name: "Original reward name",
      description: "Current description",
      rewardType: "VOUCHER",
      faceValueMinor: 500,
      deliveryInstructions: "Original instructions",
    });
    expect(response.json().data.items[0].cashValueMinor).toBe(1000);
  });
});
