// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReceiptScheduleManager } from "../receipt-schedule-manager";
const { fetchApi, caps } = vi.hoisted(() => ({ fetchApi: vi.fn(), caps: new Set<string>() }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminCapability: (key: string) => caps.has(key) }));
const schedule = {
  id: "s1",
  firstReceiptDate: "2099-01-31",
  repeatIntervalMonths: 1,
  status: "ACTIVE",
  nextDates: ["2099-01-31", "2099-02-28"],
  stopReason: null,
  pendingDecisions: 1,
};
const row = {
  id: "redemption",
  documentNumber: "RDM-1",
  rewardName: "Team gift",
  member: { firstName: "Test", lastName: "Member", email: "member@example.test" },
  pointsSpent: 70,
  receiptAt: "2099-01-30T17:00:00.000Z",
  redeemedAt: "2026-12-23T00:00:00.000Z",
  fulfillmentStatus: "PENDING",
  receiptDecision: null,
  refundLots: [
    {
      key: "p:0",
      code: "P",
      amount: 30,
      originalExpiresAt: "2020-01-01T00:00:00.000Z",
      needsNewExpiry: true,
    },
    {
      key: "p:1",
      code: "P",
      amount: 20,
      originalExpiresAt: "2099-01-01T00:00:00.000Z",
      needsNewExpiry: false,
    },
    { key: "r:0", code: "R", amount: 20, originalExpiresAt: null, needsNewExpiry: false },
  ],
};
let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReceiptScheduleManager />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  caps.clear();
  ["point_type.manage", "reward.view", "reward.manage", "wallet.adjust"].forEach((cap) =>
    caps.add(cap),
  );
  fetchApi.mockReset();
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.clearAllMocks();
});
it("previews month-end dates and retries schedule creation with the same request key", async () => {
  let attempts = 0,
    created = false;
  fetchApi.mockImplementation(async (_path: string, options?: RequestInit) => {
    if (options?.method === "POST") {
      attempts++;
      if (attempts === 1) throw new Error("Response lost");
      created = true;
      return schedule;
    }
    return {
      items: created ? [schedule] : [],
      activeScheduleId: created ? "s1" : null,
      page: 1,
      totalPages: 1,
      total: created ? 1 : 0,
    };
  });
  show();
  await screen.findByText("No receipt schedules yet.");
  fireEvent.change(screen.getByLabelText("Redemption starts on"), {
    target: { value: "2099-01-31" },
  });
  fireEvent.change(screen.getByLabelText("Receipt day of month"),{target:{value:"31"}});
  expect(screen.getByText("Feb 28, 2099")).toBeTruthy();
  expect(screen.getAllByText(/Mar 31, 2099/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Create receipt schedule" }));
  await screen.findByText("Response lost");
  fireEvent.click(screen.getByRole("button", { name: "Create receipt schedule" }));
  await screen.findByText("Receipt schedule created.");
  const posts = fetchApi.mock.calls
    .filter(([, options]) => options?.method === "POST")
    .map(([, options]) => JSON.parse(options.body));
  expect(posts).toHaveLength(2);
  expect(posts[0].requestKey).toBe(posts[1].requestKey);
  expect(posts[0]).toMatchObject({ startsOn: "2099-01-31", repeatIntervalMonths: 1,receiptMonth:1,receiptDay:31,endsOn:null });
});
it("stops a schedule and requires a new date only for the expired refund batch", async () => {
  let stopped = false,
    refunded = false;
  fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path.endsWith("/stop") && options?.method === "POST") {
      stopped = true;
      return { ...schedule, status: "STOPPED" };
    }
    if (path.endsWith("/cancel") && options?.method === "POST") {
      refunded = true;
      return { id: "redemption" };
    }
    if (path.includes("/redemptions?"))
      return { items: refunded ? [] : [row], page: 1, totalPages: 1, total: refunded ? 0 : 1 };
    return {
      items: [{ ...schedule, status: stopped ? "STOPPED" : "ACTIVE" }],
      activeScheduleId: stopped ? null : "s1",
      page: 1,
      totalPages: 1,
      total: 1,
    };
  });
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Stop schedule" }));
  let dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Reason"), { target: { value: "Stop company cycle" } });
  fireEvent.click(dialog.getByRole("button", { name: "Confirm stop" }));
  await screen.findByText("Stopped schedule redemptions");
  fireEvent.click(screen.getByRole("button", { name: "Cancel and refund" }));
  dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Reason"), { target: { value: "Refund cancelled gift" } });
  expect(
    (dialog.getByRole("button", { name: "Confirm decision" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(dialog.getAllByLabelText("New expiry for expired P-credit")).toHaveLength(1);
  fireEvent.change(dialog.getByLabelText("New expiry for expired P-credit"), {
    target: { value: "2099-12-31" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Confirm decision" }));
  await waitFor(() =>
    expect(fetchApi.mock.calls.some(([path]) => path.endsWith("/cancel"))).toBe(true),
  );
  const call = fetchApi.mock.calls.find(([path]) => path.endsWith("/cancel"))!;
  expect(JSON.parse(call[1].body)).toEqual({
    reason: "Refund cancelled gift",
    expiryOverrides: [{ key: "p:0", expiresOn: "2099-12-31" }],
  });
});
it("hides schedule and refund mutations from view-only users", async () => {
  caps.clear();
  caps.add("reward.view");
  fetchApi.mockResolvedValue({
    items: [{ ...schedule, status: "STOPPED" }],
    page: 1,
    totalPages: 1,
    total: 1,
  });
  show();
  await screen.findByRole("button", { name: "Review redemptions (1)" });
  expect(screen.queryByRole("button", { name: "Create receipt schedule" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Stop schedule" })).toBeNull();
});

it("uses ordinal month selectors and shows one receipt for each quarterly cycle",async()=>{
 fetchApi.mockResolvedValue({items:[],activeScheduleId:null,page:1,totalPages:1,total:0});show();await screen.findByText("No receipt schedules yet.");
 fireEvent.change(screen.getByLabelText("Redemption starts on"),{target:{value:"2099-01-01"}});fireEvent.change(screen.getByLabelText("Repeat receipt schedule"),{target:{value:"3"}});
 const month=screen.getByLabelText("Month within each cycle");expect(within(month).getAllByRole("option").map(option=>option.textContent)).toEqual(["Month 1","Month 2","Month 3"]);
 fireEvent.change(month,{target:{value:"3"}});fireEvent.change(screen.getByLabelText("Receipt day of month"),{target:{value:"25"}});
 expect(screen.getByText("Mar 25, 2099")).toBeTruthy();expect(screen.getByText("Jun 25, 2099")).toBeTruthy();expect(screen.queryByText("Jan 25, 2099")).toBeNull();
 fireEvent.change(screen.getByLabelText("Repeat receipt schedule"),{target:{value:"1"}});expect(screen.queryByLabelText("Month within each cycle")).toBeNull();
});
it("sets a one-time receipt to the end date and keeps start/end validation visible",async()=>{
 fetchApi.mockResolvedValue({items:[],activeScheduleId:null,page:1,totalPages:1,total:0});show();await screen.findByText("No receipt schedules yet.");
 fireEvent.change(screen.getByLabelText("Redemption starts on"),{target:{value:"2099-12-01"}});fireEvent.change(screen.getByLabelText("Repeat receipt schedule"),{target:{value:"0"}});
 expect(screen.queryByLabelText("Receipt day of month")).toBeNull();expect(screen.queryByLabelText("Month within each cycle")).toBeNull();
 fireEvent.change(screen.getByLabelText("Redemption ends on"),{target:{value:"2099-11-30"}});expect((screen.getByRole("button",{name:"Create receipt schedule"})as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText("Redemption ends on"),{target:{value:"2099-12-31"}});expect(screen.getAllByText(/Dec 31, 2099/).length).toBeGreaterThan(0);
 fireEvent.click(screen.getByRole("button",{name:"Create receipt schedule"}));await waitFor(()=>expect(fetchApi.mock.calls.some(([,options])=>options?.method==="POST")).toBe(true));
 const call=fetchApi.mock.calls.find(([,options])=>options?.method==="POST")!;expect(JSON.parse(call[1].body)).toMatchObject({startsOn:"2099-12-01",endsOn:"2099-12-31",repeatIntervalMonths:0,receiptMonth:null,receiptDay:null});
});
