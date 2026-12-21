// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CreditsManagementPage } from "../credits-management";

const { fetchApi, configuredProgramId } = vi.hoisted(() => ({ fetchApi: vi.fn(), configuredProgramId: vi.fn(() => "program-test") }));
vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/api-client", () => ({ fetchApi, configuredProgramId }));

const pointType = { id: "pt", code: "P", name: "P-credit", unitLabel: "P-credit", color: null, isActive: true, archivedAt: null, bankEnabled: true, exchangeable: false, cashEligible: false, expiryMode: "PER_GRANT", expiryOptionsDays: [365] };
const openCycle = { id: "cycle-test", pointTypeId: "pt", startsAt: "2026-10-01T10:00:00.000Z", endsAt: "2099-01-01T10:00:00.000Z", createdAt: "2026-10-01T10:00:00.000Z", status: "OPEN", opening: 100, allocated: 35, closing: 0, clearedAt: null, clearReason: null, clearBankOnClose: true, repeatIntervalMonths: 0, repeatTimezone: "Asia/Ho_Chi_Minh", note: "Keep this cycle history", pointType: { code: "P", name: "P-credit", unitLabel: "P-credit" } };
const closedCycle = { ...openCycle, status: "CLEARED", closing: 65, clearedAt: "2026-11-01T10:00:00.000Z", clearReason: "Cycle end" };
const cycleDetail = { ...closedCycle, pointType: { id: "pt", code: "P", name: "P-credit", unitLabel: "P-credit" }, transactions: { items: [{ id: "bank-seed", pointTypeId: "pt", amount: -35, balanceAfter: 65, type: "SEED", reason: "P-credit allocation", actorId: "admin", cycleId: "cycle-test", createdAt: "2026-10-15T10:00:00.000Z", pointType: { id: "pt", code: "P", name: "P-credit", unitLabel: "P-credit" }, cycle: { id: "cycle-test", startsAt: openCycle.startsAt, endsAt: openCycle.endsAt, status: "CLEARED" } }], total: 1, page: 1, pageSize: 25, totalPages: 1 } };
let cycles: Array<Omit<typeof openCycle, "clearedAt" | "clearReason"> & { clearedAt: string | null; clearReason: string | null }>;
let client: QueryClient;

function renderPage() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><CreditsManagementPage section="banks" /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  fetchApi.mockReset();
  cycles = [openCycle];
  fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === "/admin/me") return { id: "admin", capabilities: { "bank.view": true, "bank.manage": true, "point_type.view": true } };
    if (path === "/admin/point-types") return [pointType];
    if (path === "/admin/credits/bank") return [{ pointTypeId: "pt", code: "P", name: "P-credit", color: null, balance: 65 }];
    if (path === "/admin/credits/bank/cycles" && !options) return cycles;
    if (path.startsWith("/admin/credits/bank/cycles/cycle-test?")) return cycleDetail;
    if (path === "/admin/credits/bank/cycles/open" && options?.method === "POST") return openCycle;
    if (path === "/admin/credits/bank/cycles/cycle-test/clear" && options?.method === "POST") {
      cycles = [closedCycle];
      return closedCycle;
    }
    return [];
  });
  renderPage();
});

afterEach(() => { cleanup(); client.clear(); vi.restoreAllMocks(); });

it("keeps cycle history read-only and shows its existing transaction details", async () => {
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Cycle history" }), { button: 0, ctrlKey: false });
  expect(await screen.findByRole("button", { name: "View details" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /edit cycle/i })).toBeNull();
  expect(screen.queryByRole("checkbox", { name: /clear bank when cycle closes/i })).toBeNull();
  expect(screen.getByText(/OPEN · Clear bank when cycle closes/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  expect(await screen.findByText(/Reason: P-credit allocation/)).toBeTruthy();
  expect(screen.getByText(/Keep this cycle history/)).toBeTruthy();
});

it("creates cycles with mandatory clearing and closes them while preserving history", async () => {
  const createCycle = await screen.findByRole("button", { name: "Create cycle" });
  await waitFor(() => expect((createCycle as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(createCycle);
  await waitFor(() => {
    const call = fetchApi.mock.calls.find(([path, options]) => path === "/admin/credits/bank/cycles/open" && options?.method === "POST");
    expect(call).toBeTruthy();
    expect(JSON.parse((call?.[1] as RequestInit).body as string)).toEqual({ pointTypeId: "pt", clearBankOnClose: true, repeatIntervalMonths: 0, automaticFund: 0 });
  });

  fireEvent.mouseDown(screen.getByRole("tab", { name: "Cycle history" }), { button: 0, ctrlKey: false });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.spyOn(window, "prompt").mockReturnValue("Cycle end");
  fireEvent.click(screen.getByRole("button", { name: "Close cycle" }));
  await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/credits/bank/cycles/cycle-test/clear", expect.objectContaining({ method: "POST", body: JSON.stringify({ reason: "Cycle end" }) })));
  expect(await screen.findByText(/CLEARED · Clear bank when cycle closes/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  expect(await screen.findByText(/Reason: P-credit allocation/)).toBeTruthy();
  expect(screen.getByText(/Keep this cycle history/)).toBeTruthy();
});


it.each([1,3,6,12])("hides manual end time and omits it for a repeating %s-month cycle", async months => {
  await screen.findByRole("button", { name: "Create cycle" });
  fireEvent.change(screen.getByLabelText("Starts at"), { target: { value: "2099-01-31T09:10:11" } });
  fireEvent.change(screen.getByLabelText("Ends at"), { target: { value: "2099-12-31T09:10:11" } });
  fireEvent.change(screen.getByLabelText("Repeat cycle"), { target: { value: String(months) } });
  expect(screen.queryByLabelText("Ends at")).toBeNull();
  expect(screen.getByText(/The end time is calculated automatically/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Create cycle" }));
  await waitFor(() => {
    const call=fetchApi.mock.calls.find(([path,options])=>path==="/admin/credits/bank/cycles/open"&&options?.method==="POST");
    const body=JSON.parse((call?.[1] as RequestInit).body as string);
    expect(body).toMatchObject({startsAt:"2099-01-31T02:10:11.000Z",repeatIntervalMonths:months});
    expect(body.endsAt).toBeUndefined();
  });
});
it("restores manual end entry when switching back to a non-repeating cycle", async () => {
  await screen.findByRole("button", { name: "Create cycle" });
  fireEvent.change(screen.getByLabelText("Starts at"), { target: { value: "2099-01-31T09:10:11" } });
  fireEvent.change(screen.getByLabelText("Ends at"), { target: { value: "2099-02-15T18:20:30" } });
  const repeat=screen.getByLabelText("Repeat cycle");
  fireEvent.change(repeat,{target:{value:"1"}});
  expect(screen.queryByLabelText("Ends at")).toBeNull();
  fireEvent.change(repeat,{target:{value:"0"}});
  expect((screen.getByLabelText("Ends at") as HTMLInputElement).value.replace(/\.000$/, "")).toBe("2099-02-15T18:20:30");
  fireEvent.click(screen.getByRole("button",{name:"Create cycle"}));
  await waitFor(()=>{
    const call=fetchApi.mock.calls.find(([path,options])=>path==="/admin/credits/bank/cycles/open"&&options?.method==="POST");
    expect(JSON.parse((call?.[1] as RequestInit).body as string)).toMatchObject({startsAt:"2099-01-31T02:10:11.000Z",endsAt:"2099-02-15T11:20:30.000Z",repeatIntervalMonths:0});
  });
});
