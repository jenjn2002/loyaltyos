// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {useState} from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchApi, capabilities } = vi.hoisted(()=>({fetchApi:vi.fn(),capabilities:new Set<string>()}));
vi.mock("@/lib/api-client",()=>({fetchApi}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s,memberFieldLabel:(f:{label:string})=>f.label}));
vi.mock("@/lib/admin-permissions",()=>({useAdminCapability:(key:string)=>capabilities.has(key),useAdminPermissions:()=>({can:(key:string)=>capabilities.has(key),isPending:false})}));
vi.mock("../rewards/rewards-list",()=>({RewardsListPage:()=> <p>Catalog content</p>}));
vi.mock("../credits-management",()=>({CreditsManagementPage:()=> <p>Historical records</p>}));
vi.mock("../campaigns-list",()=>({CampaignsListPage:()=> <p>Campaign operations</p>}));
import {EventsPage} from "../events";
import {ProgramBookPage} from "../program-book";
import {EventDefinitionsPage} from "../event-definitions";
import {RewardsHubPage} from "../rewards/rewards-hub";
const policy={timezone:"Asia/Ho_Chi_Minh",yearlyGiveCapP:null,yearlyGiveCapR:null,minimumCashCredits:null,defaultPExpiryDays:365,redemptionCycleMonths:0,redemptionAnchorDate:null,receiptDayOfCycle:null,announcement:null};
afterEach(cleanup);
beforeEach(()=>{fetchApi.mockReset();capabilities.clear();});
function renderPage(page:JSX.Element,path="/"){
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{page}</MemoryRouter></QueryClientProvider>);return client;
}
describe("policy and reward settings",()=>{
 it("saves independent P/R yearly limits and does not expose a timezone selector",async()=>{
  capabilities.add("point_type.manage");
  fetchApi.mockResolvedValue({policy,creditValue:null,versions:[],wallets:["P","R"].map(code=>({id:code,code,name:code+"-credit",giveEnabled:true,redeemable:true,allowanceAmount:null,allowanceCycleDays:30,pairLimit:null,pairLimitPeriodDays:30,maxRecipients:10,allowMultiRecipient:true,expiryOptionsDays:[180,365],expiryWarningDays:[15]}))});
  const client=renderPage(<ProgramBookPage/>);
  const p=await screen.findByLabelText("P-credit yearly Give limit");
  fireEvent.change(p,{target:{value:"25"}});fireEvent.change(screen.getByLabelText("R-credit yearly Give limit"),{target:{value:"80"}});
  expect(screen.queryByLabelText("Company timezone")).toBeNull();expect(screen.getByText(/Vietnam time \(UTC\+7\)/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Save Program Book"}));
  await waitFor(()=>{
   const call=fetchApi.mock.calls.find(([,options])=>options?.method==="PUT");
   expect(call).toBeTruthy();expect(call?.[0]).toBe("/admin/program-book");expect(JSON.parse(call?.[1].body??"{}").policy).toMatchObject({timezone:"Asia/Ho_Chi_Minh",yearlyGiveCapP:25,yearlyGiveCapR:80});
   expect(JSON.parse(call?.[1].body??"{}").yearlyGiveCap).toBeUndefined();
  });client.clear();
 });
 it("selects a trigger schedule directly in the embedded editor",async()=>{
  const onSelect=vi.fn();
  fetchApi.mockResolvedValue([{id:"schedule-1",key:"event.birthday",name:"Birthday",description:null,isActive:true,automation:{mode:"ANNUAL_DATE",timezone:"Asia/Ho_Chi_Minh",monthDay:"12-02"}}]);
  const client=renderPage(<EventDefinitionsPage embedded onSelect={onSelect}/>);
  fireEvent.click(await screen.findByRole("button",{name:"Use this schedule"}));
  expect(onSelect).toHaveBeenCalledWith("event.birthday");expect(screen.getAllByRole("heading",{name:"Trigger schedules"})).toHaveLength(1);client.clear();
 });
 it("shows only the reward catalog and redemption history in Rewards",async()=>{
  capabilities.add("reward.view");capabilities.add("coupon.view");
  const client=renderPage(<RewardsHubPage/>,"/rewards");
  expect(await screen.findByRole("link",{name:"Reward catalog"})).toBeTruthy();
  expect(screen.getByRole("link",{name:"Redemption history"})).toBeTruthy();
  expect(screen.queryByRole("link",{name:"Coupon codes"})).toBeNull();
  expect(screen.queryByRole("link",{name:"Legacy exchange history"})).toBeNull();
  client.clear();
 });
 it("clears a selected schedule and allows selecting it again",async()=>{
  fetchApi.mockResolvedValue([{id:"schedule-1",key:"event.birthday",name:"Birthday",isActive:true,automation:{mode:"ANNUAL_DATE",timezone:"Asia/Ho_Chi_Minh",monthDay:"12-02"}}]);
  function Picker(){const [key,setKey]=useState("");return <EventDefinitionsPage embedded selectedKey={key} onSelect={setKey}/>;}
  const client=renderPage(<Picker/>);
  fireEvent.click(await screen.findByRole("button",{name:"Use this schedule"}));
  expect(screen.getByRole("button",{name:"Unselect schedule"}).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button",{name:"Unselect schedule"}));
  expect(screen.queryByText(/Selected schedule:/)).toBeNull();
  expect(screen.getByRole("button",{name:"Use this schedule"}).getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(screen.getByRole("button",{name:"Use this schedule"}));
  expect(screen.getByRole("button",{name:"Unselect schedule"}).getAttribute("aria-pressed")).toBe("true");client.clear();
 });
 it("opens schedule management without campaign or member permissions", async () => {
  capabilities.add("event.manage"); fetchApi.mockResolvedValue([]);
  const client=renderPage(<EventsPage/>,"/campaigns");
  expect(await screen.findByRole("heading",{name:"Trigger schedules"})).toBeTruthy();
  expect(screen.getByText("Create schedule")).toBeTruthy();
  expect(screen.queryByText("Campaign operations")).toBeNull();
  expect(fetchApi.mock.calls.some(([path])=>path==="/admin/member-fields")).toBe(false);
  client.clear();
 });

 it("uses only day/month for annual schedules and prevents invalid short-month dates", async () => {
  capabilities.add("event.manage");
  fetchApi.mockImplementation(async (_path, options) => options?.method === "POST"
   ? { id:"annual",key:"company.anniversary",isActive:true,...JSON.parse(options.body) } : []);
  const client=renderPage(<EventDefinitionsPage embedded/>);
  const mode=screen.getByLabelText("How does this event occur?");
  fireEvent.change(mode,{target:{value:"ONCE"}});
  expect(screen.getByLabelText("Event date").getAttribute("type")).toBe("date");
  fireEvent.change(mode,{target:{value:"ANNUAL_DATE"}});
  fireEvent.change(screen.getByLabelText("Display name"),{target:{value:"Company anniversary"}});
  expect(document.querySelector('input[type="date"]')).toBeNull();
  const day=screen.getByLabelText("Day"),month=screen.getByLabelText("Month");
  fireEvent.change(day,{target:{value:"31"}});
  expect((screen.getByRole("button",{name:"Save event"}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(month,{target:{value:"04"}});
  expect((day as HTMLSelectElement).value).toBe("");
  expect(day.querySelector('option[value="31"]')).toBeNull();
  expect((screen.getByRole("button",{name:"Save event"}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(day,{target:{value:"30"}});
  fireEvent.click(screen.getByRole("button",{name:"Save event"}));
  await waitFor(()=>{
   const call=fetchApi.mock.calls.find(([,options])=>options?.method==="POST");
   expect(JSON.parse(call?.[1].body??"{}").automation).toMatchObject({mode:"ANNUAL_DATE",monthDay:"04-30"});
   expect(JSON.parse(call?.[1].body??"{}").automation.date).toBeUndefined();
  });
  await screen.findByText("Event saved.");client.clear();
 });
 it("loads and saves an existing February 29 schedule without a year", async () => {
  capabilities.add("event.manage");
  const definition={id:"leap",key:"company.day",name:"Company day",isActive:true,automation:{mode:"ANNUAL_DATE",timezone:"Asia/Ho_Chi_Minh",monthDay:"02-29"}};
  fetchApi.mockImplementation(async (_path, options) => options?.method==="PATCH" ? {...definition,...JSON.parse(options.body)} : [definition]);
  const client=renderPage(<EventDefinitionsPage embedded/>);
  fireEvent.click(await screen.findByRole("button",{name:"Edit"}));
  expect((screen.getByLabelText("Day") as HTMLSelectElement).value).toBe("29");
  expect((screen.getByLabelText("Month") as HTMLSelectElement).value).toBe("02");
  expect(document.querySelector('input[type="date"]')).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Save event"}));
  await waitFor(()=>{
   const call=fetchApi.mock.calls.find(([,options])=>options?.method==="PATCH");
   expect(call?.[0]).toBe("/admin/event-definitions/leap");
   expect(JSON.parse(call?.[1].body??"{}").automation.monthDay).toBe("02-29");
  });
  await screen.findByText("Event saved.");client.clear();
 });

});
