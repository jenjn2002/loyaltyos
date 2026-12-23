import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("../lib/member-notifications.js",()=>({notifyCreditAdjustment:vi.fn(),notifyCreditExchangeDecision:vi.fn()}));
vi.mock("../lib/occasion-issuance.js",()=>({issueOnboardingForMember:vi.fn()}));
import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";
import { programBookRoutes } from "../routes/admin/program-book.js";
import { pointTypesRoutes } from "../routes/point-types.js";
import { adminCreditUsersRoutes } from "../routes/admin/credit-users.js";
import { errorHandler } from "../lib/error-handler.js";
import * as auditModule from "../lib/audit.js";
const enabled=process.env.PRODUCT_POLICY_DB==="1"&&process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("unified Program Book settings",()=>{
 afterAll(async()=>{await prisma.$disconnect();});
 async function fixture(){
  const program=await prisma.program.create({data:{name:`Program Book ${randomUUID()}`}});
  const {pointTypes}=await walletService.applyCreditRecognitionTemplate(program.id),p=pointTypes.find(t=>t.code==="P")!,r=pointTypes.find(t=>t.code==="R")!;
  const admin=await prisma.adminUser.create({data:{programId:program.id,email:`${randomUUID()}@example.test`,name:"Policy Owner",role:"OWNER",passwordHash:"fixture"}});
  const app=Fastify();app.setErrorHandler(errorHandler);
  app.addHook("preHandler",async req=>{req.programId=program.id;req.adminId=admin.id;req.actor={type:"ADMIN_USER",id:admin.id};req.apiKeyScope="SERVER";});
  await app.register(programBookRoutes);await app.register(pointTypesRoutes);await app.register(adminCreditUsersRoutes);
  const policy={timezone:"Asia/Ho_Chi_Minh",yearlyGiveCapP:25,yearlyGiveCapR:80,maximumCashCredits:100,defaultPExpiryDays:180,redemptionCycleMonths:1,redemptionAnchorDate:"2026-01-01",receiptDayOfCycle:15,announcement:"Receipt follows the company calendar"};
  const body={policy,wallets:[{code:"P",giveEnabled:true,redeemable:true,allowanceAmount:50,allowanceCycleDays:30,pairLimit:10,pairLimitPeriodDays:30,maxRecipients:20,expiryOptionsDays:[180],expiryWarningDays:[30]},{code:"R",giveEnabled:true,redeemable:true,allowanceAmount:200,allowanceCycleDays:30,pairLimit:null,pairLimitPeriodDays:30,maxRecipients:1}]};
  return {app,program,p,r,admin,body};
 }
 it("paginates all credit values and identifies active status across pages at Vietnam midnight",async()=>{
  const f=await fixture();try{
   const now=new Date("2026-12-23T17:00:00.000Z");
   await prisma.creditValueVersion.createMany({data:Array.from({length:151},(_,i)=>({programId:f.program.id,valueMinor:10000+i,currency:"VND",effectiveAt:new Date(now.getTime()+(i-100)*86400000),createdById:f.admin.id,reason:`Version ${i}`}))});
   vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(now);
   const first=await f.app.inject({method:"GET",url:"/admin/program-book"});expect(first.statusCode,first.body).toBe(200);
   const data=first.json().data;expect(data.versionsPagination).toEqual({page:1,pageSize:10,total:151,totalPages:16});expect(data.versions).toHaveLength(10);expect(data.versions.every((v:any)=>v.status==="SCHEDULED")).toBe(true);
   expect(data.creditValue.reason).toBe("Version 100");expect(data.versions.some((v:any)=>v.id===data.creditValue.id)).toBe(false);
   const sixth=(await f.app.inject({method:"GET",url:"/admin/program-book?versionsPage=6&versionsPageSize=10"})).json().data;
   expect(sixth.versions[0]).toMatchObject({reason:"Version 100",status:"ACTIVE"});expect(sixth.versions.slice(1).every((v:any)=>v.status==="ENDED")).toBe(true);
   const last=(await f.app.inject({method:"GET",url:"/admin/program-book?versionsPage=999"})).json().data;expect(last.versionsPagination.page).toBe(16);expect(last.versions).toHaveLength(1);expect(last.versions[0].reason).toBe("Version 0");
   vi.setSystemTime(new Date(now.getTime()-1));const before=(await f.app.inject({method:"GET",url:"/admin/program-book?versionsPage=6"})).json().data;expect(before.versions[0].status).toBe("SCHEDULED");expect(before.versions[1].status).toBe("ACTIVE");
   expect((await f.app.inject({method:"GET",url:"/admin/program-book?versionsPage=0"})).statusCode).toBe(400);
   expect((await f.app.inject({method:"GET",url:"/admin/program-book?versionsPageSize=101"})).statusCode).toBe(400);
  }finally{vi.useRealTimers();await f.app.close();}
 });
 it("returns empty history without another company's versions",async()=>{
  const f=await fixture(),other=await fixture();try{
   await prisma.creditValueVersion.create({data:{programId:other.program.id,valueMinor:10000,currency:"VND",effectiveAt:new Date(),createdById:other.admin.id,reason:"Other company"}});
   const result=(await f.app.inject({method:"GET",url:"/admin/program-book"})).json().data;expect(result.versions).toEqual([]);expect(result.creditValue).toBeNull();expect(result.versionsPagination).toEqual({page:1,pageSize:10,total:0,totalPages:1});
  }finally{await f.app.close();await other.app.close();}
 });
 it("saves default expiry, allowed durations and both wallet policies atomically without rewriting legacy fields",async()=>{
  const f=await fixture();try{
   await prisma.pointTypeDefinition.update({where:{id:f.p.id},data:{name:"Existing Project Wallet",color:"#abcdef",metadata:{integration:"kept"},allowanceCarryOver:true}});
   const response=await f.app.inject({method:"PUT",url:"/admin/program-book",payload:f.body});
   expect(response.statusCode,response.body).toBe(200);
   const p=await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.p.id}}),r=await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.r.id}});
   expect(p).toMatchObject({name:"Existing Project Wallet",color:"#abcdef",metadata:{integration:"kept"},allowanceCarryOver:true,expiryOptionsDays:[180],expiryWarningDays:[30,15],allowanceAmount:50,pairLimit:10});
   expect(r).toMatchObject({expiryMode:"NEVER",maxRecipients:1,allowMultiRecipient:false,allowanceAmount:200});
   expect(await prisma.creditProgramPolicy.findUnique({where:{programId:f.program.id}})).toMatchObject(f.body.policy);
   const routes=await prisma.pointTransferRule.findMany({where:{programId:f.program.id,isActive:true}});
   expect(routes).toHaveLength(2);expect(routes.every(rule=>rule.destinationPointTypeId===r.id&&rule.sourceAmount===1&&rule.destinationAmount===1)).toBe(true);
   const audit=await prisma.auditLog.findMany({where:{programId:f.program.id,entityType:"program_book"}});expect(audit).toHaveLength(1);expect(audit[0]!.diff).toHaveProperty("after");
   const get=await f.app.inject({method:"GET",url:"/admin/program-book"});expect(get.json().data.wallets).toHaveLength(2);expect(get.json().data.policy.defaultPExpiryDays).toBe(180);
   expect(await prisma.customPointTransaction.count({where:{programId:f.program.id}})).toBe(0);expect(await prisma.pointBankTransaction.count({where:{programId:f.program.id}})).toBe(0);
  }finally{await f.app.close();}
 });
 it("rejects duplicate wallets and R expiry without partial changes",async()=>{
  const f=await fixture();try{
   for(const payload of [{...f.body,wallets:[f.body.wallets[0],f.body.wallets[0]]},{...f.body,wallets:[f.body.wallets[0],{...f.body.wallets[1],expiryOptionsDays:[365]}]},{...f.body,wallets:[{...f.body.wallets[0],expiryWarningDays:[1,2,3,4,5,6,7,8,9,10]},f.body.wallets[1]]}]){
    const response=await f.app.inject({method:"PUT",url:"/admin/program-book",payload});expect(response.statusCode,response.body).toBe(400);
   }
   expect((await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.p.id}})).expiryOptionsDays).toEqual(f.p.expiryOptionsDays);
   expect(await prisma.creditProgramPolicy.findUnique({where:{programId:f.program.id}})).toBeNull();
   expect(await prisma.auditLog.count({where:{programId:f.program.id,entityType:"program_book"}})).toBe(0);
  }finally{await f.app.close();}
 });
 it("rolls back both wallet updates and company policy when audit fails",async()=>{
  const f=await fixture();const spy=vi.spyOn(auditModule,"audit").mockRejectedValue(new Error("Audit unavailable"));try{
   const response=await f.app.inject({method:"PUT",url:"/admin/program-book",payload:f.body});expect(response.statusCode).toBe(500);
   expect((await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.p.id}})).allowanceAmount).toBe(f.p.allowanceAmount);
   expect((await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.r.id}})).maxRecipients).toBe(f.r.maxRecipients);
   expect(await prisma.creditProgramPolicy.findUnique({where:{programId:f.program.id}})).toBeNull();
  }finally{spy.mockRestore();await f.app.close();}
 });
 it("keeps disabled legacy transfer rules when Give is disabled",async()=>{
  const f=await fixture();try{
   await prisma.pointTransferRule.updateMany({where:{sourcePointTypeId:f.p.id},data:{isActive:false}});
   const before=await prisma.pointTransferRule.findMany({where:{sourcePointTypeId:f.p.id}});
   f.body.wallets[0]!.giveEnabled=false;
   expect((await f.app.inject({method:"PUT",url:"/admin/program-book",payload:f.body})).statusCode).toBe(200);
   expect(await prisma.pointTransferRule.findMany({where:{sourcePointTypeId:f.p.id}})).toEqual(before);
  }finally{await f.app.close();}
 });
 it("saves wallet settings without predefined P durations",async()=>{
  const f=await fixture();try{
   const body={...f.body,wallets:f.body.wallets.map(({expiryOptionsDays,...wallet})=>wallet)};
   const saved=await f.app.inject({method:"PUT",url:"/admin/program-book",payload:body});expect(saved.statusCode,saved.body).toBe(200);
   expect((await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.p.id}})).expiryOptionsDays).toEqual(f.p.expiryOptionsDays);
  }finally{await f.app.close();}
 });
 it("lets an Auditor read Program Book while refusing configuration writes",async()=>{
  const f=await fixture();try{
   await prisma.adminUser.update({where:{id:f.admin.id},data:{role:"ANALYST"}});
   expect((await f.app.inject({method:"GET",url:"/admin/program-book"})).statusCode).toBe(200);
   expect((await f.app.inject({method:"PUT",url:"/admin/program-book",payload:f.body})).statusCode).toBe(403);
  }finally{await f.app.close();}
 });
 it("validates offboarding dates against the Vietnam calendar around midnight",async()=>{
  const f=await fixture();try{
   const member=await prisma.member.create({data:{programId:f.program.id}});
   vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date("2026-12-02T19:00:00Z"));
   const prior=await f.app.inject({method:"POST",url:`/admin/members/${member.id}/offboarding-schedule`,payload:{lastWorkingDay:"2026-12-02",reason:"Employment contract ended"}});
   expect(prior.statusCode,prior.body).toBe(400);
   const today=await f.app.inject({method:"POST",url:`/admin/members/${member.id}/offboarding-schedule`,payload:{lastWorkingDay:"2026-12-03",reason:"Employment contract ended"}});
   expect(today.statusCode,today.body).toBe(200);
  }finally{vi.useRealTimers();await f.app.close();}
 });
 it.each([
  ["P","yearly","POINT_YEARLY_GIVE_LIMIT_EXCEEDED"],["R","yearly","POINT_YEARLY_GIVE_LIMIT_EXCEEDED"],
  ["P","period","POINT_ALLOWANCE_INSUFFICIENT"],["R","period","POINT_ALLOWANCE_INSUFFICIENT"],
  ["P","pair","POINT_PAIR_LIMIT_EXCEEDED"],["R","pair","POINT_PAIR_LIMIT_EXCEEDED"],
 ])("distinguishes null from zero for %s %s limits",async(code,kind,errorCode)=>{
  const f=await fixture();try{
   const payload={...f.body,policy:{...f.body.policy,yearlyGiveCapP:null,yearlyGiveCapR:null,maximumCashCredits:null},wallets:f.body.wallets.map(wallet=>({...wallet,allowanceAmount:null,pairLimit:null}))};
   const configure=(value:number|null)=>{
    if(kind==="yearly")payload.policy[code==="P"?"yearlyGiveCapP":"yearlyGiveCapR"]=value;
    else {const wallet=payload.wallets.find(wallet=>wallet.code===code)!;if(kind==="period")wallet.allowanceAmount=value;else wallet.pairLimit=value;}
   };
   configure(0);const saved=await f.app.inject({method:"PUT",url:"/admin/program-book",payload});expect(saved.statusCode,saved.body).toBe(200);
   const view=(await f.app.inject({method:"GET",url:"/admin/program-book"})).json().data;
   if(kind==="yearly")expect(view.policy[code==="P"?"yearlyGiveCapP":"yearlyGiveCapR"]).toBe(0);
   else expect(view.wallets.find((wallet:any)=>wallet.code===code)[kind==="period"?"allowanceAmount":"pairLimit"]).toBe(0);
   const sender=await prisma.member.create({data:{programId:f.program.id}}),receiver=await prisma.member.create({data:{programId:f.program.id}});
   const actor={type:"ADMIN_USER",id:f.admin.id},source=code==="P"?f.p:f.r;
   await prisma.pointBankCycle.create({data:{programId:f.program.id,pointTypeId:f.p.id,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+86400000)}});
   await walletService.issueBank(f.program.id,{pointTypeId:f.p.id},200,"Fund zero-limit test",actor,randomUUID());
   await walletService.adjust(f.program.id,sender.id,{pointTypeId:source.id},100,"Seed sender balance",actor,randomUUID());
   const give=()=>walletService.give(sender.id,f.program.id,{sourcePointTypeId:source.id,destinationPointTypeId:f.r.id,recipients:[{memberId:receiver.id,amount:1}],message:"Thanks for your help",idempotencyKey:randomUUID()});
   await expect(give()).rejects.toMatchObject({code:errorCode});
   expect((await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:sender.id,pointTypeId:source.id}}})).balance).toBe(100);
   expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"GIVE_OUT"}})).toBe(0);
   configure(null);expect((await f.app.inject({method:"PUT",url:"/admin/program-book",payload})).statusCode).toBe(200);
   await give();expect((await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:sender.id,pointTypeId:source.id}}})).balance).toBe(99);
   expect((await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:receiver.id,pointTypeId:f.r.id}}})).balance).toBe(1);
   expect((await walletService.banks(f.program.id))[0]!.balance).toBe(100);
   expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
  }finally{await f.app.close();}
 },30000);
 it("blocks a zero period cap even with remaining carried-over quota from an older setting",async()=>{
  const f=await fixture();try{
   const sender=await prisma.member.create({data:{programId:f.program.id}}),receiver=await prisma.member.create({data:{programId:f.program.id}}),actor={type:"ADMIN_USER",id:f.admin.id};
   await prisma.pointBankCycle.create({data:{programId:f.program.id,pointTypeId:f.p.id,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+86400000)}});
   await walletService.issueBank(f.program.id,{pointTypeId:f.p.id},200,"Fund stale quota test",actor,randomUUID());
   await walletService.adjust(f.program.id,sender.id,{pointTypeId:f.r.id},100,"Seed sender balance",actor,randomUUID());
   const quota=await prisma.pointAllowance.create({data:{programId:f.program.id,memberId:sender.id,pointTypeId:f.r.id,cycleStart:new Date(Date.now()-1000),cycleEnd:new Date(Date.now()+86400000),allocated:500,remaining:450}});
   const payload={...f.body,policy:{...f.body.policy,yearlyGiveCapP:null,yearlyGiveCapR:null},wallets:f.body.wallets.map(wallet=>({...wallet,allowanceAmount:wallet.code==="R"?0:null,pairLimit:null}))};
   expect((await f.app.inject({method:"PUT",url:"/admin/program-book",payload})).statusCode).toBe(200);
   await prisma.pointTypeDefinition.update({where:{id:f.r.id},data:{allowanceCarryOver:true}});
   const wallet=(await walletService.memberWallets(sender.id,f.program.id)).find(wallet=>wallet.code==="R")!;
   expect(wallet.allowance).toMatchObject({allocated:0,remaining:0});
   await expect(walletService.give(sender.id,f.program.id,{sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,recipients:[{memberId:receiver.id,amount:1}],message:"Thanks for your help",idempotencyKey:randomUUID()})).rejects.toMatchObject({code:"POINT_ALLOWANCE_INSUFFICIENT"});
   expect((await prisma.pointAllowance.findUniqueOrThrow({where:{id:quota.id}})).remaining).toBe(450);
   expect((await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:sender.id,pointTypeId:f.r.id}}})).balance).toBe(100);
  }finally{await f.app.close();}
 },30000);
 it("accepts an explicit zero pair cap through the legacy point-type API",async()=>{
  const f=await fixture();try{
   const response=await f.app.inject({method:"PATCH",url:`/admin/point-types/${f.r.id}`,payload:{pairLimit:0}});
   expect(response.statusCode,response.body).toBe(200);expect(response.json().data.pairLimit).toBe(0);
  }finally{await f.app.close();}
 });
 it("rejects negative and fractional maximum limits without changing configuration",async()=>{
  const f=await fixture();try{
   for(const value of [-1,0.5]){
    for(const key of ["yearlyGiveCapP","yearlyGiveCapR"]){
     const response=await f.app.inject({method:"PUT",url:"/admin/program-book",payload:{...f.body,policy:{...f.body.policy,[key]:value}}});
     expect(response.statusCode,response.body).toBe(400);
    }
    for(const key of ["allowanceAmount","pairLimit"]){
     const response=await f.app.inject({method:"PUT",url:"/admin/program-book",payload:{...f.body,wallets:[{...f.body.wallets[0],[key]:value},f.body.wallets[1]]}});
     expect(response.statusCode,response.body).toBe(400);
     expect((await f.app.inject({method:"PATCH",url:`/admin/point-types/${f.r.id}`,payload:{[key]:value}})).statusCode).toBe(400);
    }
   }
   expect((await prisma.pointTypeDefinition.findUniqueOrThrow({where:{id:f.p.id}})).pairLimit).toBe(f.p.pairLimit);
   expect(await prisma.creditProgramPolicy.findUnique({where:{programId:f.program.id}})).toBeNull();
   expect(await prisma.auditLog.count({where:{programId:f.program.id,entityType:"program_book"}})).toBe(0);
  }finally{await f.app.close();}
 });
 it("keeps positive caps atomic and replays committed Give requests after the cap becomes zero",async()=>{
  const f=await fixture();try{
   const sender=await prisma.member.create({data:{programId:f.program.id}}),receiver=await prisma.member.create({data:{programId:f.program.id}}),actor={type:"ADMIN_USER",id:f.admin.id};
   const payload={...f.body,policy:{...f.body.policy,yearlyGiveCapP:null,yearlyGiveCapR:null},wallets:f.body.wallets.map(wallet=>({...wallet,allowanceAmount:wallet.code==="R"?2:null,pairLimit:null}))};
   expect((await f.app.inject({method:"PUT",url:"/admin/program-book",payload})).statusCode).toBe(200);
   await prisma.pointBankCycle.create({data:{programId:f.program.id,pointTypeId:f.p.id,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+86400000)}});
   await walletService.issueBank(f.program.id,{pointTypeId:f.p.id},200,"Fund positive limit test",actor,randomUUID());
   await walletService.adjust(f.program.id,sender.id,{pointTypeId:f.r.id},100,"Seed sender balance",actor,randomUUID());
   const give=(key:string)=>walletService.give(sender.id,f.program.id,{sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,recipients:[{memberId:receiver.id,amount:2}],message:"Thanks for your help",idempotencyKey:key});
   const keys=[randomUUID(),randomUUID()],attempts=await Promise.allSettled(keys.map(give));
   expect(attempts.filter(result=>result.status==="fulfilled")).toHaveLength(1);
   expect((attempts.find(result=>result.status==="rejected") as PromiseRejectedResult).reason).toMatchObject({code:"POINT_ALLOWANCE_INSUFFICIENT"});
   const winner=attempts.findIndex(result=>result.status==="fulfilled");
   payload.wallets.find(wallet=>wallet.code==="R")!.allowanceAmount=0;
   expect((await f.app.inject({method:"PUT",url:"/admin/program-book",payload})).statusCode).toBe(200);
   expect((await give(keys[winner]!)).idempotent).toBe(true);
   await expect(give(randomUUID())).rejects.toMatchObject({code:"POINT_ALLOWANCE_INSUFFICIENT"});
   expect((await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:sender.id,pointTypeId:f.r.id}}})).balance).toBe(98);
   expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"GIVE_OUT"}})).toBe(1);
  }finally{await f.app.close();}
 },30000);
});
