// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));

vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));

afterEach(cleanup);

import { RewardsRedemptionsPage } from "../rewards/rewards-redemptions";

function redemption(index: number, memberId = "member-1", status = "PENDING") {
  return {
    id: `redemption-${index}`,
    memberId,
    pointsSpent: 2,
    redeemedAt: "2026-11-01T17:00:00.000Z",
    fulfillmentStatus: status,
    member: { email: `${memberId}@example.com`, firstName: "Test", lastName: "Member" },
    pointType: { id: "type-p", code: "P", name: "P-credit", unitLabel: "credits" },
    documentNumber: `R-${index}`,
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/rewards/reward-1/redemptions"]}>
        <Routes>
          <Route path="/rewards/:id/redemptions" element={<RewardsRedemptionsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("RewardsRedemptionsPage", () => {
  beforeEach(() => {
    fetchApi.mockReset();
    fetchApi.mockImplementation(async (path: string) => {
      if (path === "/admin/rewards/reward-1") return { name: "Coffee" };

      const [pathname, search = ""] = path.split("?");
      expect(pathname).toBe("/admin/rewards/reward-1/redemptions");
      const params = new URLSearchParams(search);
      const page = Number(params.get("page"));
      const pageSize = Number(params.get("pageSize"));
      const status = params.get("status");
      const allRows = Array.from({ length: 21 }, (_, index) => redemption(index + 1));
      const matchingRows = status ? [redemption(100, "member-status", status)] : allRows;
      const start = (page - 1) * pageSize;
      const items = matchingRows.slice(start, start + pageSize);
      return {
        items,
        total: matchingRows.length,
        page,
        pageSize,
        totalPages: Math.ceil(matchingRows.length / pageSize),
      };
    });
  });

  it("paginates and resets to page one when the status filter changes", async () => {
    renderPage();

    await screen.findByText("R-20");
    expect(screen.getAllByText(/Nov 2, 2026/).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole("button", { name: /Next|Tiếp tục|Kế tiếp/ }));
    await screen.findByText("R-21");
    await waitFor(() => {
      expect(fetchApi).toHaveBeenCalledWith(
        "/admin/rewards/reward-1/redemptions?page=2&pageSize=20",
      );
    });

    fireEvent.change(screen.getByLabelText("Filter by status"), { target: { value: "PENDING" } });
    await screen.findByText("R-100");
    await waitFor(() => {
      expect(fetchApi).toHaveBeenCalledWith(
        "/admin/rewards/reward-1/redemptions?page=1&pageSize=20&status=PENDING",
      );
    });
  });

  it("resets to page one when page size changes and labels page-only metrics", async () => {
    renderPage();

    await screen.findByText("R-20");
    const uniqueMembersCard = screen
      .getByText("Unique Members on this page")
      .closest(".rounded-lg");
    const pointsSpentCard = screen
      .getByText("Point units spent on this page")
      .closest(".rounded-lg");
    expect(uniqueMembersCard?.querySelector(".text-2xl")?.textContent).toBe("1");
    expect(pointsSpentCard?.querySelector(".text-2xl")?.textContent).toBe("40 pts");

    fireEvent.click(screen.getByRole("button", { name: /Next|Tiếp tục|Kế tiếp/ }));
    await screen.findByText("R-21");
    fireEvent.change(screen.getByLabelText("Rows per page"), { target: { value: "50" } });
    await screen.findByText("R-20");
    await waitFor(() => {
      expect(fetchApi).toHaveBeenCalledWith(
        "/admin/rewards/reward-1/redemptions?page=1&pageSize=50",
      );
    });
  });
});

it("supports the company-wide lookup and sends date/time and reward filters", async () => {
  fetchApi.mockImplementation(async () => ({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><RewardsRedemptionsPage allRewards /></MemoryRouter></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Reward name or ID"), { target: { value: "Coffee" } });
  fireEvent.change(screen.getByLabelText("Redeemed from"), { target: { value: "2026-12-01T01:02:03" } });
  fireEvent.change(screen.getByLabelText("Redeemed until"), { target: { value: "2026-12-03T05:06:07" } });
  await waitFor(() => {
    expect(fetchApi.mock.calls.some(([path]) => {
      if (!path.startsWith("/admin/rewards/redemptions?")) return false;
      const query = new URLSearchParams(path.split("?")[1]);
      return query.get("reward") === "Coffee" && query.get("from") === "2026-11-30T18:02:03.000Z" && query.get("to") === "2026-12-02T22:06:07.000Z";
    })).toBe(true);
  });
  fireEvent.change(screen.getByLabelText("Redeemed from"), { target: { value: "2026-12-04T01:02:03" } });
  expect(screen.getByRole("alert").textContent).toContain("End date must be on or after start date");
  client.clear();
});
