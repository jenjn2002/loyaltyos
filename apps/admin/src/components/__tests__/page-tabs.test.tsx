// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/ui-text", () => ({ ui: (text: string) => text }));
import { PageTabs, PageTab } from "../ui/page-tabs";
function DraftForm() { const [value, setValue] = useState(""); return <label>Draft<input value={value} onChange={event => setValue(event.target.value)} /></label>; }
function Example({ editable = true }: { editable?: boolean }) { return <PageTabs label="Example sections" tabs={[{value:"details",label:"Details",show:editable},{value:"history",label:"History"}]}>
  {editable && <PageTab value="details"><DraftForm /><label>Upload<input type="file" /></label><button>Save draft</button></PageTab>}
  <PageTab value="history"><p id="history-record">Saved record</p><button>Export history</button></PageTab>
</PageTabs>; }
afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });
function select(name: string) { fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false }); }
it("shows one panel and preserves draft text and selected files across tab changes", () => {
  render(<Example />);
  fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "Unsaved draft" } });
  const file = new File(["credits"], "credits.csv", { type: "text/csv" });
  fireEvent.change(screen.getByLabelText("Upload"), { target: { files: [file] } });
  select("History");
  expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
  expect(screen.getByRole("button", { name: "Export history" })).toBeTruthy();
  select("Details");
  expect((screen.getByLabelText("Draft") as HTMLInputElement).value).toBe("Unsaved draft");
  expect((screen.getByLabelText("Upload") as HTMLInputElement).files?.[0]).toBe(file);
});
it("opens an existing deep link and responds to later hash navigation", async () => {
  window.history.replaceState(null, "", "/#history-record");render(<Example />);
  await waitFor(() => expect(screen.getByRole("tab", { name: "History" }).getAttribute("aria-selected")).toBe("true"));
  select("Details");expect(screen.getByRole("button", { name: "Save draft" })).toBeTruthy();
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Export history" })).toBeTruthy());
});
it("selects an available section when editing is not permitted", () => {
  render(<Example editable={false} />);
  expect(screen.queryByRole("tab", { name: "Details" })).toBeNull();
  expect(screen.getByRole("button", { name: "Export history" })).toBeTruthy();
});
it("supports keyboard navigation between sections", async () => {
  render(<Example />);
  const first = screen.getByRole("tab", { name: "Details" });first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  await waitFor(() => expect(screen.getByRole("tab", { name: "History" }).getAttribute("aria-selected")).toBe("true"));
});
