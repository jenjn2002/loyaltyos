// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("@/lib/system-branding", () => ({ useSystemBranding: () => ({ systemName: "LoyaltyOS" }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "en-US" } }) }));
import { PermissionsPage } from "../permissions";
let client: QueryClient, currentRole: string;
let accounts: { id: string; name: string; email: string; role: string; roleLabel: string; isActive: boolean; ssoPendingApproval: boolean; lastLoginAt: null; createdAt: string }[];
beforeEach(() => {
  currentRole = "OWNER";
  accounts = [{ id: "pending", name: "Pending colleague", email: "pending@example.test", role: "OPERATOR", roleLabel: "Admin · HR", isActive: false, ssoPendingApproval: true, lastLoginAt: null, createdAt: "2026-12-01T00:00:00Z" }];
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === "/admin/permissions") return { roles: [{ role: "SUPER_ADMIN", label: "Super Admin · P&O", permissions: {} }, { role: "OPERATOR", label: "Admin · HR", permissions: {} }, { role: "ANALYST", label: "Auditor · Finance", permissions: {} }], capabilities: [], currentRole, assignableRoles: currentRole === "OWNER" ? ["SUPER_ADMIN"] : ["OPERATOR","ANALYST"] };
    if (path === "/admin/users") return accounts;
    if (path === "/admin/users/pending" && options?.method === "PATCH") { accounts = accounts.map(a => ({ ...a, ...JSON.parse(String(options.body)), ssoPendingApproval: false })); return accounts[0]; }
    throw Error(`Unexpected request: ${path}`);
  });
});
afterEach(() => { cleanup(); client?.clear(); vi.restoreAllMocks(); });
function open() { client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); render(<QueryClientProvider client={client}><PermissionsPage /></QueryClientProvider>); }
describe("SSO approval queue", () => {
  it("lets Owner see a pending operational signup and explicitly approve it as Super Admin", async () => {
    open();await screen.findByText("pending@example.test");
    expect(screen.getByText(/SSO accounts awaiting approval/)).toBeTruthy();
    await waitFor(() => expect((document.getElementById("pending-sso-role-pending") as HTMLSelectElement).value).toBe("SUPER_ADMIN"));
    expect(screen.queryByLabelText("Active")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "SUPER_ADMIN", isActive: true }) }));
    expect(await screen.findByText(/SSO account approved/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve access" })).toBeNull());
  });
  it("lets Super Admin choose an operational role before approval", async () => {
    currentRole = "SUPER_ADMIN";open();await screen.findByRole("button", { name: "Approve access" });
    fireEvent.change(document.getElementById("pending-sso-role-pending")!, { target: { value: "ANALYST" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "ANALYST", isActive: true }) }));
  });
  it("keeps a failed approval in the queue for retry", async () => {
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((path: string, options?: RequestInit) => options?.method === "PATCH" ? Promise.reject(Error("Temporary server error")) : original(path, options));
    open();await screen.findByRole("button", { name: "Approve access" });
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    expect(await screen.findByText("Temporary server error")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve access" })).toBeTruthy();
  });
  it("does not classify an ordinary inactive account as an SSO request", async () => {
    currentRole = "SUPER_ADMIN";accounts = accounts.map(a => ({ ...a, ssoPendingApproval: false }));open();await screen.findByText("pending@example.test");
    expect(screen.queryByRole("button", { name: "Approve access" })).toBeNull();
    expect(screen.getByLabelText("Active")).toBeTruthy();
  });
});
