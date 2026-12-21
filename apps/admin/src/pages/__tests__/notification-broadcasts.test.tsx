// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApiMock, createUuidMock } = vi.hoisted(() => ({
  fetchApiMock: vi.fn(),
  createUuidMock: vi.fn(() => "broadcast-request-key"),
}));

vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/api-client", () => ({ fetchApi: fetchApiMock }));
vi.mock("@/lib/random-uuid", () => ({ createUuid: createUuidMock }));

import { NotificationBroadcastsPage } from "../notification-broadcasts";

const adminProfile = { id: "admin-1", programId: "program-1", capabilities: { "notification.view": true, "notification.manage": true } };
const emptyHistory = { items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 };

function renderPage(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><NotificationBroadcastsPage /></QueryClientProvider>);
  return client;
}

describe("NotificationBroadcastsPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    fetchApiMock.mockReset();
    createUuidMock.mockClear();
    let postCount = 0;
    fetchApiMock.mockImplementation((path: string, options?: RequestInit & { headers?: Record<string, string> }) => {
      if (path === "/admin/me") return Promise.resolve(adminProfile);
      if (path === "/admin/notification-broadcasts/audience-options") return Promise.resolve({ activeMemberCount: 1, departments: [], pushConfigured: false });
      if (path.startsWith("/admin/notification-broadcasts?page=")) return Promise.resolve(emptyHistory);
      if (path === "/admin/notification-broadcasts" && options?.method === "POST") {
        postCount += 1;
        if (postCount === 1) return Promise.reject(new Error("Connection interrupted"));
        return Promise.resolve({ broadcast: { id: "broadcast-1", recipientCount: 1 }, idempotent: true });
      }
      return Promise.resolve({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 });
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    fetchApiMock.mockReset();
  });

  it("reviews before sending and retries an interrupted request with the saved key and payload", async () => {
    const client = renderPage();
    await screen.findByRole("heading", { name: "Create a broadcast" });
    await waitFor(() => expect((screen.getByLabelText("Title") as HTMLInputElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Policy update" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Please read the updated policy." } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Broadcast history" }), { button: 0, ctrlKey: false });
    expect(screen.queryByRole("button", { name: "Review message" })).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Create broadcast" }), { button: 0, ctrlKey: false });
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Policy update");
    fireEvent.click(screen.getByRole("button", { name: "Review message" }));

    const sendButton = await screen.findByRole("button", { name: "Send to 1 members" });
    fireEvent.click(sendButton);
    await screen.findByRole("alert");
    expect((screen.getByRole("button", { name: "Back to edit" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.queryByLabelText("Title") as HTMLInputElement | null)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Send to 1 members" }));
    await screen.findByRole("status");
    const posts = fetchApiMock.mock.calls.filter(([path, options]) => path === "/admin/notification-broadcasts" && options?.method === "POST");
    expect(posts).toHaveLength(2);
    expect(createUuidMock).toHaveBeenCalledTimes(1);
    expect(posts[0]?.[1]?.headers).toEqual({ "Idempotency-Key": "broadcast-request-key" });
    expect(posts[1]?.[1]?.headers).toEqual({ "Idempotency-Key": "broadcast-request-key" });
    expect(posts[1]?.[1]?.body).toBe(posts[0]?.[1]?.body);
    expect(window.localStorage.getItem("notification-broadcast:program-1:admin-1")).toBeNull();
    client.clear();
  });
  it("restores an ambiguous broadcast after remount and safely resumes the original request", async () => {
    const client = renderPage();
    await waitFor(() => expect((screen.getByLabelText("Title") as HTMLInputElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Saved notice" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Keep this exact request." } });
    fireEvent.click(screen.getByRole("button", { name: "Review message" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send to 1 members" }));
    await screen.findByRole("alert");
    const originalRequest = fetchApiMock.mock.calls.find(([path, options]) => path === "/admin/notification-broadcasts" && options?.method === "POST")![1];
    cleanup(); client.clear();
    const nextClient = renderPage();
    await screen.findByText("A saved broadcast is ready to resume. Retry the same message to check its result safely.");
    fireEvent.click(screen.getByRole("button", { name: "Send to 1 members" }));
    await waitFor(() => expect(window.localStorage.getItem("notification-broadcast:program-1:admin-1")).toBeNull());
    const posts = fetchApiMock.mock.calls.filter(([path, options]) => path === "/admin/notification-broadcasts" && options?.method === "POST");
    expect(posts).toHaveLength(2); expect(posts[1][1].body).toBe(originalRequest.body); expect(posts[1][1].headers).toEqual(originalRequest.headers);
    expect(createUuidMock).toHaveBeenCalledTimes(1); nextClient.clear();
  });

});
