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
function tab(name: string | RegExp) { fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false }); }
function open() { client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); render(<QueryClientProvider client={client}><PermissionsPage /></QueryClientProvider>); }
describe("SSO approval queue", () => {
  it("lets Owner see a pending operational signup and explicitly approve it as Super Admin", async () => {
    open();tab(/SSO approvals/);await screen.findByText("pending@example.test");
    expect(screen.getByText(/SSO accounts awaiting approval/)).toBeTruthy();
    await waitFor(() => expect((document.getElementById("pending-sso-role-pending") as HTMLSelectElement).value).toBe("SUPER_ADMIN"));
    expect(screen.queryByLabelText("Active")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "SUPER_ADMIN", isActive: true }) }));
    expect(await screen.findByText(/SSO account approved/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve access" })).toBeNull());
  });
  it("lets Super Admin choose an operational role before approval", async () => {
    currentRole = "SUPER_ADMIN";open();tab(/SSO approvals/);await screen.findByRole("button", { name: "Approve access" });
    fireEvent.change(document.getElementById("pending-sso-role-pending")!, { target: { value: "ANALYST" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "ANALYST", isActive: true }) }));
  });
  it("keeps a failed approval in the queue for retry", async () => {
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((path: string, options?: RequestInit) => options?.method === "PATCH" ? Promise.reject(Error("Temporary server error")) : original(path, options));
    open();tab(/SSO approvals/);await screen.findByRole("button", { name: "Approve access" });
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    expect(await screen.findByText("Temporary server error")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve access" })).toBeTruthy();
  });
  it("does not classify an ordinary inactive account as an SSO request", async () => {
    currentRole = "SUPER_ADMIN";accounts = accounts.map(a => ({ ...a, ssoPendingApproval: false }));open();tab(/SSO approvals/);await screen.findByText("No SSO accounts are awaiting approval.");tab("Administrator accounts");await screen.findByText("pending@example.test");
    expect(screen.queryByRole("button", { name: "Approve access" })).toBeNull();
    expect(screen.getByLabelText("Active")).toBeTruthy();
  });
  it("shows an approved operational administrator to Owner as read-only with its actual role", async () => {
    accounts = accounts.map(a => ({ ...a, id: "approved", name: "Approved colleague", email: "colleague@example.test", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("colleague@example.test");
    const role = document.getElementById("account-role-approved") as HTMLSelectElement;
    expect(role.value).toBe("OPERATOR");expect(role.disabled).toBe(true);
    expect((screen.getByLabelText("Active") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Read only" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByText("This account is managed by Super Admin. Owner can view it here.").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Save user" })).toBeNull();
  });
  it("keeps approved operational accounts editable for Super Admin", async () => {
    currentRole = "SUPER_ADMIN";
    accounts = accounts.map(a => ({ ...a, id: "approved", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("pending@example.test");
    expect((document.getElementById("account-role-approved") as HTMLSelectElement).disabled).toBe(false);
    expect((screen.getByLabelText("Active") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Save user" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("keeps functions in separate tabs and preserves unsaved form values", async () => {
    open();await screen.findByRole("button", { name: "Save Super Admin · P&O" });
    expect(screen.queryByLabelText("Name")).toBeNull();
    fireEvent.change(document.getElementById("new-role-name")!, { target: { value: "Draft role" } });
    tab("Administrator accounts");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Draft admin" } });
    expect(screen.queryByRole("button", { name: "Create role" })).toBeNull();
    tab(/SSO approvals/);await screen.findByRole("button", { name: "Approve access" });
    expect(screen.queryByLabelText("Name")).toBeNull();
    tab("Roles & permissions");
    expect((document.getElementById("new-role-name") as HTMLInputElement).value).toBe("Draft role");
    tab("Administrator accounts");expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Draft admin");
  });
  it("hides retired capabilities even when a legacy server includes them", async () => {
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
      const response = await original(path, options);
      return path === "/admin/permissions" ? { ...response, capabilities: ["member.view", "coalition.view", "coalition.manage", "giftcard.view", "giftcard.manage", "exchange.view"] } : response;
    });
    open();await screen.findByRole("button", { name: "Save Super Admin · P&O" });
    expect(screen.getByRole("switch", { name: "View members" })).toBeTruthy();
    expect(screen.queryByText("Integrations")).toBeNull();
    expect(screen.queryByText("Vouchers & exchange")).toBeNull();
    expect(screen.queryByText(/View coalition/)).toBeNull();
    expect(screen.queryByText(/gift cards/i)).toBeNull();
  });

});
