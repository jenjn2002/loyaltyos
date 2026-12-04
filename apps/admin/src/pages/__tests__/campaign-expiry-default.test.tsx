// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter,Route,Routes} from "react-router-dom";
import {afterEach,expect,it,vi} from "vitest";
const {fetchApi}=vi.hoisted(()=>({fetchApi:vi.fn()}));
vi.mock("@/lib/api-client",()=>({fetchApi}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("@/i18n",()=>({default:{language:"en-US"}}));
vi.mock("../event-definitions",()=>({EventDefinitionsPage:()=>null}));
import {CampaignBuilderPage} from "../campaign-builder";
afterEach(()=>{cleanup();vi.clearAllMocks();});
it.each([["0",180],["365",365]])("saves P-credit expiry from default or explicit choice %s",async(choice,expected)=>{
 const campaign={id:"campaign",pointTypeId:"p",name:"Birthday recognition",eventType:"event.birthday",grantExpiryDays:null,multiplier:10,abTesting:false,isStackable:false,startsAt:null,endsAt:null,variants:[],issuanceMode:"AUTO"};
 fetchApi.mockImplementation(async(path:string)=>{
  if(path==="/admin/campaigns/campaign")return campaign;
  if(path==="/credit-policy")return {policy:{defaultPExpiryDays:180}};
  if(path==="/point-types")return [{id:"p",code:"P",name:"P-credit",isActive:true,archivedAt:null,expiryMode:"PER_GRANT",expiryOptionsDays:[180,365]}];
  if(path==="/admin/event-definitions")return [{key:"event.birthday",name:"Birthday",isActive:true,automation:{mode:"ANNUAL_DATE"}}];
  return {items:[]};
 });
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/campaigns/campaign/edit"]}><Routes><Route path="/campaigns/:id/edit" element={<CampaignBuilderPage/>}/><Route path="/campaigns" element={<p>Events</p>}/></Routes></MemoryRouter></QueryClientProvider>);
 await screen.findByDisplayValue("Birthday recognition");
 fireEvent.click(screen.getByRole("button",{name:"3. Reward"}));
 const expiry=await screen.findByLabelText("Batch expiry duration");fireEvent.change(expiry,{target:{value:choice}});
 fireEvent.click(screen.getByRole("button",{name:"Save as draft"}));
 await waitFor(()=>expect(fetchApi.mock.calls.some(([,options])=>options?.method==="PATCH")).toBe(true));
 expect(JSON.parse(fetchApi.mock.calls.find(([,options])=>options?.method==="PATCH")![1].body).grantExpiryDays).toBe(expected);
 client.clear();
});
