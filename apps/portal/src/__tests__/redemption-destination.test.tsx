// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter,Route,Routes} from "react-router-dom";
import {afterEach,expect,it,vi} from "vitest";
import RewardDetail from "../pages/reward-detail";
import Rewards from "../pages/rewards";
const api=vi.hoisted(()=>({fetchApi:vi.fn(),postApi:vi.fn()}));
vi.mock("../lib/api-client",()=>({...api,ApiError:class ApiError extends Error{code?:string;}}));
vi.mock("../lib/random-uuid",()=>({createUuid:()=>"checkout-test-key"}));
vi.mock("../lib/customer-copy",()=>({useCustomerCopy:()=>((s:string)=>s)}));
vi.mock("../lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("react-i18next",()=>({useTranslation:()=>({t:(s:string)=>s})}));
afterEach(()=>{cleanup();vi.clearAllMocks();localStorage.clear();});
it("shows the just-redeemed private voucher after View my rewards",async()=>{
  const reward={id:"reward-1",name:"Private voucher",rewardType:"VOUCHER",voucherCodesEnabled:true,creditPrice:100,pointsCost:100,stock:1,isActive:true,eligible:true,schedule:{configured:true,started:true,receiptDate:"2030-01-01"},pointPrices:[{pointTypeId:"r",amount:100,availableBalance:100,pointType:{id:"r",code:"R",name:"R-credit",unitLabel:"R-credit"}}]};
  const redemption={id:"redeemed-1",rewardId:reward.id,memberId:"member-1",pointsSpent:100,fulfillmentStatus:"PENDING",receiptAt:"2029-12-31T17:00:00Z",redeemedAt:"2026-12-03T00:00:00Z",reward:{name:reward.name,rewardType:"VOUCHER"},metadata:{voucherCode:"PRIVATE-REVIEW-CODE",rewardName:reward.name},voucherCoupon:{code:"PRIVATE-REVIEW-CODE",discountType:"FIXED",discountValue:100,isActive:true,channels:[],expiresAt:null}};
  api.fetchApi.mockImplementation(async(path:string)=>{
    if(path==="/rewards/reward-1")return reward;
    if(path.startsWith("/members/me/reward-redemptions")){
      const history=path.includes("view=history");return {items:history?[]:[redemption],total:history?0:1,page:1,pageSize:10,totalPages:history?0:1};
    }
    if(path==="/credit-policy")return {policy:{},schedule:{},creditValue:null};
    if(path.startsWith("/rewards?"))return {items:[],total:0,page:1,pageSize:24,totalPages:0};
    return [];
  });
  api.postApi.mockResolvedValue({redemption,transaction:{id:"tx-1",pointTypeId:"r",amount:-100,balanceAfter:0}});
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/rewards/reward-1"]}><Routes><Route path="/rewards/:id" element={<RewardDetail/>}/><Route path="/rewards" element={<Rewards/>}/></Routes></MemoryRouter></QueryClientProvider>);
  await waitFor(()=>expect((screen.getByLabelText("R-credit") as HTMLInputElement).value).toBe("100"));
  fireEvent.click(screen.getByRole("button",{name:"Review redemption"}));fireEvent.click(screen.getByRole("button",{name:"Confirm redemption"}));
  await screen.findByText("PRIVATE-REVIEW-CODE");
  fireEvent.click(screen.getByRole("button",{name:"View my rewards"}));
  await screen.findByText("My redeemed rewards");
  await waitFor(()=>expect(api.fetchApi.mock.calls.some(([path])=>path.startsWith("/members/me/reward-redemptions"))).toBe(true));
  expect(await screen.findByText("PRIVATE-REVIEW-CODE")).toBeTruthy();
  client.clear();
});
