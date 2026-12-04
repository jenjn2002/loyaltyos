import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import i18n from "../lib/i18n";
import Rewards from "../pages/rewards";

const redeemed = (index: number) => ({
  id: `redemption-${index}`,
  rewardId: `reward-${index}`,
  pointTypeId: "p",
  pointsSpent: 10,
  fulfillmentStatus: "PENDING",
  redeemedAt: "2026-11-01T12:00:00.000Z",
  fulfilledAt: null,
  cancelledAt: null,
  payments: [],
  documentNumber: null,
  cashValueMinor: null,
  currency: null,
  receiptAt: index === 11 ? "2026-12-01T17:00:00.000Z" : null,
  metadata: null,
  pointType: { code: "P", name: "P-credit", unitLabel: "P" },
  reward: { name: `Reward ${index}`, description: null },
});

beforeEach(async () => {
  await i18n.changeLanguage("en-US");
  localStorage.removeItem("loyaltyos-wishlist");
});
afterEach(() => {
  cleanup();
  localStorage.removeItem("loyaltyos-wishlist");
  vi.unstubAllGlobals();
});

it("shows the company receipt day and clamps after using the last row on a later page", async () => {
  let pending = Array.from({ length: 11 }, (_, index) => redeemed(index + 1));
  let pageTwoReads = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname.endsWith("/members/me/reward-redemptions") && init?.method !== "POST") {
      const page = Number(url.searchParams.get("page") ?? 1);
      if (page === 2) pageTwoReads += 1;
      const items = pending.slice((page - 1) * 10, page * 10);
      return Response.json({ data: { items, total: pending.length, page, pageSize: 10, totalPages: Math.ceil(pending.length / 10) } });
    }
    if (url.pathname.endsWith("/members/me/reward-redemptions/redemption-11/use")) {
      pending = pending.filter((item) => item.id !== "redemption-11");
      return Response.json({ data: { id: "redemption-11", used: true } });
    }
    if (url.pathname.endsWith("/credit-policy")) return Response.json({ data: { policy: { announcement: null, yearlyGiveCapP: null, yearlyGiveCapR: null, minimumCashCredits: null, redemptionCycleMonths: 1, updatedAt: null }, creditValue: null, schedule: { receiptDate: null } } });
    if (url.pathname.endsWith("/rewards/categories")) return Response.json({ data: [] });
    if (url.pathname.endsWith("/rewards")) return Response.json({ data: { items: [], total: 0, page: 1, pageSize: 24, totalPages: 0 } });
    return Response.json({ data: {} });
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}><MemoryRouter initialEntries={["/rewards?section=history"]}><Rewards /></MemoryRouter></I18nextProvider>
    </QueryClientProvider>,
  );

  fireEvent.click(await screen.findByRole("button", { name: /next/i }));
  expect(await screen.findByText("Reward 11")).toBeInTheDocument();
  const expectedReceiptDate = new Date("2026-12-01T17:00:00.000Z").toLocaleDateString(undefined, { timeZone: "Asia/Ho_Chi_Minh" });
  expect(screen.getByText(`Receipt date: ${expectedReceiptDate}`)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Mark as used" }));
  await waitFor(() => expect(pageTwoReads).toBeGreaterThan(1));
  expect(await screen.findByText("Reward 10")).toBeInTheDocument();
  expect(screen.queryByText("You have not redeemed any rewards yet.")).toBeNull();
  expect(pending).toHaveLength(10);
  expect(screen.queryByText("Reward 11")).toBeNull();
  client.clear();
});
