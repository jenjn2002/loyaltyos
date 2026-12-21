import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
vi.mock("../db.js",()=>({prisma:{}}));
import {ADMIN_CAPABILITIES,capabilityForAdminRequest,defaultCapability} from "../lib/permissions.js";
const reference=JSON.parse(readFileSync(new URL("../../../admin/src/content/developer-api-reference.json",import.meta.url),"utf8")) as {endpoints:{method:string;path:string;access:{capabilities?:string[];credentials?:string[]}}[]};
const permissionScreen=readFileSync(new URL("../../../admin/src/pages/permissions.tsx",import.meta.url),"utf8");
describe("registered feature permission coverage",()=>{
 it("declares and describes every registered route permission, including compatible legacy APIs",()=>{
  const declared=[...new Set(reference.endpoints.flatMap(endpoint=>endpoint.access.capabilities??[]))];
  expect(declared.filter(capability=>!ADMIN_CAPABILITIES.includes(capability as typeof ADMIN_CAPABILITIES[number]))).toEqual([]);
  expect(declared.filter(capability=>!permissionScreen.includes(`"${capability}":`))).toEqual([]);
 });
 it("groups and describes every current UI capability without advertising retired modules",()=>{
  const hidden=/^(project\.|workflow\.|approval\.|customization\.|custom_document\.|issuance\.|coalition\.|giftcard\.|exchange\.)/;
  const current=ADMIN_CAPABILITIES.filter(capability=>!hidden.test(capability));
  const groups=permissionScreen.slice(permissionScreen.indexOf("const CAPABILITY_GROUPS:"),permissionScreen.indexOf("export function PermissionsPage"));
  const grouped=[...new Set([...groups.matchAll(/"([a-z_]+(?:\.[a-z_]+)+)"/g)].map(match=>match[1]))];
  expect(grouped.sort()).toEqual([...current].sort());
  expect(current.filter(capability=>!permissionScreen.includes(`"${capability}":`))).toEqual([]);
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
 it("documents schedule viewing as an alternative for event managers with valid credentials",()=>{
  const endpoint=reference.endpoints.find(entry=>entry.method==="GET"&&entry.path==="/api/v1/admin/event-definitions")!;
  expect(endpoint.access.capabilities).toEqual(expect.arrayContaining(["event.view","event.manage"]));
  expect(endpoint.access.credentials).toContain("Cookie: loyaltyos_admin_session=<admin-session>");
  expect(endpoint.access.credentials).toContain("X-API-Key: <server-key>");
 });

});
