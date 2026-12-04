import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "../lib/i18n";
import Credits from "../pages/credits";

const wallet = {
  pointTypeId: "p-id",
  code: "P",
  name: "P-credit",
  unitLabel: "P",
  description: null,
  icon: null,
  color: null,
  expiryMode: "NEVER" as const,
  expiryDays: null,
  fixedExpiryAt: null,
  expiryAt: null,
  expiryWarningDays: [],
  transferable: true,
  redeemable: true,
  exchangeable: false,
  cashEligible: false,
  bankEnabled: false,
  giveEnabled: true,
  giveSource: "BALANCE" as const,
  requireGiveMessage: false,
  allowMultiRecipient: false,
  maxRecipients: 1,
  pairLimit: null,
  pairLimitPeriodDays: 0,
  balance: 100,
  totalEarned: 100,
  totalSpent: 0,
  expiredPoints: 0,
  isPrimary: true,
  showZeroBalance: true,
  allowance: null,
  transferTargets: [{ id: "p-id", code: "P", name: "P-credit", unitLabel: "P", color: null, sourceAmount: 1, destinationAmount: 1 }],
};

const feedItem = {
  id: "give-in-1",
  pointTypeId: "p-id",
  action: "GIVE_IN",
  amount: 25,
  balanceAfter: 75,
  source: "member:give",
  reason: null,
  message: "Thanks for the help",
  category: null,
  counterpartyMemberId: "sender-1",
  counterparty: { id: "sender-1", firstName: "Alex", lastName: "Nguyen", email: "alex@example.com" },
  pointType: { id: "p-id", code: "P", name: "P-credit", unitLabel: "P", color: null },
  metadata: null,
  createdAt: "2026-10-01T12:00:00.000Z",
};

function stubCreditsApi(onGive?: () => void, batches?: { id:string; grantTransactionId:string; grantedAt:string; originalAmount:number;remainingAmount:number; expiresAt:string }[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input.toString(), window.location.origin);
    if (url.pathname.endsWith("/credits/give") && init?.method === "POST") {
      onGive?.();
      return Response.json({ data: { transactions: [] } });
    }
    let data: unknown = {};
    if (url.pathname.endsWith("/members/me/credits")) data = [{...wallet,...(batches?{creditBatches:batches}: {})}];
    else if (url.pathname.endsWith("/members/me/credits/exchange-requests")) data = { items: [], total: 0, page: 1, pageSize: 10, totalPages: 1 };
    else if (url.pathname.endsWith("/members/directory")) data = { items: [{ id: "colleague-1", email: "lee@example.com", firstName: "Lee", lastName: "Chen", department: null, photoUrl: null }], totalPages: 1 };
    else if (url.pathname.endsWith("/credits/categories")) data = [];
    else if (url.pathname.endsWith("/members/me/recognition-feed")) data = { items: [feedItem], total: 1, page: 1, totalPages: 1 };
    return Response.json({ data });
  });
}

function renderCredits(initialRoute: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Credits />
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe("Credits presentation", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en-US");
    sessionStorage.setItem("member-id", "member-test");
    sessionStorage.setItem("program-id", "program-test");
    sessionStorage.removeItem("loyaltyos:pending-give:v1:program-test:member-test");
  });

  afterEach(() => {
    sessionStorage.removeItem("auth-token");
    sessionStorage.removeItem("member-id");
    sessionStorage.removeItem("program-id");
    sessionStorage.removeItem("loyaltyos:pending-give:v1:program-test:member-test");
    vi.unstubAllGlobals();
  });

  it("opens Activity from the URL and exposes the existing Give record details", async () => {
    vi.stubGlobal("fetch", stubCreditsApi());
    renderCredits("/credits?section=activity");

    expect(await screen.findByRole("heading", { name: "Recognition feed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activity" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Received from Alex Nguyen · alex@example\.com/, { selector: "span" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("View transaction"));

    expect(await screen.findByText("give-in-1")).toBeInTheDocument();
    expect(screen.getByText("Balance after")).toBeInTheDocument();
    expect(screen.getByText("75 P")).toBeInTheDocument();
  });

  it("announces Give success accessibly after one confirmed request", async () => {
    let giveRequests = 0;
    vi.stubGlobal("fetch", stubCreditsApi(() => { giveRequests += 1; }));
    const confirmation = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderCredits("/credits");

    fireEvent.click(await screen.findByRole("button", { name: "Give recognition" }));
    fireEvent.change(await screen.findByRole("combobox", { name: "Recipient 1" }), { target: { value: "colleague-1" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Amount for recipient 1" }), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm & send" }));

    expect(confirmation).toHaveBeenCalledWith("Send the recognition above to the selected colleague(s)?");
    const successText = await screen.findByText("Recognition sent successfully.");
    expect(successText.closest('[role="status"]')).toHaveAttribute("aria-live", "polite");
    await waitFor(() => expect(giveRequests).toBe(1));
  });
  it("shows separate Seed batches even with a shared expiry date",async()=>{
    const batches=[{id:"batch-a",grantTransactionId:"grant-a",grantedAt:"2026-11-01T00:00:00Z",originalAmount:20,remainingAmount:15,expiresAt:"2027-11-01T00:00:00Z"},{id:"batch-b",grantTransactionId:"grant-b",grantedAt:"2026-11-02T00:00:00Z",originalAmount:30,remainingAmount:30,expiresAt:"2027-11-01T00:00:00Z"}];
    vi.stubGlobal("fetch",stubCreditsApi(undefined,batches));renderCredits("/credits");
    const heading=await screen.findByText(/P-credit batches and expiry dates/);
    expect(heading.closest("details")).toHaveAttribute("open");
    expect(within(screen.getByText("Batch 1").closest("li")!).getByText("15")).toBeInTheDocument();
    expect(within(screen.getByText("Batch 2").closest("li")!).getByText("30")).toBeInTheDocument();
    expect(screen.getAllByText(/Initially granted/)).toHaveLength(2);expect(screen.getAllByText(/Granted at/)).toHaveLength(2);
  });
  it("previews automatic batches and sends only the explicitly selected batch",async()=>{
    const batches=[{id:"early",grantTransactionId:"grant-a",grantedAt:"2026-11-01T00:00:00Z",originalAmount:30,remainingAmount:30,expiresAt:"2027-11-01T00:00:00Z"},{id:"later",grantTransactionId:"grant-b",grantedAt:"2026-11-02T00:00:00Z",originalAmount:70,remainingAmount:70,expiresAt:"2027-12-01T00:00:00Z"}];
    const base=stubCreditsApi(undefined,batches);let sent:any;
    vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{if(String(input).includes("/credits/give")&&init?.method==="POST")sent=JSON.parse(String(init.body));return base(input,init);}));
    vi.spyOn(window,"confirm").mockReturnValue(true);renderCredits("/credits?section=recognition");
    const picker=await screen.findByLabelText("P-credit batch to use");
    fireEvent.change(await screen.findByRole("combobox",{name:"Recipient 1"}),{target:{value:"colleague-1"}});
    fireEvent.change(screen.getByRole("textbox",{name:"Amount for recipient 1"}),{target:{value:"40"}});
    const preview=screen.getByRole("list",{name:"Batches selected for this Give"});expect(preview.textContent).toContain("Batch 1 · 30 / 30");expect(preview.textContent).toContain("Batch 2 · 10 / 70");
    fireEvent.change(picker,{target:{value:"early"}});expect(screen.getByRole("button",{name:"Confirm & send"})).toBeDisabled();
    fireEvent.change(picker,{target:{value:"later"}});expect(preview.textContent).not.toContain("Batch 1");
    fireEvent.click(screen.getByRole("button",{name:"Confirm & send"}));await waitFor(()=>expect(sent?.sourceBatchId).toBe("later"));
  });

});
