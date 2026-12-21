// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));

vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminCapability: () => true }));
afterEach(cleanup);
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange }: { value: string; onValueChange: (value: string) => void }) => (
    <select aria-label="Coupon mode filter" value={value} onChange={(event) => onValueChange(event.target.value)}>
      <option value="all">All modes</option>
      <option value="SHARED">Shared</option>
      <option value="INDIVIDUAL">Individual</option>
      <option value="LIMITED">Limited</option>
    </select>
  ),
  SelectContent: () => null,
  SelectItem: () => null,
  SelectTrigger: () => null,
  SelectValue: () => null,
}));

import { ui } from "@/lib/ui-text";
import { CouponsListPage } from "../coupons-list";

describe("CouponsListPage filters", () => {
  beforeEach(() => {
    fetchApi.mockReset();
    fetchApi.mockImplementation(async (path: string) => {
      const params = new URLSearchParams(path.split("?")[1]);
      const page = Number(params.get("page") ?? 1);
      const filtered = params.has("mode");
      return {
        items: [{
          id: "coupon-1",
          code: "TEST-COUPON",
          discountType: "PERCENTAGE",
          discountValue: 10,
          mode: "SHARED",
          usedCount: 0,
          maxUses: null,
          isActive: true,
          expiresAt: null,
          createdBy: null,
        }],
        total: filtered ? 0 : 21,
        page,
        pageSize: 20,
        totalPages: filtered ? 1 : 2,
      };
    });
  });

  it("returns to the first page when the coupon mode filter changes", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CouponsListPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const nextButton = await screen.findByRole("button", { name: ui("Next") });
    fireEvent.click(nextButton);
    await waitFor(() => expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining("page=2")));

    fireEvent.change(screen.getByLabelText("Coupon mode filter"), { target: { value: "SHARED" } });

    await waitFor(() => {
      expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining("page=1"));
      expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining("mode=SHARED"));
    });
  });
  it("shows an archive error and permits a successful retry", async () => {
    const listing = fetchApi.getMockImplementation()!;
    let attempts = 0;
    fetchApi.mockImplementation(async (path, options) => {
      if (options?.method === "DELETE") {
        if (++attempts === 1) throw new Error("Network unavailable. Please try again.");
        return undefined;
      }
      const data = await listing(path);
      if (attempts > 1) data.items = data.items.map((coupon: Record<string, unknown>) => ({ ...coupon, isActive: false }));
      return data;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter><CouponsListPage /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByTitle(ui("Archive coupon")));
    expect((await screen.findByRole("alert")).textContent).toContain("Network unavailable");
    fireEvent.click(screen.getByTitle(ui("Archive coupon")));
    await waitFor(() => expect(screen.queryByTitle(ui("Archive coupon"))).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(attempts).toBe(2);
    client.clear();
  });

});
