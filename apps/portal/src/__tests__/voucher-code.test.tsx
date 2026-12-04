import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {VoucherCode} from "../components/voucher-code";
vi.mock("../lib/customer-copy",()=>({useCustomerCopy:()=>((s:string)=>s)}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("copies the private voucher code on HTTP when the Clipboard API is unavailable",async()=>{
  vi.stubGlobal("isSecureContext",false);
  const exec=vi.fn(()=>{expect(document.querySelector("textarea")?.value).toBe("VOUCHER-123");return true;});
  Object.defineProperty(document,"execCommand",{configurable:true,value:exec});
  render(<VoucherCode code="VOUCHER-123"/>);
  fireEvent.click(screen.getByRole("button",{name:"Copy code"}));
  expect(await screen.findByText("Copied")).toBeTruthy();expect(exec).toHaveBeenCalledWith("copy");expect(document.querySelector("textarea")).toBeNull();
});
