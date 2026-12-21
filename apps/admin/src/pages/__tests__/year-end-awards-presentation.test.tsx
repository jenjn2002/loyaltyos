// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApi, access } = vi.hoisted(() => ({ fetchApi: vi.fn(), access: { canManage: true } }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminCapability: () => access.canManage }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
import { YearEndAwardsPage } from "../year-end-awards";

afterEach(cleanup);
beforeEach(() => {
  fetchApi.mockReset();
  access.canManage = true;
});
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <YearEndAwardsPage />
    </QueryClientProvider>,
  );
}

describe("year-end award presentation", () => {
  it("shows a recoverable load error instead of an empty result", async () => {
    fetchApi.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText(/No yearly awards yet/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/No yearly awards yet/)).toBeTruthy();
  });

  it("uses readable yearly criteria and removes selected employees from suggestions", async () => {
    fetchApi.mockImplementation(async (path: string) =>
      path === "/admin/year-end-awards"
        ? [
            {
              id: "award-1",
              name: "Team helper",
              conditions: { yearEndAward: { year: 2026, metric: "GIVEN", minimum: 100 } },
              _count: { memberBadges: 0 },
            },
          ]
        : {
            items: [
              { id: "member-1", firstName: "Alex", lastName: "Nguyen", email: "alex@example.test" },
            ],
          },
    );
    renderPage();
    expect(await screen.findByText(/2026 · Credits given during the year/)).toBeTruthy();
    expect(screen.queryByText("Recipients for manual awards")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create award" }), { button: 0, ctrlKey: false });
    fireEvent.change(screen.getByLabelText("Recipients"), { target: { value: "SELECTED" } });
    fireEvent.change(screen.getByLabelText("Search name or email"), { target: { value: "Alex" } });
    fireEvent.click(await screen.findByRole("button", { name: "Alex Nguyen · alex@example.test" }));
    expect(screen.queryByRole("button", { name: "Alex Nguyen · alex@example.test" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Remove: Alex Nguyen · alex@example.test" }),
    ).toBeTruthy();
  });
  it("opens assigned employee history after evaluating a yearly award", async () => {
    fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/admin/year-end-awards")
        return [
          {
            id: "award-1",
            name: "Team helper",
            conditions: { yearEndAward: { year: 2026, metric: "GIVEN", minimum: 100 } },
            _count: { memberBadges: 1 },
          },
        ];
      if (path.endsWith("/assign") && options?.method === "POST")
        return { qualified: 1, newlyAssigned: 1 };
      if (path.includes("/recipients?"))
        return {
          items: [
            {
              id: "assigned-1",
              unlockedAt: "2026-12-04T00:00:00Z",
              member: {
                id: "member-1",
                firstName: "Alex",
                lastName: "Nguyen",
                email: "alex@example.test",
                department: "People",
                status: "ACTIVE",
              },
            },
          ],
          total: 1,
          totalPages: 1,
        };
      return { items: [] };
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: "Evaluate year and assign qualifying awards" }),
    );
    expect(await screen.findByRole("dialog", { name: "Team helper" })).toBeTruthy();
    expect(await screen.findByText("alex@example.test")).toBeTruthy();
    expect(screen.getByText("Qualifying employees: 1 · New awards: 1")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Assigned at" })).toBeTruthy();
    await waitFor(() =>
      expect(fetchApi.mock.calls.some(([path]) => path.includes("/award-1/recipients?"))).toBe(
        true,
      ),
    );
  });
  it("saves named recipients with a manual award and waits for its own Assign button", async () => {
    let saved: any = null;
    fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/admin/year-end-awards" && options?.method === "POST") {
        const body = JSON.parse(String(options.body));
        saved = {
          id: "manual-1",
          name: `${body.name} · ${body.year}`,
          conditions: { yearEndAward: body },
          selectedMembers: [
            { id: "member-1", firstName: "Alex", lastName: "Nguyen", email: "alex@example.test" },
          ],
          _count: { memberBadges: 0 },
        };
        return saved;
      }
      if (path === "/admin/year-end-awards") return saved ? [saved] : [];
      if (path.includes("member-search"))
        return {
          items: [
            { id: "member-1", firstName: "Alex", lastName: "Nguyen", email: "alex@example.test" },
          ],
        };
      if (path.endsWith("/assign")) return { qualified: 1, newlyAssigned: 1 };
      return { items: [], total: 0, totalPages: 0 };
    });
    renderPage();
    fireEvent.change(screen.getByLabelText("Award title"), {
      target: { value: "Helpful colleague" },
    });
    fireEvent.change(screen.getByLabelText("Award criteria"), { target: { value: "MANUAL" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create award" }), { button: 0, ctrlKey: false });
    fireEvent.change(screen.getByLabelText("Recipients"), { target: { value: "SELECTED" } });
    fireEvent.change(screen.getByLabelText("Search name or email"), { target: { value: "Alex" } });
    fireEvent.click(await screen.findByRole("button", { name: "Alex Nguyen · alex@example.test" }));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create award" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("button", { name: "Create award" }));
    const assignButton = await screen.findByRole("button", { name: "Assign award" });
    expect(fetchApi.mock.calls.some(([path]) => path.endsWith("/assign"))).toBe(false);
    const body = JSON.parse(
      fetchApi.mock.calls.find(([, options]) => options?.method === "POST")![1].body,
    );
    expect(body).toMatchObject({
      metric: "MANUAL",
      recipientScope: "SELECTED",
      memberIds: ["member-1"],
    });
    expect(
      screen.getByText(
        "Configuration saved. Use Assign below when you are ready to award employees.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Alex Nguyen · alex@example.test")).toBeTruthy();
    fireEvent.click(assignButton);
    await waitFor(() =>
      expect(fetchApi).toHaveBeenCalledWith("/admin/year-end-awards/manual-1/assign", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(await screen.findByRole("columnheader", { name: "Assigned at" })).toBeTruthy();
  });
  it("does not submit leftover selected employees when switching to All active employees", async () => {
    fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
      if (options?.method === "POST") return { id: "all-1" };
      if (path.includes("member-search"))
        return {
          items: [
            { id: "member-1", firstName: "Alex", lastName: "Nguyen", email: "alex@example.test" },
          ],
        };
      return [];
    });
    renderPage();
    fireEvent.change(screen.getByLabelText("Award title"), { target: { value: "Everyone" } });
    fireEvent.change(screen.getByLabelText("Award criteria"), { target: { value: "MANUAL" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create award" }), { button: 0, ctrlKey: false });
    fireEvent.change(screen.getByLabelText("Recipients"), { target: { value: "SELECTED" } });
    expect(
      (screen.getByRole("button", { name: "Create award" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("Search name or email"), { target: { value: "Alex" } });
    fireEvent.click(await screen.findByRole("button", { name: "Alex Nguyen · alex@example.test" }));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create award" }), { button: 0, ctrlKey: false });
    fireEvent.change(screen.getByLabelText("Recipients"), { target: { value: "ALL" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create award" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("button", { name: "Create award" }));
    await waitFor(() =>
      expect(fetchApi.mock.calls.some(([, options]) => options?.method === "POST")).toBe(true),
    );
    const body = JSON.parse(
      fetchApi.mock.calls.find(([, options]) => options?.method === "POST")![1].body,
    );
    expect(body.recipientScope).toBe("ALL");
    expect(body).not.toHaveProperty("memberIds");
  });
  it("keeps older manual award selections separate for each award", async () => {
    fetchApi.mockImplementation(async (path: string) =>
      path.includes("member-search")
        ? {
            items: [
              { id: "member-1", firstName: "Alex", lastName: "Nguyen", email: "alex@example.test" },
            ],
          }
        : ["One", "Two"].map((name, index) => ({
            id: String(index),
            name,
            conditions: { yearEndAward: { year: 2026, metric: "MANUAL", minimum: null } },
            _count: { memberBadges: 0 },
          })),
    );
    renderPage();
    const one = within(await screen.findByLabelText("One"));
    const two = within(screen.getByLabelText("Two"));
    fireEvent.change(one.getByLabelText("Search name or email"), { target: { value: "Alex" } });
    fireEvent.click(await one.findByRole("button", { name: "Alex Nguyen · alex@example.test" }));
    expect((one.getByRole("button", { name: "Assign award" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect((two.getByRole("button", { name: "Assign award" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  const removableAward = {
    id: "delete-award",
    name: "Helpful colleague · 2026",
    conditions: {
      yearEndAward: { year: 2026, metric: "MANUAL", recipientScope: "ALL", minimum: null },
    },
    _count: { memberBadges: 2 },
  };
  it("explains badge revocation and allows cancelling without a delete request", async () => {
    fetchApi.mockResolvedValue([removableAward]);
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete award: Helpful colleague · 2026" }),
    );
    const dialog = within(screen.getByRole("alertdialog"));
    expect(dialog.getByText(/revokes all badges already granted/)).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(fetchApi.mock.calls.some(([, options]) => options?.method === "DELETE")).toBe(false);
  });
  it("deletes only after confirmation, disables repeat requests and removes the saved award", async () => {
    let rows = [removableAward];
    let complete = () => {};
    fetchApi.mockImplementation(async (_path: string, options?: RequestInit) => {
      if (options?.method === "DELETE") {
        await new Promise<void>((resolve) => {
          complete = resolve;
        });
        rows = [];
        return;
      }
      return rows;
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete award: Helpful colleague · 2026" }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete and revoke badges",
      }),
    );
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Deleting…" }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
    complete();
    expect(
      await screen.findByText("Yearly award deleted and granted badges revoked."),
    ).toBeTruthy();
    expect(fetchApi).toHaveBeenCalledWith("/admin/year-end-awards/delete-award", {
      method: "DELETE",
    });
    expect(screen.queryByLabelText(removableAward.name)).toBeNull();
  });
  it("keeps the confirmation open after a rejected delete so the user can retry or cancel", async () => {
    fetchApi.mockImplementation(async (_path: string, options?: RequestInit) => {
      if (options?.method === "DELETE") throw new Error("Could not delete this award.");
      return [removableAward];
    });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete award: Helpful colleague · 2026" }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete and revoke badges",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Could not delete this award.",
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Delete and revoke badges" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText(removableAward.name)).toBeTruthy();
  });
  it("does not offer Delete or Assign to a read-only viewer", async () => {
    access.canManage = false;
    fetchApi.mockResolvedValue([removableAward]);
    renderPage();
    expect(await screen.findByRole("button", { name: "View recipients" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Delete award/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Assign award" })).toBeNull();
  });

  it("opens recipients in a dialog, keeps paging/search, and restores focus when closed", async () => {
    fetchApi.mockImplementation(async (path: string) => {
      if (path === "/admin/year-end-awards") return [removableAward];
      const query = new URL(path, "http://test").searchParams;
      const searched = !!query.get("search");
      const second = query.get("page") === "2" || searched;
      return {
        items: [
          {
            id: second ? "bee" : "alex",
            unlockedAt: "2026-12-04T00:00:00Z",
            member: {
              id: second ? "bee" : "alex",
              firstName: second ? "Bee" : "Alex",
              lastName: "Nguyen",
              email: second ? "bee@example.test" : "alex@example.test",
              department: "People",
              status: "ACTIVE",
            },
          },
        ],
        total: searched ? 1 : 11,
        totalPages: searched ? 1 : 2,
      };
    });
    renderPage();
    const trigger = await screen.findByRole("button", { name: "View recipients" });
    expect(screen.queryByRole("table")).toBeNull();
    expect(fetchApi.mock.calls.some(([path]) => path.includes("/recipients?"))).toBe(false);
    fireEvent.click(trigger);
    const dialog = within(await screen.findByRole("dialog", { name: removableAward.name }));
    expect(await dialog.findByText("alex@example.test")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Next" }));
    expect(await dialog.findByText("bee@example.test")).toBeTruthy();
    fireEvent.change(dialog.getByLabelText("Search name or email"), { target: { value: "Bee" } });
    await waitFor(() =>
      expect(
        fetchApi.mock.calls.some(([path]) => path.includes("page=1&pageSize=10&search=Bee")),
      ).toBe(true),
    );
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(trigger);
    const reopened = within(await screen.findByRole("dialog"));
    expect((reopened.getByLabelText("Search name or email") as HTMLInputElement).value).toBe("");
    expect(await reopened.findByText("alex@example.test")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("shows a recoverable recipients load error inside the popup", async () => {
    let fail = true;
    fetchApi.mockImplementation(async (path: string) => {
      if (path === "/admin/year-end-awards") return [removableAward];
      if (fail) {
        fail = false;
        throw new Error("offline");
      }
      return { items: [], total: 0, totalPages: 0 };
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "View recipients" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByRole("alert")).toBeTruthy();
    expect(dialog.queryByText("No employees have been assigned this award yet.")).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Try again" }));
    expect(await dialog.findByText("No employees have been assigned this award yet.")).toBeTruthy();
  });

  it("keeps a single recipient popup when another award finishes assigning", async () => {
    let complete: (value: { qualified: number; newlyAssigned: number }) => void = () => {};
    const awards = ["One", "Two"].map((name, index) => ({
      id: String(index),
      name,
      conditions: {
        yearEndAward: { year: 2026, metric: "MANUAL", recipientScope: "ALL", minimum: null },
      },
      _count: { memberBadges: 0 },
    }));
    fetchApi.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/admin/year-end-awards") return awards;
      if (options?.method === "POST")
        return new Promise((resolve) => {
          complete = resolve;
        });
      return { items: [], total: 0, totalPages: 0 };
    });
    renderPage();
    const first = within(await screen.findByLabelText("One"));
    const second = within(screen.getByLabelText("Two"));
    fireEvent.click(first.getByRole("button", { name: "Assign award" }));
    await waitFor(() =>
      expect(fetchApi.mock.calls.some(([path]) => path.endsWith("/assign"))).toBe(true),
    );
    fireEvent.click(second.getByRole("button", { name: "View recipients" }));
    expect(await screen.findByRole("dialog", { name: "Two" })).toBeTruthy();
    complete({ qualified: 1, newlyAssigned: 1 });
    await waitFor(() => expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1));
    expect(await screen.findByRole("dialog", { name: "One" })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1));
    expect(screen.queryByRole("dialog", { name: "Two", hidden: true })).toBeNull();
  });
});
