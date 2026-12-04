import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import Colleagues from "../pages/colleagues";
import i18n from "../lib/i18n";
const alex={id:"alex",firstName:"Alex",lastName:"Nguyen",email:"alex@example.test",department:"People",photoUrl:null};
beforeEach(async()=>{await i18n.changeLanguage("en-US");Object.defineProperty(HTMLDialogElement.prototype,"showModal",{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}});Object.defineProperty(HTMLDialogElement.prototype,"close",{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}});});
afterEach(()=>{cleanup();vi.unstubAllGlobals();Reflect.deleteProperty(HTMLDialogElement.prototype,"showModal");Reflect.deleteProperty(HTMLDialogElement.prototype,"close");});
it("opens an employee profile with earned badges and restores focus when closed",async()=>{
 const requests:URL[]=[];
 vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL)=>{const url=new URL(String(input),location.origin);requests.push(url);return Response.json({data:url.pathname.endsWith("/directory/alex")?{...alex,joinedAt:"2020-01-02T00:00:00Z",badges:[{id:"badge",name:"Team helper",description:"Recognised for helping colleagues",awardedAt:"2026-12-01T00:00:00Z",imageUrl:null}]}:{items:[alex],page:1,pageSize:20,total:1,totalPages:1}});}));
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><Colleagues/></QueryClientProvider>);
 const employee=await screen.findByRole("button",{name:/Alex Nguyen/});employee.focus();fireEvent.click(employee);
 expect(await screen.findByRole("dialog",{name:"Employee profile"})).toBeVisible();expect(await screen.findByText("Team helper")).toBeVisible();
 expect(screen.getByText("Recognised for helping colleagues")).toBeVisible();expect(requests[0]!.searchParams.get("includeSelf")).toBe("true");
 fireEvent.click(screen.getByRole("button",{name:"Close profile"}));expect(screen.queryByRole("dialog")).toBeNull();expect(employee).toHaveFocus();client.clear();
});
it("paginates the employee directory and resets to page one when searching",async()=>{
 const requests:URL[]=[];
 vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL)=>{const url=new URL(String(input),location.origin);requests.push(url);return Response.json({data:{items:[{...alex,id:url.searchParams.get("page"),firstName:url.searchParams.get("page")==="2"?"Bee":"Alex"}],page:Number(url.searchParams.get("page")),pageSize:20,total:21,totalPages:2}});}));
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><Colleagues/></QueryClientProvider>);
 await screen.findByRole("button",{name:/Alex Nguyen/});fireEvent.click(screen.getByRole("button",{name:"Next"}));await screen.findByRole("button",{name:/Bee Nguyen/});
 fireEvent.change(screen.getByRole("searchbox",{name:"Search colleagues"}),{target:{value:"People"}});
 await waitFor(()=>expect(requests.some(url=>url.searchParams.get("page")==="1"&&url.searchParams.get("search")==="People")).toBe(true));client.clear();
});
