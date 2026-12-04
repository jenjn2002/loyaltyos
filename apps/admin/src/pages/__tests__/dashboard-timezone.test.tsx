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

afterEach(() => { cleanup(); fetchApi.mockReset(); });

it("queries dashboard activity using Vietnam calendar-day bounds", async () => {
  fetchApi.mockImplementation(async (path: string) => {
    if (path === "/admin/me") return { id: "admin-1", capabilities: {} };
    if (path === "/admin/dashboard-layout") return { widgets: [], order: [] };
    if (path.startsWith("/stats/dashboard?")) return {
      activeMembers: 0,
      inactiveMembers: 0,
      newMembersLast30Days: 0,
      totalPointsIssued: 0,
      totalPointsRedeemed: 0,
      redemptionRatio: 0,
      recentTransactions: 0,
      recognitionVolume: 0,
      recognitionCount: 0,
      currentPointBalance: 0,
      pointBanks: [],
      pointTypeMetrics: [],
      recognitionOverTime: [],
      topRewards: [],
    };
    throw new Error(`Unexpected request: ${path}`);
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-11-02" } });
  fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-11-02" } });

  await waitFor(() => {
    const request = fetchApi.mock.calls.map(([path]) => String(path)).find((path) => {
      if (!path.startsWith("/stats/dashboard?")) return false;
      const params = new URLSearchParams(path.split("?")[1]);
      return params.get("from") === "2026-11-01T17:00:00.000Z" && params.get("to") === "2026-11-02T16:59:59.999Z";
    });
    expect(request).toBeTruthy();
    const params = new URLSearchParams(request!.split("?")[1]);
    expect(params.get("to")).toBe("2026-11-02T16:59:59.999Z");
    expect(params.get("timeZone")).toBe("Asia/Ho_Chi_Minh");
  });
  client.clear();
});
