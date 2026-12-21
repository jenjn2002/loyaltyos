// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    if (path === "/admin/permissions") return { roles: [{ role: "SUPER_ADMIN", label: "Super Admin · P&O", permissions: {} }, { role: "OPERATOR", label: "Admin · HR", permissions: {} }, { role: "ANALYST", label: "Auditor · Finance", permissions: {} }, { role: "OWNER", label: "Owner", permissions: {} }, { role: "CUSTOM_SUPPORT", label: "Support", permissions: {} }, { role: "CUSTOM_AUDIT", label: "Review", permissions: {} }], capabilities: [], currentRole, assignableRoles: ["CUSTOM_SUPPORT", "CUSTOM_AUDIT"], manageableRoles: ["SUPER_ADMIN", "OPERATOR", "ANALYST", "CUSTOM_SUPPORT", "CUSTOM_AUDIT"] };
    if (path === "/admin/users") return accounts;
    if ((path === "/admin/users/pending" || path === "/admin/users/approved") && options?.method === "PATCH") { accounts = accounts.map(a => ({ ...a, ...JSON.parse(String(options.body)), ssoPendingApproval: false })); return accounts[0]; }
    throw Error(`Unexpected request: ${path}`);
  });
});
afterEach(() => { cleanup(); client?.clear(); vi.restoreAllMocks(); });
function tab(name: string | RegExp) { fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false }); }
function open() { client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); render(<QueryClientProvider client={client}><PermissionsPage /></QueryClientProvider>); }
describe("SSO approval queue", () => {
  it("lets Owner see a pending operational signup and explicitly approve it with a custom role", async () => {
    open();tab(/SSO approvals/);await screen.findByText("pending@example.test");
    expect(screen.getByText(/SSO accounts awaiting approval/)).toBeTruthy();
    await waitFor(() => expect((document.getElementById("pending-sso-role-pending") as HTMLSelectElement).value).toBe("CUSTOM_SUPPORT"));
    fireEvent.change(document.getElementById("pending-sso-role-pending")!, { target: { value: "CUSTOM_SUPPORT" } });
    expect(screen.queryByLabelText("Active")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "CUSTOM_SUPPORT", isActive: true, approveSso: true }) }));
    expect(await screen.findByText(/SSO account approved/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve access" })).toBeNull());
  });
  it("lets Super Admin choose an operational role before approval", async () => {
    currentRole = "SUPER_ADMIN";open();tab(/SSO approvals/);await screen.findByRole("button", { name: "Approve access" });
    fireEvent.change(document.getElementById("pending-sso-role-pending")!, { target: { value: "CUSTOM_AUDIT" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "CUSTOM_AUDIT", isActive: true, approveSso: true }) }));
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
  it("protects Owner accounts while displaying their actual role", async () => {
    accounts = accounts.map(a => ({ ...a, id: "approved", name: "Approved colleague", email: "colleague@example.test", role: "OWNER", roleLabel: "Owner", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("colleague@example.test");
    const role = document.getElementById("account-role-approved") as HTMLSelectElement;
    expect(role.value).toBe("OWNER");expect(role.disabled).toBe(true);
    expect((screen.getByLabelText("Active") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Read only" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByText("Owner accounts are protected.").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Save user" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit account" })).toBeNull();
  });
  it("lets Owner change an approved Admin role and deactivate the account", async () => {
    accounts = accounts.map(a => ({ ...a, id: "approved", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("pending@example.test");
    fireEvent.change(document.getElementById("account-role-approved")!, { target: { value: "CUSTOM_AUDIT" } });
    fireEvent.click(screen.getByLabelText("Active"));
    fireEvent.click(screen.getByRole("button", { name: "Save user" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/approved", { method: "PATCH", body: JSON.stringify({ role: "CUSTOM_AUDIT", isActive: false }) }));
  });
  it("lets Owner choose a custom role for a pending SSO account", async () => {
    open();tab(/SSO approvals/);await screen.findByRole("button", { name: "Approve access" });
    fireEvent.change(document.getElementById("pending-sso-role-pending")!, { target: { value: "CUSTOM_SUPPORT" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/pending", { method: "PATCH", body: JSON.stringify({ role: "CUSTOM_SUPPORT", isActive: true, approveSso: true }) }));
  });
  it("keeps approved operational accounts editable for Super Admin", async () => {
    currentRole = "SUPER_ADMIN";
    accounts = accounts.map(a => ({ ...a, id: "approved", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("pending@example.test");
    expect((document.getElementById("account-role-approved") as HTMLSelectElement).disabled).toBe(false);
    expect((screen.getByLabelText("Active") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Save user" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("edits the name without sending a password or unsaved role/status changes", async () => {
    accounts = accounts.map(a => ({ ...a, id: "approved", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("pending@example.test");
    fireEvent.change(document.getElementById("account-role-approved")!, { target: { value: "CUSTOM_AUDIT" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit account" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "  Updated colleague  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/approved", { method: "PATCH", body: JSON.stringify({ name: "Updated colleague" }) }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Administrator account updated.")).toBeTruthy();
  });
  it("validates password strength and confirmation before resetting the password", async () => {
    accounts = accounts.map(a => ({ ...a, id: "approved", isActive: true, ssoPendingApproval: false }));
    open();tab("Administrator accounts");await screen.findByText("pending@example.test");
    fireEvent.click(screen.getByRole("button", { name: "Edit account" }));
    const dialog = screen.getByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Save changes" });
    const password = within(dialog).getByLabelText("New password (optional)");
    const confirmation = within(dialog).getByLabelText("Confirm new password");
    fireEvent.change(password, { target: { value: "short" } });fireEvent.click(save);
    expect(within(dialog).getByRole("alert").textContent).toContain("12–200");
    fireEvent.change(password, { target: { value: "Updated-Password123!" } });fireEvent.click(save);
    expect(within(dialog).getByRole("alert").textContent).toBe("Passwords do not match.");
    expect(fetchApi.mock.calls.some(([, opts]) => opts?.method === "PATCH")).toBe(false);
    fireEvent.change(confirmation, { target: { value: "Updated-Password123!" } });fireEvent.click(save);
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/users/approved", { method: "PATCH", body: JSON.stringify({ password: "Updated-Password123!" }) }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Edit account" }));
    expect((screen.getByLabelText("New password (optional)") as HTMLInputElement).value).toBe("");
  });
  it("keeps failed edits visible and clears all fields on Cancel", async () => {
    accounts = accounts.map(a => ({ ...a, id: "approved", isActive: true, ssoPendingApproval: false }));
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((path: string, opts?: RequestInit) => opts?.method === "PATCH" ? Promise.reject(Error("Save failed")) : original(path, opts));
    open();tab("Administrator accounts");await screen.findByText("pending@example.test");
    fireEvent.click(screen.getByRole("button", { name: "Edit account" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Draft name" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect((within(dialog).getByLabelText("Name") as HTMLInputElement).value).toBe("Draft name");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit account" }));
    expect((within(screen.getByRole("dialog")).getByLabelText("Name") as HTMLInputElement).value).toBe("Pending colleague");
    expect(screen.queryByText("Save failed")).toBeNull();
  });
  it("requires a custom role before account creation or SSO approval", async () => {
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation(async (path: string, opts?: RequestInit) => {
      const response = await original(path, opts);
      return path === "/admin/permissions" ? { ...response, roles: response.roles.filter((role: { role: string }) => !role.role.startsWith("CUSTOM_")), assignableRoles: [] } : response;
    });
    open();await screen.findByText("No custom roles yet. Create a role above, then choose its permissions.");
    expect(screen.queryByRole("button", { name: "Super Admin · P&O" })).toBeNull();
    tab("Administrator accounts");
    expect((screen.getByRole("button", { name: "Create administrator" }) as HTMLButtonElement).disabled).toBe(true);
    tab(/SSO approvals/);await screen.findByRole("button", { name: "Approve access" });
    expect((screen.getByRole("button", { name: "Approve access" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("offers the same current permissions to every custom role and excludes hidden modules", async () => {
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation(async (path: string, opts?: RequestInit) => {
      if (path.startsWith("/admin/permissions/") && opts?.method === "PATCH") return {};
      const response = await original(path, opts);
      return path === "/admin/permissions" ? { ...response, capabilities: ["member.view", "bank.manage", "point_type.manage", "settings.manage", "permission.manage", "coalition.manage"] } : response;
    });
    open();await screen.findByRole("button", { name: "Save Support" });
    for (const [name, key] of [["Support", "CUSTOM_SUPPORT"], ["Review", "CUSTOM_AUDIT"]]) {
      fireEvent.click(screen.getByRole("button", { name }));
      fireEvent.click(screen.getByRole("button", { name: "Select all permissions" }));
      fireEvent.click(screen.getByRole("button", { name: `Save ${name}` }));
      await waitFor(() => expect(fetchApi).toHaveBeenCalledWith(`/admin/permissions/${key}`, { method: "PATCH", body: JSON.stringify({ permissions: { "member.view": true, "bank.manage": true, "point_type.manage": true, "settings.manage": true, "permission.manage": true } }) }));
      await waitFor(() => expect((screen.getByRole("button", { name: `Save ${name}` }) as HTMLButtonElement).disabled).toBe(false));
    }
  });
  it("keeps functions in separate tabs and preserves unsaved form values", async () => {
    open();await screen.findByRole("button", { name: "Save Support" });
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
    open();await screen.findByRole("button", { name: "Save Support" });
    expect(screen.getByRole("switch", { name: "View members" })).toBeTruthy();
    expect(screen.queryByText("Integrations")).toBeNull();
    expect(screen.queryByText("Vouchers & exchange")).toBeNull();
    expect(screen.queryByText(/View coalition/)).toBeNull();
    expect(screen.queryByText(/gift cards/i)).toBeNull();
  });

});
