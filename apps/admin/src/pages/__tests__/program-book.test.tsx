// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {ProgramBookPage} from "../program-book";
const {fetchApi,caps}=vi.hoisted(()=>({fetchApi:vi.fn(),caps:new Set<string>()}));
vi.mock("@/lib/api-client",()=>({fetchApi}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("@/lib/admin-permissions",()=>({useAdminCapability:(key:string)=>caps.has(key)}));
vi.mock("@/components/expiry-controls",()=>({ExpiryControls:({pointTypeId}:{pointTypeId:string})=><span>Expiry operations for {pointTypeId}</span>}));
const policy={timezone:"Asia/Ho_Chi_Minh",yearlyGiveCapP:null,yearlyGiveCapR:null,minimumCashCredits:null,defaultPExpiryDays:365,redemptionCycleMonths:0,redemptionAnchorDate:null,receiptDayOfCycle:null,announcement:null};
const wallets=["P","R"].map(code=>({id:code.toLowerCase(),code,name:code+"-credit",giveEnabled:true,redeemable:true,allowanceAmount:null,allowanceCycleDays:30,pairLimit:null,pairLimitPeriodDays:30,maxRecipients:10,allowMultiRecipient:true,expiryOptionsDays:[180,365],expiryWarningDays:code==="P"?[30,15]:[]}));
function show(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><MemoryRouter><ProgramBookPage/></MemoryRouter></QueryClientProvider>);return client;}
function tab(name:string){fireEvent.mouseDown(screen.getByRole("tab",{name}),{button:0,ctrlKey:false});}
beforeEach(()=>{caps.clear();caps.add("point_type.manage");fetchApi.mockReset();fetchApi.mockResolvedValue({policy,wallets,creditValue:null,versions:[]});});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("keeps each setting once and removes technical/fixed-rule editors",async()=>{
 const client=show();await screen.findByRole("heading",{name:"Program Book"});
 await screen.findByLabelText("Default P-credit batch expiry");
 expect(screen.getAllByLabelText("Default P-credit batch expiry")).toHaveLength(1);
 tab("R-credit");
 const r=screen.getByRole("group",{name:"R-credit policy"});
 expect(within(r).queryByLabelText(/expiry/i)).toBeNull();
 expect(screen.queryByLabelText("Advanced metadata (JSON)")).toBeNull();
 expect(screen.queryByLabelText("Destination type")).toBeNull();expect(screen.queryByLabelText("Source amount")).toBeNull();
 expect(screen.queryByLabelText("Primary type")).toBeNull();expect(screen.queryByLabelText("Give source")).toBeNull();
 expect(screen.getAllByLabelText("Minimum credits for cash redemption")).toHaveLength(1);
 client.clear();
});
it("saves allowed P durations and their default with both wallet limits in one request",async()=>{
 const client=show();const allowed=await screen.findByLabelText("Allowed P-credit batch durations (days)");
 fireEvent.change(allowed,{target:{value:"180"}});
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText("Default P-credit batch expiry"),{target:{value:"180"}});
 fireEvent.change(screen.getByLabelText("P-credit yearly Give limit"),{target:{value:"25"}});
 tab("R-credit");
 fireEvent.change(screen.getByLabelText("R-credit yearly Give limit"),{target:{value:"80"}});
 fireEvent.click(screen.getByRole("button",{name:"Save Program Book"}));
 await waitFor(()=>expect(fetchApi.mock.calls.some(([,options])=>options?.method==="PUT")).toBe(true));
 const write=fetchApi.mock.calls.find(([,options])=>options?.method==="PUT")!;
 expect(write[0]).toBe("/admin/program-book");const body=JSON.parse(write[1].body);
 expect(body.policy).toMatchObject({defaultPExpiryDays:180,yearlyGiveCapP:25,yearlyGiveCapR:80});
 expect(body.wallets.find((w:any)=>w.code==="P")).toMatchObject({expiryOptionsDays:[180],expiryWarningDays:[15,30]});
 expect(body.wallets.find((w:any)=>w.code==="R")).not.toHaveProperty("expiryOptionsDays");
 expect(body.wallets.every((w:any)=>!("metadata"in w)&&!("transferRules"in w))).toBe(true);
 expect(fetchApi.mock.calls.filter(([,options])=>options?.method==="PUT")).toHaveLength(1);client.clear();
});
it("rejects invalid expiry lists and fractional credit limits before submitting",async()=>{
 const client=show();await screen.findByLabelText("Allowed P-credit batch durations (days)");
 fireEvent.change(screen.getByLabelText("Allowed P-credit batch durations (days)"),{target:{value:"180, nonsense, 365"}});
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText("Allowed P-credit batch durations (days)"),{target:{value:"180, 365"}});
 fireEvent.change(screen.getByLabelText("P-credit yearly Give limit"),{target:{value:"1.5"}});
 expect(screen.getByText("Decimals and commas are not allowed. Enter a whole number.")).toBeTruthy();
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(true);client.clear();
});
it("keeps an Auditor read-only and does not expose expiry write controls",async()=>{
 caps.clear();const client=show();await screen.findByLabelText("P-credit yearly Give limit");
 expect((screen.getByRole("group",{name:"P-credit policy"}) as HTMLFieldSetElement).disabled).toBe(true);
 expect(screen.queryByRole("button",{name:"Save Program Book"})).toBeNull();expect(screen.queryByRole("button",{name:"Add credit value version"})).toBeNull();
 expect(screen.queryByText("P-credit expiry operations")).toBeNull();client.clear();
});
it("retains expiry operations for P only when the operator has wallet adjustment access",async()=>{
 caps.add("wallet.adjust");const client=show();await screen.findByText("P-credit expiry operations");
 expect(screen.getAllByText(/Expiry operations for/)).toHaveLength(1);expect(screen.getByText("Expiry operations for p")).toBeTruthy();client.clear();
});
it("saves credit value effective time as Vietnam time in a UTC browser",async()=>{
 const client=show();await screen.findByLabelText("Value of one credit");tab("Company credit value");
 fireEvent.change(screen.getByLabelText("Value of one credit"),{target:{value:"100"}});
 fireEvent.change(screen.getByLabelText("Effective at (Vietnam time)"),{target:{value:"2027-01-02T09:00:00"}});
 fireEvent.change(screen.getByLabelText("Reason"),{target:{value:"Annual company policy update"}});
 fireEvent.click(screen.getByRole("button",{name:"Add credit value version"}));
 await waitFor(()=>expect(fetchApi.mock.calls.some(([path])=>path==="/admin/credit-values")).toBe(true));
 const write=fetchApi.mock.calls.find(([path])=>path==="/admin/credit-values")!;expect(JSON.parse(write[1].body).effectiveAt).toBe("2027-01-02T02:00:00.000Z");client.clear();
});

it.each(["","0"])("preserves the meaning of blank/zero maximum limits when saving %s",async(value)=>{
 fetchApi.mockResolvedValue({policy:{...policy,yearlyGiveCapP:25,yearlyGiveCapR:80},wallets:wallets.map(wallet=>({...wallet,allowanceAmount:50,pairLimit:10})),creditValue:null,versions:[]});
 const client=show();await screen.findByLabelText("P-credit yearly Give limit");
 for(const code of ["P","R"]){
  tab(`${code}-credit`);
  const group=within(screen.getByRole("group",{name:`${code}-credit policy`}));
  fireEvent.change(group.getByLabelText(`${code}-credit yearly Give limit`),{target:{value}});
  fireEvent.change(group.getByLabelText("Give limit per period (optional)"),{target:{value}});
  fireEvent.change(group.getByLabelText("Limit to the same recipient (optional)"),{target:{value}});
 }
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(false);
 fireEvent.click(screen.getByRole("button",{name:"Save Program Book"}));
 await waitFor(()=>expect(fetchApi.mock.calls.some(([,options])=>options?.method==="PUT")).toBe(true));
 const body=JSON.parse(fetchApi.mock.calls.find(([,options])=>options?.method==="PUT")![1].body),expected=value===""?null:0;
 expect(body.policy).toMatchObject({yearlyGiveCapP:expected,yearlyGiveCapR:expected});
 expect(body.wallets.every((wallet:any)=>wallet.allowanceAmount===expected&&wallet.pairLimit===expected)).toBe(true);
 client.clear();
});
it("explains why a cash minimum requires blank or a positive amount",async()=>{
 const client=show();const input=await screen.findByLabelText("Minimum credits for cash redemption");tab("Reward receipt and cash policy");
 fireEvent.change(input,{target:{value:"0"}});
 expect(screen.getByText("Leave the cash minimum blank, or enter a whole number of at least 1.")).toBeTruthy();
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(input,{target:{value:""}});expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(false);
 client.clear();
});
