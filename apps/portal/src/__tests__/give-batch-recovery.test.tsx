import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import i18n from "../lib/i18n";
import Credits from "../pages/credits";

const batchId = "grant-1:2027-10-16T09:07:31.000Z";
const wallet = {
  pointTypeId: "p-id", code: "P", name: "P-credit", unitLabel: "P", description: null, icon: null,
  color: null, expiryMode: "PER_GRANT" as const, expiryDays: null, fixedExpiryAt: null, expiryAt: null,
  expiryWarningDays: [], transferable: true, redeemable: true, exchangeable: false, cashEligible: false,
  bankEnabled: false, giveEnabled: true, giveSource: "BALANCE" as const, requireGiveMessage: false,
  allowMultiRecipient: false, maxRecipients: 1, pairLimit: null, pairLimitPeriodDays: 0,
  balance: 100, totalEarned: 100, totalSpent: 0, expiredPoints: 0, isPrimary: true,
  showZeroBalance: true, allowance: null,
  creditBatches: [{ id: batchId, grantTransactionId: "grant-1", grantedAt: "2026-10-16T09:07:31.000Z", originalAmount: 100, remainingAmount: 100, expiresAt: "2027-10-16T09:07:31.000Z" }],
  transferTargets: [{ id: "r-id", code: "R", name: "R-credit", unitLabel: "R", color: null, sourceAmount: 1, destinationAmount: 1 }],
};

function renderCredits() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={["/credits?section=recognition"]}><Credits /></MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

function baseResponse(url: URL): Response {
  let data: unknown = {};
  if (url.pathname.endsWith("/members/me/credits")) data = [wallet];
  else if (url.pathname.endsWith("/members/me/credits/exchange-requests")) data = { items: [], total: 0, page: 1, pageSize: 10, totalPages: 1 };
  else if (url.pathname.endsWith("/members/directory")) data = { items: [{ id: "colleague-1", email: "lee@example.com", firstName: "Lee", lastName: "Chen", department: null, photoUrl: null }], totalPages: 1 };
  else if (url.pathname.endsWith("/credits/categories")) data = [];
  else if (url.pathname.endsWith("/members/me/recognition-feed")) data = { items: [], total: 0, page: 1, totalPages: 1 };
  return Response.json({ data });
}

beforeEach(async () => {
  await i18n.changeLanguage("en-US");
  sessionStorage.setItem("member-id", "member-test");
  sessionStorage.setItem("program-id", "program-test");
  sessionStorage.removeItem("loyaltyos:pending-give:v1:program-test:member-test");
});

afterEach(() => {
  cleanup();
  sessionStorage.removeItem("auth-token");
  sessionStorage.removeItem("member-id");
  sessionStorage.removeItem("program-id");
  sessionStorage.removeItem("loyaltyos:pending-give:v1:program-test:member-test");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each(["POINT_BATCH_INSUFFICIENT", "POINT_BATCH_NOT_AVAILABLE", "POINT_BATCH_SELECTION_NOT_ALLOWED"])("unlocks a rejected batch for correction after %s", async (code) => {
  const requests: Array<{ key: string; body: string }> = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname.endsWith("/credits/give") && init?.method === "POST") {
      requests.push({ key: new Headers(init.headers).get("Idempotency-Key") ?? "", body: String(init.body ?? "") });
      return requests.length === 1
        ? Response.json({ error: { code, message: "The selected batch is unavailable." } }, { status: 422 })
        : Response.json({ data: { transactions: [], idempotent: false } }, { status: 201 });
    }
    return baseResponse(url);
  }));
  vi.spyOn(window, "confirm").mockReturnValue(true);

  const view = renderCredits();
  const batch = await screen.findByLabelText("P-credit batch to use");
  fireEvent.change(batch, { target: { value: batchId } });
  fireEvent.change(await screen.findByRole("combobox", { name: "Recipient 1" }), { target: { value: "colleague-1" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Amount for recipient 1" }), { target: { value: "10" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm & send" }));

  await waitFor(() => expect(sessionStorage.getItem("loyaltyos:pending-give:v1:program-test:member-test")).toBeNull());
  expect(screen.queryByRole("button", { name: "Resume pending Give" })).toBeNull();
  expect(screen.getByLabelText("P-credit batch to use")).toBeEnabled();
  expect(screen.getByRole("textbox", { name: "Amount for recipient 1" })).toBeEnabled();
  expect(requests).toHaveLength(1);

  fireEvent.change(screen.getByRole("textbox", { name: "Amount for recipient 1" }), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm & send" }));
  expect(await screen.findByText("Recognition sent successfully.")).toBeInTheDocument();
  expect(requests).toHaveLength(2);
  expect(requests[1]?.key).not.toBe(requests[0]?.key);
  expect(JSON.parse(requests[1]!.body).recipients[0].amount).toBe(5);
  view.client.clear();
});
