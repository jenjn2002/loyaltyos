// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,it,vi} from "vitest";
import {CouponBulkGeneratePage} from "../coupon-bulk-generate";
import {CouponsListPage} from "../coupons-list";
const {fetchApi}=vi.hoisted(()=>({fetchApi:vi.fn()}));
vi.mock("@/lib/api-client",()=>({fetchApi}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("@/lib/admin-permissions",()=>({useAdminCapability:()=>true}));
vi.mock("react-i18next",()=>({useTranslation:()=>({t:(s:string)=>s,i18n:{language:"en-US"}})}));
vi.stubGlobal("ResizeObserver",class{observe(){}unobserve(){}disconnect(){}});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("blocks generation when expiry is before or equal to the start and accepts a later Vietnam time",async()=>{
  fetchApi.mockResolvedValue(["DATE-1"]);
  render(<MemoryRouter><CouponBulkGeneratePage rewardId="voucher-1" embedded/></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Start Date"),{target:{value:"2027-01-02T09:00:00"}});
  for(const value of ["2027-01-01T09:00:00","2027-01-02T09:00:00"]){
    fireEvent.change(screen.getByLabelText("Expiry Date"),{target:{value}});
    fireEvent.click(screen.getByRole("button",{name:"Generate Coupons"}));
    await screen.findByText("Expiry date must be after the start date.");
    expect(fetchApi).not.toHaveBeenCalled();
  }
  fireEvent.change(screen.getByLabelText("Expiry Date"),{target:{value:"2027-01-02T09:00:01"}});
  fireEvent.click(screen.getByRole("button",{name:"Generate Coupons"}));
  await waitFor(()=>expect(fetchApi).toHaveBeenCalledOnce());
  expect(JSON.parse(fetchApi.mock.calls[0]![1].body)).toMatchObject({startsAt:"2027-01-02T02:00:00.000Z",expiresAt:"2027-01-02T02:00:01.000Z"});
});
it("checks an edited expiry against the saved start before sending PATCH",async()=>{
  fetchApi.mockResolvedValue({items:[{id:"c1",code:"DATE-1",discountType:"FIXED",mode:"INDIVIDUAL",maxUses:1,usedCount:0,isActive:true,startsAt:"2027-01-02T02:00:00Z",expiresAt:"2027-01-03T02:00:00Z"}],total:1,page:1,pageSize:20,totalPages:1});
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><MemoryRouter><CouponsListPage rewardId="voucher-1" embedded/></MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByTitle("Edit coupon"));
  fireEvent.change(screen.getByLabelText("Expires"),{target:{value:"2027-01-02T09:00:00"}});
  fireEvent.click(screen.getByRole("button",{name:"Save changes"}));
  await screen.findByText("Expiry date must be after the start date.");
  expect(fetchApi.mock.calls.some(([,options])=>(options as RequestInit)?.method==="PATCH")).toBe(false);
  client.clear();
});
