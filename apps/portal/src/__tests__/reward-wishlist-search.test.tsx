import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {afterEach,expect,it,vi} from "vitest";
import Rewards from "../pages/rewards";
const {fetchApi}=vi.hoisted(()=>({fetchApi:vi.fn()}));
vi.mock("../lib/api-client",()=>({fetchApi,ApiError:class ApiError extends Error{code?:string;}}));
vi.mock("../lib/customer-copy",()=>({useCustomerCopy:()=>((s:string)=>s)}));
vi.mock("../lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("react-i18next",()=>({useTranslation:()=>({t:(s:string)=>s})}));
afterEach(()=>{cleanup();localStorage.clear();vi.clearAllMocks();});
it("keeps saved rewards when a search hides some of them",async()=>{
  localStorage.setItem("loyaltyos-wishlist",JSON.stringify(["coffee","cinema"]));
  const items=[{id:"coffee",name:"Coffee",pointsCost:10,pointPrices:[]},{id:"cinema",name:"Cinema",pointsCost:20,pointPrices:[]}];
  fetchApi.mockImplementation(async(path:string)=>{
    if(path.startsWith("/rewards?")){
      const url=new URL(path,"http://localhost");const search=url.searchParams.get("search");
      return {items:search?items.filter(i=>i.name.toLowerCase().includes(search.toLowerCase())):items,total:search?1:2,page:1,pageSize:24,totalPages:1};
    }
    if(path.startsWith("/members/me/reward-redemptions"))return {items:[],total:0,page:1,pageSize:10,totalPages:0};
    if(path==="/credit-policy")return {policy:{},schedule:{},creditValue:null};
    return [];
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><MemoryRouter><Rewards/></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText("Cinema")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Show saved rewards"}));
  await waitFor(()=>expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining("ids=coffee%2Ccinema")));
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"Coffee"}});
  await waitFor(()=>expect(fetchApi).toHaveBeenCalledWith(expect.stringContaining("search=Coffee")));
  await waitFor(()=>expect(screen.queryByText("Cinema")).toBeNull());
  expect(JSON.parse(localStorage.getItem("loyaltyos-wishlist")!)).toEqual(["coffee","cinema"]);
  client.clear();
});
