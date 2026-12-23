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
const policy={timezone:"Asia/Ho_Chi_Minh",yearlyGiveCapP:null,yearlyGiveCapR:null,maximumCashCredits:null,defaultPExpiryDays:365,redemptionCycleMonths:0,redemptionAnchorDate:null,receiptDayOfCycle:null,announcement:null};
const wallets=["P","R"].map(code=>({id:code.toLowerCase(),code,name:code+"-credit",giveEnabled:true,redeemable:true,allowanceAmount:null,allowanceCycleDays:30,pairLimit:null,pairLimitPeriodDays:30,maxRecipients:10,allowMultiRecipient:true,expiryOptionsDays:[180,365],expiryWarningDays:code==="P"?[30,15]:[]}));
function show(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><MemoryRouter><ProgramBookPage/></MemoryRouter></QueryClientProvider>);return client;}
function tab(name:string){fireEvent.mouseDown(screen.getByRole("tab",{name}),{button:0,ctrlKey:false});}
beforeEach(()=>{caps.clear();caps.add("point_type.manage");fetchApi.mockReset();fetchApi.mockResolvedValue({policy,wallets,creditValue:null,versions:[]});});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("keeps each setting once and removes technical/fixed-rule editors",async()=>{
 const client=show();await screen.findByRole("heading",{name:"Program Book"});
 await screen.findByLabelText("Additional expiry reminders (days)");
 expect(screen.queryByLabelText("Default P-credit batch expiry")).toBeNull();
 expect(screen.queryByLabelText("Allowed P-credit batch durations (days)")).toBeNull();
 tab("R-credit");
 const r=screen.getByRole("group",{name:"R-credit policy"});
 expect(within(r).queryByLabelText(/expiry/i)).toBeNull();
 expect(screen.queryByLabelText("Advanced metadata (JSON)")).toBeNull();
 expect(screen.queryByLabelText("Destination type")).toBeNull();expect(screen.queryByLabelText("Source amount")).toBeNull();
 expect(screen.queryByLabelText("Primary type")).toBeNull();expect(screen.queryByLabelText("Give source")).toBeNull();
 expect(screen.getAllByLabelText("Maximum credits for cash redemption")).toHaveLength(1);
 client.clear();
});
it("saves both wallet limits without requiring preset batch durations",async()=>{
 const client=show();await screen.findByLabelText("P-credit yearly Give limit");
 fireEvent.change(screen.getByLabelText("P-credit yearly Give limit"),{target:{value:"25"}});
 tab("R-credit");fireEvent.change(screen.getByLabelText("R-credit yearly Give limit"),{target:{value:"80"}});
 fireEvent.click(screen.getByRole("button",{name:"Save Program Book"}));
 await waitFor(()=>expect(fetchApi.mock.calls.some(([,options])=>options?.method==="PUT")).toBe(true));
 const write=fetchApi.mock.calls.find(([,options])=>options?.method==="PUT")!;
 const body=JSON.parse(write[1].body);expect(body.policy).toMatchObject({yearlyGiveCapP:25,yearlyGiveCapR:80});
 expect(body.wallets.every((w:any)=>!("expiryOptionsDays" in w))).toBe(true);client.clear();
});
it("rejects invalid reminder days and fractional credit limits before submitting",async()=>{
 const client=show();const reminders=await screen.findByLabelText("Additional expiry reminders (days)");
 fireEvent.change(reminders,{target:{value:"nonsense"}});
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(reminders,{target:{value:"30"}});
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
 fireEvent.change(screen.getByLabelText("Effective at (Vietnam time)"),{target:{value:"2027-01-02"}});
 fireEvent.change(screen.getByLabelText("Reason"),{target:{value:"Annual company policy update"}});
 fireEvent.click(screen.getByRole("button",{name:"Add credit value version"}));
 await waitFor(()=>expect(fetchApi.mock.calls.some(([path])=>path==="/admin/credit-values")).toBe(true));
 const write=fetchApi.mock.calls.find(([path])=>path==="/admin/credit-values")!;expect(JSON.parse(write[1].body).effectiveAt).toBe("2027-01-01T17:00:00.000Z");client.clear();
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
it("allows a blank cash maximum and zero to block cash redemption",async()=>{
 const client=show();const input=await screen.findByLabelText("Maximum credits for cash redemption");tab("Reward receipt and cash policy");
 fireEvent.change(input,{target:{value:"0"}});
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(false);
 fireEvent.change(input,{target:{value:"-1"}});
 expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(input,{target:{value:""}});expect((screen.getByRole("button",{name:"Save Program Book"}) as HTMLButtonElement).disabled).toBe(false);client.clear();
});

it("shows version statuses and changes pages without losing a credit-value draft",async()=>{
 const one={id:"scheduled",valueMinor:100000,currency:"VND",effectiveAt:"2027-01-01T17:00:00.000Z",reason:"Future value",status:"SCHEDULED"};
 fetchApi.mockImplementation(async(path:string)=>({policy,wallets,creditValue:null,versions:path.includes("versionsPage=2")?[{...one,id:"active",reason:"Active value",status:"ACTIVE"},{...one,id:"ended",reason:"Old value",status:"ENDED"}]:[one],versionsPagination:{page:path.includes("versionsPage=2")?2:1,pageSize:10,total:12,totalPages:2}}));
 const client=show();await screen.findByLabelText("Value of one credit");tab("Company credit value");
 const history=within(screen.getByRole("region",{name:"Credit value history"}));
 expect(history.getByText("Scheduled")).toBeTruthy();expect(history.queryByText("Currently active")).toBeNull();
 fireEvent.change(screen.getByLabelText("Value of one credit"),{target:{value:"123"}});
 fireEvent.change(screen.getByLabelText("P-credit yearly Give limit"),{target:{value:"321"}});
 fireEvent.click(history.getByRole("button",{name:"Next"}));
 await waitFor(()=>expect(history.getByText("Currently active")).toBeTruthy());expect(history.getByText("Ended")).toBeTruthy();expect(history.queryByText("Future value")).toBeNull();
 expect((history.getByRole("button",{name:"Next"}) as HTMLButtonElement).disabled).toBe(true);
 expect((screen.getByLabelText("Value of one credit") as HTMLInputElement).value).toBe("123");
 expect((screen.getByLabelText("P-credit yearly Give limit") as HTMLInputElement).value).toBe("321");
 fireEvent.click(history.getByRole("button",{name:"Previous"}));await waitFor(()=>expect(history.getByText("Future value")).toBeTruthy());
 expect((history.getByRole("button",{name:"Previous"}) as HTMLButtonElement).disabled).toBe(true);client.clear();
});
it("keeps empty credit history on a single page",async()=>{
 const client=show();await screen.findByLabelText("Value of one credit");tab("Company credit value");
 const history=within(screen.getByRole("region",{name:"Credit value history"}));expect(history.getByText("No credit value versions yet.")).toBeTruthy();
 expect((history.getByRole("button",{name:"Next"}) as HTMLButtonElement).disabled).toBe(true);expect((history.getByRole("button",{name:"Previous"}) as HTMLButtonElement).disabled).toBe(true);client.clear();
});
