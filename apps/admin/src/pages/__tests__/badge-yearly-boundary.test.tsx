// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminCapability: () => true }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import { BadgesListPage } from "../badges-list";
import { BadgeEditorPage } from "../badge-editor";

const award = {
  id: "yearly",
  name: "Yearly helper",
  type: "TEMPORAL",
  isActive: true,
  conditions: { yearEndAward: { year: 2026, metric: "MANUAL", recipientScope: "ALL" } },
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (path: string) =>
    path === "/admin/badges/yearly" ? award : { items: [award], total: 1, totalPages: 1 },
  );
});
function open(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/badges" element={<BadgesListPage />} />
          <Route path="/badges/:id/edit" element={<BadgeEditorPage />} />
          <Route path="/year-end-awards" element={<p>Dedicated yearly awards</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
describe("yearly awards in the badge catalog", () => {
  it("opens dedicated management instead of offering an unconfirmed generic delete", async () => {
    open("/badges");
    fireEvent.click(await screen.findByRole("button", { name: "Manage yearly award" }));
    expect(await screen.findByText("Dedicated yearly awards")).toBeTruthy();
    expect(fetchApi.mock.calls.some(([, options]) => options?.method === "DELETE")).toBe(false);
  });
  it("redirects a bookmarked generic editor without saving yearly rules there", async () => {
    open("/badges/yearly/edit");
    expect(await screen.findByText("Dedicated yearly awards")).toBeTruthy();
    expect(
      fetchApi.mock.calls.some(([, options]) => ["PATCH", "POST"].includes(options?.method)),
    ).toBe(false);
  });
});
