// @vitest-environment jsdom
import {cleanup,render,screen} from "@testing-library/react";
import {MemoryRouter,Route,Routes} from "react-router-dom";
import {afterEach,expect,it} from "vitest";
import {PointTypesPage} from "../point-types";
afterEach(cleanup);
it.each(["/point-types","/point-types/p/edit"])("redirects the legacy %s link to the unified Program Book",async(path)=>{
 render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/point-types" element={<PointTypesPage view="registry"/>}/><Route path="/point-types/:id/edit" element={<PointTypesPage view="editor"/>}/><Route path="/credit-policy" element={<h1>Unified Program Book</h1>}/></Routes></MemoryRouter>);
 expect(await screen.findByRole("heading",{name:"Unified Program Book"})).toBeTruthy();
});
