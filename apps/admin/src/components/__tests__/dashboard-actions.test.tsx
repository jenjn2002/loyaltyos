// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { capabilities } = vi.hoisted(() => ({ capabilities: new Set<string>() }));
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminPermissions: () => ({ can: (key: string) => capabilities.has(key) }) }));
import { DashboardActions } from "../dashboard-actions";

afterEach(cleanup);
beforeEach(() => capabilities.clear());

describe("dashboard workflow guide", () => {
  it("keeps available steps in setup order and excludes removed workflows", () => {
    ["point_type.view", "bank.view", "member.view", "wallet.adjust", "campaign.view", "reward.view", "approval.inbox", "project.view"].forEach((key) => capabilities.add(key));
    render(<MemoryRouter><DashboardActions banks={[]} /></MemoryRouter>);
    const guide = screen.getByRole("list");
    expect(within(guide).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/credit-policy", "/credits/banks", "/members", "/credits/wallets", "/campaigns", "/rewards",
    ]);
    expect(screen.queryByRole("link", { name: /approval|project/i })).toBeNull();
    expect(screen.getByText(/The bank has no unallocated credits/)).toBeTruthy();
  });

  it("shows only destinations available to the current role", () => {
    capabilities.add("reward.view");
    render(<MemoryRouter><DashboardActions banks={[]} /></MemoryRouter>);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/rewards"]);
    expect(screen.queryByText(/The bank has no unallocated credits/)).toBeNull();
  });
});
