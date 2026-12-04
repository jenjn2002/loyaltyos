import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("../lib/member-notifications.js",()=>({notifyCreditAdjustment:vi.fn().mockResolvedValue(undefined),notifyCreditExchangeDecision:vi.fn()}));
vi.mock("../lib/notifications-setup.js",()=>({notificationsService:{sendTrigger:vi.fn().mockResolvedValue(undefined)}}));
vi.mock("../lib/occasion-issuance.js",()=>({issueOnboardingForMember:vi.fn().mockResolvedValue(undefined)}));
import { prisma } from "../db.js";
import { walletService } from "../lib/wallets.js";
import { authenticateMember, hashMemberPassword } from "../lib/member-auth.js";
import * as auditModule from "../lib/audit.js";
import { errorHandler } from "../lib/error-handler.js";
import { getBusinessMetrics } from "../lib/business-metrics.js";
import { membersRoutes } from "../routes/members.js";
import { rewardsRoutes } from "../routes/rewards.js";
import { adminRewardsRoutes } from "../routes/admin/rewards.js";
import { adminCouponsRoutes } from "../routes/admin/coupons.js";
import { couponsRoutes } from "../routes/coupons.js";
import { adminCreditUsersRoutes } from "../routes/admin/credit-users.js";
import { CouponsService } from "@loyaltyos/coupons";
const enabled=process.env.PRODUCT_POLICY_DB==="1"&&process.env.DATABASE_URL?.includes("@loyaltyos-product-db:");
describe.skipIf(!enabled)("email login, profile-only import and voucher inventory",()=>{
  afterAll(async()=>{await prisma.$disconnect();});
  async function fixture(){
    const program=await prisma.program.create({data:{name:`Member voucher ${randomUUID()}`}});
    const {pointTypes}=await walletService.applyCreditRecognitionTemplate(program.id),p=pointTypes.find(t=>t.code==="P")!,r=pointTypes.find(t=>t.code==="R")!;
    const admin=await prisma.adminUser.create({data:{programId:program.id,email:`${randomUUID()}@example.test`,name:"Owner",passwordHash:"fixture",role:"OWNER"}}),actor={type:"ADMIN_USER",id:admin.id};
    const member=await prisma.member.create({data:{programId:program.id,email:`${randomUUID()}@example.test`}}),other=await prisma.member.create({data:{programId:program.id,email:`${randomUUID()}@example.test`}});
    await prisma.creditProgramPolicy.create({data:{programId:program.id,redemptionCycleMonths:1,redemptionAnchorDate:"2026-01-01",receiptDayOfCycle:1,timezone:"Asia/Ho_Chi_Minh"}});
    await prisma.pointBankCycle.create({data:{programId:program.id,pointTypeId:p.id,startsAt:new Date(Date.now()-1000),endsAt:new Date(Date.now()+86400000)}});
    await walletService.issueBank(program.id,{pointTypeId:p.id},1000,"Fund voucher test",actor,randomUUID());
    await walletService.adjust(program.id,member.id,{pointTypeId:r.id},100,"Seed voucher test",actor,randomUUID());
    await walletService.adjust(program.id,other.id,{pointTypeId:r.id},100,"Seed another member",actor,randomUUID());
    const app=Fastify();app.setErrorHandler(errorHandler);
    app.addHook("preHandler",async req=>{req.programId=program.id;req.apiKeyScope="SERVER";req.adminId=admin.id;req.actor=actor;req.memberId=String(req.headers["test-member-id"]??member.id);});
    await app.register(membersRoutes);await app.register(rewardsRoutes);await app.register(adminRewardsRoutes);await app.register(adminCouponsRoutes);await app.register(couponsRoutes);await app.register(adminCreditUsersRoutes);
    const balance=async(id=member.id)=>(await prisma.customPointWallet.findUniqueOrThrow({where:{memberId_pointTypeId:{memberId:id,pointTypeId:r.id}}})).balance;
    const reward=async()=>prisma.reward.create({data:{programId:program.id,name:"Private voucher",rewardType:"VOUCHER",voucherCodesEnabled:true,creditPrice:20,pointsCost:20,stock:2,isActive:true,pointPrices:{create:{programId:program.id,pointTypeId:r.id,amount:20}}}});
    const code=async(rewardId:string,extra:Record<string,unknown>={})=>prisma.coupon.create({data:{programId:program.id,rewardId,code:`TEST-${randomUUID()}`.toUpperCase(),mode:"INDIVIDUAL",discountType:"FIXED",discountValue:100,maxUses:1,maxUsesPerMember:1,...extra}});
    const redeem=(id:string,key=randomUUID(),who=member.id)=>walletService.redeemReward(id,who,program.id,[{pointTypeId:r.id,amount:20}],key);
    const use=(id:string,payload:Record<string,unknown>={},who=member.id)=>app.inject({method:"POST",url:`/members/me/reward-redemptions/${id}/use`,headers:{"test-member-id":who},payload});
    return {app,program,p,r,actor,member,other,balance,reward,code,redeem,use};
  }
  it("creates password access using email, syncs changed email and prevents aliases/duplicates",async()=>{
    const f=await fixture();try{
      const email=`${randomUUID()}@Example.test`,password="member-password";
      await prisma.memberCredential.create({data:{programId:f.program.id,memberId:f.member.id,username:"old-alias",usernameNormalized:"old-alias",passwordHash:await hashMemberPassword(password)}});
      expect((await authenticateMember(prisma,f.program.id,f.member.email!,password))?.id).toBe(f.member.id);
      expect(await authenticateMember(prisma,f.program.id,"old-alias",password)).toBeNull();

      const created=await f.app.inject({method:"POST",url:"/members",payload:{email,password}});
      expect(created.statusCode,created.body).toBe(201);const id=created.json().data.id as string;
      expect((await authenticateMember(prisma,f.program.id,email.toUpperCase(),password))?.id).toBe(id);
      expect(await authenticateMember(prisma,f.program.id,"unrelated-alias",password)).toBeNull();
      const duplicate=await f.app.inject({method:"POST",url:"/members",payload:{email:email.toLowerCase(),password}});expect(duplicate.statusCode).toBeGreaterThanOrEqual(400);
      const newEmail=`${randomUUID()}@example.test`;
      expect((await f.app.inject({method:"PATCH",url:`/members/${id}`,payload:{email:newEmail}})).statusCode).toBe(200);
      expect(await authenticateMember(prisma,f.program.id,email,password)).toBeNull();
      expect((await authenticateMember(prisma,f.program.id,newEmail,password))?.id).toBe(id);
      expect((await prisma.memberCredential.findUniqueOrThrow({where:{memberId:id}})).usernameNormalized).toBe(newEmail);
      const alias=await f.app.inject({method:"PUT",url:`/admin/members/${id}/credentials`,payload:{username:"alias@example.test",password}});
      expect(alias.statusCode).toBe(400);expect(alias.json().error.code).toBe("PORTAL_USERNAME_MUST_MATCH_EMAIL");
    }finally{await f.app.close();}
  },30000);
  it("imports profiles/passwords and rejects every nonblank credit column without changing the row",async()=>{
    const f=await fixture();try{
      const bank=(await walletService.banks(f.program.id))[0]!.balance;
      for(const column of ["balance_P","balance_R","point_P","expiry_days_P"]){
        const response=await f.app.inject({method:"POST",url:"/admin/members/bulk",payload:{rows:[{memberId:f.member.id,firstName:"Must not save",[column]:0}]}});
        expect(response.json().data).toMatchObject({successRows:0,failedRows:1});
      }
      expect((await prisma.member.findUniqueOrThrow({where:{id:f.member.id}})).firstName).toBeNull();
      expect(await f.balance()).toBe(100);expect((await walletService.banks(f.program.id))[0]!.balance).toBe(bank);
      const email=`${randomUUID()}@example.test`;
      const imported=await f.app.inject({method:"POST",url:"/admin/members/bulk",payload:{rows:[{email,firstName:"An",password:"member-password"}]}});
      expect(imported.json().data).toMatchObject({successRows:1,failedRows:0});
      expect((await authenticateMember(prisma,f.program.id,email,"member-password"))?.firstName).toBe("An");
    }finally{await f.app.close();}
  },30000);
  it("returns each P batch with separate expiry details in the Admin member profile",async()=>{
    const f=await fixture();try{
      await prisma.pointTypeDefinition.update({where:{id:f.p.id},data:{expiryOptionsDays:[180,365]}});
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},10,"Project grant 180 days",f.actor,randomUUID(),new Date(Date.now()+180*86400000));
      await walletService.adjust(f.program.id,f.member.id,{pointTypeId:f.p.id},20,"Project grant 365 days",f.actor,randomUUID(),new Date(Date.now()+365*86400000));
      const response=await f.app.inject({method:"GET",url:`/members/${f.member.id}`});
      expect(response.statusCode,response.body).toBe(200);
      const wallet=response.json().data.pointWallets.find((entry:{code:string})=>entry.code==="P");
      expect(wallet.balance).toBe(30);expect(wallet.creditBatches).toHaveLength(2);
      expect(wallet.creditBatches.map((batch:{remainingAmount:number})=>batch.remainingAmount).sort()).toEqual([10,20]);
      expect(new Set(wallet.creditBatches.map((batch:{expiresAt:string})=>batch.expiresAt)).size).toBe(2);
    }finally{await f.app.close();}
  },30000);
  it("assigns one unused private code atomically under concurrent redemption and keeps it on retry",async()=>{
    const f=await fixture();try{
      const reward=await f.reward(),coupon=await f.code(reward.id),key=randomUUID();
      const results=await Promise.allSettled([f.redeem(reward.id,key),f.redeem(reward.id,randomUUID(),f.other.id)]);
      expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
      const saved=await prisma.rewardRedemption.findFirstOrThrow({where:{rewardId:reward.id}});
      expect((saved.metadata as Record<string,unknown>).voucherCode).toBe(coupon.code);
      const replayKey=(saved.metadata as Record<string,unknown>).idempotencyKey as string;
      const replay=await f.redeem(reward.id,replayKey,saved.memberId);
      expect(replay.idempotent).toBe(true);expect(replay.redemption.id).toBe(saved.id);
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).stock).toBe(1);
      expect((await prisma.coupon.findUniqueOrThrow({where:{id:coupon.id}})).assignedRedemptionId).toBe(saved.id);
      expect(await f.balance()+await f.balance(f.other.id)).toBe(180);
      expect((await walletService.banks(f.program.id))[0]!.balance).toBe(800);
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("checks owner, purchase/channel rules and consumes a code once across concurrent Use requests",async()=>{
    const f=await fixture();try{
      const reward=await f.reward(),coupon=await f.code(reward.id,{minPurchase:500,channels:["IN_APP"]});
      const issued=await f.redeem(reward.id);await prisma.rewardRedemption.update({where:{id:issued.redemption.id},data:{receiptAt:null}});
      expect((await new CouponsService(prisma).validate(coupon.code,{programId:f.program.id,memberId:f.other.id})).valid).toBe(false);
      expect((await f.use(issued.redemption.id,{purchaseAmount:1000,channel:"IN_APP"},f.other.id)).statusCode).toBe(409);
      expect((await f.use(issued.redemption.id)).statusCode).toBe(409);
      expect((await f.use(issued.redemption.id,{purchaseAmount:1000,channel:"WRONG"})).statusCode).toBe(409);
      const used=await Promise.all([f.use(issued.redemption.id,{purchaseAmount:1000,channel:"IN_APP"}),f.use(issued.redemption.id,{purchaseAmount:1000,channel:"IN_APP"})]);
      expect(used.map(x=>x.statusCode).sort()).toEqual([200,409]);
      expect((await prisma.coupon.findUniqueOrThrow({where:{id:coupon.id}})).usedCount).toBe(1);
      expect(await prisma.couponRedemption.count({where:{couponId:coupon.id}})).toBe(1);
      const metric=await getBusinessMetrics().couponsRedeemedTotal.get();
      expect(metric.values.find(value=>value.labels.program_id===f.program.id)?.value).toBe(1);
      expect((await prisma.rewardRedemption.findUniqueOrThrow({where:{id:issued.redemption.id}})).fulfillmentStatus).toBe("FULFILLED");
      const own=await f.app.inject({method:"GET",url:"/members/me/reward-redemptions?view=history"});
      expect(own.json().data.items[0].voucherCoupon.code).toBe(coupon.code);
      const other=await f.app.inject({method:"GET",url:"/members/me/reward-redemptions?view=history",headers:{"test-member-id":f.other.id}});
      expect(other.json().data.items).toEqual([]);
    }finally{await f.app.close();}
  },30000);
  it("syncs coupon API redemption with reward history and rejects expired or inactive inventory",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();
      await f.code(reward.id,{expiresAt:new Date(Date.now()-1000)});
      await f.code(reward.id,{isActive:false});
      await expect(f.redeem(reward.id)).rejects.toMatchObject({code:"VOUCHER_CODES_EXHAUSTED"});
      expect(await f.balance()).toBe(100);expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).stock).toBe(2);
      const coupon=await f.code(reward.id),issued=await f.redeem(reward.id);
      await prisma.rewardRedemption.update({where:{id:issued.redemption.id},data:{receiptAt:null}});
      const response=await f.app.inject({method:"POST",url:"/coupons/redeem",payload:{code:coupon.code,memberId:f.member.id}});
      expect(response.statusCode,response.body).toBe(200);
      expect((await prisma.rewardRedemption.findUniqueOrThrow({where:{id:issued.redemption.id}})).fulfillmentStatus).toBe("FULFILLED");
      expect((await f.use(issued.redemption.id)).statusCode).toBe(409);
    }finally{await f.app.close();}
  },30000);
  it("invalidates cancelled codes without reissuing them or changing the bank",async()=>{
    const f=await fixture();try{
      const reward=await f.reward(),coupon=await f.code(reward.id),issued=await f.redeem(reward.id);
      await walletService.cancelRewardRedemption(f.program.id,issued.redemption.id,f.actor,"Cancel unused voucher");
      const record=await prisma.coupon.findUniqueOrThrow({where:{id:coupon.id}});
      expect(record.isActive).toBe(false);expect(record.assignedRedemptionId).toBe(issued.redemption.id);
      expect(await f.balance()).toBe(100);expect((await walletService.banks(f.program.id))[0]!.balance).toBe(800);
      await expect(f.redeem(reward.id)).rejects.toMatchObject({code:"VOUCHER_CODES_EXHAUSTED"});
      expect((await walletService.verifyIntegrity(f.program.id)).ok).toBe(true);
    }finally{await f.app.close();}
  },30000);
  it("creates new Vouchers with code issuance and prevents disabling that flow",async()=>{
    const f=await fixture();try{
      const created=await f.app.inject({method:"POST",url:"/admin/rewards",payload:{name:"New voucher",rewardType:"VOUCHER",voucherCodesEnabled:false,creditPrice:20,pointPrices:[{pointTypeId:f.r.id,amount:20}],isActive:true}});
      expect(created.statusCode,created.body).toBe(201);expect(created.json().data.voucherCodesEnabled).toBe(true);
      const id=created.json().data.id as string;
      const disabled=await f.app.inject({method:"PATCH",url:`/admin/rewards/${id}`,payload:{voucherCodesEnabled:false}});
      expect(disabled.statusCode).toBe(409);
      await expect(f.redeem(id)).rejects.toMatchObject({code:"VOUCHER_CODES_EXHAUSTED"});
      expect(await f.balance()).toBe(100);
    }finally{await f.app.close();}
  },30000);
  it("manages voucher inventory through old coupon tools with tenant and unused-code guards",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();
      const response=await f.app.inject({method:"POST",url:"/admin/coupons/generate",payload:{rewardId:reward.id,count:2,length:8,discountType:"FIXED",discountValue:100}});
      expect(response.statusCode,response.body).toBe(201);expect(response.json().data).toHaveLength(2);
      const listed=await f.app.inject({method:"GET",url:`/admin/coupons?rewardId=${reward.id}`});expect(listed.json().data.total).toBe(2);
      const legacy=await prisma.coupon.create({data:{programId:f.program.id,code:randomUUID().toUpperCase(),mode:"SHARED",discountType:"FIXED",maxUses:20}});
      const attached=await f.app.inject({method:"POST",url:`/admin/rewards/${reward.id}/coupons/attach`,payload:{couponIds:[legacy.id]}});expect(attached.statusCode,attached.body).toBe(200);
      expect((await prisma.coupon.findUniqueOrThrow({where:{id:legacy.id}}))).toMatchObject({rewardId:reward.id,mode:"INDIVIDUAL",maxUses:1});
      const foreignProgram=await prisma.program.create({data:{name:"Other program"}}),foreign=await prisma.coupon.create({data:{programId:foreignProgram.id,code:randomUUID().toUpperCase(),mode:"SHARED",discountType:"FIXED"}});
      expect((await f.app.inject({method:"POST",url:`/admin/rewards/${reward.id}/coupons/attach`,payload:{couponIds:[foreign.id]}})).statusCode).toBe(409);
      const catalogue=await f.app.inject({method:"GET",url:"/rewards"});expect(catalogue.json().data.items[0].stock).toBe(2);expect(catalogue.body).not.toContain(response.json().data[0]);
    }finally{await f.app.close();}
  },30000);
  it("enables private issuance when codes are generated for an existing manual voucher",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();
      await prisma.reward.update({where:{id:reward.id},data:{voucherCodesEnabled:false}});
      const generated=await f.app.inject({method:"POST",url:"/admin/coupons/generate",payload:{rewardId:reward.id,count:1,length:8,discountType:"FIXED",discountValue:100}});
      expect(generated.statusCode,generated.body).toBe(201);
      const issued=await f.redeem(reward.id);
      expect((issued.redemption.metadata as Record<string,unknown>).voucherCode).toBe(generated.json().data[0]);
    }finally{await f.app.close();}
  },30000);
  it("matches an existing mixed-case email during profile import",async()=>{
    const f=await fixture();try{
      const email=`Mixed-${randomUUID()}@Example.test`;
      await prisma.member.update({where:{id:f.member.id},data:{email}});
      const response=await f.app.inject({method:"POST",url:"/admin/members/bulk",payload:{rows:[{email:email.toLowerCase(),firstName:"Updated name"}]}});
      expect(response.json().data).toMatchObject({successRows:1,failedRows:0});
      expect((await prisma.member.findUniqueOrThrow({where:{id:f.member.id}})).firstName).toBe("Updated name");
    }finally{await f.app.close();}
  },30000);
  it("rejects voucher inventory whose expiry is earlier than its start",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();
      const response=await f.app.inject({method:"POST",url:"/admin/coupons/generate",payload:{rewardId:reward.id,count:1,length:8,discountType:"FIXED",startsAt:"2027-01-02T00:00:00.000Z",expiresAt:"2027-01-01T00:00:00.000Z"}});
      expect(response.statusCode,response.body).toBe(400);
      expect(await prisma.coupon.count({where:{rewardId:reward.id}})).toBe(0);
    }finally{await f.app.close();}
  },30000);
  it("enables issuance for a single generated code and rolls back failed generation",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();
      await prisma.reward.update({where:{id:reward.id},data:{voucherCodesEnabled:false}});
      const invalid=await f.app.inject({method:"POST",url:"/admin/coupons/generate",payload:{rewardId:reward.id,count:1,prefix:"invalid!",discountType:"FIXED"}});
      expect(invalid.statusCode).toBe(400);
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).voucherCodesEnabled).toBe(false);
      expect(await prisma.coupon.count({where:{rewardId:reward.id}})).toBe(0);
      const created=await f.app.inject({method:"POST",url:"/admin/coupons",payload:{rewardId:reward.id,code:`SINGLE-${randomUUID()}`.toUpperCase(),mode:"SHARED",discountType:"FIXED"}});
      expect(created.statusCode,created.body).toBe(201);
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).voucherCodesEnabled).toBe(true);
      const disabled=await f.app.inject({method:"PATCH",url:`/admin/rewards/${reward.id}`,payload:{voucherCodesEnabled:false}});
      expect(disabled.statusCode).toBe(409);
    }finally{await f.app.close();}
  },30000);
  it("validates create and partial coupon date changes against saved values",async()=>{
    const f=await fixture();try{
      const reward=await f.reward();
      const invalid=await f.app.inject({method:"POST",url:"/admin/coupons",payload:{rewardId:reward.id,code:`BAD-${randomUUID()}`.toUpperCase(),mode:"INDIVIDUAL",discountType:"FIXED",startsAt:"2027-01-02T00:00:00Z",expiresAt:"2027-01-01T00:00:00Z"}});
      expect(invalid.statusCode,invalid.body).toBe(400);
      const coupon=await f.code(reward.id,{startsAt:new Date("2027-01-01T00:00:00Z"),expiresAt:new Date("2027-02-01T00:00:00Z")});
      for(const payload of [{expiresAt:"2026-12-01T00:00:00Z"},{startsAt:"2027-03-01T00:00:00Z"},{expiresAt:"2027-01-01T00:00:00Z"}]){
        const response=await f.app.inject({method:"PATCH",url:`/admin/coupons/${coupon.id}`,payload});
        expect(response.statusCode,response.body).toBe(400);
      }
      const unchanged=await prisma.coupon.findUniqueOrThrow({where:{id:coupon.id}});
      expect(unchanged.startsAt).toEqual(coupon.startsAt);expect(unchanged.expiresAt).toEqual(coupon.expiresAt);
      const removed=await f.app.inject({method:"PATCH",url:`/admin/coupons/${coupon.id}`,payload:{expiresAt:null}});
      expect(removed.statusCode,removed.body).toBe(200);expect(removed.json().data.expiresAt).toBeNull();
    }finally{await f.app.close();}
  },30000);
  it("rolls back private issuance and inventory if its audit cannot be saved",async()=>{
    const f=await fixture();const reward=await f.reward();
    await prisma.reward.update({where:{id:reward.id},data:{voucherCodesEnabled:false}});
    const failedAudit=vi.spyOn(auditModule,"audit").mockRejectedValue(new Error("Audit write unavailable"));
    try{
      const response=await f.app.inject({method:"POST",url:"/admin/coupons/generate",payload:{rewardId:reward.id,count:1,discountType:"FIXED"}});
      expect(response.statusCode).toBe(500);
      expect((await prisma.reward.findUniqueOrThrow({where:{id:reward.id}})).voucherCodesEnabled).toBe(false);
      expect(await prisma.coupon.count({where:{rewardId:reward.id}})).toBe(0);
    }finally{failedAudit.mockRestore();await f.app.close();}
  },30000);
});
