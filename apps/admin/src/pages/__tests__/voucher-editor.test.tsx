// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup,fireEvent,render,screen,waitFor } from "@testing-library/react";
import { MemoryRouter,Route,Routes } from "react-router-dom";
import { afterEach,expect,it,vi } from "vitest";
import { RewardsEditorPage } from "../rewards/rewards-editor";
const {fetchApi}=vi.hoisted(()=>({fetchApi:vi.fn()}));
vi.mock("@/lib/api-client",()=>({fetchApi}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("@/lib/admin-permissions",()=>({useAdminCapability:()=>true}));
vi.stubGlobal("ResizeObserver",class { observe(){} unobserve(){} disconnect(){} });
const reward={id:"voucher-1",name:"Gift voucher",rewardType:"VOUCHER",voucherCodesEnabled:true,creditPrice:100,pointsCost:100,stock:null,isActive:false,pointPrices:[{pointTypeId:"r",amount:100}]};
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("keeps coupon generation and inventory inside a voucher editor with the correct reward scope",async()=>{
  fetchApi.mockImplementation(async(path:string,options?:RequestInit)=>{
    if(path==="/admin/rewards/voucher-1")return reward;
    if(path==="/point-types")return [{id:"r",code:"R",name:"R-credit",isActive:true,redeemable:true,archivedAt:null}];
    if(path==="/credit-policy")return {creditValue:null};
    if(path==="/admin/coupons/generate"&&options?.method==="POST")return ["VIP-ABCDEF"];
    if(path.startsWith("/admin/coupons?"))return {items:[],page:1,total:0,totalPages:0};
    return [];
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/rewards/voucher-1/edit"]}><Routes><Route path="/rewards/:id/edit" element={<RewardsEditorPage/>}/></Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Voucher coupon codes")).toBeTruthy();
  await waitFor(()=>expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining("rewardId=voucher-1")));
  fireEvent.change(screen.getByLabelText("Number of Codes"),{target:{value:"2"}});
  fireEvent.change(screen.getByLabelText("Code Prefix"),{target:{value:"VIP-"}});
  fireEvent.change(screen.getByLabelText("Expiry Date"),{target:{value:"2027-06-30T23:59:59"}});
  fireEvent.click(screen.getByRole("button",{name:"Generate Coupons"}));
  await waitFor(()=>expect(fetchApi).toHaveBeenCalledWith("/admin/coupons/generate",expect.objectContaining({method:"POST",body:expect.any(String)})));
  const call=fetchApi.mock.calls.find(([path])=>path==="/admin/coupons/generate")!;
  expect(JSON.parse((call[1] as RequestInit).body as string)).toMatchObject({rewardId:"voucher-1",count:2,prefix:"VIP-",expiresAt:"2027-06-30T16:59:59.000Z",maxUses:1,maxUsesPerMember:1});
  expect(screen.queryByText("Legacy exchange history")).toBeNull();
  client.clear();
});
it("activates private issuance after generating codes for a legacy voucher without saving the reward first",async()=>{
  fetchApi.mockImplementation(async(path:string,options?:RequestInit)=>{
    if(path==="/admin/rewards/voucher-1")return {...reward,voucherCodesEnabled:false};
    if(path==="/point-types")return [{id:"r",code:"R",name:"R-credit",isActive:true,redeemable:true,archivedAt:null}];
    if(path==="/credit-policy")return {creditValue:null};
    if(path==="/admin/coupons/generate"&&options?.method==="POST")return ["PRIVATE-1"];
    if(path.startsWith("/admin/coupons?"))return {items:[],page:1,total:0,totalPages:0};
    return [];
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/rewards/voucher-1/edit"]}><Routes><Route path="/rewards/:id/edit" element={<RewardsEditorPage/>}/></Routes></MemoryRouter></QueryClientProvider>);
  const enabled=await screen.findByRole("checkbox",{name:"Issue a coupon code when members redeem this voucher"}) as HTMLInputElement;
  await waitFor(()=>expect(enabled.checked).toBe(false));
  fireEvent.change(screen.getByLabelText("Name"),{target:{value:"My unsaved voucher name"}});
  fireEvent.click(enabled);
  fireEvent.click(screen.getByRole("button",{name:"Generate Coupons"}));
  await screen.findByText("Private code issuance is enabled.");
  expect(enabled.checked).toBe(true);expect(enabled.disabled).toBe(true);
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("My unsaved voucher name");
  expect(fetchApi.mock.calls.some(([,options])=>(options as RequestInit)?.method==="PATCH")).toBe(false);
  client.clear();
});
