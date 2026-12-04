// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter,Route,Routes} from "react-router-dom";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
const {fetchApi,encode}=vi.hoisted(()=>({fetchApi:vi.fn(),encode:vi.fn()}));
vi.mock("@/lib/api-client",()=>({fetchApi}));
vi.mock("@/lib/reward-image",()=>({rewardImageFileToDataUrl:encode}));
vi.mock("@/lib/ui-text",()=>({ui:(s:string)=>s}));
vi.mock("@/lib/admin-permissions",()=>({useAdminCapability:()=>false}));
import {RewardsEditorPage} from "../rewards/rewards-editor";
const saved={id:"reward",name:"Coffee voucher",rewardType:"VOUCHER",creditPrice:100,stock:null,pointPrices:[{pointTypeId:"r",amount:100}],voucherCodesEnabled:false,imageUrl:null,isActive:false};
function show(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/rewards/reward/edit"]}><Routes><Route path="/rewards/:id/edit" element={<RewardsEditorPage/>}/></Routes></MemoryRouter></QueryClientProvider>);return client;}
beforeEach(()=>{fetchApi.mockReset();encode.mockReset();fetchApi.mockImplementation(async(path:string,options?:RequestInit)=>{
 if(path==="/point-types")return [{id:"r",code:"R",name:"R-credit",redeemable:true,isActive:true,archivedAt:null}];
 if(path==="/credit-policy")return {creditValue:null};
 if(path==="/admin/rewards/reward")return options?.method==="PATCH"?{...saved,...JSON.parse(String(options.body))}:saved;
 return [];
});});
afterEach(cleanup);
it("shows why Save is disabled and saves the selected image without requiring a URL",async()=>{
 const client=show();await screen.findByDisplayValue("Coffee voucher");
 fireEvent.change(screen.getByLabelText("Name"),{target:{value:""}});
 const save=screen.getByRole("button",{name:"Save reward"});expect((save as HTMLButtonElement).disabled).toBe(true);
 expect(document.getElementById(save.getAttribute("aria-describedby")!)?.textContent).toBe("Enter a reward name.");
 fireEvent.change(screen.getByLabelText("Name"),{target:{value:"Coffee voucher"}});
 encode.mockResolvedValue("data:image/webp;base64,YQ==");
 fireEvent.change(screen.getByLabelText("Upload image"),{target:{files:[new File(["photo"],"photo.jpg",{type:"image/jpeg"})]}});
 expect((await screen.findByAltText("Reward image preview")).getAttribute("src")).toBe("data:image/webp;base64,YQ==");
 fireEvent.click(save);
 await waitFor(()=>expect(fetchApi.mock.calls.find(([,options])=>options?.method==="PATCH")).toBeTruthy());
 expect(JSON.parse(fetchApi.mock.calls.find(([,options])=>options?.method==="PATCH")![1].body).imageUrl).toBe("data:image/webp;base64,YQ==");
 expect(screen.queryByLabelText("Image URL")).toBeNull();client.clear();
});
it("prevents a slow earlier upload from overwriting the latest selected file",async()=>{
 let finishFirst!:(value:string)=>void;
 encode.mockImplementationOnce(()=>new Promise<string>(resolve=>{finishFirst=resolve;})).mockResolvedValueOnce("data:image/webp;base64,bmV3");
 const client=show();await screen.findByDisplayValue("Coffee voucher");const input=screen.getByLabelText("Upload image");
 fireEvent.change(input,{target:{files:[new File(["a"],"first.png",{type:"image/png"})]}});
 expect((screen.getByRole("button",{name:"Save reward"}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(input,{target:{files:[new File(["b"],"second.png",{type:"image/png"})]}});
 await waitFor(()=>expect(screen.getByAltText("Reward image preview").getAttribute("src")).toBe("data:image/webp;base64,bmV3"));
 finishFirst("data:image/webp;base64,b2xk");
 await waitFor(()=>expect(screen.queryByText("Uploading image…")).toBeNull());
 expect(screen.getByAltText("Reward image preview").getAttribute("src")).toBe("data:image/webp;base64,bmV3");
 fireEvent.click(screen.getByRole("button",{name:"Remove image"}));expect(screen.queryByAltText("Reward image preview")).toBeNull();client.clear();
});
