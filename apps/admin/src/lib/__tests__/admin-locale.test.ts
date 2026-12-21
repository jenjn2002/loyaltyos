// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import i18n, { getStoredLocale, persistLocale } from "@/i18n";
import { restoreAdminSession } from "../api-client";
const mockFetch = vi.fn();
beforeEach(async () => { localStorage.clear(); mockFetch.mockReset(); vi.stubGlobal("fetch", mockFetch); await i18n.changeLanguage("en-US"); });
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
it("starts in English and uses English when an older profile has no valid locale", async () => {
  expect(getStoredLocale()).toBe("en-US");
  mockFetch.mockResolvedValue(Response.json({ data: { id: "new-admin", locale: null } }));
  await i18n.changeLanguage("vi-VN");
  expect(await restoreAdminSession()).toBe(true);
  expect(i18n.language).toBe("en-US");
  expect(getStoredLocale()).toBe("en-US");
});
it("preserves an explicitly selected Vietnamese preference and synchronizes the profile", async () => {
  persistLocale("vi-VN", "admin-a");
  mockFetch.mockImplementation(async (_url, options) => Response.json({ data: { id: "admin-a", locale: options?.method === "PATCH" ? "vi-VN" : "en-US" } }));
  expect(await restoreAdminSession()).toBe(true);
  expect(i18n.language).toBe("vi-VN");
  expect(mockFetch.mock.calls.some(([, options]) => options?.method === "PATCH" && options.body === JSON.stringify({ locale: "vi-VN" }))).toBe(true);
});
it("does not apply another account's cached language to an English account", async () => {
  persistLocale("vi-VN", "admin-a");
  mockFetch.mockResolvedValue(Response.json({ data: { id: "admin-b", locale: "en-US" } }));
  expect(await restoreAdminSession()).toBe(true);
  expect(i18n.language).toBe("en-US");
  expect(mockFetch.mock.calls.some(([, options]) => options?.method === "PATCH")).toBe(false);
});
