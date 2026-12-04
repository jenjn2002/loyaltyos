import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import i18n from "../lib/i18n";
import Credits from "../pages/credits";

const wallet = {
  pointTypeId: "p-id", code: "P", name: "P-credit", unitLabel: "P", description: null, icon: null,
  color: null, expiryMode: "NEVER" as const, expiryDays: null, fixedExpiryAt: null, expiryAt: null,
  expiryWarningDays: [], transferable: true, redeemable: true, exchangeable: false, cashEligible: false,
  bankEnabled: false, giveEnabled: true, giveSource: "BALANCE" as const, requireGiveMessage: false,
  allowMultiRecipient: false, maxRecipients: 1, pairLimit: null, pairLimitPeriodDays: 0,
  balance: 100, totalEarned: 100, totalSpent: 0, expiredPoints: 0, isPrimary: true,
  showZeroBalance: true, allowance: null,
  transferTargets: [{ id: "r-id", code: "R", name: "R-credit", unitLabel: "R", color: null, sourceAmount: 1, destinationAmount: 1 }],
};

function renderCredits(initialRoute: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[initialRoute]}><Credits /></MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

function stubBaseApi() {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin);
    let data: unknown = {};
    if (url.pathname.endsWith("/members/me/credits")) data = [wallet];
    else if (url.pathname.endsWith("/members/me/credits/exchange-requests")) data = { items: [], total: 0, page: 1, pageSize: 10, totalPages: 1 };
    else if (url.pathname.endsWith("/members/directory")) data = { items: [{ id: "colleague-1", email: "lee@example.com", firstName: "Lee", lastName: "Chen", department: null, photoUrl: null }], totalPages: 1 };
    else if (url.pathname.endsWith("/credits/categories")) data = [];
    else if (url.pathname.endsWith("/members/me/recognition-feed")) data = { items: [], total: 0, page: 1, totalPages: 1 };
    return Response.json({ data });
  });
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
  sessionStorage.removeItem("loyaltyos:pending-give:v1:program-test:other-member");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("resumes a lost-response Give with the same saved request and isolates it by account", async () => {
  const requests: Array<{ key: string; body: string }> = [];
  const committedKeys = new Set<string>();
  let commits = 0;
  const baseFetch = stubBaseApi();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname.endsWith("/credits/give") && init?.method === "POST") {
      const key = new Headers(init.headers).get("Idempotency-Key") ?? "";
      const body = String(init.body ?? "");
      requests.push({ key, body });
      if (!committedKeys.has(key)) {
        committedKeys.add(key);
        commits += 1;
      }
      if (requests.length === 1) {
        return Response.json({ error: { code: "TIMEOUT", message: "Response lost after commit" } }, { status: 503 });
      }
      return Response.json({ data: { transactions: [], idempotent: true } }, { status: 200 });
    }
    return baseFetch(input, init);
  }));
  vi.spyOn(window, "confirm").mockReturnValue(true);

  const firstView = renderCredits("/credits?section=recognition");
  fireEvent.change(await screen.findByRole("combobox", { name: "Recipient 1" }), { target: { value: "colleague-1" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Amount for recipient 1" }), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm & send" }));
  expect(await screen.findByText("Response lost after commit")).toBeInTheDocument();
  expect(requests).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Resume pending Give" })).toBeInTheDocument();
  firstView.unmount();
  firstView.client.clear();

  sessionStorage.setItem("member-id", "other-member");
  const otherAccountView = renderCredits("/credits?section=recognition");
  expect(await screen.findByRole("button", { name: "Confirm & send" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Resume pending Give" })).toBeNull();
  expect(requests).toHaveLength(1);
  otherAccountView.unmount();
  otherAccountView.client.clear();

  sessionStorage.setItem("member-id", "member-test");
  const resumedView = renderCredits("/credits?section=recognition");
  const resume = await screen.findByRole("button", { name: "Resume pending Give" });
  expect(requests).toHaveLength(1); // Reload and account switch do not auto-replay it.
  fireEvent.click(resume);

  expect(await screen.findByText("Recognition sent successfully.")).toBeInTheDocument();
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[0]?.key).toBeTruthy();
  expect(requests[1]?.key).toBe(requests[0]?.key);
  expect(requests[1]?.body).toBe(requests[0]?.body);
  expect(commits).toBe(1);
  expect(sessionStorage.getItem("loyaltyos:pending-give:v1:program-test:member-test")).toBeNull();
  resumedView.client.clear();
});

it("shows the wallet-specific yearly cap message and unlocks a safely rejected draft", async () => {
  const baseFetch = stubBaseApi();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname.endsWith("/credits/give") && init?.method === "POST") {
      return Response.json({ error: { code: "POINT_YEARLY_GIVE_LIMIT_EXCEEDED", message: "The yearly cap was exceeded." } }, { status: 422 });
    }
    return baseFetch(input, init);
  }));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const view = renderCredits("/credits?section=recognition");
  fireEvent.change(await screen.findByRole("combobox", { name: "Recipient 1" }), { target: { value: "colleague-1" } });
  const amount = screen.getByRole("textbox", { name: "Amount for recipient 1" });
  fireEvent.change(amount, { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm & send" }));

  expect(await screen.findByText("This Give would exceed the yearly limit for the selected wallet.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Resume pending Give" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "Amount for recipient 1" })).toBeEnabled();
  expect(sessionStorage.getItem("loyaltyos:pending-give:v1:program-test:member-test")).toBeNull();
  view.client.clear();
});

it("retains a selected batch when resuming a saved request after reload",async()=>{
  const payload={sourcePointTypeId:"p-id",destinationPointTypeId:"r-id",sourceBatchId:"grant-b:2027-10-16T09:07:31.000Z",recipients:[{memberId:"colleague-1",amount:10}],message:"Thanks for helping"};
  sessionStorage.setItem("loyaltyos:pending-give:v1:program-test:member-test",JSON.stringify({version:1,memberId:"member-test",programId:"program-test",createdAt:new Date().toISOString(),idempotencyKey:"batch-retry-request",payload}));
  const base=stubBaseApi();let sent:unknown,key:unknown;
  vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{if(String(input).includes("/credits/give")&&init?.method==="POST"){sent=JSON.parse(String(init.body));key=new Headers(init.headers).get("Idempotency-Key");return Response.json({data:{transactions:[],idempotent:true}});}return base(input,init);}));
  vi.spyOn(window,"confirm").mockReturnValue(true);const view=renderCredits("/credits?section=recognition");
  await waitFor(()=>expect((screen.getByLabelText("P-credit batch to use") as HTMLSelectElement).value).toBe(payload.sourceBatchId));
  fireEvent.click(screen.getByRole("button",{name:"Resume pending Give"}));
  await waitFor(()=>expect(sent).toEqual(payload));expect(key).toBe("batch-retry-request");view.client.clear();
});
