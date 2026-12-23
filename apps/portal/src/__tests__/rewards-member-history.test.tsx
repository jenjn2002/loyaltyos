import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import i18n from "../lib/i18n";
import Rewards from "../pages/rewards";

function redemption(id: string, status: "PENDING" | "FULFILLED" | "CANCELLED", name: string) {
  return {
    id,
    rewardId: `reward-${id}`,
    pointTypeId: "p-type",
    pointsSpent: 10,
    fulfillmentStatus: status,
    redeemedAt: "2026-11-01T12:00:00.000Z",
    fulfilledAt: status === "FULFILLED" ? "2026-11-02T12:00:00.000Z" : null,
    cancelledAt: status === "CANCELLED" ? "2026-11-02T12:00:00.000Z" : null,
    payments: [{ amount: 10, pointType: { code: "P", name: "P-credit", unitLabel: "P" } }],
    documentNumber: `RDM-${id}`,
    cashValueMinor: status === "FULFILLED" ? 1000 : null,
    currency: status === "FULFILLED" ? "VND" : null,
    receiptAt: "2026-11-02T12:00:00.000Z",
    reward: { name, description: null, rewardType: "VOUCHER" },
  };
}

beforeEach(async () => {
  await i18n.changeLanguage("en-US");
  localStorage.removeItem("loyaltyos-wishlist");
});

afterEach(() => {
  cleanup();
  localStorage.removeItem("loyaltyos-wishlist");
  vi.unstubAllGlobals();
});

it("keeps history separate from active rewards and offers read-only used/cancelled records", async () => {
  const requests: URL[] = [];
  const activeReward = redemption("active-1", "PENDING", "Current active reward");
  const usedReward = {
    ...redemption("used-1", "FULFILLED", "Original reward name"),
    reward: { name: "Original reward name", description: null, rewardType: "VOUCHER", faceValueMinor: 500, deliveryInstructions: "Collected at reception" },
  };
  const cancelledReward = redemption("cancelled-1", "CANCELLED", "Cancelled reward");

  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname.endsWith("/members/me/reward-redemptions") && init?.method !== "POST") {
      requests.push(url);
      const view = url.searchParams.get("view") ?? "active";
      const status = url.searchParams.get("status");
      const available = view === "history" ? [usedReward, cancelledReward] : [activeReward];
      const items = status ? available.filter((item) => item.fulfillmentStatus === status) : available;
      const page = Number(url.searchParams.get("page") ?? 1);
      return Response.json({ data: { items, total: items.length, page, pageSize: 10, totalPages: Math.ceil(items.length / 10) } });
    }
    if (url.pathname.endsWith("/credit-policy")) return Response.json({ data: { policy: { announcement: null, yearlyGiveCapP: null, yearlyGiveCapR: null, maximumCashCredits: null, redemptionCycleMonths: 1, updatedAt: null }, creditValue: null, schedule: { receiptDate: null } } });
    if (url.pathname.endsWith("/rewards/categories")) return Response.json({ data: [] });
    if (url.pathname.endsWith("/rewards")) return Response.json({ data: { items: [], total: 0, page: 1, pageSize: 24, totalPages: 0 } });
    return Response.json({ data: {} });
  }));

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}><MemoryRouter initialEntries={["/rewards"]}><Rewards /></MemoryRouter></I18nextProvider>
    </QueryClientProvider>,
  );

  expect(screen.getByRole("region", { name: "My redeemed rewards" })).toBeVisible();
  expect(screen.getByRole("button", { name: "History" })).toBeVisible();
  expect(await screen.findByText("Current active reward")).toBeInTheDocument();
  expect(requests[0]?.searchParams.get("view")).toBe("active");
  expect(screen.getByRole("button", { name: "Mark as used" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "History" }));
  expect(await screen.findByText("Original reward name")).toBeInTheDocument();
  expect(await screen.findByText("Cancelled reward")).toBeInTheDocument();
  expect(screen.getByText("Collected at reception")).toBeInTheDocument();
  expect(screen.getByText(/Reward value: 5 VND/)).toBeInTheDocument();
  expect(screen.getAllByText("Used").length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByText("Cancelled").length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByRole("button", { name: "Mark as used" })).toBeNull();
  await waitFor(() => expect(requests.some((url) => url.searchParams.get("view") === "history" && !url.searchParams.has("status"))).toBe(true));

  fireEvent.change(screen.getByRole("combobox", { name: "History status" }), { target: { value: "FULFILLED" } });
  await waitFor(() => expect(requests.some((url) => url.searchParams.get("view") === "history" && url.searchParams.get("status") === "FULFILLED")).toBe(true));
  expect(await screen.findByText("Original reward name")).toBeInTheDocument();
  expect(screen.queryByText("Cancelled reward")).toBeNull();
  client.clear();
});

it("explains the stopped schedule and disables Use while awaiting an Admin decision",async()=>{
 const held={...redemption("held","PENDING","Held gift"),receiptSchedule:{status:"STOPPED"},receiptDecision:null};
 vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL)=>{const url=new URL(String(input),window.location.origin);if(url.pathname.endsWith("/members/me/reward-redemptions"))return Response.json({data:{items:[held],total:1,page:1,pageSize:10,totalPages:1}});if(url.pathname.endsWith("/credit-policy"))return Response.json({data:{policy:{announcement:null,redemptionCycleMonths:0,maximumCashCredits:null},creditValue:null,schedule:{receiptDate:null,stopped:true}}});if(url.pathname.endsWith("/rewards/categories"))return Response.json({data:[]});return Response.json({data:{items:[],total:0,page:1,pageSize:24,totalPages:0}});}));
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><I18nextProvider i18n={i18n}><MemoryRouter><Rewards/></MemoryRouter></I18nextProvider></QueryClientProvider>);
 await screen.findByText("Held gift");expect(screen.getByText("This receipt schedule was stopped. HR will confirm delivery or cancel and refund your credits.")).toBeInTheDocument();expect(screen.getByRole("button",{name:"Mark as used"})).toBeDisabled();client.clear();
});
