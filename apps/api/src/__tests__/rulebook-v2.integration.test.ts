import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../lib/notifications-setup.js",()=>({notificationsService:{sendTrigger:vi.fn().mockResolvedValue(undefined)}}));
vi.mock("../lib/member-notifications.js",()=>({notifyCreditAdjustment:vi.fn().mockResolvedValue(undefined),notifyCreditExchangeDecision:vi.fn()}));
vi.mock("../lib/occasion-issuance.js",()=>({issueOnboardingForMember:vi.fn().mockResolvedValue(undefined)}));
import { prisma } from "../db.js";
import { BadgesService } from "@loyaltyos/badges";
import { notificationsService } from "../lib/notifications-setup.js";
import { creditsRoutes } from "../routes/credits.js";
import { closeExpiredBankCycles, createNextBankCycle, walletService } from "../lib/wallets.js";
import { rewardsRoutes } from "../routes/rewards.js";
import { bulkSeedRoutes } from "../routes/admin/bulk-seed.js";
import { pointTypesRoutes } from "../routes/point-types.js";
import { couponsRoutes } from "../routes/coupons.js";
import { adminCouponsRoutes } from "../routes/admin/coupons.js";
import { programBookRoutes } from "../routes/admin/program-book.js";
import { yearEndAwardsRoutes } from "../routes/admin/year-end-awards.js";
import { LoyaltyError } from "../lib/errors.js";
import { stopBankCycleExpiryScheduler } from "../lib/bank-cycle-scheduler.js";
const enabled=process.env.PRODUCT_POLICY_DB==="1"&&process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("Rule Book v2",()=>{
  afterAll(async()=>{await prisma.$disconnect();});
  afterEach(()=>{ stopBankCycleExpiryScheduler(); vi.useRealTimers(); });
  async function fixture(seed=true){
    const program=await prisma.program.create({data:{name:`Rulebook ${randomUUID()}`}});
    const {pointTypes}=await walletService.applyCreditRecognitionTemplate(program.id),p=pointTypes.find((type)=>type.code==="P")!,r=pointTypes.find((type)=>type.code==="R")!;
    const admin=await prisma.adminUser.create({data:{programId:program.id,email:`${randomUUID()}@example.test`,name:"Rulebook Owner",passwordHash:"test",role:"OWNER"}});
    const actor={type:"ADMIN_USER",id:admin.id};
    await prisma.creditProgramPolicy.create({data:{programId:program.id,timezone:"UTC",redemptionCycleMonths:1,redemptionAnchorDate:new Date().toISOString().slice(0,10),receiptDayOfCycle:1}});
    const member=await prisma.member.create({data:{programId:program.id,email:`${randomUUID()}@example.test`}}),recipient=await prisma.member.create({data:{programId:program.id,email:`${randomUUID()}@example.test`}});
    await prisma.pointBankCycle.create({data:{programId:program.id,pointTypeId:p.id,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+86400000)}});
    await walletService.issueBank(program.id,{pointTypeId:p.id},1000,"Fund policy test",actor,randomUUID());
    if(seed){await walletService.adjust(program.id,member.id,{pointTypeId:p.id},100,"Project Seed",actor,randomUUID());await walletService.adjust(program.id,member.id,{pointTypeId:r.id},100,"Recognition Seed",actor,randomUUID());}
    const app=Fastify();app.setErrorHandler((error,_request,reply)=>reply.status(error instanceof LoyaltyError?error.httpStatus:500).send({error:{code:error instanceof LoyaltyError?error.code:"INTERNAL_ERROR",message:error.message}}));
    app.addHook("preHandler",async(request)=>{request.programId=program.id;request.actor=actor;request.apiKeyScope="SERVER";request.adminId=admin.id;request.memberId=String(request.headers["test-member-id"]??member.id);});
    await app.register(creditsRoutes);await app.register(rewardsRoutes);await app.register(bulkSeedRoutes);await app.register(programBookRoutes);await app.register(yearEndAwardsRoutes);await app.register(pointTypesRoutes);await app.register(adminCouponsRoutes);await app.register(couponsRoutes);
    const reward=async(type="VOUCHER",price=100,stock=3)=>prisma.reward.create({data:{programId:program.id,name:`${type} ${randomUUID()}`,rewardType:type,creditPrice:price,pointsCost:price,stock,pointPrices:{create:[p,r].map((pointType)=>({programId:program.id,pointTypeId:pointType.id,amount:price}))}}});
    const balance=async(pointTypeId:string)=> (await prisma.customPointWallet.findUnique({where:{memberId_pointTypeId:{memberId:member.id,pointTypeId}}}))?.balance??0;
    const redeem=(rewardId:string,payments:{pointTypeId:string;amount:number}[],key=randomUUID(),creditValueVersionId?:string)=>walletService.redeemReward(rewardId,member.id,program.id,payments,key,creditValueVersionId);
    const give=(pointTypeId:string,amount:number)=>walletService.give(member.id,program.id,{sourcePointTypeId:pointTypeId,destinationPointTypeId:r.id,recipients:[{memberId:recipient.id,amount}],message:"Thank you for the support",idempotencyKey:randomUUID()});
    return {program,p,r,admin,actor,member,recipient,app,reward,balance,redeem,give};
  }
  it("inserts a missing credit-value date before a scheduled version without changing existing versions", async()=>{
    const f=await fixture();try{
      const add=(effectiveAt:string,valueMinor:number)=>f.app.inject({method:"POST",url:"/admin/credit-values",payload:{effectiveAt,valueMinor,currency:"VND",reason:"Company policy update"}});
      const future=await add("2027-12-31T17:00:00.000Z",9000000);expect(future.statusCode,future.body).toBe(201);
      const earlier=await add("2026-12-31T17:00:00.000Z",10000000);expect(earlier.statusCode,earlier.body).toBe(201);
      const original=await prisma.creditValueVersion.findUniqueOrThrow({where:{id:future.json().data.id}});expect(original.valueMinor).toBe(9000000);
      expect((await add("2026-12-31T17:00:00.000Z",11000000)).statusCode).toBe(409);
      expect(await prisma.creditValueVersion.count({where:{programId:f.program.id}})).toBe(2);
    }finally{await f.app.close();}
  });
  it("accepts arbitrary P batch durations in single, bulk and CSV Seed and rejects missing expiry",async()=>{
    const f=await fixture(false);try{
      const send=(url:string,payload:unknown)=>f.app.inject({method:"POST",url,headers:{"idempotency-key":randomUUID()},payload});
      const payload={pointTypeId:f.p.id,memberId:f.member.id,amount:10,reason:"Project allocation"};
      expect((await send("/admin/credits/adjust",payload)).statusCode).toBe(400);
      expect((await send("/admin/credits/adjust",{...payload,expiryDays:187})).statusCode).toBe(201);
      const bulk=await send("/admin/credits/adjust/bulk",{pointTypeId:f.p.id,memberIds:[f.member.id,f.recipient.id],amount:10,expiryDays:193,reason:"Project allocation"});expect(bulk.statusCode,bulk.body).toBe(201);expect(bulk.json().data.successRows).toBe(2);
      const content=`email,pointType,amount,expiryDays,reason\n${f.member.email},P,10,197,Project allocation\n${f.member.email},P,10,,Missing batch expiry`;
      const csv=await send("/admin/credits/seed/import",{format:"csv",content});expect(csv.statusCode,csv.body).toBe(201);expect(csv.json().data).toMatchObject({successRows:1,failedRows:1});
      expect(await f.balance(f.p.id)).toBe(30);
      const lots=await prisma.customPointLot.findMany({where:{programId:f.program.id,memberId:f.member.id}});expect(lots).toHaveLength(3);
      const durations=lots.map(lot=>Math.round((lot.expiresAt!.getTime()-Date.now())/86400000)).sort((a,b)=>a-b);expect(durations).toEqual([187,193,197]);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("preserves selected expiry dates in single and resumable bulk Seed",async()=>{
    const f=await fixture(false);try{
      const expiresAt="2090-06-30T16:59:59.999Z";
      const send=(url:string,payload:unknown,key=randomUUID())=>f.app.inject({method:"POST",url,headers:{"idempotency-key":key},payload});
      const single={pointTypeId:f.p.id,memberId:f.member.id,amount:10,reason:"Selected date allocation",expiresAt};
      expect((await send("/admin/credits/adjust",single)).statusCode).toBe(201);
      const input={pointTypeId:f.p.id,memberIds:[f.member.id,f.recipient.id],amount:10,reason:"Group date allocation",expiresAt}, key=randomUUID();
      const bulk=await send("/admin/credits/adjust/bulk",input,key);expect(bulk.statusCode,bulk.body).toBe(201);expect(bulk.json().data.successRows).toBe(2);
      expect((await send("/admin/credits/adjust/bulk",{batchId:bulk.json().data.id},key)).statusCode).toBe(201);
      const lots=await prisma.customPointLot.findMany({where:{programId:f.program.id}});expect(lots).toHaveLength(3);expect(lots.every(lot=>lot.expiresAt?.toISOString()===expiresAt)).toBe(true);
      expect((await send("/admin/credits/adjust/bulk",{...input,expiresAt:"2020-01-01T16:59:59.999Z"})).statusCode).toBe(400);
      expect((await send("/admin/credits/adjust/bulk",{...input,expiryDays:10})).statusCode).toBe(400);
      expect((await send("/admin/credits/adjust",{...single,expiryDays:10})).statusCode).toBe(400);
      expect(await f.balance(f.p.id)).toBe(20);expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("blocks zero cash maximum while leaving non-cash rewards and blank maximum available",async()=>{
    const f=await fixture();try{
      const reward=await f.reward("CASH",10,2);const nonCash=await f.reward("PHYSICAL",10,1);
      const version=await prisma.creditValueVersion.create({data:{programId:f.program.id,valueMinor:10000,currency:"VND",effectiveAt:new Date(Date.now()-10000),createdById:f.admin.id,reason:"Company policy"}});
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{maximumCashCredits:0}});
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:10}],randomUUID(),version.id)).rejects.toMatchObject({code:"CASH_REDEMPTION_MAXIMUM_EXCEEDED"});
      await f.redeem(nonCash.id,[{pointTypeId:f.r.id,amount:10}]);
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{maximumCashCredits:null}});
      await f.redeem(reward.id,[{pointTypeId:f.p.id,amount:10}],randomUUID(),version.id);
    }finally{await f.app.close();}
  });
  it("keeps one expiry run after a lost response and restores any selected older run", async () => {
    const f=await fixture(false);try {
      const grant=await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},101,"Resumable Force Seed",f.actor,randomUUID());
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:grant.id}});
      await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:1,remainingAmount:1}});
      await prisma.customPointLot.createMany({data:Array.from({length:100},()=>({walletId:lot.walletId,programId:lot.programId,memberId:lot.memberId,pointTypeId:lot.pointTypeId,grantTransactionId:lot.grantTransactionId,originalAmount:1,remainingAmount:1,expiresAt:lot.expiresAt}))});
      const requestKey=randomUUID();
      const first=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,requestKey}});
      expect(first.statusCode,first.body).toBe(200);expect(first.json().data).toMatchObject({expiredPoints:100,hasMore:true});
      // Retry without the lost response/run ID, as after a reload.
      const retry=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,requestKey}});
      expect(retry.json().data).toMatchObject({expiredPoints:1,hasMore:false,runId:first.json().data.runId});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},5,"Later independent Seed",f.actor,randomUUID());
      const replay=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,requestKey}});
      expect(replay.json().data.expiredPoints).toBe(0);expect(await f.balance(f.p.id)).toBe(5);
      const later=await walletService.expire(f.program.id,f.actor,f.p.id,true);
      const history=await f.app.inject({method:"GET",url:`/admin/credits/expiry-runs?pointTypeId=${f.p.id}&pageSize=1`});
      expect(history.statusCode,history.body).toBe(200);expect(history.json().data.total).toBe(2);expect(history.json().data.items).toHaveLength(1);
      const old=await f.app.inject({method:"GET",url:`/admin/credits/expiry-runs?pointTypeId=${f.p.id}&page=2&pageSize=1`});
      expect(old.json().data.items[0]).toMatchObject({id:first.json().data.runId,expiredPoints:101,restoredPoints:0});
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,first.json().data.runId)).restored).toBe(101);
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,later.runId!)).restored).toBe(5);
      expect(await f.balance(f.p.id)).toBe(106);expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },60000);
  it("can resume a saved expiry run before any expiration ledger row exists",async()=>{
    const f=await fixture();try{
      const requestKey=randomUUID();
      const real=prisma.$transaction.bind(prisma);let calls=0;
      const spy=vi.spyOn(prisma,"$transaction").mockImplementation(((...args:unknown[])=>{if(++calls===2)throw new Error("Interrupted before first batch");return (real as (...v:unknown[])=>unknown)(...args);}) as never);
      const first=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,requestKey}});spy.mockRestore();
      expect(first.statusCode).toBe(500);
      const history=await f.app.inject({method:"GET",url:`/admin/credits/expiry-runs?pointTypeId=${f.p.id}`});
      expect(history.json().data.items[0]).toMatchObject({expiredPoints:0,completedAt:null,resumable:true});
      const retry=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,requestKey}});
      expect(retry.json().data).toMatchObject({runId:history.json().data.items[0].id,expiredPoints:100,hasMore:false});
    }finally{await f.app.close();}
  },30000);
  it("never expires restored ownership while resuming the same run at an unchanged clock",async()=>{
    const f=await fixture(false);try{
      vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date());
      const grant=await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},2,"Snapshot original lots",f.actor,randomUUID());
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:grant.id}});
      await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:1,remainingAmount:1}});
      await prisma.customPointLot.create({data:{walletId:lot.walletId,programId:lot.programId,memberId:lot.memberId,pointTypeId:lot.pointTypeId,grantTransactionId:lot.grantTransactionId,originalAmount:1,remainingAmount:1,expiresAt:lot.expiresAt}});
      const requestKey=randomUUID(),first=await walletService.expire(f.program.id,f.actor,f.p.id,true,undefined,{requestKey,limit:1});
      expect(first).toMatchObject({expiredPoints:1,hasMore:true});
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,first.runId!)).restored).toBe(1);
      const next=await walletService.expire(f.program.id,f.actor,f.p.id,true,undefined,{requestKey,limit:100});
      expect(next).toMatchObject({expiredPoints:1,hasMore:false,runId:first.runId});expect(await f.balance(f.p.id)).toBe(1);
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,first.runId!)).restored).toBe(1);expect(await f.balance(f.p.id)).toBe(2);
    }finally{vi.useRealTimers();await f.app.close();}
  },30000);
  it("excludes historical and new restores from earned milestones without rewriting counters",async()=>{
    const f=await fixture(false);try{
      const badge=await prisma.badge.create({data:{programId:f.program.id,name:"Actually earned 150",type:"ACHIEVEMENT",conditions:{all:[{field:"totalEarned",gte:150}]}}});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},100,"Actual Seed income",f.actor,randomUUID());
      for(let i=0;i<2;i++){
        const run=await walletService.expire(f.program.id,f.actor,f.p.id,true);
        await walletService.resetExpiry(f.program.id,f.actor,f.p.id,run.runId!);
        const wallets=await walletService.memberWallets(f.member.id,f.program.id);
        expect(wallets.find(w=>w.code==="P")).toMatchObject({balance:100,totalEarned:100});
        expect((await prisma.memberBadge.findUnique({where:{memberId_badgeId:{memberId:f.member.id,badgeId:badge.id}}}))?.unlockedAt).toBeFalsy();
      }
      const raw=await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:f.member.id,pointTypeId:f.p.id}}});
      expect(raw.totalEarned).toBe(300); // Preserve the historical bookkeeping counter.
      const reward=await f.reward("VOUCHER",50);
      const redemption=await f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}]);
      await walletService.cancelRewardRedemption(f.program.id,redemption.redemption.id,f.actor,"Refund original ownership");
      expect((await walletService.memberWallets(f.member.id,f.program.id)).find(w=>w.code==="P")?.totalEarned).toBe(100);
      expect((await prisma.memberBadge.findUniqueOrThrow({where:{memberId_badgeId:{memberId:f.member.id,badgeId:badge.id}}})).unlockedAt).toBeFalsy();
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},50,"Real additional Seed",f.actor,randomUUID());
      expect((await prisma.memberBadge.findUniqueOrThrow({where:{memberId_badgeId:{memberId:f.member.id,badgeId:badge.id}}})).unlockedAt).toBeTruthy();
      expect((await walletService.memberWallets(f.member.id,f.program.id)).find(w=>w.code==="P")?.totalEarned).toBe(150);
    }finally{await f.app.close();}
  },60000);
  it("resumes Bulk Seed after a partial commit and reports business failures per member",async()=>{
    const f=await fixture(false);try{
      const members=await Promise.all(Array.from({length:12},()=>prisma.member.create({data:{programId:f.program.id}})));
      const input={memberIds:members.map(m=>m.id),pointTypeId:f.p.id,amount:1,expiryDays:187,reason:"Interruptible group Seed"}, key=randomUUID();
      const real=prisma.$transaction.bind(prisma);let calls=0;
      const spy=vi.spyOn(prisma,"$transaction").mockImplementation(((...args:unknown[])=>{if(++calls===5)throw new Error("Disconnected between employees");return (real as (...v:unknown[])=>unknown)(...args);}) as never);
      const first=await f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:input});spy.mockRestore();
      expect(first.statusCode,first.body).toBe(503);
      const batch=await prisma.creditBulkBatch.findUniqueOrThrow({where:{programId_idempotencyKey:{programId:f.program.id,idempotencyKey:key}}});
      expect(batch.successRows).toBe(3);
      const missing=members.find(m=>!(batch.report as {memberId:string}[]).some(row=>row.memberId===m.id))!;
      await walletService.clearMember(f.program.id,missing.id,f.actor,"Offboard pending recipient",randomUUID());
      const retry=await f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:{batchId:batch.id}});
      expect(retry.statusCode,retry.body).toBe(201);expect(retry.json().data).toMatchObject({successRows:11,failedRows:1,hasMore:false,status:"PARTIAL"});
      const replay=await f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:input});
      expect(replay.json().data.successRows).toBe(11);
      expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"ADJUSTMENT"}})).toBe(11);
      expect((await f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:{...input,amount:2}})).statusCode).toBe(409);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },60000);
  it("serializes duplicate Bulk Seed requests and scopes saved operations to their program",async()=>{
    const f=await fixture(false),other=await fixture(false);try{
      const members=await Promise.all(Array.from({length:12},()=>prisma.member.create({data:{programId:f.program.id}})));
      const input={memberIds:members.map(m=>m.id),pointTypeId:f.p.id,amount:1,expiryDays:187,reason:"Concurrent group Seed"},key=randomUUID();
      const send=()=>f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:input});
      const first=await Promise.all([send(),send()]);for(const response of first)expect([201,202],response.body).toContain(response.statusCode);
      const final=await send();expect(final.json().data).toMatchObject({successRows:12,failedRows:0,hasMore:false});
      expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"ADJUSTMENT"}})).toBe(12);
      const denied=await other.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:{batchId:final.json().data.id}});
      expect(denied.statusCode).toBe(404);
      const run=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,requestKey:randomUUID()}});
      const foreign=await other.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,runId:run.json().data.runId}});
      expect(foreign.statusCode).toBe(404);
      const list=await other.app.inject({method:"GET",url:"/admin/credits/expiry-runs"});expect(list.json().data.total).toBe(0);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();await other.app.close();}
  },60000);
  it("Seeds 500 employees with badges through bounded HTTP pages and replays safely",async()=>{
    const f=await fixture(false);try{
      const members=Array.from({length:500},()=>({id:randomUUID(),programId:f.program.id}));await prisma.member.createMany({data:members});
      for(let i=0;i<3;i++)await prisma.badge.create({data:{programId:f.program.id,name:`Group badge ${i}`,type:"ACHIEVEMENT",conditions:{all:[{field:"totalEarned",gte:100000}]}}});
      const input={memberIds:members.map(m=>m.id),pointTypeId:f.p.id,amount:1,expiryDays:187,reason:"Large employee group Seed"},key=randomUUID();
      let batchId:string|undefined,hasMore=false,maxRequestMs=0,requests=0;
      do{
        const start=Date.now(),response=await f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:batchId?{batchId}:input});
        expect([201,202],response.body).toContain(response.statusCode);
        const result=response.json().data;batchId=result.id;hasMore=result.hasMore;requests++;maxRequestMs=Math.max(maxRequestMs,Date.now()-start);
        if(!hasMore)expect(result).toMatchObject({count:500,successRows:500,failedRows:0,status:"COMPLETED"});
      }while(hasMore);
      expect(requests).toBe(50);expect(maxRequestMs).toBeLessThan(60000);
      const replay=await f.app.inject({method:"POST",url:"/admin/credits/adjust/bulk",headers:{"idempotency-key":key},payload:input});
      expect(replay.json().data.count).toBe(500);
      expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"ADJUSTMENT"}})).toBe(500);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(500);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
      console.log(`500-employee Seed: ${requests} requests; longest ${maxRequestMs}ms`);
    }finally{await f.app.close();}
  },240000);
  it("snapshots company timezone and preserves the original start day when an end is calculated",async()=>{
    const f=await fixture(false);try{
      await prisma.pointBankCycle.updateMany({where:{programId:f.program.id},data:{status:"CLOSED"}});
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{timezone:"Asia/Ho_Chi_Minh"}});
      const response=await f.app.inject({method:"POST",url:"/admin/credits/bank/cycles/open",payload:{startsAt:"2027-01-30T17:00:00.000Z",repeatIntervalMonths:1}});
      expect(response.statusCode,response.body).toBe(201);
      const cycle=await prisma.pointBankCycle.findUniqueOrThrow({where:{id:response.json().data.id}});
      expect(cycle.endsAt.toISOString()).toBe("2027-02-27T17:00:00.000Z");
      expect(cycle.repeatAnchorAt?.toISOString()).toBe("2027-01-30T17:00:00.000Z");
      expect(cycle.repeatTimezone).toBe("Asia/Ho_Chi_Minh");
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{timezone:"UTC"}});
      await prisma.pointBankCycle.update({where:{id:cycle.id},data:{status:"CLEARED"}});
      await prisma.$transaction(tx=>createNextBankCycle(tx,cycle,0));
      const next=await prisma.pointBankCycle.findFirstOrThrow({where:{programId:f.program.id,status:"OPEN"}});
      expect(next.endsAt.toISOString()).toBe("2027-03-30T17:00:00.000Z");expect(next.repeatTimezone).toBe("Asia/Ho_Chi_Minh");
    }finally{await f.app.close();}
  },30000);
  it("resumes an interrupted reset without restoring a committed batch twice",async()=>{
    const f=await fixture(false);try{
      const grant=await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},26,"Resumable expiry",f.actor,randomUUID());
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:grant.id}});
      await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:1,remainingAmount:1}});
      await prisma.customPointLot.createMany({data:Array.from({length:25},()=>({walletId:lot.walletId,programId:lot.programId,memberId:lot.memberId,pointTypeId:lot.pointTypeId,grantTransactionId:grant.id,originalAmount:1,remainingAmount:1,expiresAt:lot.expiresAt}))});
      const forced=await walletService.expire(f.program.id,f.actor,f.p.id,true);
      const realTransaction=prisma.$transaction.bind(prisma);let calls=0;
      const spy=vi.spyOn(prisma,"$transaction").mockImplementation(((...args:unknown[])=>{
        // Only count reset batch transactions: the cycle scheduler can also
        // transact while this integration test runs.
        const options=args[1] as { timeout?: number; maxWait?: number } | undefined;
        if(options?.timeout===15000 && options.maxWait===15000 && ++calls===2)throw new Error("Synthetic interruption between batches");
        return (realTransaction as (...values:unknown[])=>unknown)(...args);
      }) as never);
      try{await expect(walletService.resetExpiry(f.program.id,f.actor,f.p.id,forced.runId!)).rejects.toMatchObject({code:"EXPIRATION_RESET_INTERRUPTED"});}finally{spy.mockRestore();}
      expect(await f.balance(f.p.id)).toBe(25);
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,forced.runId!)).restored).toBe(1);
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,forced.runId!)).restored).toBe(0);
      expect(await f.balance(f.p.id)).toBe(26);
      expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"EXPIRATION_RESET"}})).toBe(26);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },60000);
  it("restores 1000 batches with active badges through bounded transactions",async()=>{
    const f=await fixture(false);try{
      const grant=await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},1000,"Large reset Seed",f.actor,randomUUID());
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:grant.id}});
      await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:1,remainingAmount:1}});
      await prisma.customPointLot.createMany({data:Array.from({length:999},()=>({walletId:lot.walletId,programId:lot.programId,memberId:lot.memberId,pointTypeId:lot.pointTypeId,grantTransactionId:grant.id,originalAmount:1,remainingAmount:1,expiresAt:lot.expiresAt}))});
      for(let i=0;i<3;i++)await prisma.badge.create({data:{programId:f.program.id,name:`Reset milestone ${i}`,type:"ACHIEVEMENT",conditions:{all:[{field:"totalEarned",gte:100000}]}}});
      let forceRunId:string|undefined,hasMore=false,forceTotal=0,maxForceMs=0;
      do{
        const sent=Date.now(),response=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,force:true,paged:true,runId:forceRunId}});
        expect(response.statusCode,response.body).toBe(200);
        const page=response.json().data;if(forceRunId)expect(page.runId).toBe(forceRunId);
        forceRunId=page.runId;hasMore=page.hasMore;forceTotal+=page.expiredPoints;maxForceMs=Math.max(maxForceMs,Date.now()-sent);
      }while(hasMore);
      expect(forceTotal).toBe(1000);expect(maxForceMs).toBeLessThan(60000);
      const forced={runId:forceRunId!};
      const start=Date.now();let restored=0,afterId:string|undefined,requests=0,maxRequestMs=0;
      do{
        const sent=Date.now();
        const response=await f.app.inject({method:"POST",url:"/admin/credits/expire/reset",payload:{pointTypeId:f.p.id,runId:forced.runId,paged:true,afterId}});
        expect(response.statusCode,response.body).toBe(200);
        const page=response.json().data;restored+=page.restored;afterId=page.nextCursor??undefined;requests+=1;
        maxRequestMs=Math.max(maxRequestMs,Date.now()-sent);
      }while(afterId);
      expect(restored).toBe(1000);expect(requests).toBe(11);expect(await f.balance(f.p.id)).toBe(1000);
      expect(maxRequestMs).toBeLessThan(60000);
      expect((await walletService.resetExpiry(f.program.id,f.actor,f.p.id,forced.runId!)).restored).toBe(0);
      expect(await prisma.customPointTransaction.count({where:{programId:f.program.id,action:"EXPIRATION_RESET"}})).toBe(1000);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
      console.log(`1000-batch paged reset and replay completed in ${Date.now()-start}ms; longest reset request ${maxRequestMs}ms; longest force request ${maxForceMs}ms`);
    }finally{await f.app.close();}
  },300000);
  it("pages normal expiry with one run ID and rejects switching a run into force mode",async()=>{
    const f=await fixture(false);try{
      const grant=await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},101,"Natural expiry paging",f.actor,randomUUID());
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:grant.id}}),past=new Date(Date.now()-1000);
      await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:1,remainingAmount:1,expiresAt:past}});
      await prisma.customPointLot.createMany({data:Array.from({length:100},()=>({walletId:lot.walletId,programId:lot.programId,memberId:lot.memberId,pointTypeId:lot.pointTypeId,grantTransactionId:grant.id,originalAmount:1,remainingAmount:1,expiresAt:past}))});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},20,"Keep live batch",f.actor,randomUUID());
      const first=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,paged:true}});
      expect(first.json().data).toMatchObject({expiredPoints:100,hasMore:true});const runId=first.json().data.runId;
      const second=await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,paged:true,runId}});
      expect(second.json().data).toMatchObject({expiredPoints:1,hasMore:false,runId});
      for(const [id,status] of [[runId,409],[randomUUID(),404]] as const)expect((await f.app.inject({method:"POST",url:"/admin/credits/expire",payload:{pointTypeId:f.p.id,paged:true,force:true,runId:id}})).statusCode).toBe(status);
      expect(await f.balance(f.p.id)).toBe(20);expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },60000);
  it("charges governed earns to the bank once and replays old earns after cycle close", async () => {
    const f = await fixture(false); try {
      const input = { memberId: f.member.id, programId: f.program.id, pointTypeId: f.r.id, amount: 50, source: "event:purchase:rule:test", idempotencyKey: randomUUID() };
      const attempts = await Promise.all([walletService.earn(input), walletService.earn(input)]);
      expect(attempts.filter((result) => result.idempotent)).toHaveLength(1);
      expect(await f.balance(f.r.id)).toBe(50);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(950);
      expect(await prisma.pointBankTransaction.count({ where: { programId: f.program.id, type: "AUTO_ISSUANCE" } })).toBe(1);
      await prisma.pointBankCycle.updateMany({ where: { programId: f.program.id }, data: { status: "CLEARED" } });
      expect((await walletService.earn(input)).idempotent).toBe(true);
      await expect(walletService.earn({ ...input, idempotencyKey: randomUUID() })).rejects.toMatchObject({ code: "POINT_BANK_CYCLE_REQUIRED" });
      await expect(walletService.earn({ ...input, amount: 60 })).rejects.toMatchObject({ code: "POINT_IDEMPOTENCY_CONFLICT" });
      expect(await f.balance(f.r.id)).toBe(50);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally { await f.app.close(); }
  });
  it("blocks unbudgeted earns atomically, and never retrospectively charges legacy earnings", async () => {
    const f = await fixture(false); try {
      const input = { memberId: f.member.id, programId: f.program.id, pointTypeId: f.r.id, amount: 1100, source: "event:purchase:rule:test", idempotencyKey: randomUUID() };
      await expect(walletService.earn(input)).rejects.toMatchObject({ code: "POINT_BANK_INSUFFICIENT" });
      expect(await f.balance(f.r.id)).toBe(0);
      expect(await prisma.customPointTransaction.count({ where: { programId: f.program.id } })).toBe(0);
      await prisma.pointTypeDefinition.update({ where: { id: f.r.id }, data: { bankEnabled: false } });
      const legacy = { ...input, amount: 30, idempotencyKey: randomUUID() };
      await walletService.earn(legacy);
      await prisma.pointTypeDefinition.update({ where: { id: f.r.id }, data: { bankEnabled: true } });
      expect((await walletService.earn(legacy)).idempotent).toBe(true);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(1000);
      const concurrent = await Promise.allSettled([1,2].map(() => walletService.earn({ ...input, amount: 600, idempotencyKey: randomUUID() })));
      expect(concurrent.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(await f.balance(f.r.id)).toBe(630);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(400);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally { await f.app.close(); }
  });
  it("rejects force/reset for R and unknown types without changing wallets or history", async () => {
    const f = await fixture(); try {
      for (const url of ["/admin/credits/expire", "/admin/credits/expire/reset"]) {
        const response = await f.app.inject({ method: "POST", url, payload: { pointTypeId: f.r.id, force: true } });
        expect(response.statusCode, response.body).toBe(409);
        expect(response.json().error.code).toBe("POINT_EXPIRY_NOT_CONFIGURED");
      }
      await expect(walletService.expire(f.program.id, f.actor, randomUUID(), true)).rejects.toMatchObject({ code: "POINT_TYPE_NOT_FOUND" });
      // Even a legacy R lot with an erroneous date is excluded from normal expiry.
      await prisma.customPointLot.updateMany({ where: { memberId: f.member.id, pointTypeId: f.r.id }, data: { expiresAt: new Date(Date.now()-1000) } });
      expect((await walletService.expire(f.program.id)).expiredPoints).toBe(0);
      expect(await f.balance(f.r.id)).toBe(100);
      const bankBefore=(await walletService.banks(f.program.id))[0]!.balance;
      await f.give(f.r.id,25);
      const reward=await f.reward("VOUCHER",10);
      await f.redeem(reward.id,[{pointTypeId:f.r.id,amount:10}]);
      expect(await f.balance(f.r.id)).toBe(65);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(bankBefore);
      expect(await prisma.customPointTransaction.count({ where: { programId: f.program.id, action: "EXPIRATION" } })).toBe(0);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally { await f.app.close(); }
  });
  it("catches up anchored monthly cycles and funds the live period exactly once", async () => {
    const f = await fixture(false); try {
      const anchor = new Date("2026-01-31T12:34:56.789Z");
      await prisma.pointBankCycle.updateMany({ where: { programId: f.program.id }, data: { startsAt: new Date("2025-12-31T12:34:56.789Z"), endsAt: anchor, repeatAnchorAt: anchor, repeatIntervalMonths: 1, automaticFund: 500 } });
      vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-03-15T00:00:00Z"));
      await closeExpiredBankCycles(); await closeExpiredBankCycles();
      const live = await prisma.pointBankCycle.findMany({ where: { programId: f.program.id, status: "OPEN" } });
      expect(live).toHaveLength(1);
      expect(live[0]!.endsAt.toISOString()).toBe("2026-03-31T12:34:56.789Z");
      expect(live[0]!.repeatAnchorAt).toEqual(anchor);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(500);
      expect(await prisma.pointBankTransaction.count({ where: { programId: f.program.id, idempotencyKey: { startsWith: "cycle-fund:" } } })).toBe(1);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    } finally { vi.useRealTimers(); await f.app.close(); }
  },30000);
  it("combines two wallets, replays safely, rolls back insufficient payment and permits only one concurrent stock claim",async()=>{
    const f=await fixture();try{
      const reward=await f.reward("PHYSICAL_GIFT",100,2),key=randomUUID();
      const payments=[{pointTypeId:f.p.id,amount:60},{pointTypeId:f.r.id,amount:40}];
      const first=await f.redeem(reward.id,payments,key);
      expect(first.redemption.pointsSpent).toBe(100);expect(first.redemption.payments).toHaveLength(2);
      expect(await f.balance(f.p.id)).toBe(40);expect(await f.balance(f.r.id)).toBe(60);
      expect((await f.redeem(reward.id,[...payments].reverse(),key)).idempotent).toBe(true);
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50},{pointTypeId:f.r.id,amount:50}],key)).rejects.toMatchObject({code:"POINT_IDEMPOTENCY_CONFLICT"});
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:80},{pointTypeId:f.r.id,amount:20}])).rejects.toMatchObject({code:"POINT_INSUFFICIENT_BALANCE"});
      expect(await f.balance(f.p.id)).toBe(40);expect(await f.balance(f.r.id)).toBe(60);
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).stock).toBe(1);
      const attempts=await Promise.allSettled([1,2].map(()=>f.redeem(reward.id,[{pointTypeId:f.p.id,amount:40},{pointTypeId:f.r.id,amount:60}])));
      expect(attempts.filter((attempt)=>attempt.status==="fulfilled")).toHaveLength(1);
      expect((await walletService.banks(f.program.id))[0].balance).toBe(800);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("enforces cash P-only, maximum threshold and confirmed value version while preserving old cash voucher snapshots",async()=>{
    const f=await fixture();try{
      const reward=await f.reward("CASH",50,4);
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{maximumCashCredits:40}});
      const version=await prisma.creditValueVersion.create({data:{programId:f.program.id,valueMinor:100000000,currency:"VND",effectiveAt:new Date(Date.now()-10000),createdById:f.admin.id,reason:"Annual value"}});
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}],randomUUID(),version.id)).rejects.toMatchObject({code:"CASH_REDEMPTION_MAXIMUM_EXCEEDED"});
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{maximumCashCredits:50}});
      await expect(f.redeem(reward.id,[{pointTypeId:f.r.id,amount:50}],randomUUID(),version.id)).rejects.toMatchObject({code:"CASH_REDEMPTION_P_CREDIT_ONLY"});
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}])).rejects.toMatchObject({code:"CASH_REDEMPTION_QUOTE_CHANGED"});
      const key=randomUUID(),first=await f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}],key,version.id);
      expect(first.redemption.cashValueMinor).toBe(5000000000);expect(first.redemption.documentNumber).toMatch(/^RDM-/);
      const response=await f.app.inject({method:"POST",url:"/admin/credit-values",payload:{valueMinor:200000000,currency:"VND",effectiveAt:new Date(Date.now()-1).toISOString(),reason:"Annual review"}});
      expect(response.statusCode,response.body).toBe(201);const next=response.json().data;
      expect((await f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}],key,version.id)).redemption.cashValueMinor).toBe(5000000000);
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}],randomUUID(),version.id)).rejects.toMatchObject({code:"CASH_REDEMPTION_QUOTE_CHANGED"});
      expect((await f.redeem(reward.id,[{pointTypeId:f.p.id,amount:50}],randomUUID(),next.id)).redemption.cashValueMinor).toBe(10000000000);
      expect(await f.balance(f.r.id)).toBe(100);expect((await walletService.banks(f.program.id))[0].balance).toBe(800);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("spends the earliest P batch first and restores both wallets exactly once on a correction",async()=>{
    const f=await fixture(false);try{
      const early=new Date(Date.now()+180*86400000),late=new Date(Date.now()+365*86400000);
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},40,"Early project batch",f.actor,randomUUID(),early);
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},60,"Later project batch",f.actor,randomUUID(),late);
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.r.id},100,"Recognition batch",f.actor,randomUUID());
      const reward=await f.reward(),spent=await f.redeem(reward.id,[{pointTypeId:f.p.id,amount:60},{pointTypeId:f.r.id,amount:40}]);
      const lots=await prisma.customPointLot.findMany({where:{memberId:f.member.id,pointTypeId:f.p.id},orderBy:{expiresAt:"asc"}});
      expect(lots.map((lot)=>lot.remainingAmount)).toEqual([0,40]);
      await walletService.cancelRewardRedemption(f.program.id,spent.redemption.id,f.actor,"Reverse erroneous redemption");
      await walletService.cancelRewardRedemption(f.program.id,spent.redemption.id,f.actor,"Retry the same correction");
      expect(await f.balance(f.p.id)).toBe(100);expect(await f.balance(f.r.id)).toBe(100);expect((await walletService.banks(f.program.id))[0].balance).toBe(800);
      const restored=await walletService.memberWallets(f.member.id,f.program.id);
      expect(restored.find((wallet)=>wallet.code==="P")?.expiryLots).toEqual([{amount:40,expiresAt:early.toISOString()},{amount:60,expiresAt:late.toISOString()}]);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("enforces separate P and R yearly Give caps under concurrent requests",async()=>{
    const f=await fixture();try{
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{yearlyGiveCapP:35,yearlyGiveCapR:45}});
      await f.give(f.p.id,30);await f.give(f.r.id,40);
      await expect(f.give(f.r.id,6)).rejects.toMatchObject({code:"POINT_YEARLY_GIVE_LIMIT_EXCEEDED"});
      const attempts=await Promise.allSettled([f.give(f.p.id,5),f.give(f.r.id,5)]);
      expect(attempts.filter((attempt)=>attempt.status==="fulfilled")).toHaveLength(2);
      const given=await prisma.customPointTransaction.aggregate({where:{programId:f.program.id,memberId:f.member.id,action:"GIVE_OUT"},_sum:{amount:true}});
      expect(given._sum.amount).toBe(-80);expect((await walletService.banks(f.program.id))[0].balance).toBe(800);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("uploads different Seed amounts with per-row results and cannot repeat financial changes on retry",async()=>{
    const f=await fixture(false);try{
      await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{defaultPExpiryDays:180}});
      const content=`email,pointType,amount,expiryDays,reason\n${f.member.email},P,40,187,Project award\n${f.recipient.email},R,60,,Recognition award\n${f.member.email},P,1.5,,Bad decimal\n${f.member.email},R,-1,,Invalid removal`;
      const key=randomUUID(),send=(csv=content)=>f.app.inject({method:"POST",url:"/admin/credits/seed/import",headers:{"idempotency-key":key},payload:{format:"csv",content:csv}});
      const [first,concurrent]=await Promise.all([send(),send()]);expect(concurrent.statusCode,concurrent.body).toBe(201);expect(concurrent.json().data.id).toBe(first.json().data.id);expect(first.statusCode,first.body).toBe(201);expect(first.json().data).toMatchObject({successRows:2,failedRows:2,status:"PARTIAL"});
      const lots=await prisma.customPointLot.findMany({where:{memberId:f.member.id,pointTypeId:f.p.id}});expect(lots).toHaveLength(1);expect(Math.round((lots[0]!.expiresAt!.getTime()-Date.now())/86400000)).toBe(187);
      const replay=await send();expect(replay.json().data.id).toBe(first.json().data.id);expect((await walletService.banks(f.program.id))[0].balance).toBe(900);
      expect((await send(content.replace(",40,",",45,"))).statusCode).toBe(409);
      const remove=await f.app.inject({method:"POST",url:"/admin/credits/seed/import",headers:{"idempotency-key":randomUUID()},payload:{format:"json",rows:[{memberId:f.member.id,pointType:"P",amount:-10,reason:"Correct award entry"}]}});
      expect(remove.json().data.successRows).toBe(1);expect(await f.balance(f.p.id)).toBe(30);expect((await walletService.banks(f.program.id))[0].balance).toBe(900);
      const {Workbook}=await import("exceljs"),workbook=new Workbook(),sheet=workbook.addWorksheet("Allocation");sheet.addRow(["email","pointType","amount","expiryDays","reason"]);sheet.addRow([f.member.email,"P",20,365,"Project second award"]);
      const xlsx=await f.app.inject({method:"POST",url:"/admin/credits/seed/import",headers:{"idempotency-key":randomUUID()},payload:{format:"xlsx",content:Buffer.from(await workbook.xlsx.writeBuffer()).toString("base64")}});
      expect(xlsx.statusCode,xlsx.body).toBe(201);expect(xlsx.json().data.successRows).toBe(1);expect(await f.balance(f.p.id)).toBe(50);expect((await walletService.banks(f.program.id))[0].balance).toBe(880);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("retries transient Seed failures with the same key without checkpointing a failed row",async()=>{
    const f=await fixture(false);try{
      const content=`email,pointType,amount,expiryDays,reason\n${f.member.email},P,25,187,Transient project award`;
      const key=randomUUID(),send=()=>f.app.inject({method:"POST",url:"/admin/credits/seed/import",headers:{"idempotency-key":key},payload:{format:"csv",content}});
      const adjustment=vi.spyOn(walletService,"adjustWithTransaction").mockRejectedValueOnce(new Error("Simulated transient database disconnect"));
      try {
        const first=await send();
        expect(first.statusCode,first.body).toBe(503);
        expect(first.json().error.code).toBe("BULK_SEED_INTERRUPTED");
        const batch=await prisma.creditBulkBatch.findUniqueOrThrow({where:{programId_idempotencyKey:{programId:f.program.id,idempotencyKey:key}}});
        expect(batch).toMatchObject({successRows:0,failedRows:0,status:"PROCESSING",report:[]});
        expect(adjustment).toHaveBeenCalledTimes(1);
        expect(await f.balance(f.p.id)).toBe(0);

        const resumed=await send();
        expect(resumed.statusCode,resumed.body).toBe(201);
        expect(resumed.json().data.id).toBe(batch.id);
        expect(resumed.json().data).toMatchObject({successRows:1,failedRows:0,status:"COMPLETED"});
        expect(adjustment).toHaveBeenCalledTimes(2);
        expect(await f.balance(f.p.id)).toBe(25);
        expect((await send()).json().data.successRows).toBe(1);
        expect(adjustment).toHaveBeenCalledTimes(2);
        expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
      } finally {
        adjustment.mockRestore();
      }
    }finally{await f.app.close();}
  },30000);
  it("blocks Use until the snapshotted receipt date and does not expose another member's voucher",async()=>{
    const f=await fixture();try{
      const today=new Date().toISOString().slice(0,10);await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{timezone:"UTC",redemptionCycleMonths:1,redemptionAnchorDate:today,receiptDayOfCycle:10}});
      const reward=await f.reward(),redemption=await f.redeem(reward.id,[{pointTypeId:f.r.id,amount:100}]);
      const url=`/members/me/reward-redemptions/${redemption.redemption.id}/use`;
      expect((await f.app.inject({method:"POST",url})).statusCode).toBe(409);
      vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date(redemption.redemption.receiptAt!.getTime()+1000));
      expect((await f.app.inject({method:"POST",url,headers:{"test-member-id":f.recipient.id}})).statusCode).toBe(409);
      expect((await f.app.inject({method:"POST",url})).statusCode).toBe(200);
      expect((await f.app.inject({method:"POST",url})).statusCode).toBe(409);
      const history=await f.app.inject({method:"GET",url:"/members/me/reward-redemptions"});expect(history.json().data.total).toBe(0);
    }finally{vi.useRealTimers();await f.app.close();}
  },30000);
  it("issues yearly titles from P/R activity and does not duplicate an existing award",async()=>{
    const f=await fixture();try{
      await f.give(f.p.id,30);
      const response=await f.app.inject({method:"POST",url:"/admin/year-end-awards",payload:{name:"Generous colleague",year:new Date().getFullYear(),metric:"GIVEN",minimum:25}});
      expect(response.statusCode,response.body).toBe(201);const award=response.json().data;
      const assign=()=>f.app.inject({method:"POST",url:`/admin/year-end-awards/${award.id}/assign`,payload:{}});
      expect((await assign()).json().data).toEqual({qualified:1,newlyAssigned:1});expect((await assign()).json().data).toEqual({qualified:1,newlyAssigned:0});
      const earned=await prisma.memberBadge.findUniqueOrThrow({where:{memberId_badgeId:{memberId:f.member.id,badgeId:award.id}}});expect(earned.unlockedAt).not.toBeNull();
      const listed=await f.app.inject({method:"GET",url:"/admin/year-end-awards"});expect(listed.statusCode,listed.body).toBe(200);expect(listed.json().data).toHaveLength(1);
    }finally{await f.app.close();}
  },30000);
  it("warns about each P batch 15 days before expiry even if the old configuration omitted that warning",async()=>{
    const f=await fixture(false);try{
      await prisma.pointTypeDefinition.update({where:{id:f.p.id},data:{expiryWarningDays:[]}});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},20,"Project short batch",f.actor,randomUUID(),new Date(Date.now()+15*86400000));
      const notices=await walletService.expiringNotices(f.program.id);expect(notices).toHaveLength(1);expect(notices[0]!.days).toBe(15);
      await walletService.markExpiryNoticeSent(notices[0]!.lotId,15);expect(await walletService.expiringNotices(f.program.id)).toHaveLength(0);
    }finally{await f.app.close();}
  },30000);
  it("requires company redemption policy and enforces the Super Admin and Auditor boundaries",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();await prisma.creditProgramPolicy.update({where:{programId:f.program.id},data:{redemptionCycleMonths:0}});
      await expect(f.redeem(reward.id,[{pointTypeId:f.r.id,amount:100}])).rejects.toMatchObject({code:"REDEMPTION_POLICY_NOT_CONFIGURED"});
      expect(await f.balance(f.r.id)).toBe(100);expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).stock).toBe(3);
      await prisma.adminUser.update({where:{id:f.admin.id},data:{role:"OPERATOR"}});
      const payload={valueMinor:10000,currency:"VND",effectiveAt:new Date().toISOString(),reason:"Company policy review"};
      expect((await f.app.inject({method:"POST",url:"/admin/credit-values",payload})).statusCode).toBe(403);
      await prisma.adminUser.update({where:{id:f.admin.id},data:{role:"ANALYST"}});
      const seed=await f.app.inject({method:"POST",url:"/admin/credits/seed/import",headers:{"idempotency-key":randomUUID()},payload:{format:"json",rows:[{memberId:f.member.id,pointType:"P",amount:100,reason:"Unauthorized Seed"}]}});
      expect(seed.statusCode).toBe(403);expect((await walletService.banks(f.program.id))[0].balance).toBe(800);
      expect((await f.app.inject({method:"GET",url:"/admin/credit-policy"})).statusCode).toBe(200);
    }finally{await f.app.close();}
  },30000);
  it("blocks expired batches immediately and settles expiry when balances are read", async()=>{
    const f=await fixture();try{
      vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date(Date.now()+366*86400000));
      const reward=await f.reward("VOUCHER",10);
      await expect(f.give(f.p.id,20)).rejects.toMatchObject({code:"POINT_INSUFFICIENT_BALANCE"});
      await expect(f.redeem(reward.id,[{pointTypeId:f.p.id,amount:10}])).rejects.toMatchObject({code:"POINT_INSUFFICIENT_BALANCE"});
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).stock).toBe(3);
      const wallets=await walletService.memberWallets(f.member.id,f.program.id,false,true);
      expect(wallets.find(w=>w.pointTypeId===f.p.id)).toMatchObject({balance:0,expiredPoints:100});
      expect(await f.balance(f.r.id)).toBe(100);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{vi.useRealTimers();await f.app.close();}
  },30000);
  it("drains more than 500 overdue batches without consuming a live batch",async()=>{
    const f=await fixture(false);try{
      const grant=await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},501,"Synthetic expiry backlog",f.actor,randomUUID());
      const lot=await prisma.customPointLot.findFirstOrThrow({where:{grantTransactionId:grant.id}}),past=new Date(Date.now()-60000);
      await prisma.customPointLot.update({where:{id:lot.id},data:{originalAmount:1,remainingAmount:1,expiresAt:past}});
      await prisma.customPointLot.createMany({data:Array.from({length:500},()=>({walletId:lot.walletId,memberId:f.member.id,programId:f.program.id,pointTypeId:f.p.id,grantTransactionId:grant.id,originalAmount:1,remainingAmount:1,expiresAt:past}))});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},20,"Live expiry batch",f.actor,randomUUID());
      expect(await walletService.expire(f.program.id)).toMatchObject({expired:501,expiredPoints:501});
      expect(await f.balance(f.p.id)).toBe(20);
      expect(await prisma.customPointLot.count({where:{programId:f.program.id,remainingAmount:{gt:0},expiresAt:{lte:new Date()}}})).toBe(0);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },120000);
  it("serializes offboarding with a concurrent Seed and never leaves inactive credits",async()=>{
    const f=await fixture(false);try{
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},100,"Initial offboard Seed",f.actor,randomUUID());
      let read!:()=>void,release!:()=>void;
      const snapshot=new Promise<void>(resolve=>{read=resolve;}),resume=new Promise<void>(resolve=>{release=resolve;});
      const offboard=prisma.$transaction(async tx=>{
        const proxy=new Proxy(tx,{get(target,property){
          if(property!=="customPointWallet")return Reflect.get(target,property);
          return new Proxy(tx.customPointWallet,{get(model,method){
            if(method!=="findMany")return Reflect.get(model,method);
            return async(...args:any[])=>{const rows=await (model.findMany as any)(...args);read();await resume;return rows;};
          }});
        }});
        return walletService.clearMemberWithTransaction(proxy,f.program.id,f.member.id,f.actor,"Offboard concurrency",randomUUID());
      },{timeout:15000});
      await snapshot;
      const seed=walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},20,"Concurrent offboard Seed",f.actor,randomUUID()).then(()=>"seeded",(error:Error&{code?:string})=>error.code);
      await new Promise(resolve=>setTimeout(resolve,100));release();
      await offboard;expect(await seed).toBe("MEMBER_NOT_FOUND");
      expect(await f.balance(f.p.id)).toBe(0);expect((await prisma.member.findUniqueOrThrow({where:{id:f.member.id}})).status).toBe("INACTIVE");
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("requires one price even for legacy single-wallet redemption requests",async()=>{
    const f=await fixture();try{
      const reward=await f.reward("VOUCHER",50);
      await prisma.reward.update({where:{id:reward.id},data:{creditPrice:null}});
      await prisma.rewardPointPrice.updateMany({where:{rewardId:reward.id,pointTypeId:f.r.id},data:{amount:20}});
      await expect(walletService.redeemReward(reward.id,f.member.id,f.program.id,f.r.id,randomUUID())).rejects.toMatchObject({code:"REWARD_UNIFIED_PRICE_REQUIRED"});
      await expect(f.redeem(reward.id,[{pointTypeId:f.r.id,amount:20}])).rejects.toMatchObject({code:"REWARD_UNIFIED_PRICE_REQUIRED"});
      expect(await f.balance(f.r.id)).toBe(100);
      await prisma.rewardPointPrice.updateMany({where:{rewardId:reward.id},data:{amount:50}});
      expect((await walletService.redeemReward(reward.id,f.member.id,f.program.id,f.r.id,randomUUID())).redemption.pointsSpent).toBe(50);
    }finally{await f.app.close();}
  },30000);
  it("counts gross Seed receipts and HR removals separately in period overview",async()=>{
    const f=await fixture();try{
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},-30,"Correct excess project Seed",f.actor,randomUUID());
      const response=await f.app.inject({method:"GET",url:"/members/me/credits/summary"});expect(response.statusCode,response.body).toBe(200);
      const p=response.json().data.find((w:{pointTypeId:string})=>w.pointTypeId===f.p.id);
      expect(p).toMatchObject({received:100,adjusted:30,sent:0,balance:70});
    }finally{await f.app.close();}
  },30000);
  it("notifies split redemption as total credits with each wallet amount",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();vi.mocked(notificationsService.sendTrigger).mockClear();
      const response=await f.app.inject({method:"POST",url:`/rewards/${reward.id}/redeem`,headers:{"idempotency-key":randomUUID()},payload:{payments:[{pointTypeId:f.p.id,amount:40},{pointTypeId:f.r.id,amount:60}]}});
      expect(response.statusCode,response.body).toBe(201);
      const notice=vi.mocked(notificationsService.sendTrigger).mock.calls.find(call=>call[1]==="credit.redeemed")?.[3];
      expect(notice).toMatchObject({amount:100,pointType:{code:"CREDIT"},payments:expect.arrayContaining([expect.objectContaining({pointTypeId:f.p.id,amount:40}),expect.objectContaining({pointTypeId:f.r.id,amount:60})])});
      expect(notice?.creditBreakdown).toContain("40");expect(notice?.creditBreakdown).toContain("60");
    }finally{await f.app.close();}
  },30000);
  it("persists wallet milestones on Seed and when viewing eligible legacy badges",async()=>{
    const f=await fixture(false);try{
      await prisma.pointTypeDefinition.updateMany({where:{programId:f.program.id},data:{isPrimary:false}});
      await prisma.pointTypeDefinition.update({where:{id:f.p.id},data:{isPrimary:true}});
      const conditions={all:[{field:"currentBalance",gte:100}]};
      const badge=await prisma.badge.create({data:{programId:f.program.id,name:"Project milestone",type:"ACHIEVEMENT",conditions}});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},100,"Milestone project Seed",f.actor,randomUUID());
      expect((await prisma.memberBadge.findUniqueOrThrow({where:{memberId_badgeId:{memberId:f.member.id,badgeId:badge.id}}})).unlockedAt).not.toBeNull();
      const oldBadge=await prisma.badge.create({data:{programId:f.program.id,name:"Legacy balance milestone",type:"ACHIEVEMENT",conditions}}),badges=new BadgesService(prisma);
      expect((await badges.getMemberBadges(f.member.id)).find(row=>row.badge.id===oldBadge.id)).toMatchObject({unlocked:true,unlockedAt:expect.any(Date)});
      await f.give(f.p.id,60);
      const earned=await badges.getMemberBadges(f.member.id);
      expect(earned.filter(row=>[badge.id,oldBadge.id].includes(row.badge.id)).every(row=>row.unlocked&&row.unlockedAt)).toBe(true);
      expect(await f.balance(f.p.id)).toBe(40);
    }finally{await f.app.close();}
  },30000);

  it("restores active employees without reviving an offboarded employee or aborting the expiry reset",async()=>{
    const f=await fixture(false);try{
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},100,"Active reset batch",f.actor,randomUUID());
      await walletService.adjust(f.program.id,f.recipient.id,{pointTypeId:f.p.id},50,"Offboard reset batch",f.actor,randomUUID());
      const expired=await walletService.expire(f.program.id,f.actor,f.p.id,true);
      await walletService.clearMember(f.program.id,f.recipient.id,f.actor,"Offboard before reset",randomUUID());
      expect(await walletService.resetExpiry(f.program.id,f.actor,f.p.id,expired.runId!)).toMatchObject({restored:100});
      expect(await f.balance(f.p.id)).toBe(100);
      expect((await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:f.recipient.id,pointTypeId:f.p.id}}})).balance).toBe(0);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("saves point settings while preserving a disabled legacy transfer and rejecting active P targets",async()=>{
    const f=await fixture(false);try{
      const rules=[{destinationPointTypeId:"SELF",sourceAmount:1,destinationAmount:1,isActive:false},{destinationPointTypeId:f.r.id,sourceAmount:1,destinationAmount:1,isActive:true}];
      const saved=await f.app.inject({method:"PATCH",url:`/admin/point-types/${f.p.id}`,payload:{name:"P-credit saved",transferRules:rules}});
      expect(saved.statusCode).toBe(200);
      const stored=await prisma.pointTransferRule.findMany({where:{sourcePointTypeId:f.p.id}});
      expect(stored).toHaveLength(2);expect(stored.find(rule=>rule.destinationPointTypeId===f.p.id)?.isActive).toBe(false);
      const blocked=await f.app.inject({method:"PATCH",url:`/admin/point-types/${f.p.id}`,payload:{transferRules:rules.map(rule=>({...rule,isActive:true}))}});
      expect(blocked.statusCode).toBe(422);expect(blocked.json().error.code).toBe("POINT_TRANSFER_NOT_ALLOWED");
      const foreign=await prisma.program.create({data:{name:"Other company"}});
      const foreignType=await prisma.pointTypeDefinition.create({data:{programId:foreign.id,code:"R",name:"Foreign R",unitLabel:"R"}});
      const crossCompany=await f.app.inject({method:"PATCH",url:`/admin/point-types/${f.p.id}`,payload:{transferRules:[{destinationPointTypeId:foreignType.id,isActive:false}]}});
      expect(crossCompany.statusCode).toBe(404);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("keeps independent zero or unlimited yearly caps and fixes company time to Vietnam",async()=>{
    const f=await fixture();try{
      const payload={yearlyGiveCapP:0,yearlyGiveCapR:null,maximumCashCredits:null,defaultPExpiryDays:365,redemptionCycleMonths:0,redemptionAnchorDate:null,receiptDayOfCycle:null,announcement:null};
      const saved=await f.app.inject({method:"PUT",url:"/admin/credit-policy",payload});
      expect(saved.statusCode).toBe(200);expect(saved.json().data).toMatchObject({timezone:"Asia/Ho_Chi_Minh",yearlyGiveCapP:0,yearlyGiveCapR:null});
      await expect(f.give(f.p.id,1)).rejects.toMatchObject({code:"POINT_YEARLY_GIVE_LIMIT_EXCEEDED"});
      await f.give(f.r.id,60);expect(await f.balance(f.r.id)).toBe(40);
      expect((await f.app.inject({method:"GET",url:"/credit-policy"})).json().data.policy.timezone).toBe("Asia/Ho_Chi_Minh");
    }finally{await f.app.close();}
  },30000);
  it("returns separate P Seed batches even when their expiry dates are identical",async()=>{
    const f=await fixture(false);try{
      const early=new Date(Date.now()+180*86400000),late=new Date(Date.now()+365*86400000);
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},20,"First project batch",f.actor,randomUUID(),early);
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},30,"Second project batch",f.actor,randomUUID(),early);
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},40,"Later project batch",f.actor,randomUUID(),late);
      const wallets=await walletService.memberWallets(f.member.id,f.program.id);
      const p=wallets.find(wallet=>wallet.code==="P")!;
      expect(p.balance).toBe(90);expect(p.expiryLots).toHaveLength(2);expect(p.creditBatches).toHaveLength(3);
      expect(p.creditBatches.map(batch=>batch.remainingAmount).sort((a,b)=>a-b)).toEqual([20,30,40]);
      expect(new Set(p.creditBatches.map(batch=>batch.grantTransactionId)).size).toBe(3);
      expect(p.creditBatches.every(batch=>Boolean(batch.grantedAt))).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("creates and generates usable coupon codes directly without an approval request",async()=>{
    const f=await fixture(false);try{
      const created=await f.app.inject({method:"POST",url:"/admin/coupons",payload:{code:"DIRECT-COUPON",mode:"SHARED",discountType:"PERCENTAGE",discountValue:10,maxUses:3}});
      expect(created.statusCode).toBe(201);expect(created.json().data.isActive).toBe(true);
      const generated=await f.app.inject({method:"POST",url:"/admin/coupons/generate",payload:{prefix:"DIRECT",count:2,length:8,discountType:"FIXED",discountValue:100}});
      expect(generated.statusCode).toBe(201);expect(generated.json().data).toHaveLength(2);
      expect(await prisma.approvalRequest.count({where:{programId:f.program.id}})).toBe(0);
      expect(await prisma.coupon.count({where:{programId:f.program.id,isActive:true}})).toBe(3);
      const id=created.json().data.id;
      expect((await f.app.inject({method:"PATCH",url:`/admin/coupons/${id}`,payload:{isActive:false}})).statusCode).toBe(200);
      const disabled=await f.app.inject({method:"POST",url:"/coupons/validate",payload:{code:"DIRECT-COUPON",memberId:f.member.id}});
      expect(disabled.json().data.valid).toBe(false);
      expect((await f.app.inject({method:"POST",url:"/coupons/redeem",payload:{code:"DIRECT-COUPON",memberId:f.member.id}})).statusCode).toBe(409);
      expect((await f.app.inject({method:"PATCH",url:`/admin/coupons/${id}`,payload:{isActive:true}})).statusCode).toBe(200);
      expect((await f.app.inject({method:"POST",url:"/coupons/redeem",payload:{code:"DIRECT-COUPON",memberId:f.member.id}})).statusCode).toBe(200);
      expect((await f.app.inject({method:"GET",url:`/admin/coupons/${id}/stats`})).json().data).toMatchObject({usedCount:1,isActive:true});

    }finally{await f.app.close();}
  },30000);

});
