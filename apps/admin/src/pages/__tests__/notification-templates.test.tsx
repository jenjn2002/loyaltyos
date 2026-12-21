// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

const templateLoadState = vi.hoisted(()=>({ fail: false }));

vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/api-client", () => ({
  fetchApi: async (path: string) => {
    if (path === "/branding") return { systemName: "Member Hub" };
    if (path === "/admin/me") return { capabilities: { "notification.manage": true } };
    if (path === "/admin/notification-templates/triggers") {
      return ["integration.member_anniversary", "credit.admin_issued", "reward.redemption.rejected"];
    }
    if (path.startsWith("/admin/notification-templates?")) {
      if (templateLoadState.fail) throw new Error("offline");
      return {
        items: [{
          id: "template-1",
          name: "Member anniversary",
          locale: "vi-VN",
          channel: "IN_APP",
          subject: "Chúc mừng ngày kỷ niệm",
          bodyHtml: null,
          bodyText: "Chúc mừng {{member.firstName}}",
          triggerEvent: "integration.member_anniversary",
          transactional: false,
          fallbackChannel: null,
          createdAt: "2026-10-01T00:00:00.000Z",
        }],
        total: 1,
        page: 1,
        pageSize: 100,
        totalPages: 1,
      };
    }
    return {};
  },
}));

import { NotificationTemplatesPage } from "../notification-templates";

afterEach(()=>{cleanup();templateLoadState.fail=false;});

describe("notification template trigger catalog", () => {
  it("loads saved trigger keys into create/edit and documents variables for runtime events", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter><NotificationTemplatesPage /></MemoryRouter>
      </QueryClientProvider>,
    );

    const triggerSelect = await screen.findByLabelText("Notification type");
    expect(within(triggerSelect).getByRole("option", { name: /Integration Member Anniversary/ })).toBeTruthy();
    expect(within(triggerSelect).getByRole("option", { name: /Admin-issued points/ })).toBeTruthy();
    expect(within(triggerSelect).queryByRole("option", { name: /Reward redemption rejected/ })).toBeNull();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Templates" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("button", { name: "Edit translations" }));
    expect((triggerSelect as HTMLSelectElement).value).toBe("integration.member_anniversary");

    expect(within(triggerSelect).queryByRole("option", { name: /Reward fulfillment updated/ })).toBeNull();

    fireEvent.change(triggerSelect, { target: { value: "credit.redeemed" } });
    expect(screen.getByText("{{pointType.name}}")).toBeTruthy();

    fireEvent.change(triggerSelect, { target: { value: "credit.admin_issued" } });
    expect(screen.getByText("{{reason}}")).toBeTruthy();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Templates" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const previewData = await screen.findByLabelText("Preview data (JSON)") as HTMLTextAreaElement;
    expect(JSON.parse(previewData.value).program.name).toBe("Member Hub");
    act(() => client.setQueryData(["system-branding", "authenticated"], { systemName: "Rewards Center" }));
    await waitFor(() => expect(JSON.parse(previewData.value).program.name).toBe("Rewards Center"));
    const customData = JSON.stringify({ program: { name: "My custom preview" } });
    fireEvent.change(previewData, { target: { value: customData } });
    act(() => client.setQueryData(["system-branding", "authenticated"], { systemName: "Team Rewards" }));
    await waitFor(() => expect(previewData.value).toBe(customData));
    client.clear();
  });
  it("keeps an old trigger available when editing its saved template", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter><NotificationTemplatesPage /></MemoryRouter></QueryClientProvider>);
    const triggerSelect = await screen.findByLabelText("Notification type");
    expect(within(triggerSelect).queryByRole("option", { name: /Reward fulfillment updated/ })).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Templates" }), { button: 0, ctrlKey: false });
    await screen.findByRole("button", { name: "Edit translations" });
    act(()=>client.setQueryData(["notification-templates", 1, ""], {
      items: [{ id: "old-template", name: "Old reward update", locale: "en-US", channel: "IN_APP", subject: "Reward update", bodyHtml: null, bodyText: "{{reward.name}} {{statusLabel}}", triggerEvent: "reward.fulfillment_changed", transactional: false, fallbackChannel: null, createdAt: "2026-10-01T00:00:00Z" }],
      total: 1, page: 1, pageSize: 100, totalPages: 1,
    }));
    await screen.findByText("Old reward update");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Templates" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("button", { name: "Edit translations" }));
    expect((triggerSelect as HTMLSelectElement).value).toBe("reward.fulfillment_changed");
    expect(await screen.findByText("Retained for older templates. This event is outside the current program flow.")).toBeTruthy();
    expect(screen.getByText("{{statusLabel}}")).toBeTruthy();
    client.clear();
  });

  it("separates a load error from an empty catalog and recovers on retry", async () => {
    templateLoadState.fail=true;
    const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
    render(<QueryClientProvider client={client}><MemoryRouter><NotificationTemplatesPage /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText("Notification templates could not be loaded.")).toBeTruthy();
    expect(screen.queryByText("No notification templates found.")).toBeNull();
    expect(screen.queryByRole("button",{name:"Create the first template"})).toBeNull();
    templateLoadState.fail=false;
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Templates" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("button",{name:"Try again"}));
    expect(await screen.findByRole("button",{name:"Edit translations"})).toBeTruthy();
    client.clear();
  });

});
