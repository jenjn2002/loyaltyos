import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import Badges from "../pages/badges";
import i18n from "../lib/i18n";

const badges = [
  { badge: { id: "helper", name: "Team helper", description: "Recognised for helping colleagues.\nKeep sharing your knowledge.", imageUrl: "/helper.png", type: "ACHIEVEMENT" }, unlocked: true, unlockedAt: "2026-12-01T18:00:00.000Z", currentValue: 5, targetValue: 5 },
  { badge: { id: "mentor", name: "Mentor", description: "Help ten colleagues to unlock this badge.", imageUrl: null, type: "ACHIEVEMENT" }, unlocked: false, unlockedAt: null, currentValue: 3, targetValue: 10 },
  { badge: { id: "legacy", name: "Early member", description: null, imageUrl: null, type: "ACHIEVEMENT" }, unlocked: true, unlockedAt: null, currentValue: 0, targetValue: 0 },
];
beforeEach(async () => {
  await i18n.changeLanguage("en-US");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function(this: HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function(this: HTMLDialogElement) { this.open = false; } });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: badges })));
});
afterEach(() => {
  cleanup(); vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});
function openBadges() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><Badges /></QueryClientProvider>);
  return client;
}
it("opens a badge description, switches badges in the dialog and restores focus on Escape", async () => {
  const client = openBadges();
  const trigger = await screen.findByRole("button", { name: "Team helper" });
  expect(screen.queryByText(/Recognised for helping/)).toBeNull();
  trigger.focus(); fireEvent.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "Your badges" });
  expect(within(dialog).getByText(/Recognised for helping colleagues/)).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "Team helper" })).toHaveAttribute("aria-pressed", "true");
  // Vietnam time: 18:00 UTC is the next local date.
  expect(dialog.querySelector("time")?.textContent).toBe("12/2/2026");
  fireEvent.click(within(dialog).getByRole("button", { name: "Mentor" }));
  expect(within(dialog).getByRole("heading", { name: "Mentor" })).toBeVisible();
  expect(within(dialog).getByText("Help ten colleagues to unlock this badge.")).toBeVisible();
  expect(within(dialog).getByRole("progressbar", { name: "Badge progress" })).toHaveAttribute("value", "3");
  fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe("");
  client.clear();
});
it("opens locked badges, handles missing descriptions and closes from the button or backdrop", async () => {
  const client = openBadges();
  fireEvent.click(await screen.findByRole("button", { name: "Mentor" }));
  let dialog = await screen.findByRole("dialog", { name: "Your badges" });
  expect(within(dialog).getByText("Not unlocked yet")).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Early member" }));
  expect(within(dialog).getByText("No description has been added for this badge.")).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close badge details" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Early member" }));
  dialog = await screen.findByRole("dialog", { name: "Your badges" });
  fireEvent.click(dialog);
  expect(screen.queryByRole("dialog")).toBeNull();
  client.clear();
});
