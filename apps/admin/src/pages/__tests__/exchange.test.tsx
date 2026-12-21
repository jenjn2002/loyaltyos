// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { capabilities } = vi.hoisted(() => ({ capabilities: new Set<string>() }));
vi.mock("@/lib/api-client", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/api-client")>(),
  restoreAdminSession: async () => true,
}));
vi.mock("@/lib/admin-permissions", () => ({ useAdminPermissions: () => ({ isPending: false, can: (key: string) => capabilities.has(key) }) }));
vi.mock("@/lib/ui-text", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/ui-text")>(), ui: (text: string) => text }));
vi.mock("@/components/layout/app-layout", () => ({ AppLayout: () => <Outlet /> }));
vi.mock("@/components/ui/auto-field-help", () => ({ AutoFieldHelp: () => null }));
vi.mock("@/pages/dashboard", () => ({ DashboardPage: () => <p>Dashboard</p> }));
vi.mock("@/pages/rewards/rewards-hub", () => ({ RewardsHubPage: () => <p>Rewards and vouchers</p> }));
vi.mock("@/pages/campaigns-list", () => ({ CampaignsListPage: () => <p>Campaign operations</p> }));
vi.mock("@/pages/event-definitions", () => ({ EventDefinitionsPage: () => <h1>Trigger schedules</h1> }));
import { App } from "@/App";
function CurrentPath() { return <output data-testid="path">{useLocation().pathname}</output>; }
function open(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><App /><CurrentPath /></MemoryRouter></QueryClientProvider>);
  return client;
}
afterEach(cleanup);
beforeEach(() => { capabilities.clear(); capabilities.add("dashboard.view"); capabilities.add("reward.view"); });
it.each(["/credits/exchange", "/rewards/exchange-history", "/credits/exchange?request=legacy-id"])("redirects retired exchange route %s into Rewards", async path => {
  const client = open(path);
  expect(await screen.findByText("Rewards and vouchers")).toBeTruthy();
  expect(screen.getByTestId("path").textContent).toBe("/rewards");
  client.clear();
});
it.each(["/approvals", "/approvals?request=legacy-approval", "/workflows", "/projects", "/customization", "/coalition", "/coalition/transactions", "/coalition/members", "/giftcards", "/giftcards/batches/new", "/giftcards/terms"])("keeps retired module %s inaccessible", async path => {
  const client = open(path);
  expect(await screen.findByText("Dashboard")).toBeTruthy();
  expect(screen.getByTestId("path").textContent).toBe("/");
  client.clear();
});
it.each(["/", "/event-definitions"])("lets an event-only manager reach schedules from %s", async path => {
  capabilities.clear(); capabilities.add("event.manage");
  const client = open(path);
  expect(await screen.findByRole("heading", { name: "Trigger schedules" })).toBeTruthy();
  expect(screen.getByTestId("path").textContent).toBe("/campaigns");
  expect(screen.queryByText("Campaign operations")).toBeNull();
  client.clear();
});
it("keeps campaign creation denied for an event-only manager", async () => {
  capabilities.clear(); capabilities.add("event.manage");
  const client = open("/campaigns/new");
  expect((await screen.findByRole("alert")).textContent).toContain("You do not have permission");
  client.clear();
});
