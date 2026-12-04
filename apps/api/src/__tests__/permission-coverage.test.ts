import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
vi.mock("../db.js",()=>({prisma:{}}));
import {ADMIN_CAPABILITIES,capabilityForAdminRequest,defaultCapability} from "../lib/permissions.js";
const reference=JSON.parse(readFileSync(new URL("../../../admin/src/content/developer-api-reference.json",import.meta.url),"utf8")) as {endpoints:{method:string;path:string;access:{capabilities?:string[]}}[]};
const permissionScreen=readFileSync(new URL("../../../admin/src/pages/permissions.tsx",import.meta.url),"utf8");
describe("registered feature permission coverage",()=>{
 it("has a configurable capability and UI description for every declared route permission",()=>{
  const declared=[...new Set(reference.endpoints.flatMap(endpoint=>endpoint.access.capabilities??[]))];
  expect(declared.filter(capability=>!ADMIN_CAPABILITIES.includes(capability as typeof ADMIN_CAPABILITIES[number]))).toEqual([]);
  expect(declared.filter(capability=>!permissionScreen.includes(`"${capability}":`))).toEqual([]);
 });
 it("maps every protected admin endpoint or explicitly delegates to its contextual guard",()=>{
  const uncovered=reference.endpoints.filter(endpoint=>endpoint.path.startsWith("/api/v1/admin/")&&!/\/admin\/(auth\/|login|logout)/.test(endpoint.path)).filter(endpoint=>{
   if(capabilityForAdminRequest(endpoint.method,endpoint.path))return false;
   return !/^\/api\/v1\/admin\/(me$|exports(?:\/|$)|member-fields$|customization(?:\/|$)|attachments(?:\/|$))/.test(endpoint.path);
  });
  expect(uncovered.map(endpoint=>`${endpoint.method} ${endpoint.path}`)).toEqual([]);
 });
 it("keeps every mutating capability blocked for Auditor while retaining operational Admin and policy Super Admin defaults",()=>{
  for(const capability of ADMIN_CAPABILITIES.filter(capability=>!capability.endsWith(".view")&&!capability.endsWith(".inbox")))expect(defaultCapability("ANALYST",capability)).toBe(false);
  expect(defaultCapability("OPERATOR","badge.manage")).toBe(true);expect(defaultCapability("OPERATOR","wallet.adjust")).toBe(true);
  for(const capability of ["bank.manage","point_type.manage","settings.manage","permission.manage"] as const){expect(defaultCapability("OPERATOR",capability)).toBe(false);expect(defaultCapability("SUPER_ADMIN",capability)).toBe(true);}
 });
});
