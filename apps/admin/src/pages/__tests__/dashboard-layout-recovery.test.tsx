// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }) }));
vi.mock("@/components/dashboard-actions", () => ({ DashboardActions: () => null }));
import { DashboardPage } from "../dashboard";
afterEach(()=>{cleanup();fetchApi.mockReset();localStorage.clear();});

it("blocks layout writes after a failed load and preserves saved widgets after retry", async () => {
  let layoutReads = 0;
  const savedWidget = { id: "existing", metric: "activeMembers", title: "Saved team count" };
  fetchApi.mockImplementation(async (path: string, options?: { method?: string; body?: string }) => {
    if (path === "/admin/me") return { id: "admin-1", capabilities: {} };
    if (path === "/admin/dashboard-layout" && options?.method === "PATCH") return JSON.parse(options.body ?? "{}");
    if (path === "/admin/dashboard-layout") {
      layoutReads += 1;
      if (layoutReads === 1) throw new Error("offline");
      return { widgets: [savedWidget], order: [] };
    }
    return { activeMembers: 0, inactiveMembers: 0, newMembersLast30Days: 0, totalPointsIssued: 0, totalPointsRedeemed: 0, redemptionRatio: 0, recentTransactions: 0 };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Dashboard layout could not be loaded. Retry before editing your layout.")).toBeTruthy();
  const customize = screen.getByRole("button", { name: "Customize dashboard" }) as HTMLButtonElement;
  expect(customize.disabled).toBe(true);
  expect(fetchApi.mock.calls.some(([, options]) => options?.method === "PATCH")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(()=>expect(customize.disabled).toBe(false));
  fireEvent.click(customize);
  fireEvent.click(screen.getByRole("button", { name: "Add widget" }));
  await waitFor(()=>{
    const write = fetchApi.mock.calls.find(([, options]) => options?.method === "PATCH");
    expect(write).toBeTruthy();
    expect(JSON.parse(write?.[1].body ?? "{}").widgets[0]).toEqual(savedWidget);
  });
  client.clear();
});
