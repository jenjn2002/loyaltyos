// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CreditsManagementPage } from "../credits-management";

vi.mock("@/lib/ui-text", () => ({ ui: (value: string) => value }));
vi.mock("@/i18n", () => ({ default: { language: "en" } }));
vi.mock("@/lib/admin-permissions", () => ({ useAdminPermissions: () => ({ can: () => true, isSuccess: true }) }));
vi.mock("@/lib/api-client", () => ({ configuredProgramId: () => "program-test", fetchApi: async (path: string) => path.endsWith("point-types") ? [
  { id: "p", code: "P", name: "P-credit", expiryMode: "PER_GRANT", expiryOptionsDays: [180, 365], isActive: true },
  { id: "r", code: "R", name: "R-credit", expiryMode: "NEVER", expiryOptionsDays: [], isActive: true },
] : [] }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("offers profile fields only and downloads a template without credit or username columns", async () => {
  let template!: Blob;
  URL.createObjectURL=vi.fn((blob:Blob)=>{template=blob;return "blob:import-template";});URL.revokeObjectURL=vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype,"click").mockImplementation(()=>{});
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><CreditsManagementPage section="import" /></QueryClientProvider>);
  const download=await screen.findByRole("button",{name:"Download CSV template"});
  await waitFor(()=>expect((download as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByRole("checkbox",{name:/Target balance|Batch expiry|Username/})).toBeNull();
  fireEvent.click(download);
  const text=await new Promise<string>(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.readAsText(template);});
  expect(text.split("\n")[0]).toBe("email");
  expect(text).not.toMatch(/balance_|expiry_|username/);
  client.clear();
});

it("clears the old content and prevents submit while the selected file is still being read", async () => {
  let finishRead!: (result: string) => void;
  class PendingFileReader {
    result: string | ArrayBuffer | null = null;
    onload: ((event: ProgressEvent<FileReader>) => unknown) | null = null;
    onerror: ((event: ProgressEvent<FileReader>) => unknown) | null = null;
    readAsText(): void {
      finishRead = (result) => {
        this.result = result;
        this.onload?.({} as ProgressEvent<FileReader>);
      };
    }
    readAsDataURL(): void {}
  }
  vi.stubGlobal("FileReader", PendingFileReader);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CreditsManagementPage section="import" /></QueryClientProvider>);
  const file = new File(["email,firstName\nmember@example.com,Member"], "members.csv");
  fireEvent.change(screen.getByLabelText("CSV or XLSX file"), { target: { files: [file] } });

  expect((screen.getByRole("button", { name: "Import members" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByLabelText("CSV content") as HTMLTextAreaElement).value).toBe("");
  finishRead("email,firstName\nmember@example.com,Member");
  await waitFor(() => expect((screen.getByLabelText("CSV content") as HTMLTextAreaElement).value).toContain("member@example.com"));
  expect((screen.getByRole("button", { name: "Import members" }) as HTMLButtonElement).disabled).toBe(false);
  client.clear();
});
