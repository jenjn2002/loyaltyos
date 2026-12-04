// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApi } = vi.hoisted(() => ({ fetchApi: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ fetchApi }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text, memberFieldLabel: (field: { label: string }) => field.label }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import { MemberDetailPage } from "../member-detail";
import { RewardsEditorPage } from "../rewards/rewards-editor";

afterEach(cleanup);
beforeEach(() => {
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (path: string) => {
    if (path === "/admin/me") return { capabilities: {} };
    if (path === "/credit-policy") return { creditValue: null };
    if (path === "/members/member-1" || path === "/admin/rewards/reward-1") throw new Error("Connection interrupted");
    return [];
  });
});
function renderRecord(path: string, route: string, page: JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={page} /></Routes></MemoryRouter></QueryClientProvider>);
}

describe("record load error recovery", () => {
  it("explains member load failure and retries the same record", async () => {
    renderRecord("/members/member-1", "/members/:id", <MemberDetailPage />);
    expect(await screen.findByText("Could not load this member.")).toBeTruthy();
    expect(screen.getByText("Connection interrupted")).toBeTruthy();
    expect(screen.queryByText("Member not found")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(fetchApi.mock.calls.filter(([path]) => path === "/members/member-1")).toHaveLength(2));
  });

  it("keeps a failed reward edit out of an empty editable form", async () => {
    renderRecord("/rewards/reward-1/edit", "/rewards/:id/edit", <RewardsEditorPage />);
    expect(await screen.findByText("Could not load this reward.")).toBeTruthy();
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(screen.getByRole("link", { name: /Back/ }).getAttribute("href")).toBe("/rewards");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(fetchApi.mock.calls.filter(([path]) => path === "/admin/rewards/reward-1")).toHaveLength(2));
  });
});
