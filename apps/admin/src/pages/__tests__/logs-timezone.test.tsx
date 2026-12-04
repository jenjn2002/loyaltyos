// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LogsPage } from "../logs";
vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "vi-VN" } }) }));
const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
afterEach(cleanup);
it("shows audit timestamps and date filters in Vietnam time while retaining raw UTC values", async () => {
  fetchApi.mockImplementation(async (path: string) => {
    if (path.startsWith("/admin/logs/filters")) return { features: [] };
    if (path === "/admin/logs/integrity") return { checkedAt: "2026-10-30T09:10:30.000Z", ok: true, audit: { checked: 1, legacyUnverifiable: 0, invalidIds: [], ok: true }, ledger: { checkedTransactions: 1, checkedHashes: 1, legacyUnhashed: 0, hashIssues: [], walletIssues: [], checkedWallets: 1, bankIssues: [], checkedBankTransactions: 1, checkedBankHashes: 1, legacyBankUnhashed: 0, bankHashIssues: [], checkedBanks: 1, ok: true } };
    return { total: 1, page: 1, pageSize: 25, totalPages: 1, items: [{ id: "log-1", actorType: "ADMIN_USER", actorId: "admin", action: "CONFIG_CHANGE", entityType: "point_bank_cycle", entityId: "cycle", targetLabel: "R-credit cycle", reason: null, createdAt: "2026-10-30T10:20:30.000Z", actor: { type: "ADMIN_USER", id: "admin", name: "Admin", email: null }, diff: { endsAt: "2026-10-30T09:10:00.000Z", previousEndsAt: "2026-10-30T23:59:59.999Z", startsAt: "2026-10-28T00:00:00.000Z", nested: { note: "2026-10-28" } } }] };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LogsPage /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-10-30" } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-10-30" } });
  await waitFor(() => {
    const request = fetchApi.mock.calls.map(([path]) => String(path)).find((path) => {
      if (!path.startsWith("/admin/logs?")) return false;
      const params = new URLSearchParams(path.split("?")[1]);
      return params.get("from") === "2026-10-29T17:00:00.000Z" && params.get("to") === "2026-10-30T16:59:59.999Z";
    });
    expect(request).toBeTruthy();
  });
  fireEvent.click(await screen.findByText("R-credit cycle"));
  const value = (label: string) => screen.getByText(label).parentElement!.querySelector("dd")!;
  expect(value("Ends At").textContent).toContain("16:10:00");
  expect(value("Ends At").textContent).toContain("GMT+7");
  expect(value("Ends At").querySelector("span")?.title).toBe("2026-10-30T09:10:00.000Z");
  expect(value("Previous Ends At").textContent).toContain("06:59:59");
  expect(value("Starts At").textContent).toContain("07:00:00");
  expect(value("Note").textContent).toBe("2026-10-28");
  expect(screen.getByText(/"endsAt": "2026-10-30T09:10:00.000Z"/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Check integrity" }));
  expect((await screen.findByText(/Checked at/)).textContent).toContain("16:10:30");
  expect(screen.getByText(/Checked at/).textContent).toContain("GMT+7");
  client.clear();
});
