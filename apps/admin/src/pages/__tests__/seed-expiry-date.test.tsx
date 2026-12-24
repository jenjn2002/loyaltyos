// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ configuredProgramId: () => "expiry-test", fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminPermissions: () => ({ can: () => true, isSuccess: true }) }));
import { CreditsManagementPage } from "../credits-management";
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });
it.each([false, true])("sends the selected Vietnam end-of-day expiry for Seed (bulk=%s)", async (bulk) => {
  fetchApi.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (path.includes("point-types")) return [{ id: "p", code: "P", name: "P-credit", expiryMode: "PER_GRANT", isActive: true }];
    if (path.includes("member-search")) return { items: [{ id: "member", firstName: "Alex", email: "alex@example.test" }] };
    if (options?.method === "POST") return { id: "batch", successRows: 1, failedRows: 0, totalRows: 1, hasMore: false, report: [] };
    return [];
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CreditsManagementPage section="wallets" /></QueryClientProvider>);
  const expiry = await screen.findByLabelText("Batch expiry date") as HTMLInputElement;
  expect(expiry.type).toBe("date");
  if (bulk) fireEvent.click(screen.getByRole("button", { name: "Bulk members" }));
  fireEvent.change(screen.getByLabelText(bulk ? "Search and select members" : "Search member"), { target: { value: "Alex" } });
  fireEvent.click(await screen.findByRole("button", { name: /Alex.*alex@example.test/ }));
  fireEvent.change(screen.getByLabelText("Seed reason"), { target: { value: "Project milestone award" } });
  const submit = screen.getByRole("button", { name: bulk ? "Bulk Seed" : "Apply Seed" }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.change(expiry, { target: { value: "2020-01-01" } });
  expect(submit.disabled).toBe(true);
  fireEvent.change(expiry, { target: { value: "2090-06-30" } });
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);
  await waitFor(() => expect(fetchApi.mock.calls.some(([path, options]) => path === `/admin/credits/adjust${bulk ? "/bulk" : ""}` && JSON.parse(options.body).expiresAt === "2090-06-30T16:59:59.999Z")).toBe(true));
  const payload = JSON.parse(fetchApi.mock.calls.find(([path]) => path === `/admin/credits/adjust${bulk ? "/bulk" : ""}`)![1].body);
  expect(payload.expiryDays).toBeUndefined();
  client.clear();
});
