// @vitest-environment jsdom
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { cleanup,fireEvent,render,screen } from "@testing-library/react";
import { afterEach,expect,it,vi } from "vitest";
import { SeedImport } from "../seed-import";
vi.mock("@/lib/api-client",()=>({fetchApi:async()=>({id:"admin",programId:"program"})}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.clear();});
it("downloads examples for P/R grants and a correction without pre-filling a live import",async()=>{
  let blob!:Blob;URL.createObjectURL=vi.fn((value:Blob)=>{blob=value;return "blob:seed";});URL.revokeObjectURL=vi.fn();vi.spyOn(HTMLAnchorElement.prototype,"click").mockImplementation(()=>{});
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><SeedImport/></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button",{name:"Download Seed template"}));
  const text=await new Promise<string>(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.readAsText(blob);});
  expect(text).toContain("email,pointType,amount,expiryDays,reason");
  expect(text).toContain(",P,100,365,");expect(text).toContain(",R,50,,");expect(text).toContain(",P,-10,,");
  expect(text.trim().split("\n")).toHaveLength(4);client.clear();
});
