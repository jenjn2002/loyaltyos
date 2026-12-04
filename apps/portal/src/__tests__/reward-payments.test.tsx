// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter,Route,Routes} from "react-router-dom";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import RewardDetail from "../pages/reward-detail";
const api=vi.hoisted(()=>({fetchApi:vi.fn(),postApi:vi.fn()}));
vi.mock("../lib/api-client",()=>({...api,ApiError:class ApiError extends Error{code?:string;}}));
vi.mock("../lib/random-uuid",()=>({createUuid:()=>"stable-redeem-key"}));
vi.mock("../lib/customer-copy",()=>({useCustomerCopy:()=>((english:string)=>english)}));
vi.mock("../lib/ui-text",()=>({ui:(value:string)=>value}));
vi.mock("react-i18next",()=>({useTranslation:()=>({t:(value:string)=>value})}));
const reward={id:"reward",name:"Gift",rewardType:"PHYSICAL_GIFT",creditPrice:100,pointsCost:100,stock:1,isActive:true,eligible:true,schedule:{configured:true,started:true,receiptDate:null},pointPrices:[{id:"p-price",pointTypeId:"p",amount:100,availableBalance:40,eligible:false,pointType:{id:"p",code:"P",name:"Project wallet",unitLabel:"P-credit"}},{id:"r-price",pointTypeId:"r",amount:100,availableBalance:60,eligible:false,pointType:{id:"r",code:"R",name:"General wallet",unitLabel:"R-credit"}}]};
function show(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/rewards/reward"]}><Routes><Route path="/rewards/:id" element={<RewardDetail/>}/></Routes></MemoryRouter></QueryClientProvider>);return client;}
beforeEach(()=>{vi.clearAllMocks();api.fetchApi.mockResolvedValue(reward);api.postApi.mockResolvedValue({redemption:{id:"redeemed"},transaction:{id:"tx-p",pointTypeId:"p",amount:-40,balanceAfter:0}});});
afterEach(cleanup);
it("allows a combined payment when neither wallet alone covers the reward price",async()=>{
  const client=show();await screen.findByLabelText("Project wallet");
  await waitFor(()=>expect((screen.getByLabelText("Project wallet") as HTMLInputElement).value).toBe("40"));
  fireEvent.click(screen.getByRole("button",{name:"Review redemption"}));fireEvent.click(screen.getByRole("button",{name:"Confirm redemption"}));
  await waitFor(()=>expect(api.postApi).toHaveBeenCalledWith("/rewards/reward/redeem",{payments:[{pointTypeId:"p",amount:40},{pointTypeId:"r",amount:60}]},{"Idempotency-Key":"stable-redeem-key"}));
  expect(await screen.findByText("redeemSuccess")).toBeTruthy();client.clear();
});
it("shows per-wallet balances from the committed split redemption and clears the amount inputs",async()=>{
  api.fetchApi.mockResolvedValue({...reward,pointPrices:[{...reward.pointPrices[0],availableBalance:80},{...reward.pointPrices[1],availableBalance:90}]});
  api.postApi.mockResolvedValue({
    redemption:{id:"redeemed"},
    transaction:{id:"tx-p",pointTypeId:"p",amount:-30,balanceAfter:50},
    transactions:[
      {id:"tx-p",pointTypeId:"p",amount:-30,balanceAfter:50},
      {id:"tx-r",pointTypeId:"r",amount:-70,balanceAfter:20},
    ],
  });
  const client=show();
  await screen.findByLabelText("Project wallet");
  fireEvent.change(screen.getByLabelText("Project wallet"),{target:{value:"30"}});
  fireEvent.change(screen.getByLabelText("General wallet"),{target:{value:"70"}});
  fireEvent.click(screen.getByRole("button",{name:"Review redemption"}));
  fireEvent.click(screen.getByRole("button",{name:"Confirm redemption"}));
  expect(await screen.findByText(/Project wallet · Balance after redemption: 50 P-credit/)).toBeTruthy();
  expect(screen.getByText(/General wallet · Balance after redemption: 20 R-credit/)).toBeTruthy();
  expect(screen.getByText("Used: 30 P-credit")).toBeTruthy();
  expect(screen.getByText("Used: 70 R-credit")).toBeTruthy();
  expect(screen.getByText("Credits used: 100")).toBeTruthy();
  expect(screen.queryByLabelText("Project wallet")).toBeNull();
  expect(screen.queryByLabelText("General wallet")).toBeNull();
  client.clear();
});
it("shows the reward and receipt snapshot returned by redemption instead of stale catalog details",async()=>{
  api.fetchApi.mockResolvedValue({...reward,name:"Old catalog name",rewardType:"PHYSICAL_GIFT",faceValueMinor:5000,currency:"USD",deliveryInstructions:"Old pickup instructions",schedule:{configured:true,started:true,receiptDate:"2026-12-01"},pointPrices:[{...reward.pointPrices[0],availableBalance:100}]});
  api.postApi.mockResolvedValue({
    redemption:{id:"redeemed",rewardId:"reward",memberId:"member",pointsSpent:100,cashValueMinor:null,currency:"VND",receiptAt:"2027-01-14T17:00:00.000Z",metadata:{rewardName:"Updated gift name",rewardType:"PHYSICAL_GIFT",faceValueMinor:12345,deliveryInstructions:"Collect from the new reception desk",creditValueMinor:null,receiptDate:"2027-01-15",timezone:"Asia/Ho_Chi_Minh"}},
    transaction:{id:"tx-p",pointTypeId:"p",amount:-100,balanceAfter:0},
    transactions:[{id:"tx-p",pointTypeId:"p",amount:-100,balanceAfter:0}],
  });
  const client=show();await screen.findByLabelText("Project wallet");
  await waitFor(()=>expect((screen.getByLabelText("Project wallet") as HTMLInputElement).value).toBe("100"));
  expect(screen.getByRole("heading",{name:"Old catalog name"})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Review redemption"}));fireEvent.click(screen.getByRole("button",{name:"Confirm redemption"}));
  expect(await screen.findByRole("heading",{name:"Updated gift name"})).toBeTruthy();
  expect(screen.getByText("Voucher value: 123.45 VND")).toBeTruthy();
  expect(screen.getByText("Scheduled receipt date: 2027-01-15")).toBeTruthy();
  expect(screen.getByText("Collect from the new reception desk")).toBeTruthy();
  expect(screen.queryByText("Old pickup instructions")).toBeNull();
  expect(screen.getByText("Credits used: 100")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
  client.clear();
});
it("does not reuse a stale catalog receipt date when the redemption snapshot has none",async()=>{
  api.fetchApi.mockResolvedValue({...reward,schedule:{configured:true,started:true,receiptDate:"2026-12-01"},pointPrices:[{...reward.pointPrices[0],availableBalance:100}]});
  api.postApi.mockResolvedValue({
    redemption:{id:"redeemed",rewardId:"reward",memberId:"member",pointsSpent:100,receiptAt:null,metadata:{rewardName:"Gift",rewardType:"PHYSICAL_GIFT",receiptDate:null}},
    transaction:{id:"tx-p",pointTypeId:"p",amount:-100,balanceAfter:0},
    transactions:[{id:"tx-p",pointTypeId:"p",amount:-100,balanceAfter:0}],
  });
  const client=show();await screen.findByLabelText("Project wallet");
  await waitFor(()=>expect((screen.getByLabelText("Project wallet") as HTMLInputElement).value).toBe("100"));
  fireEvent.click(screen.getByRole("button",{name:"Review redemption"}));fireEvent.click(screen.getByRole("button",{name:"Confirm redemption"}));
  await screen.findByText("redeemSuccess");
  expect(screen.queryByText(/Scheduled receipt date:/)).toBeNull();
  client.clear();
});
it("blocks decimal counts and mismatched totals before confirmation",async()=>{
  const client=show();const input=await screen.findByLabelText("Project wallet");
  fireEvent.change(input,{target:{value:"1.5"}});
  expect(screen.getByText("Decimals and commas are not allowed. Enter a whole number.")).toBeTruthy();expect((screen.getByRole("button",{name:"Review redemption"}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(input,{target:{value:"30"}});expect(screen.getByText("Wallet amounts must add up to the reward price.")).toBeTruthy();expect(api.postApi).not.toHaveBeenCalled();client.clear();
});
it("sends the displayed cash value version and exposes only the P wallet for a cash voucher",async()=>{
  api.postApi.mockResolvedValue({redemption:{id:"redeemed"},transaction:{id:"tx-p",pointTypeId:"p",amount:-100,balanceAfter:0}});
  api.fetchApi.mockResolvedValue({...reward,rewardType:"CASH",creditValue:{id:"value-v1",valueMinor:10000,currency:"VND"},cashValueMinor:1000000,pointPrices:[{...reward.pointPrices[0],availableBalance:100}]});
  const client=show();await screen.findByLabelText("Project wallet");await waitFor(()=>expect((screen.getByLabelText("Project wallet") as HTMLInputElement).value).toBe("100"));expect(screen.queryByLabelText("General wallet")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Review redemption"}));fireEvent.click(screen.getByRole("button",{name:"Confirm redemption"}));
  await waitFor(()=>expect(api.postApi).toHaveBeenCalledWith("/rewards/reward/redeem",{payments:[{pointTypeId:"p",amount:100}],creditValueVersionId:"value-v1"},{"Idempotency-Key":"stable-redeem-key"}));
  expect(await screen.findByText(/Project wallet · Balance after redemption: 0 P-credit/)).toBeTruthy();
  expect(screen.getByText("Credits used: 100")).toBeTruthy();
  expect(screen.queryByLabelText("Project wallet")).toBeNull();
  client.clear();
});
