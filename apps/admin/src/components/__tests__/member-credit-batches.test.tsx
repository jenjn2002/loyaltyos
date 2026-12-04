// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemberCreditBatches } from "../member-credit-batches";
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
afterEach(cleanup);
it("keeps separate P grants visible with their remaining amounts and Vietnam expiry times",async()=>{
  render(<MemberCreditBatches wallet={{pointTypeId:"p",code:"P",name:"P-credit",unitLabel:"P-credit",balance:150,creditBatches:[
    {id:"batch-1",grantTransactionId:"grant-1",grantedAt:"2026-12-01T00:00:00Z",originalAmount:100,remainingAmount:100,expiresAt:"2027-06-01T00:00:00Z"},
    {id:"batch-2",grantTransactionId:"grant-2",grantedAt:"2026-12-02T00:00:00Z",originalAmount:50,remainingAmount:50,expiresAt:"2027-12-02T00:00:00Z"},
  ]}}/>);
  const details=screen.getByText("P-credit batches and expiry (2)").closest("details")!;
  details.open=true;fireEvent(details,new Event("toggle"));
  await waitFor(()=>expect(screen.getAllByRole("row")).toHaveLength(3));
  expect(screen.getByText("100 P-credit")).toBeTruthy();expect(screen.getByText("50 P-credit")).toBeTruthy();
  expect(screen.getByText("Expires at (Vietnam time)")).toBeTruthy();
  expect(screen.getAllByRole("cell").map(x=>x.textContent).join(" ")).toMatch(/7:00:00|07:00:00/);
});
