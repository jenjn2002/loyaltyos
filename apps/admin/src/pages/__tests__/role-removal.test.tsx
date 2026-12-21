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

const systemRole = { role: "SUPER_ADMIN", label: "Super Admin · P&O", permissions: {} };
const customRole = { role: "CUSTOM_LEGACY_HR", label: "Legacy HR", permissions: {} };
let roles: typeof systemRole[];
let client: QueryClient;

beforeEach(() => {
  fetchApi.mockReset();
  roles = [systemRole, customRole];
  fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
    if (options?.method === "DELETE") {
      roles = roles.filter((role) => !path.endsWith(role.role));
      return;
    }
    if (path === "/admin/permissions") return { capabilities: [], roles, assignableRoles: ["SUPER_ADMIN"], currentRole: "OWNER" };
    if (path === "/admin/users") return [];
    throw new Error(`Unexpected request: ${path}`);
  });
});
afterEach(() => { cleanup(); client?.clear(); vi.restoreAllMocks(); });

function renderPage() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><PermissionsPage /></QueryClientProvider>);
}

describe("role removal", () => {
  it("shows why Super Admin cannot be deleted and describes its actual purpose", async () => {
    renderPage();
    const button = await screen.findByRole("button", { name: "Delete role" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    const reason = document.getElementById(button.getAttribute("aria-describedby")!);
    expect(reason?.textContent).toContain("System roles cannot be deleted");
    expect(screen.getByText("Sets company policy and manages Admin and Auditor accounts.")).toBeTruthy();
    expect(screen.queryByText("Custom role. Capabilities are denied until enabled here.")).toBeNull();
    fireEvent.click(button);
    expect(fetchApi.mock.calls.some(([, options]) => options?.method === "DELETE")).toBe(false);
  });

  it("makes an existing custom role removable even though it is outside the standard assignment hierarchy", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Delete role: Legacy HR" }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Legacy HR"));
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith("/admin/roles/CUSTOM_LEGACY_HR", { method: "DELETE" }));
    expect(await screen.findByText("Custom role deleted.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Delete role: Legacy HR" })).toBeNull());
    expect(screen.getByRole("button", { name: "Super Admin · P&O" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("does not delete a role when the confirmation is cancelled", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Delete role: Legacy HR" }));
    expect(fetchApi.mock.calls.some(([, options]) => options?.method === "DELETE")).toBe(false);
    expect(screen.getByRole("button", { name: "Delete role: Legacy HR" })).toBeTruthy();
  });

  it("explains an in-use rejection and keeps the role available", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((path: string, options?: RequestInit) => options?.method === "DELETE"
      ? Promise.reject(new Error("Admin role in use"))
      : original(path, options));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Delete role: Legacy HR" }));
    expect(await screen.findByText(/This role is still assigned to an administrator/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete role: Legacy HR" })).toBeTruthy();
  });
});
