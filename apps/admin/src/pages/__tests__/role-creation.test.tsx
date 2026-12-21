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
let client: QueryClient;
let roles: { role: string; label: string; permissions: Record<string, boolean> }[];
beforeEach(() => {
  roles = [{ role: "OPERATOR", label: "Admin · HR", permissions: {} }];
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === "/admin/permissions") return { roles, capabilities: ["member.view", "bank.manage", "permission.manage"], assignableRoles: roles.map(r => r.role), currentRole: "SUPER_ADMIN" };
    if (path === "/admin/users") return [];
    if (path === "/admin/roles" && options?.method === "POST") {
      const { label } = JSON.parse(String(options.body));
      const role = { role: "CUSTOM_FINANCE", label, permissions: {} };
      roles = [...roles, role];
      return role;
    }
    if (path === "/admin/permissions/CUSTOM_FINANCE" && options?.method === "PATCH") {
      roles = roles.map(role => role.role === "CUSTOM_FINANCE" ? { ...role, ...JSON.parse(String(options.body)) } : role);
      return roles.at(-1);
    }
    throw Error(`Unexpected request: ${path}`);
  });
});
afterEach(() => { cleanup(); client?.clear(); vi.restoreAllMocks(); });
function renderPage() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><PermissionsPage /></QueryClientProvider>);
}
function fillName(value: string) { fireEvent.change(screen.getByLabelText("Role name", { selector: "#new-role-name" }), { target: { value } }); }

describe("custom role creation", () => {
  it("creates, selects, configures and exposes the role for account assignment", async () => {
    renderPage();
    await screen.findByText("No custom roles yet. Create a role above, then choose its permissions.");
    fillName("  Finance  ");
    fireEvent.click(screen.getByRole("button", { name: "Create role" }));
    await screen.findByRole("button", { name: "Save Finance" });
    expect(fetchApi).toHaveBeenCalledWith("/admin/roles", { method: "POST", body: JSON.stringify({ label: "Finance" }) });
    expect(screen.getByRole("button", { name: "Finance" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByLabelText("Role name", { selector: "#new-role-name" }) as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("button", { name: /^Bank & cycles/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Roles & permissions.*enabled/ }));
    expect(screen.getByRole("switch", { name: "Manage permissions" })).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "View members" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Finance" }));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/permissions/CUSTOM_FINANCE", { method: "PATCH", body: JSON.stringify({ permissions: { "member.view": true } }) }));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Administrator accounts" }), { button: 0, ctrlKey: false });
    expect(within(await screen.findByLabelText("Role")).getByRole("option", { name: "Finance" })).toBeTruthy();
  });
  it("rejects a blank or one-character name before posting", async () => {
    renderPage();await screen.findByText("No custom roles yet. Create a role above, then choose its permissions.");
    fillName(" x ");fireEvent.click(screen.getByRole("button", { name: "Create role" }));
    expect(screen.getByRole("alert").textContent).toContain("at least 2 characters");
    expect(fetchApi.mock.calls.some(([path, options]) => path === "/admin/roles" && options?.method === "POST")).toBe(false);
  });
  it("preserves the name after a duplicate rejection so the user can retry", async () => {
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((path: string, options?: RequestInit) => path === "/admin/roles" ? Promise.reject(new Error("Admin role already exists")) : original(path, options));
    renderPage();await screen.findByText("No custom roles yet. Create a role above, then choose its permissions.");
    fillName("Finance");fireEvent.click(screen.getByRole("button", { name: "Create role" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already exists");
    expect((screen.getByLabelText("Role name", { selector: "#new-role-name" }) as HTMLInputElement).value).toBe("Finance");
    expect((screen.getByRole("button", { name: "Create role" }) as HTMLButtonElement).disabled).toBe(false);
  });
  it("lets an Owner configure and assign a custom role", async () => {
    roles.push({ role: "CUSTOM_FINANCE", label: "Finance", permissions: {} });
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((path: string, options?: RequestInit) => path === "/admin/permissions" ? Promise.resolve({ roles, capabilities: ["member.view"], assignableRoles: ["SUPER_ADMIN", "OPERATOR", "CUSTOM_FINANCE"], currentRole: "OWNER" }) : original(path, options));
    renderPage();fireEvent.click(await screen.findByRole("button", { name: "Finance" }));
    expect(await screen.findByRole("button", { name: "Save Finance" })).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Administrator accounts" }), { button: 0, ctrlKey: false });
    expect(within(await screen.findByLabelText("Role")).getByRole("option", { name: "Finance" })).toBeTruthy();
  });
});
