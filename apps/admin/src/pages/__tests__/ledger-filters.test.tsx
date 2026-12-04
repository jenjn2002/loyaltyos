// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ configuredProgramId: () => "test-program", fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminPermissions: () => ({ can: () => true, isSuccess: true }) }));
import { CreditsManagementPage } from "../credits-management";
afterEach(cleanup);
it("combines recognition filters and blocks decimal or reversed credit ranges", async () => {
  fetchApi.mockImplementation(async (path: string) => path === "/admin/credits/categories" ? [{ id: "team", name: "Teamwork", isActive: true }] : path.startsWith("/admin/credits/transactions") ? { items: [], total: 0, totalPages: 0 } : []);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CreditsManagementPage section="ledger" /></QueryClientProvider>);
  await screen.findByRole("option", { name: "Teamwork" });
  fireEvent.change(screen.getByLabelText("Department"), { target: { value: "Engineering" } });
  fireEvent.change(screen.getByLabelText("Category"), { target: { value: "team" } });
  fireEvent.change(screen.getByLabelText("Minimum credits"), { target: { value: "7" } });
  fireEvent.change(screen.getByLabelText("Maximum credits"), { target: { value: "9" } });
  fireEvent.change(screen.getByLabelText("Direction"), { target: { value: "decrease" } });
  await waitFor(() => expect(fetchApi.mock.calls.some(([path]) => {
    if (!path.startsWith("/admin/credits/transactions?")) return false;
    const q = new URLSearchParams(path.split("?")[1]);
    return q.get("department") === "Engineering" && q.get("categoryId") === "team" && q.get("minAmount") === "7" && q.get("maxAmount") === "9" && q.get("direction") === "decrease";
  })).toBe(true));
  fireEvent.change(screen.getByLabelText("Maximum credits"), { target: { value: "6" } });
  expect(screen.getByRole("alert").textContent).toContain("maximum must be at least the minimum");
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect((screen.getByLabelText("Department") as HTMLInputElement).value).toBe("");
  fireEvent.change(screen.getByLabelText("Minimum credits"), { target: { value: "1.5" } });
  expect(screen.getByRole("alert").textContent).toContain("whole credits");
  client.clear();
});
