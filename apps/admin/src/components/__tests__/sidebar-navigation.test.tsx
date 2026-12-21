// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { capabilities } = vi.hoisted(() => ({ capabilities: new Set<string>() }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (text: string) => text, i18n: { language: "en-US" } }) }));
vi.mock("@/lib/system-branding", () => ({ useSystemBranding: () => ({ systemName: "LoyaltyOS", logoUrl: null }) }));
vi.mock("@/lib/api-client", () => ({
  isAdminAuthenticated: () => true,
  adminLogout: vi.fn(), updateAdminLocale: vi.fn(),
  fetchApi: async () => ({ id: "admin-1", name: "Example colleague", email: "colleague@example.test", locale: "en-US", capabilities: Object.fromEntries([...capabilities].map((key) => [key, true])) }),
}));
import { Sidebar } from "../layout/sidebar";

function NavigateToAwards() {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/year-end-awards")}>Open award shortcut</button>;
}
function renderSidebar(embedded = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><Sidebar embedded={embedded} /><NavigateToAwards /></MemoryRouter></QueryClientProvider>);
}
afterEach(cleanup);
beforeEach(() => capabilities.clear());

describe("sidebar workflow navigation", () => {
  it.each([false, true])("shows the signed-in name and email in the sidebar footer (embedded: %s)", async embedded => {
    renderSidebar(embedded);
    const identity = await screen.findByLabelText("Signed-in user");
    expect(within(identity).getByText("Example colleague")).toBeTruthy();
    expect(within(identity).getByText("colleague@example.test")).toBeTruthy();
    expect(screen.getByRole("navigation").contains(identity)).toBe(false);
    expect(identity.closest("aside")).toBeTruthy();
  });
  it("keeps roles and permissions inside Setting", async()=>{
    capabilities.add("permission.manage");capabilities.add("settings.view");renderSidebar();
    expect(screen.queryByRole("link",{name:"navigation.rolesPermissions"})).toBeNull();
    const group=await screen.findByRole("button",{name:"Setting"});fireEvent.click(group);
    const link=await screen.findByRole("link",{name:"navigation.rolesPermissions"});
    expect(document.getElementById(group.getAttribute("aria-controls")!)?.contains(link)).toBe(true);
    expect(screen.queryByText("Settings & notifications")).toBeNull();
  });
  it("reveals an active destination after navigation and lets the group close again", async () => {
    capabilities.add("badge.view");
    renderSidebar();
    const group = await screen.findByRole("button", { name: "Recognition & awards" });
    expect(group.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Open award shortcut" }));
    const awardLink = await screen.findByRole("link", { name: "Year-end appreciation awards" });
    expect(awardLink.getAttribute("href")).toBe("/year-end-awards");
    expect(awardLink.getAttribute("aria-current")).toBe("page");
    expect(document.getElementById(group.getAttribute("aria-controls") ?? "")).toBeTruthy();
    fireEvent.click(group);
    await waitFor(() => expect(group.getAttribute("aria-expanded")).toBe("false"));
  });

  it("orders program policy before bank and hides inaccessible operation groups", async () => {
    capabilities.add("point_type.view"); capabilities.add("bank.view");
    renderSidebar();
    fireEvent.click(await screen.findByRole("button", { name: "Policy & bank" }));
    const routes = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(routes).not.toContain("/point-types");
    expect(screen.getAllByRole("link", { name: "Program Book" })).toHaveLength(1);
    expect(routes.indexOf("/credit-policy")).toBeLessThan(routes.indexOf("/credits/banks"));
    expect(screen.queryByRole("button", { name: "Recognition & awards" })).toBeNull();
    expect(screen.queryByText("Operations")).toBeNull();
  });
  it("shows Events navigation for schedule managers", async () => {
    capabilities.add("event.manage"); renderSidebar();
    fireEvent.click(await screen.findByRole("button", { name: "Events & rewards" }));
    expect((await screen.findByRole("link", { name: "Events" })).getAttribute("href")).toBe("/campaigns");
  });
  it.each([true, false])("shows Documentation only when permitted: %s", async allowed => {
    capabilities.add("badge.view"); if (allowed) capabilities.add("documentation.view"); renderSidebar();
    await screen.findByRole("button", { name: "Recognition & awards" });
    expect(Boolean(screen.queryByRole("link", { name: "Documentation" }))).toBe(allowed);
  });

});
