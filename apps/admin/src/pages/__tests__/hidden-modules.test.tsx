// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ fetchApi, fetchApiCsv: vi.fn() }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }) }));
vi.mock("@/components/dashboard-actions", () => ({ DashboardActions: () => null }));
import { DataExportPage } from "../data-export";
import { DashboardPage } from "../dashboard";
let client: QueryClient;
afterEach(() => { cleanup(); client?.clear(); fetchApi.mockReset(); localStorage.clear(); });
function open(page: JSX.Element) { client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>); }
it("omits legacy datasets from the export selector without changing the server contract", async () => {
  fetchApi.mockResolvedValue({ datasets: [
    { key: "members", label: "Members", description: "Profiles", fields: [{ key: "memberId", label: "Member ID" }] },
    { key: "coalition_transactions", label: "Coalition transactions", fields: [] },
    { key: "gift_card_batches", label: "Gift card batches", fields: [] },
    { key: "point_exchange_requests", label: "Legacy exchange requests", fields: [] },
  ] });
  open(<DataExportPage />);
  expect(await screen.findByRole("option", { name: "Members" })).toBeTruthy();
  expect(screen.queryByRole("option", { name: /Coalition|Gift card|Legacy exchange/ })).toBeNull();
});
it("hides saved legacy dashboard widgets while preserving active ones", async () => {
  fetchApi.mockImplementation(async (path: string) => {
    if (path === "/admin/me") return { id: "admin-1", capabilities: { "giftcard.view": true } };
    if (path === "/admin/dashboard-layout") return { widgets: [
      { id: "active", metric: "activeMembers", title: "Current employees" },
      { id: "legacy", metric: "giftCardsActive", title: "Old gift card widget" },
      { id: "legacy-exchange", metric: "pointExchanged", title: "Old exchange widget" },
    ], order: [] };
    if (path.startsWith("/stats/dashboard?")) return { activeMembers: 5, totalPointsIssued: 0, totalPointsRedeemed: 0, redemptionRatio: 0, recentTransactions: 0 };
    throw Error(`Unexpected request: ${path}`);
  });
  open(<DashboardPage />);
  expect(await screen.findByText("Current employees")).toBeTruthy();
  expect(screen.queryByText("Old gift card widget")).toBeNull();expect(screen.queryByText("Old exchange widget")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Customize dashboard" }));
  expect(screen.queryByRole("option", { name: /gift card|Legacy exchanges/i })).toBeNull();
  expect(fetchApi.mock.calls.some(([path]) => String(path).includes("/giftcards/"))).toBe(false);
});
