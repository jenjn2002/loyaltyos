// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SeedImport } from "../seed-import";

const { fetchApiMock, createUuidMock } = vi.hoisted(() => ({
  fetchApiMock: vi.fn(),
  createUuidMock: vi.fn(() => "seed-request-key"),
}));

vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/lib/api-client", () => ({ fetchApi: fetchApiMock }));
vi.mock("@/lib/random-uuid", () => ({ createUuid: createUuidMock }));

class ControlledFileReader {
  static instances: ControlledFileReader[] = [];
  result: string | ArrayBuffer | null = null;
  onload: ((event: ProgressEvent<FileReader>) => unknown) | null = null;
  onerror: ((event: ProgressEvent<FileReader>) => unknown) | null = null;

  constructor() {
    ControlledFileReader.instances.push(this);
  }

  readAsText(): void {}
  readAsDataURL(): void {}

  finish(result: string): void {
    this.result = result;
    this.onload?.({} as ProgressEvent<FileReader>);
  }
}

const batch = {
  id: "batch-1",
  status: "COMPLETED",
  successRows: 1,
  failedRows: 0,
  report: [{ row: 2, status: "succeeded", amount: 25 }],
};
const adminProfile = { id: "admin-1", programId: "program-1" };

function renderPage(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })): QueryClient {
  render(<QueryClientProvider client={client}><SeedImport /></QueryClientProvider>);
  return client;
}

async function chooseFile(name: string, contents = "email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition"): Promise<HTMLInputElement> {
  const input = screen.getByLabelText("CSV or XLSX allocation table") as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.change(input, { target: { files: [new File([contents], name)] } });
  return input;
}

describe("SeedImport", () => {
  beforeEach(() => {
    ControlledFileReader.instances = [];
    vi.stubGlobal("FileReader", ControlledFileReader);
    fetchApiMock.mockImplementation((path: string) => path === "/admin/me" ? adminProfile : batch);
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    fetchApiMock.mockReset();
    createUuidMock.mockClear();
  });

  it("blocks an unsupported file and does not keep an older allocation ready to submit", async () => {
    const client = renderPage();
    await chooseFile("first.csv");
    ControlledFileReader.instances[0]!.finish("email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition");
    await waitFor(() => expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).value).toContain("member@example.com"));

    await chooseFile("not-a-spreadsheet.txt", "other content");

    expect((await screen.findByRole("alert")).textContent).toContain("Choose a CSV or XLSX file.");
    expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(true);
    client.clear();
  });

  it("blocks an empty CSV, then recovers when a valid file is selected", async () => {
    const client = renderPage();
    await chooseFile("empty.csv", "");
    ControlledFileReader.instances[0]!.finish("");
    expect((await screen.findByRole("alert")).textContent).toContain("The selected file is empty or could not be read.");
    expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(true);

    await chooseFile("recovered.csv");
    const recovered = ControlledFileReader.instances[1]!;
    recovered.finish("email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition");

    await waitFor(() => expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).value).toContain("member@example.com"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false);
    client.clear();
  });

  it("keeps submit disabled while a file is reading and ignores an older read callback", async () => {
    const client = renderPage();
    await chooseFile("first.csv");
    const first = ControlledFileReader.instances[0]!;
    expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).value).toBe("");

    await chooseFile("second.csv");
    const second = ControlledFileReader.instances[1]!;
    second.finish("email,pointType,amount,expiryDays,reason\nsecond@example.com,R,10,,Reason");
    await waitFor(() => expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).value).toContain("second@example.com"));

    first.finish("email,pointType,amount,expiryDays,reason\nfirst@example.com,P,25,,Reason");
    expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).value).toContain("second@example.com");
    expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false);
    client.clear();
  });

  it("allows retry after a request error with the same idempotency key and one confirmation", async () => {
    let postAttempt = 0;
    fetchApiMock.mockImplementation((path: string) => {
      if (path === "/admin/me") return adminProfile;
      postAttempt += 1;
      return postAttempt === 1 ? Promise.reject(new Error("Temporary network error")) : Promise.resolve(batch);
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const client = renderPage();
    await chooseFile("retry.csv");
    ControlledFileReader.instances[0]!.finish("email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition");
    await waitFor(() => expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: "Apply Bulk Seed" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Temporary network error");
    expect((screen.getByRole("button", { name: "Resume saved Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Resume saved Bulk Seed" }));
    await screen.findByRole("heading", { name: "Bulk Seed results" });

    const postCalls = fetchApiMock.mock.calls.filter(([path]) => path === "/admin/credits/seed/import");
    const firstKey = postCalls[0]![1].headers["Idempotency-Key"];
    const secondKey = postCalls[1]![1].headers["Idempotency-Key"];
    expect(firstKey).toBe(secondKey);
    expect(confirm).toHaveBeenCalledTimes(1);
    client.clear();
  });

  it("resumes the exact saved request after remount, with edits blocked until the batch is recovered", async () => {
    let postAttempt = 0;
    fetchApiMock.mockImplementation((path: string) => {
      if (path === "/admin/me") return adminProfile;
      postAttempt += 1;
      return postAttempt === 1 ? Promise.reject(new Error("Response lost")) : Promise.resolve(batch);
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const firstClient = renderPage();
    const content = "email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition";
    await chooseFile("retry-after-reload.csv", content);
    ControlledFileReader.instances[0]!.finish(content);
    await waitFor(() => expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Apply Bulk Seed" }));
    await screen.findByRole("alert");
    const firstRequest = fetchApiMock.mock.calls.find(([path]) => path === "/admin/credits/seed/import")!;
    const savedKey = firstRequest[1].headers["Idempotency-Key"];
    const savedBody = firstRequest[1].body;
    firstClient.clear();
    cleanup();

    const secondClient = renderPage();
    const textarea = await screen.findByLabelText("Seed CSV content") as HTMLTextAreaElement;
    await waitFor(() => expect(textarea.value).toBe(content));
    expect(textarea.disabled).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: "Resume saved Bulk Seed" }));
    await screen.findByRole("heading", { name: "Bulk Seed results" });
    const postCalls = fetchApiMock.mock.calls.filter(([path]) => path === "/admin/credits/seed/import");
    expect(postCalls).toHaveLength(2);
    expect(postCalls[1]![1].headers["Idempotency-Key"]).toBe(savedKey);
    expect(postCalls[1]![1].body).toBe(savedBody);
    secondClient.clear();
  });

  it("keeps a completed receipt locked until Start new is explicitly confirmed", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(true).mockReturnValueOnce(false).mockReturnValueOnce(true);
    const firstClient = renderPage();
    const content = "email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition";
    await chooseFile("complete.csv", content);
    ControlledFileReader.instances[0]!.finish(content);
    await waitFor(() => expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Apply Bulk Seed" }));
    await screen.findByText("Batch ID: batch-1");
    firstClient.clear();
    cleanup();

    const client = renderPage();
    await screen.findByText("Batch ID: batch-1");
    expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Start new Bulk Seed" }));
    expect(screen.getByText("Batch ID: batch-1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start new Bulk Seed" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start new Bulk Seed" }));

    expect(confirm).toHaveBeenCalledTimes(3);
    expect(screen.queryByText("Batch ID: batch-1")).toBeNull();
    expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).disabled).toBe(false);
    expect(screen.getByRole("button", { name: "Apply Bulk Seed" })).toBeTruthy();
    expect(fetchApiMock.mock.calls.filter(([path]) => path === "/admin/credits/seed/import")).toHaveLength(1);
    client.clear();
  });

  it("does not submit if the immutable recovery request cannot be saved", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    const client = renderPage();
    const content = "email,pointType,amount,expiryDays,reason\nmember@example.com,P,25,,Recognition";
    await chooseFile("large.xlsx", content);
    ControlledFileReader.instances[0]!.finish(`data:application/octet-stream;base64,${btoa(content)}`);
    await waitFor(() => expect((screen.getByRole("button", { name: "Apply Bulk Seed" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Apply Bulk Seed" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Try a smaller file");
    expect(fetchApiMock.mock.calls.filter(([path]) => path === "/admin/credits/seed/import")).toHaveLength(0);
    client.clear();
  });

  it("scopes saved operations to the signed-in program and admin", async () => {
    const key = "bulk-seed-import:program-1:admin-1";
    window.localStorage.setItem(key, JSON.stringify({
      key: "saved-key",
      payload: { format: "csv", content: "saved CSV", sourceName: "saved.csv" },
      status: "pending",
    }));
    fetchApiMock.mockImplementation((path: string) => path === "/admin/me" ? { id: "admin-2", programId: "program-1" } : batch);
    const client = renderPage();
    await waitFor(() => expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).disabled).toBe(false));
    expect(screen.queryByRole("button", { name: "Resume saved Bulk Seed" })).toBeNull();
    expect(window.localStorage.getItem(key)).not.toBeNull();
    client.clear();
  });

  it("does not expose a cached previous admin's saved operation while the current profile is refetched", async () => {
    const oldKey = "bulk-seed-import:program-1:admin-1";
    window.localStorage.setItem(oldKey, JSON.stringify({
      key: "old-admin-key",
      payload: { format: "csv", content: "old admin CSV", sourceName: "old.csv" },
      status: "pending",
    }));
    let resolveProfile: ((profile: typeof adminProfile) => void) | undefined;
    fetchApiMock.mockImplementation((path: string) => {
      if (path === "/admin/me") return new Promise<typeof adminProfile>((resolve) => { resolveProfile = resolve; });
      return batch;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["admin-me"], adminProfile);
    renderPage(client);

    expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Resume saved Bulk Seed" })).toBeNull();
    resolveProfile?.({ id: "admin-2", programId: "program-1" });
    await waitFor(() => expect((screen.getByLabelText("Seed CSV content") as HTMLTextAreaElement).disabled).toBe(false));
    expect(screen.queryByRole("button", { name: "Resume saved Bulk Seed" })).toBeNull();
    expect(window.localStorage.getItem(oldKey)).not.toBeNull();
    client.clear();
  });
});
