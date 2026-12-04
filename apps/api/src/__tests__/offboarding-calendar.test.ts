import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    program: { findMany: vi.fn() },
    member: { findMany: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
  audit: vi.fn(),
  sendTrigger: vi.fn(),
  createWorker: vi.fn(),
  wallet: {
    expire: vi.fn(),
    expiringNotices: vi.fn(),
    markExpiryNoticeSent: vi.fn(),
    clearMemberWithTransaction: vi.fn(),
  },
}));

vi.mock("../db.js", () => ({ prisma: mocks.prisma }));
vi.mock("../lib/audit.js", () => ({ audit: mocks.audit }));
vi.mock("../lib/notifications-setup.js", () => ({ notificationsService: { sendTrigger: mocks.sendTrigger } }));
vi.mock("../lib/queue.js", () => ({ createWorker: mocks.createWorker }));
vi.mock("../lib/wallets.js", () => ({ walletService: mocks.wallet }));

import { startCreditExpiryWorker } from "../workers/credits.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prisma.program.findMany.mockResolvedValue([{ id: "program-1", defaultLocale: "vi-VN" }]);
  mocks.prisma.member.findMany.mockResolvedValue([]);
  mocks.prisma.member.findFirst.mockResolvedValue(null);
  mocks.wallet.expire.mockResolvedValue(undefined);
  mocks.wallet.expiringNotices.mockResolvedValue([
    {
      memberId: "member-1",
      amount: 10,
      pointType: { name: "P-credit" },
      expiresAt: new Date("2026-10-10T00:00:00.000Z"),
      days: 5,
      warningDays: 15,
      lotId: "lot-1",
      member: { email: "member@example.test", locale: null },
    },
  ]);
  mocks.sendTrigger.mockResolvedValue([]);
  mocks.wallet.markExpiryNoticeSent.mockResolvedValue(undefined);
});

describe("offboarding Vietnam business date",()=>{
  it("processes the previous Vietnam working day during the next Vietnam day",async()=>{
    vi.useFakeTimers();vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z")); // 02:00 Dec3 in Vietnam
    const member={id:"member-1",lastWorkingDay:new Date("2026-12-02T00:00:00.000Z"),offboardingReason:"Employment ended"};
    mocks.wallet.expiringNotices.mockResolvedValue([]);
    mocks.prisma.member.findMany.mockImplementation(async(args:any)=>member.lastWorkingDay<args.where.lastWorkingDay.lt?[{id:member.id}]:[]);
    mocks.prisma.member.findFirst.mockImplementation(async(args:any)=>member.lastWorkingDay<args.where.lastWorkingDay.lt?member:null);
    mocks.prisma.$transaction.mockImplementation(async(fn:any)=>fn(mocks.prisma));
    mocks.wallet.clearMemberWithTransaction.mockResolvedValue([{id:"clearance-1"}]);
    mocks.audit.mockResolvedValue(undefined);
    try{
      startCreditExpiryWorker();const worker=mocks.createWorker.mock.calls[0]![1] as ()=>Promise<void>;
      await worker();
      expect(mocks.wallet.clearMemberWithTransaction).toHaveBeenCalledTimes(1);
    }finally{vi.useRealTimers();}
  });
});
