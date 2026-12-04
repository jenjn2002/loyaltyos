import Fastify from "fastify";
import {randomUUID} from "node:crypto";
import {afterAll,describe,expect,it,vi} from "vitest";
vi.mock("../lib/notifications-setup.js",()=>({notificationsService:{sendTrigger:vi.fn().mockResolvedValue(undefined)}}));
vi.mock("../lib/member-notifications.js",()=>({notifyCreditAdjustment:vi.fn().mockResolvedValue(undefined)}));
vi.mock("../lib/occasion-issuance.js",()=>({issueOnboardingForMember:vi.fn()}));
import {prisma} from "../db.js";
import {walletService} from "../lib/wallets.js";
import {membersRoutes} from "../routes/members.js";
import {creditsRoutes} from "../routes/credits.js";
import {yearEndAwardsRoutes} from "../routes/admin/year-end-awards.js";
import {adminBadgesRoutes} from "../routes/admin/badges.js";
import {errorHandler} from "../lib/error-handler.js";
const enabled=process.env.PRODUCT_POLICY_DB==="1"&&process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("selected Give batches, colleagues and yearly award recipients",()=>{
 afterAll(async()=>{await prisma.$disconnect();});
 async function fixture(){
  const program=await prisma.program.create({data:{name:`Community ${randomUUID()}`}});
  const {pointTypes}=await walletService.applyCreditRecognitionTemplate(program.id),p=pointTypes.find(t=>t.code==="P")!,r=pointTypes.find(t=>t.code==="R")!;
  const admin=await prisma.adminUser.create({data:{programId:program.id,email:`${randomUUID()}@example.test`,name:"Owner",role:"OWNER",passwordHash:"fixture"}}),actor={type:"ADMIN_USER",id:admin.id};
  const sender=await prisma.member.create({data:{programId:program.id,firstName:"Alex",lastName:"Nguyen",email:`${randomUUID()}@example.test`,department:"People",phone:"private",metadata:{privateSalary:1000}}});
  const receiver=await prisma.member.create({data:{programId:program.id,firstName:"Bee",email:`${randomUUID()}@example.test`}});
  const app=Fastify();app.setErrorHandler(errorHandler);app.addHook("preHandler",async req=>{req.programId=program.id;req.adminId=admin.id;req.actor=actor;req.apiKeyScope="SERVER";req.memberId=req.headers["no-member"]?undefined:sender.id;});
  await app.register(membersRoutes);await app.register(creditsRoutes);await app.register(yearEndAwardsRoutes);await app.register(adminBadgesRoutes);
  async function seed(){
   await prisma.pointBankCycle.create({data:{programId:program.id,pointTypeId:p.id,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+86400000)}});
   await walletService.issueBank(program.id,{pointTypeId:p.id},1000,"Fund batch selection tests",actor,randomUUID());
   const early=await walletService.adjust(program.id,sender.id,{pointTypeId:p.id},30,"Seed earlier P batch",actor,randomUUID(),new Date(Date.now()+10*86400000));
   const later=await walletService.adjust(program.id,sender.id,{pointTypeId:p.id},70,"Seed later P batch",actor,randomUUID(),new Date(Date.now()+20*86400000));
   const lots=await prisma.customPointLot.findMany({where:{memberId:sender.id,pointTypeId:p.id},orderBy:{expiresAt:"asc"}});
   return {early,later,lots,key:(lot:typeof lots[number])=>`${lot.grantTransactionId}:${lot.expiresAt!.toISOString()}`};
  }
  const give=(batchId?:string,amount=20,key=randomUUID(),who=receiver.id)=>walletService.give(sender.id,program.id,{sourcePointTypeId:p.id,destinationPointTypeId:r.id,...(batchId?{sourceBatchId:batchId}:{}),recipients:[{memberId:who,amount}],message:"Thank you for your help",idempotencyKey:key});
  return {app,program,p,r,admin,actor,sender,receiver,seed,give};
 }
 it("spends only the selected later batch, keeps bank unchanged and rejects a changed-batch replay",async()=>{
  const f=await fixture();try{const s=await f.seed(),key=randomUUID();
   const result=await f.give(s.key(s.lots[1]!),20,key);
   expect((result.transactions[0]!.metadata as any).consumedLots).toMatchObject([{lotId:s.lots[1]!.id,amount:20}]);
   const lots=await prisma.customPointLot.findMany({where:{memberId:f.sender.id},orderBy:{expiresAt:"asc"}});expect(lots.map(lot=>lot.remainingAmount)).toEqual([30,50]);
   expect((await f.give(s.key(s.lots[1]!),20,key)).idempotent).toBe(true);
   await expect(f.give(s.key(s.lots[0]!),20,key)).rejects.toMatchObject({code:"POINT_IDEMPOTENCY_CONFLICT"});
   expect((await walletService.banks(f.program.id))[0]!.balance).toBe(900);expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
  }finally{await f.app.close();}
 });
 it("keeps default FIFO and accepts explicit batch selection through the Give HTTP route",async()=>{
  const f=await fixture();try{const s=await f.seed();await f.give(undefined,40);
   expect((await prisma.customPointLot.findMany({where:{memberId:f.sender.id},orderBy:{expiresAt:"asc"}})).map(lot=>lot.remainingAmount)).toEqual([0,60]);
   const response=await f.app.inject({method:"POST",url:"/credits/give",headers:{"idempotency-key":randomUUID()},payload:{sourcePointTypeId:f.p.id,destinationPointTypeId:f.r.id,sourceBatchId:s.key(s.lots[1]!),recipients:[{memberId:f.receiver.id,amount:10}],message:"Thanks for your help"}});
   expect(response.statusCode,response.body).toBe(201);expect((await prisma.customPointLot.findUniqueOrThrow({where:{id:s.lots[1]!.id}})).remainingAmount).toBe(50);
  }finally{await f.app.close();}
 });
 it("checks the combined recipient total against the chosen batch and rolls back all effects",async()=>{
  const f=await fixture();try{const s=await f.seed(),third=await prisma.member.create({data:{programId:f.program.id}});
   await expect(walletService.give(f.sender.id,f.program.id,{sourcePointTypeId:f.p.id,destinationPointTypeId:f.r.id,sourceBatchId:s.key(s.lots[0]!),recipients:[{memberId:f.receiver.id,amount:20},{memberId:third.id,amount:20}],message:"Thanks to both colleagues",idempotencyKey:randomUUID()})).rejects.toMatchObject({code:"POINT_BATCH_INSUFFICIENT"});
   expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"GIVE_OUT"}})).toBe(0);
   expect((await prisma.customPointLot.findUniqueOrThrow({where:{id:s.lots[0]!.id}})).remainingAmount).toBe(30);
  }finally{await f.app.close();}
 });
 it("rejects another employee's batch, expired batches and batch selection for R-credit",async()=>{
  const f=await fixture();try{const s=await f.seed();
   const other=await walletService.adjust(f.program.id,f.receiver.id,{pointTypeId:f.p.id},25,"Seed another employee",f.actor,randomUUID());const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:other.id}});
   await expect(f.give(s.key(lot))).rejects.toMatchObject({code:"POINT_BATCH_NOT_AVAILABLE"});
   await prisma.customPointLot.update({where:{id:s.lots[0]!.id},data:{expiresAt:new Date(Date.now()-1000)}});
   await expect(f.give(s.key(s.lots[0]!))).rejects.toMatchObject({code:"POINT_BATCH_NOT_AVAILABLE"});
   await expect(walletService.give(f.sender.id,f.program.id,{sourcePointTypeId:f.r.id,destinationPointTypeId:f.r.id,sourceBatchId:s.key(s.lots[1]!),recipients:[{memberId:f.receiver.id,amount:1}],message:"Thanks",idempotencyKey:randomUUID()})).rejects.toMatchObject({code:"POINT_BATCH_SELECTION_NOT_ALLOWED"});
  }finally{await f.app.close();}
 });
 it("spends a grouped batch across its lot fragments and multiple recipients",async()=>{
  const f=await fixture();try{const s=await f.seed(),lot=s.lots[1]!,third=await prisma.member.create({data:{programId:f.program.id}});
   await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:30,remainingAmount:30}});
   await prisma.customPointLot.create({data:{walletId:lot.walletId,memberId:lot.memberId,programId:lot.programId,pointTypeId:lot.pointTypeId,grantTransactionId:lot.grantTransactionId,expiresAt:lot.expiresAt,originalAmount:40,remainingAmount:40}});
   await walletService.give(f.sender.id,f.program.id,{sourcePointTypeId:f.p.id,destinationPointTypeId:f.r.id,sourceBatchId:s.key(lot),recipients:[{memberId:f.receiver.id,amount:20},{memberId:third.id,amount:30}],message:"Thanks to both colleagues",idempotencyKey:randomUUID()});
   expect((await prisma.customPointLot.findUniqueOrThrow({where:{id:s.lots[0]!.id}})).remainingAmount).toBe(30);
   expect((await prisma.customPointLot.aggregate({where:{grantTransactionId:lot.grantTransactionId},_sum:{remainingAmount:true}}))._sum.remainingAmount).toBe(20);
   expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
  }finally{await f.app.close();}
 });
 it("serializes concurrent attempts on one batch and replays even after it is fully spent",async()=>{
  const f=await fixture();try{const s=await f.seed(),keys=[randomUUID(),randomUUID()];const results=await Promise.allSettled(keys.map(key=>f.give(s.key(s.lots[0]!),30,key)));
   expect(results.filter(result=>result.status==="fulfilled")).toHaveLength(1);
   const winner=results.findIndex(result=>result.status==="fulfilled");expect((await f.give(s.key(s.lots[0]!),30,keys[winner]!)).idempotent).toBe(true);
   expect((await prisma.customPointLot.findUniqueOrThrow({where:{id:s.lots[0]!.id}})).remainingAmount).toBe(0);expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
  }finally{await f.app.close();}
 });
 it("scopes colleague profiles to active employees and exposes earned badges without private fields",async()=>{
  const f=await fixture();try{
   const badge=await prisma.badge.create({data:{programId:f.program.id,name:"Helpful colleague",type:"ACHIEVEMENT"}}),locked=await prisma.badge.create({data:{programId:f.program.id,name:"Not earned",type:"ACHIEVEMENT"}});
   await prisma.memberBadge.createMany({data:[{memberId:f.receiver.id,badgeId:badge.id,unlockedAt:new Date()},{memberId:f.receiver.id,badgeId:locked.id}]});
   const foreign=await prisma.program.create({data:{name:"Other company"}}),outside=await prisma.member.create({data:{programId:foreign.id,firstName:"Secret outsider"}}),inactive=await prisma.member.create({data:{programId:f.program.id,status:"INACTIVE",firstName:"Offboarded employee"}});
   const list=await f.app.inject({method:"GET",url:"/members/directory?includeSelf=true&pageSize=1"});expect(list.json().data.total).toBe(2);expect(list.json().data.items).toHaveLength(1);
   expect((await f.app.inject({method:"GET",url:"/members/directory"})).json().data.items.map((m:any)=>m.id)).toEqual([f.receiver.id]);
   const profile=(await f.app.inject({method:"GET",url:`/members/directory/${f.receiver.id}`})).json().data;expect(profile.badges.map((b:any)=>b.name)).toEqual(["Helpful colleague"]);expect(profile).not.toHaveProperty("metadata");expect(profile).not.toHaveProperty("phone");
   for(const id of [outside.id,inactive.id])expect((await f.app.inject({method:"GET",url:`/members/directory/${id}`})).statusCode).toBe(404);
   expect((await f.app.inject({method:"GET",url:"/members/directory",headers:{"no-member":"true"}})).statusCode).toBe(401);
  }finally{await f.app.close();}
 });
 it("lists assigned yearly award recipients with pagination and keeps evaluation idempotent",async()=>{
  const f=await fixture();try{await f.seed();await f.give(undefined,20);
   const created=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Team helper",year:new Date().getFullYear(),metric:"GIVEN",minimum:10}});expect(created.statusCode,created.body).toBe(201);const id=created.json().data.id;
   const assign=()=>f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});
   expect((await assign()).json().data).toMatchObject({qualified:1,newlyAssigned:1});expect((await assign()).json().data.newlyAssigned).toBe(0);
   const history=await f.app.inject({method:"GET",url:`/admin/year-end-awards/${id}/recipients?pageSize=1`});expect(history.statusCode,history.body).toBe(200);expect(history.json().data).toMatchObject({total:1,totalPages:1,items:[{member:{id:f.sender.id}}]});
   expect((await f.app.inject({method:"GET",url:`/admin/year-end-awards/${id}/recipients?search=not-found`})).json().data.total).toBe(0);
   expect((await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{memberIds:[f.receiver.id]}})).statusCode).toBe(400);
   await prisma.adminUser.update({where:{id:f.admin.id},data:{role:"ANALYST"}});expect((await f.app.inject({method:"GET",url:`/admin/year-end-awards/${id}/recipients`})).statusCode).toBe(200);expect((await assign()).statusCode).toBe(403);
  }finally{await f.app.close();}
 });
 it("saves selected award recipients without assigning, then assigns only that audience once",async()=>{
  const f=await fixture();try{
   const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Selected helpers",year:2026,metric:"MANUAL",recipientScope:"SELECTED",memberIds:[f.sender.id,f.sender.id]}});
   expect(response.statusCode,response.body).toBe(201);const id=response.json().data.id;
   expect(response.json().data.conditions.yearEndAward).toMatchObject({recipientScope:"SELECTED",memberIds:[f.sender.id]});
   expect(await prisma.memberBadge.count({where:{badgeId:id}})).toBe(0);
   const listed=(await f.app.inject({method:"GET",url:"/admin/year-end-awards"})).json().data[0];expect(listed.selectedMembers).toMatchObject([{id:f.sender.id,firstName:"Alex"}]);
   const assign=()=>f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});
   const results=await Promise.all([assign(),assign()]);expect(results.every(r=>r.statusCode===200)).toBe(true);expect(results.map(r=>r.json().data.newlyAssigned).sort()).toEqual([0,1]);
   expect((await prisma.memberBadge.findMany({where:{badgeId:id,unlockedAt:{not:null}}})).map(row=>row.memberId)).toEqual([f.sender.id]);
   expect((await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{memberIds:[f.receiver.id]}})).statusCode).toBe(400);
  }finally{await f.app.close();}
 });
 it("assigns an all-employee award to active employees at assignment time in this company only",async()=>{
  const f=await fixture();try{
   const other=await prisma.program.create({data:{name:"Other award company"}});
   await prisma.member.createMany({data:[{programId:other.id},{programId:f.program.id,status:"INACTIVE"},{programId:f.program.id,deletedAt:new Date()}]});
   const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"All helpers",year:2026,metric:"MANUAL",recipientScope:"ALL"}});expect(response.statusCode,response.body).toBe(201);const id=response.json().data.id;
   expect(await prisma.memberBadge.count({where:{badgeId:id}})).toBe(0);
   const joined=await prisma.member.create({data:{programId:f.program.id}});
   const assign=await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});expect(assign.json().data).toEqual({qualified:3,newlyAssigned:3});
   expect((await prisma.memberBadge.findMany({where:{badgeId:id}})).map(row=>row.memberId).sort()).toEqual([f.sender.id,f.receiver.id,joined.id].sort());
  }finally{await f.app.close();}
 });
 it("still checks credit criteria within the saved audience instead of granting to every selected employee",async()=>{
  const f=await fixture();try{await f.seed();await f.give(undefined,20);
   const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Selected giver",year:new Date().getFullYear(),metric:"GIVEN",minimum:10,recipientScope:"SELECTED",memberIds:[f.receiver.id]}});expect(response.statusCode,response.body).toBe(201);const id=response.json().data.id;
   const assign=await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});expect(assign.json().data).toEqual({qualified:0,newlyAssigned:0});expect(await prisma.memberBadge.count({where:{badgeId:id}})).toBe(0);
   const qualified=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Selected recipient",year:new Date().getFullYear(),metric:"RECEIVED",minimum:10,recipientScope:"SELECTED",memberIds:[f.sender.id,f.receiver.id]}});
   const result=await f.app.inject({method:"POST",url:`/admin/year-end-awards/${qualified.json().data.id}/assign`,payload:{}});expect(result.json().data).toEqual({qualified:1,newlyAssigned:1});
  }finally{await f.app.close();}
 });
 it("rejects missing, foreign, inactive or deleted selections before creating an award",async()=>{
  const f=await fixture();try{
   const other=await prisma.program.create({data:{name:"Foreign selection"}}),foreign=await prisma.member.create({data:{programId:other.id}}),inactive=await prisma.member.create({data:{programId:f.program.id,status:"INACTIVE"}}),deleted=await prisma.member.create({data:{programId:f.program.id,deletedAt:new Date()}});
   for(const memberIds of [[],[foreign.id],[inactive.id],[deleted.id],["missing-employee"]]){
    const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Invalid audience",year:2026,metric:"MANUAL",recipientScope:"SELECTED",memberIds}});expect(response.statusCode,response.body).toBe(400);
   }
   expect((await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Invalid mixed scope",year:2026,metric:"MANUAL",recipientScope:"ALL",memberIds:[f.sender.id]}})).statusCode).toBe(400);
   expect(await prisma.badge.count({where:{programId:f.program.id,name:{startsWith:"Invalid"}}})).toBe(0);
  }finally{await f.app.close();}
 });
 it("skips offboarded saved recipients without falling back to all employees",async()=>{
  const f=await fixture();try{
   const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Former helper",year:2026,metric:"MANUAL",recipientScope:"SELECTED",memberIds:[f.sender.id]}});expect(response.statusCode,response.body).toBe(201);const id=response.json().data.id;
   await prisma.member.update({where:{id:f.sender.id},data:{status:"INACTIVE"}});
   const assign=await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});expect(assign.statusCode,assign.body).toBe(200);expect(assign.json().data).toEqual({qualified:0,newlyAssigned:0});
   expect(await prisma.memberBadge.count({where:{badgeId:id}})).toBe(0);
  }finally{await f.app.close();}
 });
 it("supports all or individually chosen employees on older manual awards without a shared selection",async()=>{
  const f=await fixture();try{
   const created=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Legacy manual",year:2026,metric:"MANUAL"}});expect(created.statusCode,created.body).toBe(201);const id=created.json().data.id;
   expect((await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}})).statusCode).toBe(400);
   const selected=await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{recipientScope:"SELECTED",memberIds:[f.sender.id]}});expect(selected.json().data).toEqual({qualified:1,newlyAssigned:1});
   const all=await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{recipientScope:"ALL"}});expect(all.json().data).toEqual({qualified:2,newlyAssigned:1});
  }finally{await f.app.close();}
 });
 it("removes a draft yearly award and makes repeated deletion a no-op",async()=>{
  const f=await fixture();try{
   const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Draft award",year:2026,metric:"MANUAL",recipientScope:"ALL"}});const id=response.json().data.id;
   const remove=()=>f.app.inject({method:"DELETE",url:`/admin/year-end-awards/${id}`});
   expect((await remove()).statusCode).toBe(204);expect((await remove()).statusCode).toBe(204);
   expect((await f.app.inject({method:"GET",url:"/admin/year-end-awards"})).json().data).toHaveLength(0);
   expect((await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}})).statusCode).toBe(404);
   const audit=await prisma.auditLog.findMany({where:{programId:f.program.id,entityId:id}});expect(audit.filter(row=>(row.diff as any).deleted)).toHaveLength(1);
  }finally{await f.app.close();}
 });
 it("revokes the deleted award from employee profiles and keeps other badges and balances intact",async()=>{
  const f=await fixture();try{
   await f.seed();
   const balances=()=>Promise.all([prisma.customPointWallet.findMany({where:{programId:f.program.id},select:{id:true,balance:true,totalEarned:true,totalSpent:true},orderBy:{id:"asc"}}),prisma.pointBank.findMany({where:{programId:f.program.id},select:{id:true,balance:true},orderBy:{id:"asc"}}),prisma.customPointTransaction.count({where:{programId:f.program.id}})]);
   const beforeBalances=await balances();
   const created=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Revoked award",year:2026,metric:"MANUAL",recipientScope:"ALL"}});const id=created.json().data.id;
   await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});
   const other=await prisma.badge.create({data:{programId:f.program.id,name:"Keep this badge",type:"ACHIEVEMENT"}});
   await prisma.memberBadge.create({data:{memberId:f.sender.id,badgeId:other.id,progress:100,unlockedAt:new Date()}});
   const response=await f.app.inject({method:"DELETE",url:`/admin/year-end-awards/${id}`});expect(response.statusCode,response.body).toBe(204);
   expect(await prisma.memberBadge.count({where:{badgeId:id,unlockedAt:{not:null}}})).toBe(0);
   expect((await prisma.memberBadge.findFirstOrThrow({where:{badgeId:other.id}})).unlockedAt).not.toBeNull();
   const profile=(await f.app.inject({method:"GET",url:`/members/directory/${f.sender.id}`})).json().data;expect(profile.badges.map((badge:any)=>badge.id)).toContain(other.id);expect(profile.badges.some((badge:any)=>badge.id===id)).toBe(false);
   const badges=(await f.app.inject({method:"GET",url:"/members/me/badges"})).json().data;expect(badges.some((entry:any)=>entry.badge.id===id)).toBe(false);
   expect((await f.app.inject({method:"GET",url:`/admin/year-end-awards/${id}/recipients`})).json().data.total).toBe(0);
   const removal=await prisma.auditLog.findFirstOrThrow({where:{programId:f.program.id,entityId:id,diff:{path:["deleted"],equals:true}}});expect(removal.diff).toMatchObject({deleted:true,revokedCount:2,revokedRecipients:expect.arrayContaining([{memberId:f.sender.id,assignedAt:expect.any(String)},{memberId:f.receiver.id,assignedAt:expect.any(String)}])});
   expect(await balances()).toEqual(beforeBalances);
  }finally{await f.app.close();}
 });
 it("scopes deletion to yearly awards in this company and requires badge management permission",async()=>{
  const f=await fixture();try{
   const other=await prisma.program.create({data:{name:"Foreign company"}}),foreign=await prisma.badge.create({data:{programId:other.id,name:"Foreign yearly award",type:"TEMPORAL",conditions:{yearEndAward:{year:2026,metric:"MANUAL",recipientScope:"ALL"}}}}),normal=await prisma.badge.create({data:{programId:f.program.id,name:"Regular badge",type:"ACHIEVEMENT"}});
   for(const id of [foreign.id,normal.id,"missing-award"])expect((await f.app.inject({method:"DELETE",url:`/admin/year-end-awards/${id}`})).statusCode).toBe(404);
   const created=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Protected award",year:2026,metric:"MANUAL",recipientScope:"ALL"}});const id=created.json().data.id;
   await prisma.adminUser.update({where:{id:f.admin.id},data:{role:"ANALYST"}});
   expect((await f.app.inject({method:"DELETE",url:`/admin/year-end-awards/${id}`})).statusCode).toBe(403);
   expect((await prisma.badge.findUniqueOrThrow({where:{id}})).isActive).toBe(true);
  }finally{await f.app.close();}
 });
 it("serializes deletion with assignment and rolls back revocations when audit cannot be saved",async()=>{
  const f=await fixture();try{
   const created=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Atomic deletion",year:2026,metric:"MANUAL",recipientScope:"ALL"}});const id=created.json().data.id;
   await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});
   f.actor.id="nonexistent-audit-actor";
   expect((await f.app.inject({method:"DELETE",url:`/admin/year-end-awards/${id}`})).statusCode).toBe(500);
   expect((await prisma.badge.findUniqueOrThrow({where:{id}})).isActive).toBe(true);expect(await prisma.memberBadge.count({where:{badgeId:id,unlockedAt:{not:null}}})).toBe(2);
   f.actor.id=f.admin.id;
   const [assign,remove]=await Promise.all([f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}}),f.app.inject({method:"DELETE",url:`/admin/year-end-awards/${id}`})]);
   expect([200,404]).toContain(assign.statusCode);expect(remove.statusCode,remove.body).toBe(204);
   expect((await prisma.badge.findUniqueOrThrow({where:{id}})).isActive).toBe(false);expect(await prisma.memberBadge.count({where:{badgeId:id,unlockedAt:{not:null}}})).toBe(0);
  }finally{await f.app.close();}
 });
 it("requires the dedicated yearly award flow for badge mutations",async()=>{
  const f=await fixture();try{
   const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Dedicated management",year:2026,metric:"MANUAL",recipientScope:"ALL"}});const id=response.json().data.id;
   await f.app.inject({method:"POST",url:`/admin/year-end-awards/${id}/assign`,payload:{}});
   expect((await f.app.inject({method:"DELETE",url:`/admin/badges/${id}`})).statusCode).toBe(409);
   expect((await f.app.inject({method:"PATCH",url:`/admin/badges/${id}`,payload:{isActive:false}})).statusCode).toBe(409);
   expect((await prisma.badge.findUniqueOrThrow({where:{id}})).isActive).toBe(true);
   expect(await prisma.memberBadge.count({where:{badgeId:id,unlockedAt:{not:null}}})).toBe(2);
  }finally{await f.app.close();}
 });
 it("rejects creating or injecting yearly award rules through the generic badge editor",async()=>{
  const f=await fixture();try{
   const conditions={yearEndAward:{memberIds:"invalid-audience"}};
   expect((await f.app.inject({method:"POST",url:"/admin/badges",payload:{name:"Forged rule",type:"TEMPORAL",conditions}})).statusCode).toBe(409);
   const normal=await prisma.badge.create({data:{programId:f.program.id,name:"Regular badge",type:"ACHIEVEMENT"}});
   expect((await f.app.inject({method:"PATCH",url:`/admin/badges/${normal.id}`,payload:{conditions}})).statusCode).toBe(409);
   expect((await f.app.inject({method:"PATCH",url:`/admin/badges/${normal.id}`,payload:{name:"Updated regular badge"}})).statusCode).toBe(200);
   expect((await f.app.inject({method:"DELETE",url:`/admin/badges/${normal.id}`})).statusCode).toBe(204);
  }finally{await f.app.close();}
 });
 it("allows a badge manager to find manual recipients without wallet adjustment permission",async()=>{
  const f=await fixture();try{
   await prisma.adminUser.update({where:{id:f.admin.id},data:{role:"OPERATOR"}});
   await prisma.adminRolePermission.create({data:{programId:f.program.id,role:"OPERATOR",capability:"wallet.adjust",allowed:false}});
   const found=await f.app.inject({method:"GET",url:"/admin/year-end-awards/member-search?search=Alex"});expect(found.statusCode,found.body).toBe(200);expect(found.json().data.items[0].id).toBe(f.sender.id);
   await prisma.adminRolePermission.create({data:{programId:f.program.id,role:"OPERATOR",capability:"badge.manage",allowed:false}});
   expect((await f.app.inject({method:"GET",url:"/admin/year-end-awards/member-search?search=Alex"})).statusCode).toBe(403);
  }finally{await f.app.close();}
 });
});
